package lab;

import static org.junit.jupiter.api.Assertions.*;
import java.time.Instant;
import java.util.*;
import tools.jackson.databind.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class GithubMetricsTest {
 final ObjectMapper mapper=new ObjectMapper();
 final Instant now=Instant.parse("2026-12-20T16:00:00Z");
 JsonNode deployment(String state,String env,String at,String commit){
  return mapper.createObjectNode().put("result",state).put("environment",env)
   .put("created_at",at).put("committed_at",commit);
 }
 @Test void workflowResultsCannotCreateDeployments(){
  JsonNode run=mapper.createObjectNode().put("result","success").put("created_at","2026-12-20T16:30:00+05:30")
   .put("finished","2026-12-20T11:02:00Z");
  JsonNode failed=mapper.createObjectNode().put("result","failure").put("created_at","2026-12-19T11:00:00Z");
  var stats=Github.metrics(List.of(run,failed),List.of(),now);
  assertEquals(2,stats.get("total_runs"));
  assertEquals(1,stats.get("successful_runs"));
  assertEquals(1,stats.get("failed_runs"));
  assertEquals(.5d,stats.get("build_success"));
  assertEquals(120d,stats.get("build_seconds"));
  for(String key:List.of("deployments_per_day","change_failure","lead_seconds","recovery_seconds"))assertNull(stats.get(key));
 }
 @Test void onlyPairedProductionEvidenceSupportsRecovery(){
  var failed=deployment("failure","production","2026-12-20T11:00:00Z","");
  var stage=deployment("success","staging","2026-12-20T11:01:00Z","");
  var success=deployment("success","production","2026-12-20T11:05:00Z","2026-12-20T10:05:00Z");
  assertNull(Github.metrics(List.of(),List.of(failed,stage),now).get("recovery_seconds"));
  var stats=Github.metrics(List.of(),List.of(success,stage,failed),now);
  assertEquals(300d,stats.get("recovery_seconds"));
  assertEquals(3600d,stats.get("lead_seconds"));
  assertEquals(.5d,stats.get("change_failure"));
  assertEquals(1/30d,stats.get("deployments_per_day"));
  assertNull(stats.get("build_success"));
 }
 @Test void invalidDatesAndOtherStatusesDoNotSupplyEvidence(){
  var stats=Github.metrics(List.of(),List.of(
    deployment("pending","production","2026-12-20T13:00:00Z",""),
    deployment("success","production","2025-12-20T13:00:00Z",""),
    deployment("success","production","invalid","")),now);
  assertNull(stats.get("change_failure"));
  assertNull(stats.get("lead_seconds"));
 }
 @Test void repositoryAndRateLimits(){
  assertTrue(Github.validRepo("Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-"));
  assertFalse(Github.validRepo("owner/project?token=x"));
  var h=new HttpHeaders();
  h.set("Retry-After","600");
  assertEquals(now.plusSeconds(600),Github.nextPoll(now,h));
  h.set("X-RateLimit-Remaining","0");
  h.set("X-RateLimit-Reset",Long.toString(now.plusSeconds(900).getEpochSecond()));
  assertEquals(now.plusSeconds(900),Github.nextPoll(now,h));
 }
}
