package lab;
import java.net.*;
import java.net.http.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.CertificateFactory;
import javax.net.ssl.*;
import tools.jackson.databind.*;
import java.time.*;
import java.util.*;
class Cluster {
 static JsonNode request(String resource,String patch)throws Exception{
  Path dir=Path.of("/var/run/secrets/kubernetes.io/serviceaccount");
  if(!Files.readString(dir.resolve("namespace")).trim().equals("observer-demo"))throw new SecurityException();
  var store=KeyStore.getInstance(KeyStore.getDefaultType());
  store.load(null,null);
  try(var stream=Files.newInputStream(dir.resolve("ca.crt"))){
   store.setCertificateEntry("ca",CertificateFactory.getInstance("X.509").generateCertificate(stream));
  }
  var trust=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()); trust.init(store);
  var tls=SSLContext.getInstance("TLS");tls.init(null,trust.getTrustManagers(),null);
  String prefix=resource.startsWith("deployments")?"/apis/apps/v1":"/api/v1";
  var req=HttpRequest.newBuilder(URI.create("https://kubernetes.default.svc"+prefix+"/namespaces/observer-demo/"+resource))
    .timeout(Duration.ofSeconds(6)).header("Authorization","Bearer "+Files.readString(dir.resolve("token")).trim());
  if(patch!=null)req.header("Content-Type","application/merge-patch+json").method("PATCH",HttpRequest.BodyPublishers.ofString(patch));
  try(var client=HttpClient.newBuilder().sslContext(tls).build()){
   var result=client.send(req.build(),HttpResponse.BodyHandlers.ofString());
   if(result.statusCode()/100!=2)throw new IllegalStateException("Kubernetes "+result.statusCode());
   return new ObjectMapper().readTree(result.body());
  }
 }
 static void apply(String service,String action)throws Exception{
  if(!Decision.TARGETS.contains(service))throw new SecurityException();
  switch(action){
   case "WAIT" -> {}
   case "RESTART" -> request("deployments/"+service,"{\"spec\":{\"template\":{\"metadata\":{\"annotations\":{\"lab/restarted\":\""+Instant.now()+"\"}}}}}");
   case "SCALE" -> {
    String path="deployments/"+service+"/scale";
    var scale=request(path,null);
    int n=scale.at("/spec/replicas").asInt(0);
    if(n<1||n>=3)throw new IllegalStateException();
    request(path,"{\"metadata\":{\"resourceVersion\":\""+scale.at("/metadata/resourceVersion").asString("")+"\"},\"spec\":{\"replicas\":"+(n+1)+"}}");
   }
   default -> throw new SecurityException();
  }
 }
}
