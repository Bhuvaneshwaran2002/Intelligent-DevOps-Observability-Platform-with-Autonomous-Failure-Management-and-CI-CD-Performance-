package lab;
import java.util.*;

public class Decision {
 static boolean confirmed(double up,int down,long elapsedSeconds){
  return up>0 || (elapsedSeconds>=90 && down>=2);
 }
 static int corroboration(Map<String,Double> m,boolean anomaly,boolean rca){if(m==null)return 0;int n=0;if(Objects.equals(m.get("up"),0d))n++;if(m.getOrDefault("errors",0d)>=.15)n++;if(m.getOrDefault("latency",0d)>=1)n++;if(m.getOrDefault("cpu",0d)>=.9)n++;if(m.getOrDefault("memory",0d)>=.92)n++;if(m.getOrDefault("restarts",0d)>0)n++;if(anomaly)n++;if(rca)n++;return n;}
 static boolean validCore(Map<String,Double> sample){return sample!=null&&sample.containsKey("up")&&sample.get("up")!=null&&(sample.get("up")==0d||sample.get("up")==1d);}
 static boolean anomalyCandidate(boolean trained,boolean anomaly,int consecutive,int corroboration){return trained&&anomaly&&consecutive>=3&&corroboration>=2;}
 static boolean shouldOpen(boolean unavailable,boolean thresholdBreach,boolean anomalyCandidate,int unavailablePolls){return unavailable?unavailablePolls>=2:thresholdBreach||anomalyCandidate;}
 static boolean canVerify(boolean availabilityOnly,String state,Map<String,Double> sample){
  if(!validCore(sample)||!Objects.equals(sample.get("up"),1d))return false;
  if(availabilityOnly&&!"VERIFYING".equals(state))return sample.getOrDefault("uptime",0d)>0;
  // Natural resolution needs real traffic too. Ops checks thresholds first
  // and only attributes rollbacks in VERIFYING with independent evidence.
  Double rate=sample.get("requests"), latency=sample.get("latency");
  return rate!=null&&Double.isFinite(rate)&&rate>0&&latency!=null&&Double.isFinite(latency)
    &&latency>=0&&latency<=1&&Objects.equals(sample.get("errors"),0d);
 }
 static boolean availabilityOnly(tools.jackson.databind.JsonNode alert,double threshold){
  return alert!=null && alert.path("up").asDouble(-1)==0
   && alert.path("errors").asDouble(0)<=alert.path("errorThreshold").asDouble(threshold) && alert.path("latency").asDouble(0)<=1
   && alert.path("cpu").asDouble(0)<=.9 && alert.path("memory").asDouble(0)<=.92
   && alert.path("restarts").asDouble(0)==0;
 }
 static boolean restorationEvidence(boolean availabilityOnly,String state,Map<String,Double> sample){
  if(!canVerify(availabilityOnly,state,sample))return false;
  if(availabilityOnly&&!"VERIFYING".equals(state))return Double.isFinite(sample.get("uptime"));
  Double success=sample.get("successful");
  return success!=null&&Double.isFinite(success)&&success>0;
 }
 static final Set<String> TARGETS=Set.of("product-service","order-service","payment-service");
 static final Set<String> ACTIONS=Set.of("RESTART","SCALE","WAIT","ROLLBACK");
 static boolean allowed(String service,String action,String mode,boolean stopped,boolean enabled,boolean approved,int attempts,long elapsed){
  return TARGETS.contains(service)&&ACTIONS.contains(action)&&!"WAIT".equals(action)&&!stopped&&enabled
   &&(("AUTO".equals(mode)&&!approved)||("MANUAL".equals(mode)&&approved))&&attempts<2&&elapsed>=120;
 }
 static boolean platformRecoveryAllowed(boolean emergencyStop,boolean featureEnabled){return !emergencyStop&&featureEnabled;}
 static List<Map<String,Object>> rank(Map<String,Double> m,String logs,String traces,String events,boolean recent){
  var scores=new LinkedHashMap<String,Integer>();
  if(m.getOrDefault("cpu",0d)>.85)scores.put("CPU overload",75);
  if(m.getOrDefault("memory",0d)>.85||events.contains("OOMKilled"))scores.put("Memory pressure",80);
  if(m.getOrDefault("restarts",0d)>0)scores.put("Container restarted",90);
  if(m.getOrDefault("up",1d)==0||events.contains("BackOff"))scores.put("Unavailable instance",70);
  if(m.getOrDefault("latency",0d)>.8)scores.put("Slow API",60);
  if(logs.contains("database")||logs.contains("PSQLException"))scores.put("Database connectivity",85);
  if(traces.contains("error")||logs.contains("downstream"))scores.put("Possible downstream failure",traces.contains("error")?85:55);
  if(events.contains("FailedScheduling"))scores.put("Resource configuration",85);
  if(recent)scores.put("Recent deployment",40);
  if(m.getOrDefault("errors",0d)>.1)scores.put("HTTP failures",50);
  if(scores.isEmpty())scores.put("Insufficient evidence",0);
  return scores.entrySet().stream().sorted(Map.Entry.<String,Integer>comparingByValue().reversed())
   .map(e->Map.<String,Object>of("cause",e.getKey(),"score",e.getValue(),"recommendation",e.getKey().startsWith("CPU")?"SCALE":e.getKey().startsWith("Unavailable")?"RESTART":"WAIT")).toList();
 }
}
