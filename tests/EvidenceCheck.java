package lab;
import java.util.*;
public class EvidenceCheck {
 public static void main(String[] args){
  check(Map.of("restarts",1d),"","","","Container restarted");
  check(Map.of("errors",.9),"","error","","Possible downstream failure");
  check(Map.of("errors",.5),"database connection failed","","","Database connectivity");
  check(Map.of("memory",.98),"","","","Memory pressure");
  check(Map.of("latency",2d),"","","","Slow API");
  check(Map.of(),"","","FailedScheduling","Resource configuration");
  check(Map.of(),"","","","Insufficient evidence");
  System.out.println("Seven RCA evidence fixtures passed");
 }
 static void check(Map<String,Double> sample,String logs,String traces,String events,String expected){
  if(!Decision.rank(sample,logs,traces,events,false).getFirst().get("cause").equals(expected))throw new AssertionError(expected);
 }
}
