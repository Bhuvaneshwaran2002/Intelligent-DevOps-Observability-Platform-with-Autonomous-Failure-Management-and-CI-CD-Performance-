package lab;
import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;

@Entity @Table(name="incidents")
class Incident {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
 public String service;
 public String state;
 public String severity;
 public Instant created;
 public Instant resolved;
}
interface IncidentRepository extends JpaRepository<Incident,Long>{
 long countByResolvedIsNull();
}
