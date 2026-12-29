package lab;
import tools.jackson.databind.JsonNode;
import java.util.*;

final class Approval {
 static String blocked(boolean emergency,boolean enabled,boolean cluster,boolean manual,
                       String service,String action,String mode,boolean stopped,long age,
                       int attempts,long elapsed,JsonNode analysis){
  if(emergency)return "Emergency stop active";
  if(!enabled)return "Recovery feature disabled";
  if(!cluster)return "Requires Kubernetes in observer-demo";
  if(stopped)return "Service policy stopped";
  if(!(manual?"MANUAL":"AUTO").equals(mode))return "Policy mode does not permit this action";
  if(age<0||age>600)return "Stale incident requires fresh assessment";
  if(attempts>=2||elapsed<120)return "Attempt limit or cooldown";
  if(service==null||action==null||!Decision.allowed(service,action,mode,stopped,enabled,manual,attempts,elapsed))return "Action or target not allowed";
  if(analysis==null||!analysis.path("supported").isBoolean()||!analysis.path("supported").asBoolean(false)
      ||!action.equals(analysis.at("/ranked/0/recommendation").asString("")))return "No matching supported RCA recommendation";
  return "";
 }
 static boolean deploymentReady(String service,Infrastructure.Reader reader){
  try{
   var d=reader.list("deployments/"+service);
   return service.equals(d.at("/metadata/name").asString(""))&&"observer-demo".equals(d.at("/metadata/namespace").asString(""))
     &&d.at("/spec/replicas").asInt(0)>0&&!d.at("/metadata/resourceVersion").asString("").isBlank();
  }catch(Exception unavailable){return false;}
 }
}
