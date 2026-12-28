package lab;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.*;

@RestController @ConditionalOnProperty(name="app",havingValue="user-service")
record Accounts(JdbcTemplate db,javax.crypto.spec.SecretKeySpec signingKey){
 record Credentials(@Pattern(regexp="[a-zA-Z0-9_-]{3,40}") @NotNull String name,@Size(min=10,max=64) @NotNull String password){}
 @PostMapping("/users/register") Object register(@Valid @RequestBody Credentials c){
  return db.queryForMap("insert into users(name,password) values(?,?) returning id,name",c.name,App.HASH.encode(c.password));
 }
 @PostMapping("/users/login") Object login(@Valid @RequestBody Credentials c)throws Exception{
  var rows=db.queryForList("select * from users where name=?",c.name);
  if(rows.isEmpty()||!App.HASH.matches(c.password,rows.getFirst().get("password").toString()))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
  var u=rows.getFirst();
  var token=new SignedJWT(new JWSHeader(JWSAlgorithm.HS256),new JWTClaimsSet.Builder().subject(u.get("id").toString())
    .claim("roles",List.of(u.get("role"))).expirationTime(Date.from(Instant.now().plusSeconds(1800))).build());
  token.sign(new MACSigner(signingKey.getEncoded()));
  return Map.of("token",token.serialize(),"role",u.get("role"));
 }
 @GetMapping("/users/me") Object me(@AuthenticationPrincipal Jwt j){return db.queryForMap("select id,name,role,profile from users where id=?",Long.valueOf(j.getSubject()));}
 @PutMapping("/users/me") void edit(@AuthenticationPrincipal Jwt j,@RequestBody String profile){
  if(profile.length()>500)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
  db.update("update users set profile=? where id=?",profile,Long.valueOf(j.getSubject()));
 }
}
@RestController @ConditionalOnProperty(name="app",havingValue="product-service")
record Products(JdbcTemplate db){
 record Item(@NotBlank String name,@Positive int price,@PositiveOrZero int stock){}
 @PostMapping("/products") Object add(@Valid @RequestBody Item p){return db.queryForMap("insert into products(name,price,stock) values(?,?,?) returning *",p.name,p.price,p.stock);}
 @PutMapping("/products/{id}") void stock(@PathVariable long id,@RequestParam int stock){db.update("update products set stock=? where id=?",stock,id);}
 @GetMapping("/products") Object list(@RequestParam(defaultValue="") String search){return db.queryForList("select *,stock>0 as available from products where name ilike ? order by id limit 100","%"+search+"%");}
 @GetMapping("/products/{id}") Object one(@PathVariable long id){return db.queryForMap("select * from products where id=?",id);}
}
@RestController @ConditionalOnProperty(name="app",havingValue="payment-service")
class Payments {
 final JdbcTemplate db;
 Payments(JdbcTemplate db){this.db=db;}
 @GetMapping("/payments") Object history(@AuthenticationPrincipal Jwt j){return db.queryForList("select * from payments where customer=? order by id desc limit 100",Long.valueOf(j.getSubject()));}
 @PostMapping("/payments/{id}") @org.springframework.transaction.annotation.Transactional
 public Object pay(@AuthenticationPrincipal Jwt j,@PathVariable long id,@RequestParam boolean decline){
  long user=Long.parseLong(j.getSubject());
  var row=db.queryForMap("select product from orders where id=? and customer=? and status='PENDING' for update",id,user);
  var prices=db.queryForList("update products set stock=stock-1 where id=? and stock>0 and ?=false returning price",Integer.class,row.get("product"),decline);
  String status=prices.isEmpty()?"FAILED":"PAID";
  db.update("update orders set status=? where id=?",status,id);
  return db.queryForMap("insert into payments(customer,order_id,amount,status) values(?,?,?,?) returning *",user,id,prices.isEmpty()?null:prices.getFirst(),status);
 }
}
@RestController @ConditionalOnProperty(name="app",havingValue="order-service")
record Orders(JdbcTemplate db,RestClient.Builder builder){
 @GetMapping("/orders") Object history(@AuthenticationPrincipal Jwt j){return db.queryForList("select * from orders where customer=? order by id desc limit 100",Long.valueOf(j.getSubject()));}
 @PostMapping("/orders") Object order(@AuthenticationPrincipal Jwt j,@RequestParam long product,@RequestParam(defaultValue="false") boolean decline){
  var client=builder.clone().defaultHeader("Authorization","Bearer "+j.getTokenValue()).defaultHeader("X-Correlation-ID",org.slf4j.MDC.get("correlation")).build();
  client.get().uri("http://product-service:8080/products/"+product).retrieve().toBodilessEntity();
  long id=db.queryForObject("insert into orders(customer,product,status) values(?,?,'PENDING') returning id",Long.class,Long.valueOf(j.getSubject()),product);
  return client.post().uri("http://payment-service:8080/payments/"+id+"?decline="+decline).retrieve().body(Map.class);
 }
}
@RestControllerAdvice
class Errors {
 @ExceptionHandler(org.springframework.dao.EmptyResultDataAccessException.class) @ResponseStatus(HttpStatus.NOT_FOUND) String missing(){return "Record unavailable";}
 @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class) @ResponseStatus(HttpStatus.CONFLICT) String conflict(){return "Constraint conflict";}
 @ExceptionHandler(org.springframework.web.client.RestClientException.class) @ResponseStatus(HttpStatus.BAD_GATEWAY) String dependency(){return "Downstream request failed";}
}
