package lab;
import java.util.*;
import org.springframework.web.client.RestClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
public class SourceCheck {
 public static void main(String[] args)throws Exception{
  var source=new Sources(RestClient.builder(),new ObjectMapper());
  String q=source.query("p95","order-service");
  if(!q.contains("0.95")||!q.contains("service=\"order-service\""))throw new AssertionError(q);
  try{source.query("cpu","invalid");throw new AssertionError();}catch(IllegalArgumentException ok){}
  var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/query",x->{
   byte[] payload="{\"status\":\"success\",\"data\":{\"result\":[]}}".getBytes(StandardCharsets.UTF_8);
   x.getResponseHeaders().set("Content-Type","application/json");
   x.sendResponseHeaders(200,payload.length);x.getResponseBody().write(payload);x.close();
  });
  server.start();
  try{
   var result=source.get("http://127.0.0.1:"+server.getAddress().getPort()+"/query",Map.of("query",q));
   if(!result.at("/data/result").isArray())throw new AssertionError();
   System.out.println("Spring RestClient query, service allowlist and HTTP JSON fixture passed");
  }finally{server.stop(0);}
 }
}
