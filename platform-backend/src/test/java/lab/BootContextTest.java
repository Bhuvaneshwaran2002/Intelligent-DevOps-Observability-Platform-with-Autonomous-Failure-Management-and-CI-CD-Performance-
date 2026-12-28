package lab;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import jakarta.persistence.*;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes=App.class, properties={
 "app=user-service",
 "spring.autoconfigure.exclude=org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration",
 "management.tracing.export.enabled=false",
 "management.otlp.metrics.export.enabled=false",
 "management.logging.export.enabled=false"
})
class BootContextTest {
 @DynamicPropertySource static void isolatedKey(DynamicPropertyRegistry properties) {
  String ephemeral=UUID.randomUUID().toString()+UUID.randomUUID();
  properties.add("JWT_SECRET",()->ephemeral);
  properties.add("DB_PASSWORD",()->ephemeral);
 }

 @MockitoBean JdbcTemplate db;
 @Autowired WebApplicationContext context;
 @Autowired @Qualifier("springSecurityFilterChain") Filter security;
 @Autowired ObjectMapper mapper;
 @Autowired JwtDecoder decoder;
 @Autowired Environment env;
 MockMvc mvc;

 @BeforeEach void setup(){
  mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
 }

 private String login(String role) throws Exception {
  String name="fixture", password=UUID.randomUUID().toString();
  when(db.queryForList("select * from users where name=?",name))
   .thenReturn(List.of(Map.<String,Object>of("id",7L,"role",role,"password",App.HASH.encode(password))));
  var response=mvc.perform(post("/users/login").contentType(MediaType.APPLICATION_JSON)
   .content(mapper.writeValueAsBytes(Map.of("name",name,"password",password))))
   .andExpect(status().isOk()).andReturn().getResponse();
  var result=mapper.readTree(response.getContentAsByteArray());
  assertEquals(role,result.path("role").asString());
  String token=result.path("token").asString();
  var decoded=decoder.decode(token);
  assertEquals("HS256",decoded.getHeaders().get("alg").toString());
  assertEquals("7",decoded.getSubject());
  assertEquals(List.of(role),decoded.getClaimAsStringList("roles"));
  return token;
 }

 @Test void realJwtFilterDistinguishesAdministratorAndViewer() throws Exception {
  var ops=MockMvcBuilders.standaloneSetup(new Ops(db,null)).addFilters(security).build();
  String viewer=login("Viewer"),admin=login("Administrator");
  ops.perform(get("/ops/users")).andExpect(status().isUnauthorized());
  ops.perform(get("/ops/users").header("Authorization","Bearer "+viewer)).andExpect(status().isForbidden());
  ops.perform(get("/ops/users").header("Authorization","Bearer "+admin)).andExpect(status().isOk());
  mvc.perform(get("/users/me").header("Authorization","Bearer "+viewer)).andExpect(status().isOk());
 }

 @Test void rejectsInvalidLoginAndInvalidBearer() throws Exception {
  mvc.perform(post("/users/login").contentType(MediaType.APPLICATION_JSON)
   .content(mapper.writeValueAsBytes(Map.of("name","absent","password",UUID.randomUUID().toString()))))
   .andExpect(status().isUnauthorized());
  mvc.perform(get("/users/me").header("Authorization","Bearer invalid")).andExpect(status().isUnauthorized());
 }

 @Test void observabilityAndOpenApiInitializeInServletContext() throws Exception {
  assertNotNull(context.getBean(RestClient.Builder.class));
  assertEquals("http://jaeger:4318/v1/traces",env.getProperty("management.opentelemetry.tracing.export.otlp.endpoint"));
  assertEquals("true",env.getProperty("management.metrics.distribution.percentiles-histogram.http.server.requests"));
  mvc.perform(get("/actuator/health")).andExpect(status().isOk());
  var metrics=mvc.perform(get("/actuator/prometheus")).andExpect(status().isOk()).andReturn().getResponse();
  assertTrue(metrics.getContentAsString().contains("jvm_memory_used_bytes"));
  var spec=mvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn().getResponse();
  assertTrue(mapper.readTree(spec.getContentAsByteArray()).at("/paths/~1users~1login/post").isObject());
 }

 @Test void incidentIdentityAndOriginalFlywayScriptsArePreserved() throws Exception {
  assertTrue(context.getBeansOfType(javax.sql.DataSource.class).isEmpty());
  assertEquals("incidents",Incident.class.getAnnotation(Table.class).name());
  var id=Incident.class.getField("id");
  assertTrue(id.isAnnotationPresent(Id.class));
  assertEquals(GenerationType.IDENTITY,id.getAnnotation(GeneratedValue.class).strategy());
  assertEquals(Instant.class,Incident.class.getField("resolved").getType());
  var pins=Map.of("V1__schema.sql","d26f5608eae2625e94201169112d41512dec5932afc139c93aeb85a9cd2af8db",
                  "V2__trials.sql","d79305f7bd149450fbf17e7383a2975ac04d636bfd4be65be8b503e5c0cd2b66");
  for(var pin:pins.entrySet()){
   var script=new ClassPathResource("db/migration/"+pin.getKey()).getContentAsString(StandardCharsets.UTF_8);
   byte[] normalized=script.replace("\r\n","\n").getBytes(StandardCharsets.UTF_8);
   assertEquals(pin.getValue(),HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(normalized)));
  }
 }
}
