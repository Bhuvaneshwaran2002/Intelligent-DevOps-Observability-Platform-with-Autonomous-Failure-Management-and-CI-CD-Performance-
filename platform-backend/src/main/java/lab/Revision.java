package lab;
import tools.jackson.databind.*;
import tools.jackson.databind.node.ObjectNode;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

/** Only the bounded demonstration revision is reversible. Other changes fail closed. */
final class Revision {
 static final String KEY="observer.lab/fault";
 static final ObjectMapper JSON=new ObjectMapper();
 static String fingerprint(JsonNode d)throws Exception{
  if(!(d.at("/spec/template") instanceof ObjectNode source))throw new SecurityException("Missing revision template");
  ObjectNode template=source.deepCopy();
  var annotations=template.at("/metadata/annotations");
  if(annotations instanceof ObjectNode a){
   a.remove(KEY);
   if(a.isEmpty())((ObjectNode)template.get("metadata")).remove("annotations");
  }
  String identity=d.at("/metadata/uid").asString("")+"|"+template;
  return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8)));
 }
 static boolean ready(JsonNode d){
  int desired=d.at("/spec/replicas").asInt(0);
  return desired>=1&&desired<=3&&d.at("/status/updatedReplicas").asInt(0)==desired
   &&d.at("/status/availableReplicas").asInt(0)==desired&&d.at("/status/readyReplicas").asInt(0)==desired
   &&d.at("/metadata/generation").asLong(0L)>0&&d.at("/metadata/generation").equals(d.at("/status/observedGeneration"));
 }
 static String patch(JsonNode d,String service,String expected,long trial,boolean restore)throws Exception{
  if(!Decision.TARGETS.contains(service)||trial<1||!service.equals(d.at("/metadata/name").asString(""))
    ||!"observer-demo".equals(d.at("/metadata/namespace").asString(""))||d.at("/metadata/uid").asString("").isBlank()
    ||d.at("/metadata/resourceVersion").asString("").isBlank()||!expected.equals(fingerprint(d)))throw new SecurityException("Revision changed");
  var active=d.at("/spec/template/metadata/annotations").path(KEY);
  if(restore?!Long.toString(trial).equals(active.asString("")):(!ready(d)||!active.isMissingNode()))throw new SecurityException("Not the authorized revision");
  var patch=JSON.createObjectNode();
  patch.putObject("metadata").put("resourceVersion",d.at("/metadata/resourceVersion").asString(""));
  var a=patch.putObject("spec").putObject("template").putObject("metadata").putObject("annotations");
  if(restore)a.putNull(KEY);else a.put(KEY,Long.toString(trial));
  return patch.toString();
 }
}
