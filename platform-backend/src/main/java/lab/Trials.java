package lab;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;

@Component @ConditionalOnProperty(name="app",havingValue="platform")
final class Trials {
 final JdbcTemplate db;
 final Sources sources;
 Trials(JdbcTemplate db,Sources sources){this.db=db;this.sources=sources;}
 static boolean enabled(){return Boolean.parseBoolean(System.getenv("CLUSTER_FAULTS"));}
 synchronized void inject(long id,String service)throws Exception{
  if(!enabled()||!Decision.TARGETS.contains(service))throw new SecurityException();
  String path="deployments/"+service;
  var deployment=Cluster.request(path,null);
  String revision=deployment.at("/metadata/annotations/deployment.kubernetes.io~1revision").asString("");
  if(!Revision.ready(deployment)||revision.isBlank())throw new IllegalStateException("No ready revision");
  if(!"UP".equals(sources.get("http://"+service+":8080/actuator/health",Map.of()).path("status").asString("")))
   throw new IllegalStateException("Unhealthy baseline");
  var metrics=sources.sample(service);
  if(metrics.getOrDefault("up",0d)!=1||metrics.getOrDefault("requests",0d)<=0||metrics.getOrDefault("errors",1d)>.01)
   throw new IllegalStateException("Need clean baseline traffic");
  String fingerprint=Revision.fingerprint(deployment);
  String patch=Revision.patch(deployment,service,fingerprint,id,false);
  if(db.update("update experiment_results set fingerprint=?,revision=? where id=? and status='RUNNING' and expires>now()",fingerprint,revision,id)!=1)throw new IllegalStateException();
  Cluster.request(path,patch);
  db.update("update experiment_results set attempted=true where id=?",id);
 }
 synchronized void restore(String service,Long incident)throws Exception{
  if(!enabled()||!Decision.TARGETS.contains(service))throw new SecurityException();
  var r=db.queryForMap("select * from experiment_results where service=? and fingerprint is not null and reverted is null",service);
  if(incident!=null&&(!incident.equals(r.get("incident"))||!"RUNNING".equals(r.get("status"))))throw new SecurityException();
  long id=(long)r.get("id");
  String path="deployments/"+service;
  var d=Cluster.request(path,null);
  String fp=r.get("fingerprint").toString();
  if(!d.at("/spec/template/metadata/annotations").has(Revision.KEY)){
   if(incident!=null||!fp.equals(Revision.fingerprint(d)))throw new SecurityException();
  }else Cluster.request(path,Revision.patch(d,service,fp,id,true));
  db.update("update experiment_results set reverted=now(),status='RESTORED',recovery_source=? where id=?",incident==null?"CLEANUP":"PLATFORM_ROLLBACK",id);
  db.update("insert into audit_logs(service,incident,detail) values(?,?,jsonb_build_object('restoreTrial',?::bigint))",service,incident,id);
 }
 @Scheduled(fixedDelay=5000) synchronized void cleanup(){
  if(!enabled())return;
  for(var s:db.queryForList("select service from experiment_results where fingerprint is not null and reverted is null and (expires<=now() or status<>'RUNNING')",String.class)){
   try{restore(s,null);}catch(Exception e){org.slf4j.LoggerFactory.getLogger(Trials.class).error("Cleanup requires review for {}",s,e);}
  }
 }
}
