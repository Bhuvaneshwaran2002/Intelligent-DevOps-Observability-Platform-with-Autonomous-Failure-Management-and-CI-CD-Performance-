import javax.tools.*;
import com.sun.source.util.JavacTask;
import java.nio.file.*;
import java.util.*;
class Syntax {
 public static void main(String[] args)throws Exception{
  var compiler=ToolProvider.getSystemJavaCompiler();
  var errors=new DiagnosticCollector<JavaFileObject>();
  try(var files=compiler.getStandardFileManager(errors,null,null);var paths=Files.walk(Path.of("platform-backend/src"))){
   var sources=paths.filter(p->p.toString().endsWith(".java")).toList();
   var task=(JavacTask)compiler.getTask(null,files,errors,null,null,files.getJavaFileObjectsFromPaths(sources));
   task.parse();
   errors.getDiagnostics().forEach(System.err::println);
   if(!errors.getDiagnostics().isEmpty())throw new AssertionError();
   System.out.println(sources.size()+" Java sources parsed (syntax only)");
  }
 }
}
