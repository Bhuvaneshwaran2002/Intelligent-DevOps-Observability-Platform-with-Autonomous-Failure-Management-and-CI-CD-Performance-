package lab;
import java.util.*;
public class DecisionCheck {
 public static void main(String[] args){
  int n=0;
  for(String mode:List.of("AUTO","MANUAL","DRY_RUN"))
   for(int i=0;i<128;i++){
    boolean granted=Decision.allowed((i&1)==0?"order-service":"postgres",(i&2)==0?"RESTART":"DELETE",mode,(i&4)>0,(i&8)==0,(i&16)>0,(i&32)==0?1:2,(i&64)==0?120:119);
    boolean expected=(i==0||i==16)&&mode.equals("AUTO")||i==16&&mode.equals("MANUAL");
    if(granted!=expected)throw new AssertionError(i);
    n++;
   }
  var ranked=Decision.rank(Map.of("cpu",.95),"database","","",true);
  if(!ranked.getFirst().get("cause").equals("Database connectivity"))throw new AssertionError();
  System.out.println(n+" policy combinations + ranking passed");
 }
}
