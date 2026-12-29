package lab;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.util.*;
import tools.jackson.databind.*;

class IntegrationSafetyTest {
 final ObjectMapper mapper=new ObjectMapper();
 @Test void mixedAlertsAndOldEventsCannotJustifyRecovery() {
  var alert=mapper.createObjectNode().put("up",0);
  assertTrue(Decision.availabilityOnly(alert,.15));
  assertFalse(Decision.availabilityOnly(alert.put("errors",.3),.15));
  assertFalse(Decision.availabilityOnly(alert.put("errorThreshold",.15),.5));
  assertFalse(Decision.availabilityOnly(alert.put("errors",0).put("latency",2),.15));
  var now=java.time.Instant.now();
  var event=mapper.createObjectNode();
  event.putObject("involvedObject").put("name","order-service-123");
  assertFalse(Ops.recentEvent(event,"order-service",now));
  assertFalse(Ops.recentEvent(event.put("lastTimestamp",now.minusSeconds(301).toString()),"order-service",now));
  assertTrue(Ops.recentEvent(event.put("lastTimestamp",now.toString()),"order-service",now));
 }
 @Test void onlySuccessfulBusinessTrafficCanConfirmRestoration(){
  var m=new HashMap<>(Map.of("up",1d,"requests",1d,"latency",.02,"errors",0d,"uptime",44d));
  assertFalse(Decision.restorationEvidence(false,"RECOVERY_PENDING",m));
  assertTrue(Decision.restorationEvidence(true,"RECOVERY_PENDING",m));
  assertFalse(Decision.restorationEvidence(true,"VERIFYING",m));
  m.put("successful",0d);
  assertFalse(Decision.restorationEvidence(false,"VERIFYING",m));
  m.put("successful",.25);
  assertTrue(Decision.restorationEvidence(false,"RECOVERY_PENDING",m));
  m.remove("errors");
  assertFalse(Decision.restorationEvidence(false,"RECOVERY_PENDING",m));
  var src=new Sources(org.springframework.web.client.RestClient.builder(),mapper);
  assertTrue(src.query("successful","product-service").contains("status=~\"2..\""));
  assertFalse(src.query("errors","product-service").contains("clamp_min"));
 }
 @Test void explicitTraceWindowSurvivesControllerBinding() throws Exception {
  var sources=org.mockito.Mockito.mock(Sources.class);
  var mvc=org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(new Ops(null,sources)).build();
  long end=System.currentTimeMillis()-10000, start=end-180000;
  var params=Map.of("service","product-service","start",Long.toString(start*1000L),
      "end",Long.toString(end*1000L),"limit","500");
  org.mockito.Mockito.when(sources.fetchTraces(params)).thenReturn(mapper.createArrayNode());
  mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/ops/explore")
      .param("metric","traces").param("service","product-service").param("minutes","60")
      .param("startMs",Long.toString(start)).param("endMs",Long.toString(end)))
     .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
  org.mockito.Mockito.verify(sources).fetchTraces(params);
  mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/ops/explore")
      .param("metric","traces").param("service","product-service").param("startMs",Long.toString(start)))
     .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
  org.mockito.Mockito.verifyNoMoreInteractions(sources);
 }
 @Test void lokiAndJaegerWindowUnits(){
  long now=1797788607000L,from=now-180000;
  var logs=Sources.window("product-service","logs",60,from,now,now);
  var traces=Sources.window("product-service","traces",60,from,now,now);
  assertEquals(Long.toString(from*1000000L),logs.get("start"));
  assertEquals(Long.toString(now*1000L),traces.get("end"));
  assertThrows(IllegalArgumentException.class,()->Sources.window("product-service","logs",60,now,from,now));
 }
 @Test void approvalsFailClosed() throws Exception {
  var rca=mapper.readTree("{\"supported\":true,\"ranked\":[{\"recommendation\":\"RESTART\"}]}");
  for(int i=0;i<=12;i++){
   var reason=Approval.blocked(i==1,i!=2,i!=3,true,i==4?"user-service":"order-service",
    i==5?"WAIT":i==11?"SCALE":"RESTART",i==6?"AUTO":i==12?"DRY_RUN":"MANUAL",
    i==7,i==8?601:20,i==9?2:0,i==10?119:120,rca);
   assertEquals(i==0,reason.isEmpty(),"guard "+i);
  }
  assertFalse(Approval.blocked(false,true,true,true,"order-service","RESTART","MANUAL",false,10,0,300,null).isEmpty());
 }
 @Test void kubernetesReaderRequiresExactTargetAndNamespace(){
  assertFalse(Approval.deploymentReady("order-service",path->{throw new java.io.IOException();}));
  Infrastructure.Reader fixture=path->mapper.readTree("{\"metadata\":{\"name\":\"order-service\",\"namespace\":\"observer-demo\",\"resourceVersion\":\"1\"},\"spec\":{\"replicas\":1}}");
  assertTrue(Approval.deploymentReady("order-service",fixture));
  assertFalse(Approval.deploymentReady("payment-service",fixture));
 }
 @Test void rcaSeparatesSymptomsAndMissingEvidence(){
  assertEquals("WAIT",Decision.rank(Map.of("up",1d,"requests",0d),"","","",false).getFirst().get("recommendation"));
  var rows=Decision.rank(Map.of("cpu",.99,"memory",.94,"restarts",1d,"latency",2d,"errors",.5,"up",0d),
    "PSQLException","error","",true);
  var causes=rows.stream().map(row->row.get("cause")).toList();
  assertTrue(causes.containsAll(List.of("CPU overload","Memory pressure","Container restarted","Slow API","HTTP failures",
   "Unavailable instance","Database connectivity","Possible downstream failure","Recent deployment")));
 }
 @Test void measuredHttpEpisodeRemainsWait(){
  var symptom=Decision.rank(Map.of("errors",.5),"","","",false).getFirst();
  assertEquals("HTTP failures",symptom.get("cause"));
  assertEquals(50,symptom.get("score"));
  assertEquals("WAIT",symptom.get("recommendation"));
 }
 @Test void githubPaginationUsesLocalFixtures(){
  assertFalse(Github.validRepo("https://github.com/example/project"));
  assertFalse(Github.validRepo("owner/.."));
  assertTrue(Github.validRepo("owner/project"));
  var fake=new Github(null){
   JsonNode fetch(String path){
    var items=mapper.createArrayNode().add(1);
    if(!path.endsWith("page=2"))items.add(2);
    return path.startsWith("actions")?mapper.createObjectNode().set("workflow_runs",items):items;
   }
  };
  assertEquals(3,fake.pages("actions/runs",2).size());
  assertEquals(3,fake.pages("deployments",2).size());
  assertTrue(fake.pages("deployments",1).size()>0&&fake.capped);
 }
}
