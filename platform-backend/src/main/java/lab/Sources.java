package lab;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import tools.jackson.databind.*;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

@Component @ConditionalOnProperty(name="app",havingValue="platform")
class Sources {
 final RestClient http;
 final ObjectMapper json;
 Sources(RestClient.Builder builder,ObjectMapper json){
  var factory=new org.springframework.http.client.SimpleClientHttpRequestFactory();
  factory.setConnectTimeout(2000); factory.setReadTimeout(5000);
  http=builder.requestFactory(factory).build(); this.json=json;
 }
 JsonNode get(String url,Map<String,String> params){
  var b=UriComponentsBuilder.fromUriString(url);
  params.forEach(b::queryParam);
  return http.get().uri(b.build().encode().toUri()).retrieve().body(JsonNode.class);
 }
 static final Map<String,String> metrics=Map.ofEntries(
  Map.entry("up","min(up{job=\"commerce\"})"),
  Map.entry("cpu","max(process_cpu_usage{})"),
  Map.entry("memory","sum(jvm_memory_used_bytes{area=\"heap\"}) / sum(jvm_memory_max_bytes{area=\"heap\"})"),
  Map.entry("jvm","sum(jvm_memory_used_bytes{})"),
  Map.entry("heap","sum(jvm_memory_used_bytes{area=\"heap\"})"),
  Map.entry("availability","avg(avg_over_time(up{job=\"commerce\"}[1h]))"),
  Map.entry("requests","sum(rate(http_server_requests_seconds_count{uri!~\"/actuator.*\"}[1m]))"),
  Map.entry("successful","sum(rate(http_server_requests_seconds_count{uri!~\"/actuator.*\",status=~\"2..\"}[1m]))"),
  Map.entry("errors","(sum(rate(http_server_requests_seconds_count{uri!~\"/actuator.*\",status=~\"5..\"}[1m])) or vector(0)) / (sum(rate(http_server_requests_seconds_count{uri!~\"/actuator.*\"}[1m])) > 0)"),
  Map.entry("latency","sum(rate(http_server_requests_seconds_sum{uri!~\"/actuator.*\"}[1m])) / sum(rate(http_server_requests_seconds_count{uri!~\"/actuator.*\"}[1m]))"),
  Map.entry("uptime","max(process_uptime_seconds{})"),
  Map.entry("connections","sum(hikaricp_connections_active{})"),
  Map.entry("restarts","sum(kube_pod_container_status_restarts_total{namespace=\"observer-demo\"})"));
 String query(String name,String service){
  validateService(service);
  String expr=metrics.get(name);
  if(Set.of("p50","p95","p99").contains(name))expr="histogram_quantile(0."+name.substring(1)+",sum by(le)(rate(http_server_requests_seconds_bucket{uri!~\"/actuator.*\"}[1m])))";
  if(expr==null)throw new IllegalArgumentException("Unknown metric");
  return expr.replace("{",name.equals("restarts")?"{pod=~\""+service+"-.*\",":"{service=\""+service+"\",").replace(",}","}");
 }
 Map<String,Double> sample(String service){
  var out=new TreeMap<String,Double>();
  var names=new TreeSet<>(metrics.keySet());names.addAll(List.of("p50","p95","p99"));
  for(String k:names){
   var n=get("http://prometheus:9090/api/v1/query",Map.of("query",query(k,service))).at("/data/result/0/value/1");
   double v=n.asDouble(Double.NaN);
   if(Double.isFinite(v)&&v>=0)out.put(k,v);
  }
  return out;
 }
 JsonNode logs(String service,int minutes){
  var params=logParams(service,minutes,System.currentTimeMillis()*1_000_000L);
  return fetchLogs(params);
 }
 JsonNode fetchLogs(Map<String,String> params){
  try{
   JsonNode response=get("http://loki:3100/loki/api/v1/query_range",params);
   return logResult(response,json);
  }catch(org.springframework.web.client.RestClientException e){
   throw lokiUnavailable(e);
  }
 }
 static JsonNode logResult(JsonNode response,ObjectMapper mapper){
  JsonNode result=response==null?null:response.at("/data/result");
  return result!=null&&result.isArray()?result:mapper.createArrayNode();
 }
 static ResponseStatusException lokiUnavailable(org.springframework.web.client.RestClientException cause){
  return new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Loki is unavailable; log results could not be queried",cause);
 }
 static Map<String,String> logParams(String service,int minutes,long endNanos){
  validateService(service);
  if(minutes<1||minutes>1440||endNanos<=0)throw new IllegalArgumentException("Invalid log query time range");
  long startNanos=Math.subtractExact(endNanos,Math.multiplyExact((long)minutes,60_000_000_000L));
  return Map.of("query",logSelector(service),"start",Long.toString(startNanos),"end",Long.toString(endNanos),"limit","100","direction","backward");
 }
 static String logSelector(String service){
  validateService(service);
  // Alloy's file source emits the exact source path as the `filename` label.
  return "{job=\"commerce\",filename=\"/logs/"+service+".log\"}";
 }
 static void validateService(String service){
  if(service==null||!service.matches("(user|product|order|payment)-service|api-gateway|platform"))throw new IllegalArgumentException("Unknown service");
 }
 JsonNode traces(String service,int minutes){
  var params=traceParams(service,minutes);
  return fetchTraces(params);
 }
 JsonNode fetchTraces(Map<String,String> params){
  // Fetch a wider candidate set; the UI applies routine/search filters before its display cap.
  try{return traceResult(get("http://jaeger:16686/api/traces",params),json);}
  catch(org.springframework.web.client.RestClientException e){throw jaegerUnavailable(e);}
 }
 static JsonNode traceResult(JsonNode response,ObjectMapper mapper){
  JsonNode result=response==null?null:response.path("data");
  return result!=null&&result.isArray()?result:mapper.createArrayNode();
 }
 static ResponseStatusException jaegerUnavailable(org.springframework.web.client.RestClientException cause){
  return new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Jaeger is unavailable; trace results could not be queried",cause);
 }
 static Map<String,String> window(String service,String metric,int minutes,long startMs,long endMs,long nowMs){
  validateService(service);
  if(minutes<1||minutes>1440||startMs<nowMs-86400000L-60000L||endMs>nowMs+60000L||
     endMs<=startMs||endMs-startMs>minutes*60000L)
   throw new IllegalArgumentException("Invalid telemetry window");
  if("logs".equals(metric))return Map.of("query",logSelector(service),"start",Long.toString(startMs*1000000L),
    "end",Long.toString(endMs*1000000L),"direction","backward","limit","100");
  if("traces".equals(metric))return Map.of("service",service,"start",Long.toString(startMs*1000L),
    "end",Long.toString(endMs*1000L),"limit","500");
  throw new IllegalArgumentException("Unsupported telemetry type");
 }
 static Map<String,String> traceParams(String service,int minutes){
  validateService(service);
  if(minutes<1||minutes>1440)throw new IllegalArgumentException("Invalid trace query time range");
  return Map.of("service",service,"lookback",minutes+"m","limit","500");
 }
 JsonNode ml(String endpoint,Object body){return http.post().uri("http://ml:8000/"+endpoint).body(body).retrieve().body(JsonNode.class);}
}
