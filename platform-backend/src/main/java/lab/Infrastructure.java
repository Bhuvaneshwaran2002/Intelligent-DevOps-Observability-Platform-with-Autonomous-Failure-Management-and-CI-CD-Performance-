package lab;

import tools.jackson.databind.JsonNode;
import java.util.*;
import java.util.function.Function;

/** Namespaced inventory. Only return explicitly selected fields from Kubernetes. */
final class Infrastructure {
 interface Reader { JsonNode list(String resource) throws Exception; }
 static Map<String,Object> snapshot(boolean cluster, Reader reader, Map<String,Object> samples) {
  Map<String,Object> result=new LinkedHashMap<>();
  result.put("mode",cluster?"Kubernetes":"Docker Compose");
  result.put("samples",new TreeMap<>(samples));
  if(!cluster){
   result.put("status",samples.isEmpty()?"Waiting for telemetry":"Service telemetry available");
   result.put("message","Kubernetes inventory is not applicable in Compose. Resource values come from Prometheus.");
   return result;
  }
  result.put("namespace","observer-demo");
  List<String> unavailable=new ArrayList<>();
  List<Map<String,Object>> pods=new ArrayList<>(),deployments=new ArrayList<>();
  Map<String,Set<String>> nodes=new TreeMap<>();
  try{
   for(var pod:reader.list("pods").path("items")){
    String name=text(pod,"/metadata/name"), node=text(pod,"/spec/nodeName");
    if(!node.isBlank())nodes.computeIfAbsent(node,k->new TreeSet<>()).add(name);
    for(var c:pod.at("/spec/containers")){
     Map<String,Object> row=new LinkedHashMap<>();
     row.put("pod",name);row.put("node",node);row.put("container",c.path("name").asString(""));
     row.put("phase",text(pod,"/status/phase"));
     for(var st:pod.at("/status/containerStatuses"))if(st.path("name").equals(c.path("name"))){
      row.put("ready",st.path("ready").asBoolean(false));row.put("restarts",st.path("restartCount").asInt(0));
     }
     for(String key:List.of("requests","limits"))for(String unit:List.of("cpu","memory"))
      row.put(unit+"_"+key,text(c,"/resources/"+key+"/"+unit));
     pods.add(row);
    }
   }
   result.put("pods",pods);
   result.put("nodes",nodes.entrySet().stream().map(e->Map.of("node",e.getKey(),"scheduled_pods",e.getValue().size())).toList());
  }catch(Exception e){unavailable.add("pods");}
  try{
   for(var d:reader.list("deployments").path("items")){
    deployments.add(Map.of("deployment",text(d,"/metadata/name"),"desired",d.at("/spec/replicas").asInt(0),
     "available",d.at("/status/availableReplicas").asInt(0),"ready",d.at("/status/readyReplicas").asInt(0)));
   }
   result.put("deployments",deployments);
  }catch(Exception e){unavailable.add("deployments");}
  result.put("status",switch(unavailable.size()){case 0->"Connected";case 1->"Partial";default->"Unavailable";});
  result.put("message",unavailable.isEmpty()?"Only nodes hosting observer-demo pods are shown.":"Unable to read "+String.join(", ",unavailable)+". Check the service account, namespace, RBAC and API connectivity.");
  return result;
 }
 private static String text(JsonNode node,String path){return node.at(path).asString("");}
}
