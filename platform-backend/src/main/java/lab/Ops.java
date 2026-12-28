package lab;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import tools.jackson.databind.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.slf4j.*;

@RestController @RequestMapping("/ops") @ConditionalOnProperty(name="app",havingValue="platform")
class Ops {
 final JdbcTemplate db;
 final Sources sources;
 @org.springframework.beans.factory.annotation.Autowired Trials trials;
 @org.springframework.beans.factory.annotation.Autowired IncidentRepository incidents;
 final Map<String,Object> latest=new java.util.concurrent.ConcurrentHashMap<>();
 final Map<String,Integer> restartTotals=new java.util.concurrent.ConcurrentHashMap<>();
 final long started=System.nanoTime();
 final Map<String,Integer> downPolls=new java.util.concurrent.ConcurrentHashMap<>();
 final Map<String,Integer> anomalyPolls=new java.util.concurrent.ConcurrentHashMap<>();
 @org.springframework.beans.factory.annotation.Value("${PREDICTION_INTERVAL_SECONDS:300}") long predictionInterval;
 final Map<String,Instant> saved=new java.util.concurrent.ConcurrentHashMap<>();
 final Map<String,String> lastSignal=new java.util.concurrent.ConcurrentHashMap<>();
 final Logger log=LoggerFactory.getLogger(Ops.class);
 Ops(JdbcTemplate db,Sources sources){this.db=db;this.sources=sources;}
 static final Set<String> tables=Set.of("alerts","anomaly_detections","failure_predictions","root_cause_analyses","recovery_actions","verification_results","audit_logs","notifications","pipeline_runs","deployments","incidents","experiment_results","recovery_policies");
 @GetMapping("/history/{table}") Object history(@PathVariable String table,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="") String service,@RequestParam(defaultValue="30") int days){
  if(days<1||days>365||!tables.contains(table)||page<0||page>10000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  String window=table.equals("failure_predictions")?" and created>=now()-interval '1 day' * "+days:"";
  return db.queryForList("select row_to_json(r)::text from (select * from "+table+" where (?='' or service=?)"+window+" order by 1 desc limit 100 offset ?) r",String.class,service,service,page*100).stream().map(this::parse).peek(row->{
    if(table.equals("incidents")&&"RECOVERY_PENDING".equals(row.path("state").asString("")))
     ((tools.jackson.databind.node.ObjectNode)row).put("approval_blocked",gate(row.path("id").asLong(0L),true).reason());
   }).toList();
 }
 JsonNode parse(String s){try{return sources.json.readTree(s);}catch(Exception ex){throw new IllegalArgumentException(ex);}}
 void recordEvent(String table,Long id,String service,Object data){
  db.update("insert into "+table+"(incident,service,detail) values(?,?,?::jsonb)",id,service,sources.json.valueToTree(data).toString());
 }
 void event(Long id,String service,String state){
  recordEvent("audit_logs",id,service,Map.of("state",state));
  if(Boolean.TRUE.equals(db.queryForObject("select notifications from recovery_policies where service=?",Boolean.class,service)))
   recordEvent("notifications",id,service,Map.of("message",state));
 }
 @GetMapping("/overview") Object overview(){
  var result=db.queryForMap("""
   select (select count(*) from incidents where resolved is null) as active,
          (select count(*) from incidents where resolved is not null) as resolved,
          (select count(*) from anomaly_detections) as anomalies,
          (select avg((detail->>'healthy')::boolean::int) from verification_results
            where detail->>'attributed'='true' and detail->>'source'='PLATFORM_ROLLBACK') as recovery
   """);
  result.put("safeguards",Map.of("emergencyStop",emergencyStop(),"enabled",enabled(),"cluster",clusterContext()));
  result.put("samples",latest);
  result.put("services",db.queryForList("select * from services order by name"));
  return result;
 }
 @GetMapping("/model") Object info(){return sources.get("http://ml:8000/model-metrics",Map.of());}
 @GetMapping("/users") Object users(){return db.queryForList("select id,name,role from users order by id limit 100");}
 @GetMapping("/infra") Object infra(){
  boolean cluster=System.getenv("KUBERNETES_SERVICE_HOST")!=null||System.getenv("POD_NAMESPACE")!=null;
  return Infrastructure.snapshot(cluster,r->Cluster.request(r,null),latest);
 }
 @GetMapping("/explore") Object exploreWindow(@RequestParam String service,@RequestParam String metric,
    @RequestParam(defaultValue="60") int minutes,@RequestParam(required=false) Long startMs,@RequestParam(required=false) Long endMs){
  if(startMs==null&&endMs==null)return explore(service,metric,minutes);
  if(startMs==null||endMs==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  try{
   var params=Sources.window(service,metric,minutes,startMs,endMs,System.currentTimeMillis());
   return "logs".equals(metric)?sources.fetchLogs(params):sources.fetchTraces(params);
  }catch(IllegalArgumentException bad){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
 }
 Object explore(@RequestParam String service,@RequestParam String metric,@RequestParam(defaultValue="60") int minutes){
  if(minutes<1||minutes>1440)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  try{
   Sources.validateService(service);
   if(!Set.of("logs","traces").contains(metric))sources.query(metric,service);
  }catch(IllegalArgumentException invalid){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unknown service or metric");}
  long end=Instant.now().getEpochSecond();
  return switch(metric){
   case "logs" -> sources.logs(service,minutes);
   case "traces" -> sources.traces(service,minutes);
   default -> sources.get("http://prometheus:9090/api/v1/query_range",Map.of("query",sources.query(metric,service),"start",""+(end-minutes*60),"end",""+end,"step",""+Math.max(5,minutes/5))).at("/data/result/0/values");
  };
 }
 @PostMapping("/role") void role(@RequestParam long id,@RequestParam String role,@AuthenticationPrincipal Jwt actor){
  if(!Set.of("Administrator","DevOps Engineer","Viewer").contains(role))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  if(db.update("update users set role=? where id=? and name<>'admin'",role,id)!=1)throw new ResponseStatusException(HttpStatus.CONFLICT);
  recordEvent("audit_logs",null,null,Map.of("actor",actor.getSubject(),"user",id,"role",role));
 }
 record Policy(String service,String mode,String action,boolean stopped,boolean notifications,double threshold){}
 @PostMapping("/policy") synchronized void policy(@RequestBody Policy p,@AuthenticationPrincipal Jwt actor){
  if(p.action==null||p.mode==null||!Set.of("AUTO","MANUAL","DRY_RUN").contains(p.mode)||!Double.isFinite(p.threshold)||p.threshold<0.01||p.threshold>1||!Decision.ACTIONS.contains(p.action))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  int changed=db.update("update recovery_policies set mode=?,action=?,stopped=?,notifications=?,threshold=? where service=?",p.mode,p.action,p.stopped,p.notifications,p.threshold,p.service);
  if(changed!=1)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  recordEvent("audit_logs",null,p.service,Map.of("actor",actor.getSubject(),"policy",p));
 }
 @PostMapping("/stop") synchronized void stop(@AuthenticationPrincipal Jwt actor){
  db.update("update recovery_policies set stopped=true");
  db.update("update experiment_results set status='STOPPED',expires=now() where status='RUNNING'");
  recordEvent("audit_logs",null,null,Map.of("stop",actor.getSubject()));
 }
 @PostMapping("/simulate") synchronized Object simulate(@RequestParam String service,@RequestParam String kind,@RequestParam int duration,@AuthenticationPrincipal Jwt actor){
  if(!Boolean.parseBoolean(System.getenv("SIMULATIONS"))||!Decision.TARGETS.contains(service)||duration<5||duration>120||!Set.of("CPU","MEMORY","CRASH","LATENCY","ERROR","DATABASE","DOWNSTREAM","DEPLOYMENT").contains(kind))
   throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  if(db.queryForObject("select exists(select 1 from experiment_results where status='RUNNING' and expires>now())",Boolean.class))
   throw new ResponseStatusException(HttpStatus.CONFLICT,"A demonstration trial is already running");
  recordEvent("audit_logs",null,service,Map.of("actor",actor.getSubject(),"simulation",kind,"seconds",duration));
  if(Set.of("DEPLOYMENT","CRASH").contains(kind)&&(!Trials.enabled()||duration<60))throw new ResponseStatusException(HttpStatus.CONFLICT,"Enable cluster fault mode and use 60-120 seconds");
  if(kind.equals("DOWNSTREAM")&&!service.equals("order-service"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use order-service");
  var trial=db.queryForMap("insert into experiment_results(service,kind,expires,status) values(?,?,now()+? * interval '1 second','RUNNING') returning *",service,kind,duration);
  if(kind.equals("DEPLOYMENT")){
   Long id=(Long)trial.get("id");
   try{trials.inject(id,service);}catch(Exception e){
    db.update("update experiment_results set status='REJECTED' where id=?",id);
    log.warn("Revision injection failed",e);
    throw new ResponseStatusException(HttpStatus.CONFLICT,"Clean baseline and isolated cluster required");
   }
  }
  return trial;
 }
 @PostMapping("/reset") void reset(@RequestParam String service,@AuthenticationPrincipal Jwt actor){
  db.update("update experiment_results set status='STOPPED',expires=now() where service=? and status='RUNNING'",service);
  recordEvent("audit_logs",null,service,Map.of("reset",actor.getSubject()));
 }
 @Scheduled(fixedDelay=15000) void poll(){
  db.update("update experiment_results set status='EXPIRED' where status='RUNNING' and expires<=now()");
  for(var p:db.queryForList("select * from recovery_policies")){
   String service=p.get("service").toString();
   try{inspect(service,p);}catch(Exception e){clearSample(service);log.warn("Sampling failed for {}",service,e);}
  }
 }
 static boolean recentEvent(JsonNode item,String service,Instant now){
  if(!item.at("/involvedObject/name").asString("").startsWith(service+"-"))return false;
  for(String path:List.of("/series/lastObservedTime","/lastTimestamp","/eventTime","/metadata/creationTimestamp")){
   try{
    Instant at=Instant.parse(item.at(path).asString(""));
    return !at.isAfter(now)&&!at.isBefore(now.minusSeconds(300));
   }catch(java.time.format.DateTimeParseException ignored){}
  }
  return false;
 }
 void clearSample(String service){latest.remove(service);downPolls.remove(service);anomalyPolls.remove(service);}
 synchronized void inspect(String service,Map<String,Object> p){
  var m=sources.sample(service);
  if(!Decision.validCore(m)){clearSample(service);return;}
  int consecutive=downPolls.compute(service,(k,n)->m.get("up")==0?(n==null?1:n+1):0);
  if(System.getenv("KUBERNETES_SERVICE_HOST")!=null){
   try{
    int total=0;
    for(var pod:Cluster.request("pods",null).path("items")){
     if(!service.equals(pod.at("/metadata/labels/app").asString("")))continue;
     for(var c:pod.at("/status/containerStatuses"))total+=c.path("restartCount").asInt(0);
    }
    Integer prior=restartTotals.put(service,total);
    m.put("restarts",prior==null?0d:(double)Math.max(0,total-prior));
   }catch(Exception ex){log.warn("No restart observations for {}",service);}
  }
  latest.put(service,m);
  var input=Map.of("service",service,"features",m);
  JsonNode risk=null;
  try{risk=sources.ml("predict",input);}catch(Exception e){log.warn("ML unavailable");}
  boolean anomaly=risk!=null&&risk.path("anomaly").asBoolean(false);
  boolean trained=risk!=null&&risk.path("trained").asBoolean(false);
  int anomalyStreak=anomaly?anomalyPolls.merge(service,1,Integer::sum):anomalyPolls.compute(service,(k,v)->0);
  boolean unavailable=Objects.equals(m.get("up"),0d);
  boolean thresholdBreach=m.containsKey("errors")&&m.get("errors")>((Number)p.get("threshold")).doubleValue()
    ||m.containsKey("latency")&&m.get("latency")>1
    ||m.containsKey("cpu")&&m.get("cpu")>.9
    ||m.containsKey("memory")&&m.get("memory")>.92
    ||m.containsKey("restarts")&&m.get("restarts")>0;
  int corroboration=Decision.corroboration(m,anomaly,false);
  boolean anomalyCandidate=Decision.anomalyCandidate(trained,anomaly,anomalyStreak,corroboration);
  boolean bad=Decision.shouldOpen(unavailable,thresholdBreach,anomalyCandidate,consecutive);
  var open=db.queryForList("select id,state,extract(epoch from now()-created) age from incidents where service=? and resolved is null",service);
  if(risk!=null){
   String signal=risk.path("risk_level").asString("")+":"+risk.path("anomaly").asBoolean(false)+":"+risk.path("model_version").asString("");
   boolean changed=!signal.equals(lastSignal.put(service,signal));
   if(changed||saved.getOrDefault(service,Instant.EPOCH).isBefore(Instant.now().minusSeconds(Math.clamp(predictionInterval,60,86400)))){
    recordEvent("failure_predictions",null,service,risk);
    saved.put(service,Instant.now());
   }
   if(changed&&Decision.confirmed(m.get("up"),consecutive,(System.nanoTime()-started)/1000000000L)&&open.isEmpty()&&corroboration>=2&&Set.of("High","Critical").contains(risk.path("risk_level").asString("")))event(null,service,"Suspected elevated risk: "+risk.path("failure_type").asString(""));
  }
  boolean anomalyOnly=anomalyCandidate&&!thresholdBreach&&!unavailable;
  if(open.isEmpty()&&(!bad||unavailable&&!Decision.confirmed(m.get("up"),consecutive,(System.nanoTime()-started)/1000000000L)))return;
  if(open.isEmpty()){
   Long id=db.queryForObject("insert into incidents(service,severity,state) values(?,?,'DETECTED') returning id",Long.class,service,unavailable?"Critical":anomalyOnly?"Medium":"High");
   event(id,service,"DETECTED");
   db.update("update experiment_results set detected=now(), incident=?, observed=? where service=? and status='RUNNING' and expires>now()",id,m.toString(),service);
   var snapshot=new TreeMap<>(m);
   snapshot.put("errorThreshold",((Number)p.get("threshold")).doubleValue());
   recordEvent("alerts",id,service,snapshot);
   if(anomaly&&risk!=null)recordEvent("anomaly_detections",id,service,risk);
   transition(id,service,"ANALYSING");
   String logs="",traces="",events="";
   var evidence=new TreeMap<String,Object>();
   evidence.put("missingMetrics",List.of("cpu","memory","requests","latency","errors","restarts","up").stream().filter(key->!m.containsKey(key)).toList());
   evidence.put("windowMinutes",5);
   evidence.put("observedAt",Instant.now().toString());
   var dependencies=db.queryForObject("select dependencies from services where name=?",String.class,service);
   var failed=new TreeSet<String>();
   try{for(var stream:sources.logs(service,5))for(var row:stream.path("values")){
    var entry=sources.json.readTree(row.path(1).asString("{}"));
    String msg=entry.path("message").asString("");
    if(Set.of("ERROR","WARN").contains(entry.path("level").asString(""))||msg.matches(".* 5[0-9][0-9]$")){
     logs+=msg+" ";
     evidence.put("logTimestamp",row.path(0).asString(""));
     evidence.put("logCorrelation",entry.path("correlation").asString(""));
    }
   }}catch(Exception ignored){evidence.put("logsUnavailable",true);log.warn("Logs unavailable");}
   try{for(var trace:sources.traces(service,5)){
    for(var span:trace.path("spans")){
     String peer=trace.path("processes").path(span.path("processID").asString("")).path("serviceName").asString("");
     if(!Arrays.asList(dependencies.split(",")).contains(peer))continue;
     for(var tag:span.path("tags")){
      String key=tag.path("key").asString(""),v=tag.path("value").asString("");
      if((key.equals("error")&&v.equals("true"))||(key.equals("otel.status_code")&&v.equals("ERROR"))||
         (key.endsWith("status_code")&&v.matches("5[0-9][0-9]"))){
       failed.add(peer);traces="error";evidence.put("failedTrace",trace.path("traceID").asString(""));
      }
     }
    }
   }}catch(Exception ignored){evidence.put("tracesUnavailable",true);log.warn("Traces unavailable");}
   try{for(var item:Cluster.request("events",null).path("items"))if(recentEvent(item,service,Instant.now()))events+=item.path("reason").asString("");}catch(Exception ignored){evidence.put("clusterEventsUnavailable",true);log.info("No cluster evidence");}
   boolean recent=db.queryForObject("select count(*) from deployments where (detail->>'created_at')::timestamptz between now()-interval '15 minutes' and now()",Integer.class)>0;
   evidence.put("failedDependencies",failed);
   evidence.put("traceQueryLimit",500);
   evidence.put("logQueryLimit",100);
   evidence.put("warningOrErrorObserved",!logs.isBlank());
   evidence.put("clusterEventWindowMinutes",5);
   evidence.put("recentDeploymentScope","repository, last 15 minutes");
   evidence.put("databaseLog",logs.contains("database")||logs.contains("PSQLException"));
   var ranked=Decision.rank(m,logs,traces,events,recent);
   int rcaPoints=ranked.stream().mapToInt(x->((Number)x.get("score")).intValue()).max().orElse(0);
   boolean supported=rcaPoints>=70||(rcaPoints>0&&corroboration>=2);
   if(!supported)evidence.put("waitReason",rcaPoints==0?"No cause rule matched the recorded evidence":"Weak symptoms without independent corroboration");
   evidence.put("corroborationSignals",corroboration);evidence.put("incidentClass",unavailable?"CONFIRMED_UNAVAILABLE":supported?"CONFIRMED_SYMPTOM":"SUSPECTED");
   recordEvent("root_cause_analyses",id,service,Map.of("metrics",m,"ranked",ranked,"evidence",evidence,"supported",supported,"events",events,"recentDeployment",recent,"dependencies",db.queryForObject("select dependencies from services where name=?",String.class,service)));
   transition(id,service,"ROOT_CAUSE_IDENTIFIED");
   transition(id,service,"RECOVERY_PENDING");
    if(supported)recover(id,false);else if(Boolean.TRUE.equals(p.get("stopped"))||"DRY_RUN".equals(p.get("mode")))transition(id,service,"DRY_RUN_NO_ACTION: insufficient RCA evidence");
  }else{
   var row=open.getFirst(); Long id=(Long)row.get("id");
   if(!bad){
    var opening=db.queryForList("select detail::text from alerts where incident=? order by id limit 1",String.class,id);
    boolean availabilityOnly=!opening.isEmpty()&&Decision.availabilityOnly(parse(opening.getFirst()),((Number)p.get("threshold")).doubleValue());
    if(!Decision.restorationEvidence(availabilityOnly,row.get("state").toString(),m)){

     if("VERIFYING".equals(row.get("state"))&&((Number)row.get("age")).longValue()>600)transition(id,service,"ESCALATED");
     return;
    }
    if("VERIFYING".equals(row.get("state"))){
     try{
      var deploy=Cluster.request("deployments/"+service,null);
      int desired=deploy.at("/spec/replicas").asInt(0);
      if(desired<1||deploy.at("/status/updatedReplicas").asInt(0)!=desired||
         deploy.at("/status/availableReplicas").asInt(0)!=desired||
         deploy.at("/status/observedGeneration").asLong(0L)!=deploy.at("/metadata/generation").asLong(0L)||
         !"UP".equals(sources.get("http://"+service+":8080/actuator/health",Map.of()).path("status").asString(""))){
       if(((Number)row.get("age")).longValue()>600)transition(id,service,"ESCALATED");
       return;
      }
    }catch(Exception verificationError){log.warn("Verification unavailable for {}",service);if(((Number)row.get("age")).longValue()>600)transition(id,service,"ESCALATED");return;}
    }
    boolean attributed="VERIFYING".equals(row.get("state"))&&db.queryForObject("select count(*) from experiment_results where incident=? and recovery_source='PLATFORM_ROLLBACK' and reverted is not null",Integer.class,id)>0;
    recordEvent("verification_results",id,service,Map.of("healthy",true,"sample",m,"previous",row.get("state"),"attributed",attributed,"source",attributed?"PLATFORM_ROLLBACK":"NATIVE_OR_UNATTRIBUTED"));
    db.update("update incidents set state='RESOLVED',resolved=now() where id=?",id);
    db.update("update experiment_results set recovered=now(),recovery_source=coalesce(recovery_source,case when kind='CRASH' then 'NATIVE_OR_UNATTRIBUTED' else 'UNATTRIBUTED' end) where service=? and recovered is null and incident=?",service,id);
    event(id,service,"RESOLVED");
   }else if("VERIFYING".equals(row.get("state"))&&db.queryForObject("select count(*) from recovery_actions where incident=? and created>now()-interval '120 seconds'",Integer.class,id)==0){
    boolean patched=db.queryForObject("select count(*) from experiment_results where incident=? and recovery_source='PLATFORM_ROLLBACK'",Integer.class,id)>0;
    recordEvent("verification_results",id,service,Map.of("healthy",false,"sample",m,"attributed",patched,"source",patched?"PLATFORM_ROLLBACK":"UNATTRIBUTED"));
    transition(id,service,"RECOVERY_FAILED");
    if(db.queryForObject("select count(*) from recovery_actions where incident=?",Integer.class,id)>=2)transition(id,service,"ESCALATED");
    else transition(id,service,"RECOVERY_PENDING");
   }else if("RECOVERY_PENDING".equals(row.get("state"))&&"AUTO".equals(p.get("mode")))recover(id,false);
  }
 }
 void transition(Long id,String service,String state){
  db.update("update incidents set state=? where id=?",state,id);event(id,service,state);
 }
 static boolean emergencyStop(){return !"false".equalsIgnoreCase(System.getenv("EMERGENCY_STOP"));}
 static boolean enabled(){return "true".equalsIgnoreCase(System.getenv("RECOVERY_ENABLED"));}
 static boolean clusterContext(){return !Objects.toString(System.getenv("KUBERNETES_SERVICE_HOST"),"").isBlank();}
 record Gate(String reason,Map<String,Object> policy){}
 Gate gate(long id,boolean manual){
  var rows=db.queryForList("""
    select p.*,floor(extract(epoch from now()-i.created)) age,
      (select detail::text from root_cause_analyses where incident=i.id order by created desc limit 1) analysis,
      (select count(*) from recovery_actions where incident=i.id) attempts,
      (select coalesce(floor(extract(epoch from now()-max(created))),999) from recovery_actions a where a.service=i.service) elapsed
    from recovery_policies p join incidents i using(service)
    where i.id=? and i.state='RECOVERY_PENDING' and i.resolved is null
    """,id);
  if(rows.isEmpty())return new Gate("Incident is no longer pending",Map.of());
  var p=rows.getFirst();
  String service=(String)p.get("service"),action=(String)p.get("action");
  String reason=Approval.blocked(emergencyStop(),enabled(),clusterContext(),
    manual,service,action,(String)p.get("mode"),!Boolean.FALSE.equals(p.get("stopped")),
    ((Number)p.get("age")).longValue(),((Number)p.get("attempts")).intValue(),((Number)p.get("elapsed")).longValue(),
    p.get("analysis")==null?null:parse(p.get("analysis").toString()));
  if(reason.isEmpty()&&action.equals("ROLLBACK")&&db.queryForObject("select count(*) from experiment_results where service=? and incident=? and status='RUNNING' and attempted and expires>now() and fingerprint is not null and reverted is null",Integer.class,service,id)!=1)
    reason="No eligible isolated rollback";
  if(reason.isEmpty()&&!Approval.deploymentReady(service,r->Cluster.request(r,null)))reason="Kubernetes target unavailable";
  return new Gate(reason,p);
 }
 @PostMapping("/approve") synchronized void approve(@RequestParam long id,@AuthenticationPrincipal Jwt actor){
  // Check the current role as well as the signed role enforced by Spring Security.
  if(!Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from users where id=? and role in ('Administrator','DevOps Engineer'))",Boolean.class,Long.valueOf(actor.getSubject())))){
   recordEvent("audit_logs",null,null,Map.of("requestedIncident",id,"reason","Operator role required"));
   throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  }
  var decision=gate(id,true);
  boolean accepted=execute(id,decision);
  String reason=accepted?"Accepted":decision.reason().isEmpty()?"Claim or execution failed":decision.reason();
  recordEvent("audit_logs",null,null,Map.of("requestedIncident",id,"actor",actor.getSubject(),"reason",reason));
  if(!accepted)throw new ResponseStatusException(HttpStatus.CONFLICT,reason);
 }
 synchronized boolean recover(Long id,boolean approved){return execute(id,gate(id,approved));}
 private boolean execute(Long id,Gate gate){
  if(!gate.reason().isEmpty())return false;
  var p=new HashMap<>(gate.policy());
  p.keySet().removeAll(Set.of("analysis","age","elapsed","attempts"));
  String service=(String)p.get("service"),action=(String)p.get("action");
  if(db.update("""
    update incidents i set state='RECOVERY_IN_PROGRESS' from recovery_policies p
    where i.id=? and i.state='RECOVERY_PENDING' and i.resolved is null and i.created>=now()-interval '10 minutes'
    and p.service=i.service and not p.stopped and p.mode=? and p.action=?
    """,id,p.get("mode"),action)!=1)return false;
  event(id,service,"RECOVERY_IN_PROGRESS");
  recordEvent("recovery_actions",id,service,p);
  try{if(action.equals("ROLLBACK"))trials.restore(service,id);else Cluster.apply(service,action);transition(id,service,"VERIFYING");return true;}
  catch(Exception e){log.error("Recovery rejected",e);transition(id,service,"RECOVERY_FAILED");transition(id,service,"ESCALATED");return false;}
 }
}
