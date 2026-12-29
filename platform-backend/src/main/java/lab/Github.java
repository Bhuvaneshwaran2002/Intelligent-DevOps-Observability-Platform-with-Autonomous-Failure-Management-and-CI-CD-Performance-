package lab;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import tools.jackson.databind.JsonNode;
import org.springframework.scheduling.annotation.Scheduled;

@RestController @ConditionalOnProperty(name="app",havingValue="platform")
class Github {
 final Ops ops;
 final String repo=System.getenv("GITHUB_REPO"),token=System.getenv("GITHUB_TOKEN");
 volatile String status="Unconfigured";
 Github(Ops ops){this.ops=ops;}
 volatile Instant retryAfter=Instant.EPOCH;
 JsonNode fetch(String path){
  var req=ops.sources.http.get().uri("https://api.github.com/repos/"+repo+"/"+path);
  if(token!=null&&!token.isBlank())req.header("Authorization","Bearer "+token);
  try{return req.retrieve().body(JsonNode.class);}
  catch(org.springframework.web.client.HttpClientErrorException e){
   if(e.getStatusCode().value()==429||e.getStatusCode().value()==403){
    retryAfter=nextPoll(Instant.now(),e.getResponseHeaders());
   }
   throw e;
  }
 }
 static Instant nextPoll(Instant now,org.springframework.http.HttpHeaders headers){
  long at=now.getEpochSecond()+300;
  if(headers!=null){
   try{at=Math.max(at,Math.addExact(now.getEpochSecond(),Long.parseLong(headers.getFirst("Retry-After"))));}
   catch(NumberFormatException|ArithmeticException ignored){}
   if("0".equals(headers.getFirst("X-RateLimit-Remaining"))){
    try{at=Math.max(at,Long.parseLong(headers.getFirst("X-RateLimit-Reset")));}
    catch(NumberFormatException ignored){}
   }
  }
  return Instant.ofEpochSecond(Math.min(Instant.MAX.getEpochSecond(),at));
 }
 static boolean validRepo(String name){
  return name!=null&&name.matches("[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+")&&!name.endsWith("/.")&&!name.endsWith("/..");
 }
 // Bound API use per poll. A full last page is reported as potentially incomplete.
 boolean capped;
 List<JsonNode> pages(String resource,int size){
  var rows=new ArrayList<JsonNode>();
  for(int page=1;page<=3;page++){
   var response=fetch(resource+"?per_page="+size+"&page="+page);
   var items=resource.equals("actions/runs")?response.path("workflow_runs"):response;
   if(!items.isArray())throw new IllegalStateException("Invalid GitHub page");
   items.forEach(rows::add);
   if(items.size()<size)break;
   if(page==3)capped=true;
  }
  return rows;
 }
 @Scheduled(fixedDelay=300000) void sync(){
  if(repo==null||repo.isBlank())return;
  if(!validRepo(repo)){status="Invalid repository configuration";return;}
  if(Instant.now().isBefore(retryAfter))return;
  capped=false;
  try{
   for(var run:pages("actions/runs",50)){
    if(!run.path("status").asString("").equals("completed"))continue;
    if(run.path("html_url").asString("").isBlank())throw new IllegalStateException("Missing run identity");
    var data=Map.of("repository",repo,"attempt",run.path("run_attempt").asInt(1),"url",run.path("html_url"),"name",run.path("name"),"result",run.path("conclusion"),"sha",run.path("head_sha"),"created_at",run.path("run_started_at"),"finished",run.path("updated_at"));
    if(save("pipeline_runs",data)&&run.path("conclusion").asString("").equals("failure"))ops.recordEvent("notifications",null,null,data);
   }
   for(var dep:pages("deployments",10)){
    if(dep.path("url").asString("").isBlank())throw new IllegalStateException("Missing deployment identity");
    var state=fetch("deployments/"+dep.path("id").asLong(0L)+"/statuses?per_page=1").path(0);
    if(!Set.of("success","failure","error").contains(state.path("state").asString("")))continue;
    String commit="";
    String sha=dep.path("sha").asString("");
    if(sha.matches("[a-f0-9]{40}")){
     try{commit=fetch("commits/"+sha).at("/commit/committer/date").asString("");}catch(Exception unavailable){if(Instant.now().isBefore(retryAfter))throw unavailable;ops.log.warn("Commit timestamp unavailable");}
    }
    save("deployments",Map.of("repository",repo,"committed_at",commit,"url",dep.path("url"),"environment",dep.path("environment"),"result",state.path("state"),"sha",dep.path("sha"),"created_at",state.path("created_at")));
   }
   status=(capped?"Partial sync (page limit) ":"Synced ")+Instant.now();
  }catch(Exception e){status=Instant.now().isBefore(retryAfter)?"GitHub access limited. Retry after "+retryAfter:"GitHub unavailable or access denied";}
 }
 boolean save(String table,Object data){
  if(!Set.of("pipeline_runs","deployments").contains(table))throw new IllegalArgumentException();
  return ops.db.update("insert into "+table+"(detail) values(?::jsonb) "+
    "on conflict ((detail->>'url')) do update set detail=excluded.detail where "+table+".detail is distinct from excluded.detail",
    ops.sources.json.valueToTree(data).toString())>0;
 }
 static Instant timestamp(JsonNode item,String key){
  try{return Instant.parse(item.path(key).asString(""));}catch(DateTimeException bad){return null;}
 }
 static Double average(double sum,long n){return n==0?null:sum/n;}
 static Map<String,Object> metrics(List<JsonNode> runs,List<JsonNode> deployments,Instant now){
  Instant start=now.minus(Duration.ofDays(30));
  var result=new LinkedHashMap<String,Object>();
  int total=0,ok=0,failed=0,timed=0;
  double duration=0;
  for(var r:runs){
   Instant at=timestamp(r,"created_at"),end=timestamp(r,"finished");
   if(at==null||at.isBefore(start)||at.isAfter(now))continue;
   total++;
   if("success".equals(r.path("result").asString("")))ok++;
   if("failure".equals(r.path("result").asString("")))failed++;
   if(end!=null&&!end.isBefore(at)&&!end.isAfter(now)){duration+=Duration.between(at,end).toMillis()/1000d;timed++;}
  }
  result.put("total_runs",total);
  result.put("successful_runs",ok);
  result.put("failed_runs",failed);
  result.put("build_success",average(ok,total));
  result.put("build_failure",average(failed,total));
  result.put("build_seconds",average(duration,timed));
  int success=0,failures=0,leads=0,restored=0;
  double lead=0,recovery=0;
  var successes=new TreeSet<Instant>();
  var failuresAt=new ArrayList<Instant>();
  for(var d:deployments){
   if(!"production".equalsIgnoreCase(d.path("environment").asString("")))continue;
   Instant at=timestamp(d,"created_at");
   if(at==null||at.isBefore(start)||at.isAfter(now))continue;
   switch(d.path("result").asString("")){
    case "failure","error" -> {failures++;failuresAt.add(at);}
    case "success" -> {
     success++;successes.add(at);
     var commit=timestamp(d,"committed_at");
     if(commit!=null&&!commit.isAfter(at)){lead+=Duration.between(commit,at).toMillis()/1000d;leads++;}
    }
   }
  }
  for(var at:failuresAt){
   var next=successes.higher(at);
   if(next!=null){recovery+=Duration.between(at,next).toMillis()/1000d;restored++;}
  }
  int n=success+failures;
  result.put("production_deployments",n);
  result.put("deployments_per_day",n==0?null:success/30d);
  result.put("deployment_success",average(success,n));
  result.put("change_failure",average(failures,n));
  result.put("lead_seconds",average(lead,leads));
  result.put("recovery_seconds",average(recovery,restored));
  result.put("recovered_failures",restored);
  return result;
 }
 List<JsonNode> history(String table){
  if(!Set.of("pipeline_runs","deployments").contains(table))throw new IllegalArgumentException();
  return ops.db.queryForList("select detail::text from "+table+" where detail->>'repository'=?",String.class,repo)
    .stream().map(ops::parse).toList();
 }
 @GetMapping("/ops/github") Object summary(){
  var rows=validRepo(repo)&&status.startsWith("Synced ")
   ?List.of(metrics(history("pipeline_runs"),history("deployments"),Instant.now())):List.of();
  return Map.of("repository",validRepo(repo)?repo:"","status",status,"last30Days",rows);
 }
}
