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

import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;

@Component
class Faults extends OncePerRequestFilter {
 final JdbcTemplate db;
 volatile String fault="";
 volatile long until;
 volatile byte[] memory;
 Faults(JdbcTemplate db){this.db=db;}
 @Scheduled(fixedDelay=1000) void refresh(){
  if(!Decision.TARGETS.contains(App.APP))return;
  var rows=db.queryForList("select id,kind,expires from experiment_results where service=? and status='RUNNING' and expires>now()",App.APP);
  fault=rows.isEmpty()?"":rows.getFirst().get("kind").toString();
  until=rows.isEmpty()?0:((java.sql.Timestamp)rows.getFirst().get("expires")).getTime();
  if(!fault.isEmpty()){
   long id=(long)rows.getFirst().get("id");
   if(fault.equals("DEPLOYMENT")&&!Long.toString(id).equals(System.getenv("FAULT_TRIAL")))fault="";
   if(fault.equals("CRASH")){
    fault="";
    if(Trials.enabled()&&"observer-demo".equals(System.getenv("POD_NAMESPACE"))&&
      db.update("update experiment_results set attempted=true where id=? and status='RUNNING' and expires>now() and not attempted",id)==1){
     logger.error("Controlled one-shot container exit for experiment "+id);
     System.exit(42);
    }
   }
  }
  if(!fault.equals("MEMORY"))memory=null;
  else if(memory==null){memory=new byte[32*1024*1024];Arrays.fill(memory,(byte)1);}
  if(fault.equals("CPU")){
   long end=System.nanoTime()+350_000_000L;
   while(System.nanoTime()<end&&System.currentTimeMillis()<until)Thread.onSpinWait();
  }
 }
 protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)throws ServletException,IOException{
  String kind=until>System.currentTimeMillis()?fault:"";
  if(!kind.isEmpty()&&!req.getRequestURI().startsWith("/actuator")){
   if(kind.equals("DATABASE")||kind.equals("DOWNSTREAM")){
    try{
     if(kind.equals("DATABASE")){
      try(var ignored=java.sql.DriverManager.getConnection("jdbc:postgresql://127.0.0.1:1/lab?connectTimeout=1","trial","")){}
     }else{
      java.net.http.HttpClient.newHttpClient().send(java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:1/products")).timeout(Duration.ofSeconds(1)).build(),java.net.http.HttpResponse.BodyHandlers.discarding());
     }
    }catch(Exception ex){
     logger.error(kind.toLowerCase(Locale.ROOT)+" connection failed: "+ex.getClass().getSimpleName());
     res.sendError(kind.equals("DATABASE")?503:502);return;
    }
   }else if(kind.equals("LATENCY")){
    try{Thread.sleep(1500);}catch(InterruptedException e){Thread.currentThread().interrupt();}
   }else if(!Set.of("CPU","MEMORY").contains(kind)){
    logger.warn("Injected "+kind.toLowerCase(Locale.ROOT));
    res.sendError(kind.equals("DOWNSTREAM")?502:kind.equals("ERROR")?500:503);return;
   }
  }
  chain.doFilter(req,res);
 }
}
