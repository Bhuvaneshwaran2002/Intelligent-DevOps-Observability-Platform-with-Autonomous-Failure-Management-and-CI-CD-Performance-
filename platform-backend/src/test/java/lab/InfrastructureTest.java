package lab;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import java.util.Map;
class InfrastructureTest {
 @Test void composeDoesNotOpenCredentials(){
  var s=Infrastructure.snapshot(false,r->{throw new AssertionError("Unexpected cluster call");},Map.of());
  assertEquals("Docker Compose",s.get("mode"));assertFalse(s.containsKey("pods"));
 }
 @Test void endpointNeverRequiresCluster()throws Exception{
  MockMvcBuilders.standaloneSetup(new Ops(null,null)).build().perform(get("/ops/infra"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.mode").exists()).andExpect(jsonPath("$.status").exists());
 }
 @Test void missingMount(){
  var s=Infrastructure.snapshot(true,r->{throw new java.nio.file.NoSuchFileException("namespace");},Map.of());
  assertEquals("Unavailable",s.get("status"));
 }
 @Test void partialInventoryDoesNotExposeEnv(){
  var s=Infrastructure.snapshot(true,r->{
   if(r.equals("deployments"))throw new SecurityException();
   return new ObjectMapper().readTree("""
    {"items":[{"metadata":{"name":"p"},"spec":{"nodeName":"n","containers":[{"name":"c","env":["PRIVATE"]}]},"status":{"containerStatuses":[{"name":"c","restartCount":3}]}}]}
    """);
  },Map.of());
  assertEquals("Partial",s.get("status"));assertTrue(s.toString().contains("restarts=3"));assertFalse(s.toString().contains("PRIVATE"));
 }
}
