package lab;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.net.http.*;
import java.util.*;
import java.nio.file.*;
import java.util.concurrent.atomic.AtomicBoolean;

// Isolated transport smoke test. Deliberately excludes polling intervals and deployment.
public class Loopback {
 public static void main(String[] args)throws Exception {
  var failed=new AtomicBoolean();
  var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/products",x->{x.sendResponseHeaders(failed.get()?503:200,-1);x.close();});
  server.start();
  var req=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/products")).build();
  var csv=new ArrayList<String>();
  csv.add("trial,baseline_http,fault_http,verified_http,detect_ms,onset_to_verified_ms");
  try(var client=HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY).build()){
   for(int n=1;n<=10;n++){
    int baseline=client.send(req,HttpResponse.BodyHandlers.discarding()).statusCode();
    long start=System.nanoTime();failed.set(true);
    int code=client.send(req,HttpResponse.BodyHandlers.discarding()).statusCode();
    var cause=Decision.rank(Map.of("errors",code>=500?1d:0d),"","","",false).getFirst();
    long detect=System.nanoTime();
    if(!cause.get("cause").equals("HTTP failures"))throw new AssertionError();
    failed.set(false);
    int verify=client.send(req,HttpResponse.BodyHandlers.discarding()).statusCode();
    if(baseline!=200||code!=503||verify!=200)throw new AssertionError();
    csv.add(n+","+baseline+","+code+","+verify+","+(detect-start)/1e6+","+(System.nanoTime()-start)/1e6);
   }
   Files.write(Path.of("docs/experiments/loopback.csv"),csv);
   csv.forEach(System.out::println);
  }finally{server.stop(0);}
 }
}
