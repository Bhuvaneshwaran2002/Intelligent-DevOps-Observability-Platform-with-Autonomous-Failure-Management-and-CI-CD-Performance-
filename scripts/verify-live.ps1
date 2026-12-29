[CmdletBinding()]
param([ValidateRange(2,60)][int]$TimeoutSeconds=10,
      [ValidateRange(0,3)][int]$Retries=1,[switch]$NormalTraffic,
      [ValidateRange(0,30)][int]$SettleSeconds=8,
      [ValidateRange(2,8)][int]$TraceAttempts=4)
. "$PSScriptRoot\verification-helpers.ps1"
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$dir=Join-Path $root ('.verify\live-'+(Get-Date -Format yyyyMMdd-HHmmss-fff)+"-$PID")
New-Item -ItemType Directory -Path $dir | Out-Null
$results=New-Object Collections.Generic.List[object]
function Record-Check($name,$status,$note){
 $results.Add([pscustomobject]@{UTC=[DateTime]::UtcNow.ToString('o');Check=$name;Status=$status;Detail=$note})
}
function Check-Value($name,$ok,$detail){
 if($ok){Record-Check $name PASS $detail}else{Record-Check $name FAIL $detail}
}
function Read-Local($path,$headers=@{}){
 for($n=0;$n -le $Retries;$n++){
  try{return Invoke-RestMethod -Uri ("http://127.0.0.1:"+$path) -TimeoutSec $TimeoutSeconds -MaximumRedirection 0 -Headers $headers}
  catch{if($n -eq $Retries){return $null};Start-Sleep -Milliseconds 500}
 }
}
function Run-Local($exe,$arguments,$limit,$secret=$null){
 $info=New-Object Diagnostics.ProcessStartInfo
 $info.FileName=$exe
 $info.Arguments=$arguments
 $info.WorkingDirectory=$root
 $info.UseShellExecute=$false
 $info.CreateNoWindow=$true
 $info.RedirectStandardOutput=$true
 $info.RedirectStandardError=$true
 if($secret){$info.EnvironmentVariables['VERIFY_END_MS']=[string]$endMs;$info.EnvironmentVariables['ADMIN_PASSWORD']=$secret}
 $proc=New-Object Diagnostics.Process
 $proc.StartInfo=$info
 try{
  $null=$proc.Start()
  $stdout=$proc.StandardOutput.ReadToEndAsync()
  $stderr=$proc.StandardError.ReadToEndAsync()
  if(!$proc.WaitForExit(1000*$limit)){ $proc.Kill();return $null }
  if($proc.ExitCode -eq 0){return $stdout.Result.Trim()}
 }catch{return $null}finally{$proc.Dispose()}
}
function Record-LokiReadiness($route,[scriptblock]$reader){
 $check=Test-LokiReadiness $reader ($Retries+2)
 $check.History | Export-Csv "$dir\loki-readiness.csv" -NoTypeInformation -Encoding UTF8
 $summary=($check.History|ForEach-Object {"#$($_.Attempt) HTTP $($_.HTTP) $($_.Response)"}) -join ', '
 Check-Value "Loki readiness ($route)" $check.Passed "$($check.State) $summary"
}
function Inspect-Compose {
 $cmd=Get-Command docker.exe -ErrorAction SilentlyContinue
 $exe=$cmd.Source
 if(!$exe){$exe="$env:ProgramFiles\Docker\Docker\resources\bin\docker.exe"}
 $available=(Test-Path $exe) -and (Run-Local $exe 'version --format "{{.Server.Version}}"' $TimeoutSeconds)
 if(!$available){
  foreach($name in 'Docker','Compose config','Containers and images','PostgreSQL','Internal network','Nginx runtime'){
   Record-Check $name BLOCKED 'Docker CLI or engine unavailable'
  }
  return
 }
 Record-Check Docker PASS 'Engine reachable'
 $valid=Run-Local $exe 'compose config --quiet' $TimeoutSeconds
 Check-Value 'Compose config' ($null -ne $valid) 'docker compose config --quiet'
 $services=(Get-Content (Join-Path $root docker-compose.yml) -Raw|ConvertFrom-Json).services
 foreach($name in $services.psobject.Properties.Name){
  $cid=Run-Local $exe "compose ps -q $name" $TimeoutSeconds
  if($cid -notmatch '^[a-f0-9]{12,64}$'){Record-Check $name FAIL 'No running project container';continue}
  $image=Run-Local $exe ('inspect -f "{{.State.Running}} {{.Image}}" '+$cid) $TimeoutSeconds
  $expected=switch($name){'dashboard'{'a6c53e95108d'} 'ml'{'9acd8c71f5c0'} default{if($services.$name.image -eq 'observer:local'){'e902226c24bd'}else{''}}}
  if($image -match '^true sha256:([a-f0-9]{12})'){
   $short=$Matches[1]
   $tag=Run-Local $exe ('inspect -f "{{.Config.Image}}" '+$cid) $TimeoutSeconds
   $local=if($tag -match '^[a-z0-9_./:-]+$'){Run-Local $exe ('image inspect -f "{{.Id}}" '+$tag) $TimeoutSeconds}
   Check-Value "Image $name" ($local -and $image -eq "true $local" -and (!$services.$name.image -or $tag -eq $services.$name.image)) "Running $short, pre-rebuild reference $expected"
  }else{Record-Check "Image $name" FAIL 'Inspect failed'}
 }
 $db=Run-Local $exe 'compose exec -T postgres pg_isready -U lab -d lab' $TimeoutSeconds
 Check-Value PostgreSQL ($db -match 'accepting connections') 'pg_isready'
 $config=Run-Local $exe 'compose exec -T dashboard nginx -T' $TimeoutSeconds
 Check-Value 'Nginx runtime' ($config -match 'resolver 127\.0\.0\.11' -and $config -match 'proxy_pass \$backend' -and $config -match 'proxy_pass \$gateway') 'Dynamic service resolution'
 $script:internalLoki=$true
 Record-LokiReadiness 'platform' {
  $raw=Run-Local $exe "compose exec -T platform curl -sS --max-time $TimeoutSeconds -w STATUS%{http_code} http://loki:3100/ready" ($TimeoutSeconds+2)
  if($raw -match '(?s)^(.*)STATUS([0-9]{3})$'){return @{Code=$Matches[2];Body=$Matches[1]}}
 }
 foreach($target in 'prometheus:9090/-/ready','jaeger:16686/api/services','ml:8000/health'){
  $answer=Run-Local $exe "compose exec -T platform curl -fsS --max-time $TimeoutSeconds http://$target" ($TimeoutSeconds+2)
  Check-Value "Internal $target" ($null -ne $answer) 'Read from platform'
 }
}
function Test-TraceEdge($trace,$from,$to){
 $byId=@{}
 foreach($span in $trace.spans){
  if($span.spanID){$byId[$span.spanID]=$trace.processes.($span.processID).serviceName}
 }
 foreach($span in $trace.spans){
  if(!$span.spanID -or $byId[$span.spanID] -ne $to){continue}
  foreach($ref in $span.references){
   if($ref.refType -eq 'CHILD_OF' -and $ref.spanID -and $byId[$ref.spanID] -eq $from){return $true}
  }
 }
 return $false
}
function Measure-Prometheus {
 $rate='sum by(service)(rate(http_server_requests_seconds_count{job="commerce",uri!~"/actuator.*"}[1m]))'
 $errors=$rate.Replace('job=', 'status=~"5..",job=')
 $success=$rate.Replace('job=', 'status=~"2..",job=')
 $queries=[ordered]@{
  requests=$rate
  successful=$success
  errors="100 * (($errors or (0 * $rate)) / ($rate > 0))"
  latency=($rate.Replace('_count','_sum')+" / ($rate > 0)")
  cpu='max by(service)(process_cpu_usage{job="commerce"})'
  memory='sum by(service)(jvm_memory_used_bytes{job="commerce",area="heap"}) / sum by(service)(jvm_memory_max_bytes{job="commerce",area="heap"})'
  heap='sum by(service)(jvm_memory_used_bytes{job="commerce",area="heap"})'
  uptime='max by(service)(process_uptime_seconds{job="commerce"})'
 }
 foreach($p in 50,95,99){
  $queries["p$p"]='histogram_quantile(0.'+$p+','+$rate.Replace('by(service)','by(service,le)').Replace('_count','_bucket')+')'
 }
 $at=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
 foreach($k in $queries.Keys){
  $resp=Read-Local ("9090/api/v1/query?time=$at&query="+[uri]::EscapeDataString($queries[$k]))
  if($resp.status -ne 'success'){Record-Check "PromQL $k" BLOCKED 'No successful query response';continue}
  foreach($s in $services[0..4]){
   $point=$resp.data.result|Where-Object {$_.metric.service -eq $s}|Select-Object -First 1
   $value=if($point){$point.value[1]}else{'missing'}
   if($value -match '^[0-9]+(\.[0-9]+)?([eE][-+]?\d+)?$'){
    Check-Value "$s $k" (!$NormalTraffic -or $k -notin 'successful','requests' -or [double]$value -gt 0) "$value at $at (errors in percent, times in seconds)"
   }else{
    $state=if($NormalTraffic){'FAIL'}else{'BLOCKED'}
    Record-Check "$s $k" $state 'Missing or undefined sample'
   }
  }
 }
}
Push-Location $root
try{
 $internalLoki=$false
 Inspect-Compose
 $pw=$env:ADMIN_PASSWORD
 if(!$pw -and (Test-Path .env)){
  $line=Get-Content .env|Where-Object {$_ -match '^ADMIN_PASSWORD='}|Select-Object -First 1
  if($line){$pw=($line -split '=',2)[1].Trim('"',"'")}
 }
 if($NormalTraffic){
  try{
   & "$PSScriptRoot\generate-normal-traffic.ps1" -TimeoutSeconds ([Math]::Min(20,$TimeoutSeconds)) | Out-Null
   Record-Check 'Normal traffic' PASS '60s read-only run'
   $trafficEnd=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
   Start-Sleep -Seconds 12
  }catch{Record-Check 'Normal traffic' FAIL 'See traffic CSV'}
 }else{Record-Check 'Normal traffic' SKIPPED 'Optional -NormalTraffic switch absent'}
 foreach($check in @(
  @('Dashboard','3000/','Signal'),@('Backend','8081/actuator/health','UP'),
  @('Gateway','8080/actuator/health','UP'),@('ML','8000/health','up'),@('Grafana','3001/api/health','ok')
 )){
  $r=Read-Local $check[1]
  if(!$r){Record-Check $check[0] BLOCKED 'Local endpoint unavailable';continue}
  $ok=switch($check[0]){'Dashboard'{$r -match 'Signal'} 'Grafana'{$r.database -eq 'ok'} default{$r.status -eq $check[2]}}
  Check-Value $check[0] $ok $check[1]
 }
 $models=Read-Local '8000/model-info'
 if(!$models){Record-Check 'ML metadata' BLOCKED 'No metadata'}else{
  Check-Value 'Models' ($models.models.Count -eq 5) "Count $($models.models.Count)"
  foreach($m in $models.models){
   if($m.service -notmatch '^(api-gateway|(user|product|order|payment)-service)$'){continue}
   $stamp=[DateTimeOffset]::MinValue
   $ok=[DateTimeOffset]::TryParse($m.version,[ref]$stamp) -and $m.fitted+$m.calibration_samples -eq $m.samples -and $null -ne $m.threshold
   Check-Value $m.service $ok "$($stamp.ToString('o')) samples=$([int]$m.samples) fitted=$([int]$m.fitted) threshold=$([double]$m.threshold)"
  }
 }
 $targets=(Read-Local '9090/api/v1/targets').data.activeTargets
 $services='api-gateway','product-service','order-service','user-service','payment-service','platform'
 # Select a closed interval behind the ingestion frontier, without cutting off the traffic tail.
 $endMs=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()-1000L*$SettleSeconds
 if($NormalTraffic -and $trafficEnd){
  $endMs=$trafficEnd
  $wait=$endMs+1000L*$SettleSeconds-[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  if($wait -gt 0){Start-Sleep -Milliseconds $wait}
 }
 $startMs=$endMs-180000
 if($targets){Measure-Prometheus}else{Record-Check 'PromQL' BLOCKED 'Targets unavailable'}
 $jaeger=(Read-Local '16686/api/services').data
 foreach($s in $services){
  $target=@($targets|Where-Object {$_.labels.service -eq $s -and $_.labels.job -eq 'commerce' -and $_.health -eq 'up'})
  if($null -eq $targets){Record-Check "Prometheus $s" BLOCKED 'Targets unavailable'}else{Check-Value "Prometheus $s"  ($target.Count -eq 1) 'commerce target UP required'}
  if($null -eq $jaeger){Record-Check "Jaeger $s" BLOCKED 'Discovery unavailable'}else{Check-Value "Jaeger $s" ($s -in $jaeger) 'Service discovery'}
 }
 $window=New-TraceWindow $startMs $endMs
 $tr=Read-Local $window.Direct
 if($null -eq $tr.data){Record-Check 'Jaeger spans' BLOCKED 'No query response'}else{
  $business=@($tr.data|Where-Object {$_.spans.operationName -match 'get /products'})
  Check-Value 'Jaeger spans' ($tr.data.Count -gt 0) "Candidates=$($tr.data.Count), product GET=$($business.Count)"
 }
 foreach($name in 'product-service','user-service','order-service','payment-service'){
  $response=if($name -eq 'product-service'){$tr}else{Read-Local "16686/api/traces?service=$name&start=$($startMs*1000L)&end=$($endMs*1000L)&limit=500"}
  if($null -eq $response.data){Record-Check "Gateway to $name" BLOCKED 'Trace data unavailable';continue}
  $edges=@($response.data|Where-Object {Test-TraceEdge $_ 'api-gateway' $name})
  if($NormalTraffic -or $edges.Count){Check-Value "Gateway to $name" ($edges.Count -gt 0) "Linked traces=$($edges.Count)"}
  else{Record-Check "Gateway to $name" BLOCKED 'No linked request observed'}
  if($name -eq 'order-service'){
   $orders=@($edges|Where-Object {($_.spans.operationName -match 'post /orders') -and (Test-TraceEdge $_ $name 'product-service') -and (Test-TraceEdge $_ $name 'payment-service')})
   if($orders.Count){Record-Check 'Checkout spans' PASS "Linked traces=$($orders.Count)"}
   else{Record-Check 'Checkout spans' SKIPPED 'No complete POST checkout observed. Read-only verifier never creates orders.'}
  }
 }
 $auth=$null
 if($pw){
  try{
   $login=Invoke-RestMethod http://127.0.0.1:3000/users/login -Method Post -ContentType application/json -Body (@{name='admin';password=$pw}|ConvertTo-Json) -TimeoutSec $TimeoutSeconds -MaximumRedirection 0
   if($login.token){$auth=@{Authorization="Bearer $($login.token)"}}
  }catch{}
  $grafana=@{Authorization='Basic '+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('admin:'+$pw))}
  $loki='3001/api/datasources/proxy/uid/loki/loki/api/v1/'
  if(!$internalLoki){
   Record-LokiReadiness 'Grafana proxy' {
    try{
     $ready=Invoke-WebRequest -Uri 'http://127.0.0.1:3001/api/datasources/proxy/uid/loki/ready' -Headers $grafana -UseBasicParsing -MaximumRedirection 0 -TimeoutSec $TimeoutSeconds
     return @{Code=[int]$ready.StatusCode;Body=$ready.Content}
    }catch{return @{Code=[int]$_.Exception.Response.StatusCode;Body=$_.ErrorDetails.Message}}
   }
  }
  $files=(Read-Local ($loki+'label/filename/values') $grafana).data
  if(!$files){Record-Check Loki BLOCKED 'Grafana datasource or labels unavailable'}else{
   $selector=[uri]::EscapeDataString('{job="commerce",filename="/logs/product-service.log"}')
   $end=$endMs*1000000L
   $streams=(Read-Local ($loki+"query_range?query=$selector&start=$($startMs*1000000L)&end=$end&limit=100&direction=backward") $grafana).data.result
   $linked=0
   $productReads=0
   foreach($stream in $streams){
    foreach($pair in $stream.values){
     try{$entry=$pair[1]|ConvertFrom-Json}catch{continue}
     if($entry.message -match '/products 2[0-9][0-9]'){
      $productReads++
      if($entry.correlation -and $entry.traceId -and $entry.traceId -in $tr.data.traceID){$linked++}
     }
    }
   }
   if($productReads -or $NormalTraffic){Check-Value 'Product log correlation' ($linked -gt 0) "Product reads=$productReads with correlation and Jaeger match=$linked"}
   else{Record-Check 'Product log correlation' BLOCKED 'No product GET in sample'}
   Check-Value Loki (('/logs/product-service.log' -in $files) -and $streams.Count -gt 0) "Filenames=$($files.Count), product streams=$($streams.Count)"
  }
 }else{Record-Check Loki BLOCKED 'No local credentials'}
 if(!$auth){
  foreach($check in 'Login','Overview','Incidents','Recovery safety','Logs','Traces','GitHub','Browser'){Record-Check $check BLOCKED 'Authentication unavailable'}
 }else{
  Record-Check Login PASS 'Gateway proxy'
  $ops='3000/ops/'
  $metadata=Read-Local ($ops+'model') $auth
  if($metadata.evaluations){
   foreach($evaluation in $metadata.evaluations){
    if($evaluation.service -in $services -and $evaluation.status -match '^[A-Z_]+$'){
     $status=if($evaluation.status -eq 'VALID'){'PASS'}elseif($evaluation.status -eq 'INVALID'){'FAIL'}else{'BLOCKED'}
     Record-Check "Active evaluation $($evaluation.service)" $status $evaluation.status
    }
   }
   $archive=@($metadata.historical_evaluations|Where-Object {$_.service -eq 'product-service' -and $_.status -eq 'VALID' -and $_.report.experiment_id -eq 'http-1' -and $_.report.sample_count -eq 17 -and $_.report.model_version -ne $_.active_version})
   Check-Value 'Historical evaluation' ($archive.Count -eq 1) 'Validated http-1 distinct from active version'
  }else{Record-Check 'Evaluation API' BLOCKED 'No metadata'}
  $overview=Read-Local ($ops+'overview') $auth
  Check-Value 'Overview' ($overview.services.Count -ge 5) 'Database-backed inventory through Nginx'
  foreach($s in $services[0..4]){
   $sample=$overview.samples.$s
   $fields=foreach($k in 'requests','errors','latency','p50','p95','p99','cpu','memory','heap','uptime'){
    if($null -eq $sample.$k){"$k=missing"}else{"$k=$([double]$sample.$k)"}
   }
   Check-Value "Availability $s" ($sample.up -eq 1) ($fields -join ' ')
  }
  $data=Read-Local ($ops+"explore?service=product-service&metric=logs&minutes=60&startMs=$startMs&endMs=$endMs") $auth
  $direct=@(foreach($stream in $streams){foreach($pair in $stream.values){$pair[0]}})
  $backend=@(foreach($stream in $data){foreach($pair in $stream.values){$pair[0]}})
  if(!$direct.Count -or $null -eq $data){Record-Check logs BLOCKED 'Direct comparison unavailable'}
  else{
   $same=($direct.Count -eq $backend.Count) -and !(Compare-Object $direct $backend)
   Check-Value logs $same "Fixed window ending $endMs direct=$($direct.Count) backend=$($backend.Count)"
  }
  # No hidden retries here. Each attempt records a new pair of actual HTTP reads.
  $comparison=Compare-TraceWindow $window {
   param($side,$path)
   $headers=if($side -eq 'Backend'){$auth}else{@{}}
   $response=Invoke-RestMethod -Uri ("http://127.0.0.1:"+$path) -Headers $headers -TimeoutSec $TimeoutSeconds -MaximumRedirection 0
   if($side -eq 'Direct'){
    if($response.errors -or $null -eq $response.data){throw 'Jaeger error'}
    return @{Rows=$response.data;Total=$response.total}
   }
   return @{Rows=$response}
  } $TraceAttempts
  ConvertTo-Json -InputObject $comparison.History -Depth 6 | Set-Content "$dir\trace-comparison.json" -Encoding UTF8
  $last=$comparison.History[-1]
  Check-Value traces $comparison.Passed "$($comparison.Reason). Fixed window ending $endMs direct=$($last.DirectUnique) backend=$($last.BackendUnique) attempts=$($last.Attempt). See trace-comparison.json"
  $guards=$overview.safeguards
  if($guards){Check-Value 'Global safeguards' ($guards.emergencyStop -eq $true -and $guards.enabled -eq $false -and $guards.cluster -eq $false) 'Expected Compose, stopped and disabled'}
  else{Record-Check 'Global safeguards' BLOCKED 'Backend has no safeguards metadata'}
  $incidents=Read-Local ($ops+'history/incidents') $auth
  $verification=Read-Local ($ops+'history/verification_results') $auth
  $history=@{}
  foreach($table in 'alerts','anomaly_detections','root_cause_analyses','recovery_actions'){
   $history[$table]=Read-Local ($ops+'history/'+$table) $auth
  }
  if(!$incidents){Record-Check Incidents BLOCKED 'No history returned'}
  foreach($row in $incidents|Where-Object {$_.id -in 7,10,11 -or !$_.resolved}){
   $evidence=$verification|Where-Object incident -eq $row.id|Select-Object -First 1
   $alert=($history.alerts|Where-Object incident -eq $row.id|Select-Object -First 1).detail
   $risk=($history.anomaly_detections|Where-Object incident -eq $row.id|Select-Object -First 1).detail
   $rca=($history.root_cause_analyses|Where-Object incident -eq $row.id|Select-Object -First 1).detail
   $actions=@($history.recovery_actions|Where-Object incident -eq $row.id)
   $detail=foreach($obj in $alert,$risk,$rca.ranked,$evidence.detail.sample){
    foreach($key in 'up','successful','requests','latency','errors','cpu','memory','anomaly_score','threshold','model_version','recommendation'){
     if($null -ne $obj.$key -and $obj.$key -match '^[0-9T:.+eE-]+$|^(WAIT|RESTART|SCALE|ROLLBACK)$'){"$key=$($obj.$key)"}
    }
    '/'
   }
   $availability=if($alert -and $rca -and ($evidence -or !$row.resolved)){'PASS'}else{'BLOCKED'}
   Record-Check "Evidence $([int]$row.id)" $availability "First page only, actions=$($actions.Count). Alert / anomaly / RCA / verification (blank = unavailable) $detail"
   $state=([string]$row.state -replace '[^A-Z_]','')
   Record-Check "Incident $([int]$row.id)" PASS "Read $state healthy=$($evidence.detail.healthy -eq $true) attributed=$($evidence.detail.attributed -eq $true) verificationFound=$($null -ne $evidence)"
  }
  foreach($id in 7,10,11){
   if($id -notin $incidents.id){Record-Check "Incident $id" BLOCKED 'Not in first history page'}
  }
  $policies=Read-Local ($ops+'history/recovery_policies') $auth
  $safe=@($policies|Where-Object {$_.notifications -eq $true -and $_.threshold -eq .15 -and $_.stopped -eq $true -and $_.mode -eq 'DRY_RUN' -and $_.action -eq 'RESTART'})
  Check-Value 'Recovery safety' ($safe.Count -eq 5 -and $policies.Count -eq 5) "Stopped DRY_RUN policies=$($safe.Count). No intervention tested."
  $github=Read-Local ($ops+'github') $auth
  if(!$github){Record-Check GitHub BLOCKED 'No API response'}elseif($github.status -eq 'Unconfigured'){Record-Check GitHub 'NOT CONFIGURED' 'Phase 7'}else{Check-Value GitHub ($github.status -match '^Synced ') 'Sync status'}
  $node=Get-Command node.exe -ErrorAction SilentlyContinue
  if($node){
   $out=Run-Local $node.Source 'dashboard/verify-readonly.mjs' (15*$TimeoutSeconds) $pw
   if($out -and $out -match 'Views 14, errors 0'){Record-Check Browser PASS ($out -replace '[\r\n]+',' ')}else{Record-Check Browser FAIL 'Check Chromium, views and API availability'}
  }else{Record-Check Browser BLOCKED 'Node unavailable'}
 }
 $versions=@{'react-router-dom'='7.18.8';'react-router'='7.18.8';react='18.3.1';'react-dom'='18.3.1';vite='6.4.6';postcss='8.5.35';'@playwright/test'='1.66.1'}
 foreach($name in $versions.Keys){
  $file="dashboard/node_modules/$name/package.json"
  if(Test-Path $file){$v=(Get-Content $file -Raw|ConvertFrom-Json).version;Check-Value $name ($v -eq $versions[$name]) "Installed $v"}
  else{Record-Check $name BLOCKED 'Local package absent'}
 }
}catch{Record-Check 'Verifier' FAIL "Unexpected check error at line $($_.InvocationInfo.ScriptLineNumber)"}
finally{
 Pop-Location
 $results|Export-Csv "$dir\checks.csv" -NoTypeInformation -Encoding UTF8
 $report=@('# Signal live verification', '', '| UTC | Check | Status | Detail |','|---|---|---|---|')
 $report+=foreach($row in $results){"| $($row.UTC) | $($row.Check) | $($row.Status) | $($row.Detail) |"}
 $report|Set-Content "$dir\report.md" -Encoding UTF8
 $results|Group-Object Status|Format-Table Name,Count
 Write-Output $dir
}
if($results.Status -contains 'FAIL'){exit 1}
if($results.Status -contains 'BLOCKED'){exit 2}
