package lab;

import static org.junit.jupiter.api.Assertions.*;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.ResourceAccessException;

class SourcesTest {
 private final ObjectMapper json=new ObjectMapper();

 @Test void lokiRangeUsesExplicitNanosecondBounds(){
  long end=1_800_000_000_000_000_000L;
  var params=Sources.logParams("order-service",15,end);
  assertEquals(Long.toString(end),params.get("end"));
  assertEquals(Long.toString(end-900_000_000_000L),params.get("start"));
  assertEquals("backward",params.get("direction"));
 }

 @Test void invalidLokiRangesAndServicesAreRejected(){
  assertThrows(IllegalArgumentException.class,()->Sources.logParams("order-service",0,1_800_000_000_000_000_000L));
  assertThrows(IllegalArgumentException.class,()->Sources.logParams("order-service",1441,1_800_000_000_000_000_000L));
  assertThrows(IllegalArgumentException.class,()->Sources.logParams("../secret",15,1_800_000_000_000_000_000L));
  assertThrows(IllegalArgumentException.class,()->Sources.logParams(null,15,1_800_000_000_000_000_000L));
 }

 @Test void lokiSelectorMatchesAllSupportedFileNames(){
  assertEquals("{job=\"commerce\",filename=\"/logs/api-gateway.log\"}",Sources.logSelector("api-gateway"));
 }

 @Test void traceQueryValidatesServiceAndTimeRangeAndFetchesCandidates(){
  assertEquals("500",Sources.traceParams("order-service",60).get("limit"));
  assertEquals("60m",Sources.traceParams("order-service",60).get("lookback"));
  assertThrows(IllegalArgumentException.class,()->Sources.traceParams("unknown",60));
  assertThrows(IllegalArgumentException.class,()->Sources.traceParams("order-service",0));
 }

 @Test void absentLokiResultIsAnEmptyArray(){
  assertTrue(Sources.logResult(json.createObjectNode(),json).isArray());
  assertEquals(0,Sources.logResult(json.createObjectNode(),json).size());
 }

 @Test void lokiConnectionFailureIsReportedAsBadGateway(){
  var failure=Sources.lokiUnavailable(new ResourceAccessException("connection refused"));
  assertEquals(HttpStatus.BAD_GATEWAY,failure.getStatusCode());
  assertTrue(failure.getReason().contains("Loki is unavailable"));
 }

 @Test void absentJaegerResultsAreEmptyAndConnectionFailureIsDistinct(){
  assertTrue(Sources.traceResult(json.createObjectNode(),json).isArray());
  assertEquals(0,Sources.traceResult(json.createObjectNode(),json).size());
  var failure=Sources.jaegerUnavailable(new ResourceAccessException("connection refused"));
  assertEquals(HttpStatus.BAD_GATEWAY,failure.getStatusCode());
  assertTrue(failure.getReason().contains("Jaeger is unavailable"));
 }

 @Test void errorRatioExcludesManagementTrafficFromBothSeries(){
  var source=new Sources(org.springframework.web.client.RestClient.builder(),json);
  String query=source.query("errors","order-service");
  assertEquals(2,query.split("uri!~",-1).length-1);
  assertTrue(query.contains("status=~\"5..\""));
 }
 @Test void invalidExploreRequestIsBadRequestBeforeAnyRemoteCall(){
  var ops=new Ops(null,new Sources(org.springframework.web.client.RestClient.builder(),json));
  for(String[] pair:new String[][]{{"order-service","unknown"},{"unknown","logs"}}){
   var error=assertThrows(org.springframework.web.server.ResponseStatusException.class,()->ops.explore(pair[0],pair[1],60));
   assertEquals(HttpStatus.BAD_REQUEST,error.getStatusCode());
  }
 }
}
