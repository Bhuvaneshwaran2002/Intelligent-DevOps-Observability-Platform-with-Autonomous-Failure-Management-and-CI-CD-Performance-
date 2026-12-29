package lab;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.*;
import org.springframework.scheduling.annotation.*;
import org.springframework.context.annotation.Bean;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.util.*;
import java.io.IOException;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;

@SpringBootApplication @EnableScheduling
public class App {
 public static void main(String[] args){SpringApplication.run(App.class,args);}
 static final String APP=System.getenv().getOrDefault("APP","platform");
 static final BCryptPasswordEncoder HASH=new BCryptPasswordEncoder();
 @Bean SecretKeySpec signingKey(@org.springframework.beans.factory.annotation.Value("${JWT_SECRET}") String secret){
  return new SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8),"HmacSHA256");
 }
 @Bean JwtDecoder decoder(SecretKeySpec key){return NimbusJwtDecoder.withSecretKey(key).build();}
 @Bean SecurityFilterChain security(HttpSecurity h)throws Exception{
  var roles=new JwtGrantedAuthoritiesConverter();
  roles.setAuthoritiesClaimName("roles"); roles.setAuthorityPrefix("ROLE_");
  var converter=new JwtAuthenticationConverter(); converter.setJwtGrantedAuthoritiesConverter(roles);
  return h.csrf(c->c.disable()).sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
    .authorizeHttpRequests(a->a.requestMatchers("/actuator/health","/actuator/prometheus","/swagger-ui/**","/swagger-ui.html","/v3/api-docs/**").permitAll()
    .requestMatchers(HttpMethod.POST,"/users/login","/users/register").permitAll()
    .requestMatchers("/ops/users").hasRole("Administrator")
    .requestMatchers(HttpMethod.GET,"/ops/**").authenticated()
    .requestMatchers(HttpMethod.GET,"/products","/products/**").authenticated()
    .requestMatchers("/ops/policy","/ops/role","/products","/products/**").hasRole("Administrator")
    .requestMatchers("/ops/**").hasAnyRole("Administrator","DevOps Engineer").anyRequest().authenticated())
    .oauth2ResourceServer(o->o.jwt(j->j.jwtAuthenticationConverter(converter))).build();
 }
 @Bean ApplicationRunner seed(JdbcTemplate db){return args->{
  if(APP.equals("user-service")) db.update("insert into users(name,password,role) values('admin',?,'Administrator') on conflict do nothing",HASH.encode(System.getenv("ADMIN_PASSWORD")));
 };}
 @Bean OncePerRequestFilter logging(){return new OncePerRequestFilter(){
  long second; int count;
  synchronized boolean exceeded(){long now=System.currentTimeMillis()/1000;if(second!=now){second=now;count=0;}return ++count>120;}
  protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)throws IOException,ServletException{
   String id=req.getHeader("X-Correlation-ID");
   if(id==null||!id.matches("[a-zA-Z0-9-]{1,64}"))id=UUID.randomUUID().toString();
   res.setHeader("X-Correlation-ID",id);
   try(var ignored=MDC.putCloseable("correlation",id)){
    if(APP.equals("api-gateway")&&exceeded()){res.sendError(429);return;}
    final String correlation=id;
    chain.doFilter(new HttpServletRequestWrapper(req){
     public String getHeader(String name){return name.equalsIgnoreCase("X-Correlation-ID")?correlation:super.getHeader(name);}
     public Enumeration<String> getHeaders(String name){return name.equalsIgnoreCase("X-Correlation-ID")?Collections.enumeration(List.of(correlation)):super.getHeaders(name);}
     public Enumeration<String> getHeaderNames(){
      var names=Collections.list(super.getHeaderNames());
      if(super.getHeader("X-Correlation-ID")==null)names.add("X-Correlation-ID");
      return Collections.enumeration(names);
     }
    },res);
    LoggerFactory.getLogger(App.class).info("{} {} {}",APP,req.getRequestURI(),res.getStatus());
   }
  }
 };}
}
