package lab;
import com.fasterxml.jackson.databind.node.ObjectNode;
public class RevisionCheck {
 public static void main(String[] args)throws Exception{
  String target="product-service";
  var d=Revision.JSON.createObjectNode();
  d.putObject("metadata").put("name",target).put("namespace","observer-demo").put("uid","abc").put("resourceVersion","45").put("generation",3);
  ObjectNode spec=d.putObject("spec").put("replicas",1);
  ObjectNode t=spec.putObject("template");
  var meta=t.putObject("metadata");
  t.putObject("spec").put("image","v1");
  var status=d.putObject("status").put("observedGeneration",3).put("updatedReplicas",1).put("availableReplicas",1).put("readyReplicas",1);
  String fp=Revision.fingerprint(d);
  String patch=Revision.patch(d,target,fp,7,false);
  if(!patch.contains("resourceVersion"))throw new AssertionError();
  meta.putObject("annotations").put(Revision.KEY,"7");
  if(!Revision.patch(d,target,fp,7,true).contains("null"))throw new AssertionError();
  for(String s:new String[]{"postgres","product-service"}){
   try{Revision.patch(d,s,fp,8,true);throw new AssertionError();}catch(SecurityException ok){}
  }
  t.put("changed",true);
  try{Revision.patch(d,target,fp,7,true);throw new AssertionError();}catch(SecurityException ok){}
  status.put("readyReplicas",0);
  if(Revision.ready(d))throw new AssertionError();
  System.out.println("Revision guard: authorized patch, restore, stale trial, unrelated target, drift and readiness checks passed");
 }
}
