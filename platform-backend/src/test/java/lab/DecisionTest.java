package lab;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.Map;
class DecisionTest {
 @Test void startup(){
  assertFalse(Decision.confirmed(0,8,89));
  assertFalse(Decision.confirmed(0,1,300));
  assertTrue(Decision.confirmed(0,2,90));
  assertTrue(Decision.confirmed(1,0,0));
 }
 @Test void missingTelemetryIsNotAZeroFailure(){
  assertFalse(Decision.validCore(Map.of("cpu",0d)));
  assertTrue(Decision.validCore(Map.of("up",1d)));
  assertFalse(Decision.shouldOpen(false,false,false,0));
 }
 @Test void healthyIdleServiceIsNotAnIncident(){
  var idle=Map.of("up",1d,"uptime",600d,"requests",0d);
  assertTrue(Decision.canVerify(true,"RECOVERY_PENDING",idle));
  assertFalse(Decision.canVerify(false,"RECOVERY_PENDING",idle));
  assertFalse(Decision.shouldOpen(false,false,false,0));
 }
 @Test void anomalyNeedsTrainingStreakAndCorroboration(){
  assertFalse(Decision.anomalyCandidate(false,true,9,4));
  assertFalse(Decision.anomalyCandidate(true,true,2,4));
  assertFalse(Decision.anomalyCandidate(true,true,3,1));
  assertTrue(Decision.anomalyCandidate(true,true,3,2));
 }
 @Test void confirmedHttpErrorsAreThresholdSignals(){
  var failed=Map.of("up",1d,"requests",2d,"errors",.5,"latency",1.4);
  assertTrue(Decision.shouldOpen(false,true,false,0));
  assertFalse(Decision.canVerify(false,"VERIFYING",failed));
  assertTrue(Decision.canVerify(false,"VERIFYING",Map.of("up",1d,"requests",2d,"errors",0d,"latency",.02)));
 }
 @Test void recoveryRequiresEnabledPolicyAndSupportedRca(){
  assertFalse(Decision.allowed("order-service","RESTART","DRY_RUN",false,true,true,0,200));
  assertFalse(Decision.allowed("order-service","RESTART","AUTO",true,true,true,0,200));
  assertFalse(Decision.allowed("order-service","RESTART","AUTO",false,false,true,0,200));
  assertEquals("WAIT",Decision.rank(Map.of(),"","","",false).getFirst().get("recommendation"));
 }
 @Test void platformEmergencyStopOverridesAnEnabledServicePolicy(){
  assertFalse(Decision.platformRecoveryAllowed(true,true));
  assertFalse(Decision.platformRecoveryAllowed(false,false));
  assertTrue(Decision.platformRecoveryAllowed(false,true));
  assertFalse(Decision.allowed("order-service","RESTART","AUTO",false,
    Decision.platformRecoveryAllowed(true,true),true,0,200));
 }
 @Test void availabilityOnlyVerificationCannotSkipActionVerification(){
  var healthyIdle=Map.of("up",1d,"uptime",600d,"requests",0d);
  assertTrue(Decision.canVerify(true,"RECOVERY_PENDING",healthyIdle));
  assertFalse(Decision.canVerify(true,"VERIFYING",healthyIdle));
  assertFalse(Decision.canVerify(false,"VERIFYING",healthyIdle));
 }
 @Test void idleReconciliation(){
  Map<String,Double> idle=Map.of("up",1d,"uptime",80d);
  assertTrue(Decision.canVerify(true,"RECOVERY_PENDING",idle));
  assertFalse(Decision.canVerify(true,"VERIFYING",idle));
  assertFalse(Decision.canVerify(false,"RECOVERY_PENDING",idle));
  assertFalse(Decision.canVerify(true,"RECOVERY_PENDING",Map.of("up",0d,"uptime",20d)));
  assertTrue(Decision.canVerify(false,"VERIFYING",Map.of("up",1d,"requests",1d,"latency",.02,"errors",0d)));
 }
 @Test void dryRun(){assertFalse(Decision.allowed("product-service","SCALE","DRY_RUN",false,true,true,0,200));}
 @Test void insufficient(){assertEquals(0,Decision.rank(Map.of(),"","","",false).getFirst().get("score"));}
 @Test void rejectNonPending(){
  var db=mock(org.springframework.jdbc.core.JdbcTemplate.class);
  assertFalse(new Ops(db,mock(Sources.class)).recover(10L,true));
 }

 @Test void naturalResolutionNeedsPositiveTrafficAndCleanObservations(){
  var healthy=Map.of("up",1d,"requests",2d,"errors",0d,"latency",.04);
  assertTrue(Decision.canVerify(false,"RECOVERY_PENDING",healthy));
  assertTrue(Decision.canVerify(false,"DRY_RUN_NO_ACTION: insufficient RCA evidence",healthy));
  assertFalse(Decision.canVerify(false,"RECOVERY_PENDING",Map.of("up",1d,"requests",0d,"errors",0d,"latency",0d)));
  assertFalse(Decision.canVerify(false,"VERIFYING",Map.of("up",1d,"requests",1d,"errors",0d,"latency",Double.NaN)));
  assertFalse(Decision.validCore(Map.of("up",.5)));
 }
 @Test void missingSampleInterruptsBothConfirmationStreaks(){
  var ops=new Ops(null,null);
  ops.downPolls.put("order-service",1);
  ops.anomalyPolls.put("order-service",2);
  ops.clearSample("order-service");
  assertTrue(ops.downPolls.isEmpty()&&ops.anomalyPolls.isEmpty());
 }
}
