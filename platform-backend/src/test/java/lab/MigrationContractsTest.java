package lab;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.LinkedHashMap;
import java.math.BigDecimal;
import java.time.Instant;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import tools.jackson.databind.ObjectMapper;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class MigrationContractsTest {
 private final JsonMapper json=JsonMapper.builder().build();

 @Test void historyRetainsNullsInstantPrecisionAndNumericValues() throws Exception {
  try(var context=new AnnotationConfigApplicationContext()){
   var settings=new YamlPropertySourceLoader().load("signal",new ClassPathResource("application.yml")).getFirst();
   context.getEnvironment().getPropertySources().addFirst(settings);
   context.register(JacksonAutoConfiguration.class);
   context.refresh();
   var mapper=context.getBean(ObjectMapper.class);
   var now=Instant.parse("2026-12-17T13:29:22.995734Z");
   var fields=new LinkedHashMap<String,Object>();
   fields.put("model_version",now);
   fields.put("anomaly_score",null);
   fields.put("incident",9007199254740993L);
   fields.put("latency",new BigDecimal("0.125"));
   var tree=mapper.readTree(mapper.valueToTree(fields).toString());
   assertEquals(now.toString(),tree.path("model_version").asString());
   assertTrue(tree.path("anomaly_score").isNull());
   assertTrue(tree.path("missing").isMissingNode());
   assertEquals(9007199254740993L,tree.path("incident").longValue());
   assertEquals(new BigDecimal("0.125"),tree.path("latency").decimalValue());
  }

 }

 @Test void predictionUsesJackson3HttpConvertersWithoutNetwork() {
  var calls=new AtomicInteger();
  var builder=RestClient.builder().requestInterceptor((request,body,execution)->{
   calls.incrementAndGet();
   assertEquals("http://ml:8000/predict",request.getURI().toString());
   assertEquals("POST",request.getMethod().name());
   assertTrue(MediaType.APPLICATION_JSON.isCompatibleWith(request.getHeaders().getContentType()));
   var input=json.readTree(body);
   assertEquals("order-service",input.path("service").asString());
   assertEquals(0.0,input.at("/features/requests").doubleValue());
   assertTrue(input.at("/features/latency").isMissingNode());
   var reply=new MockClientHttpResponse("""
       {"trained":false,"anomaly":null,"anomaly_score":null,"model_version":null,
        "risk_score":0.7,"timestamp":"2026-12-17T13:29:22.995734+00:00"}
       """.getBytes(StandardCharsets.UTF_8),HttpStatus.OK);
   reply.getHeaders().setContentType(MediaType.APPLICATION_JSON);
   return reply;
  });
  var response=new Sources(builder,json).ml("predict",
    Map.of("service","order-service","features",Map.of("requests",0.0)));
  assertEquals(1,calls.get());
  assertTrue(response.path("anomaly_score").isNull());
  assertFalse(response.path("anomaly").asBoolean(false));
  assertEquals(0.7,response.path("risk_score").doubleValue());
  assertEquals("2026-12-17T13:29:22.995734+00:00",response.path("timestamp").asString());
 }

 @Test void prometheusStringsAndAbsentSamplesStayDistinct() {
  var row=json.readTree("""
     {"value":[1700000000,"0.125"],"idle":"0","missing":null}
     """);
  assertEquals(.125,row.at("/value/1").asDouble(Double.NaN));
  assertEquals(0d,row.path("idle").asDouble(Double.NaN));
  assertTrue(Double.isNaN(row.path("missing").asDouble(Double.NaN)));
  assertTrue(Double.isNaN(row.path("absent").asDouble(Double.NaN)));
 }

 @Test void gatewayProfileRetainsFourMvcRoutes() throws Exception {
  var docs=new YamlPropertySourceLoader().load("signal",new ClassPathResource("application.yml"));
  var routes=docs.stream().filter(p->"gateway".equals(p.getProperty("spring.config.activate.on-profile")))
    .findFirst().orElseThrow();
  String[] names={"user","product","order","payment"};
  for(int i=0;i<names.length;i++){
   String prefix="spring.cloud.gateway.server.webmvc.routes["+i+"].";
   String name=names[i],path="/"+name+"s";
   assertEquals(name,routes.getProperty(prefix+"id"));
   assertEquals("http://"+name+"-service:8080",routes.getProperty(prefix+"uri"));
   assertEquals("Path="+path+","+path+"/**",routes.getProperty(prefix+"predicates[0]"));
  }
  assertNull(routes.getProperty("spring.cloud.gateway.server.webmvc.routes[4].id"));
 }

 @Test void malformedRevisionCannotBeAuthorizedAndFingerprintDoesNotMutateInput() throws Exception {
  assertThrows(SecurityException.class,()->Revision.fingerprint(json.readTree("""
    {"spec":{"template":[]}}
    """)));
  var original=json.readTree("""
    {"metadata":{"uid":"fixture"},"spec":{"template":{"metadata":{"annotations":{"observer.lab/fault":"1"}}}}}
    """);
  var clean=json.readTree("""
    {"metadata":{"uid":"fixture"},"spec":{"template":{"metadata":{}}}}
    """);
  assertEquals(Revision.fingerprint(clean),Revision.fingerprint(original));
  assertEquals("1",original.at("/spec/template/metadata/annotations/observer.lab~1fault").asString());
 }

 @Test void absentOrUntrustedEvidenceCannotAuthorizeRecovery() {
  var rca=json.readTree("""
    {"supported":"true","ranked":[{"recommendation":"RESTART"}]}
    """);
  assertEquals("No matching supported RCA recommendation",
    Approval.blocked(false,true,true,true,"order-service","RESTART","MANUAL",false,10,0,300,rca));
  assertEquals("Emergency stop active",
    Approval.blocked(true,true,true,true,"order-service","RESTART","MANUAL",false,10,0,300,null));
  assertFalse(Decision.availabilityOnly(json.createObjectNode(),0.15));
  assertFalse(Decision.canVerify(false,"RECOVERY_PENDING",Map.of("up",1d,"requests",0d)));
 }
}
