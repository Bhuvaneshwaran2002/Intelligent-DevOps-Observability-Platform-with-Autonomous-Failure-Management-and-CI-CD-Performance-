# Offline contract checks. Load only pure helpers, never execute the live entry points.
$ErrorActionPreference='Stop'
foreach($file in 'generate-normal-traffic','verify-live'){
 $errors=$null
 $ast=[Management.Automation.Language.Parser]::ParseFile((Resolve-Path "$PSScriptRoot/../scripts/$file.ps1"),[ref]$null,[ref]$errors)
 if($errors.Count){throw "$file syntax"}
 foreach($fn in $ast.FindAll({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst]},$true)){
  if($fn.Name -in 'Test-TraceEdge','Measure-Prometheus','Record-Check','Check-Value'){
   . ([scriptblock]::Create($fn.Extent.Text))
  }
 }
}
$trace='{"processes":{"a":{"serviceName":"api-gateway"},"b":{"serviceName":"product-service"}},"spans":[{"processID":"a","spanID":"1"},{"processID":"b","spanID":"2","references":[{"refType":"CHILD_OF","spanID":"1"}]}]}'|ConvertFrom-Json
if(!(Test-TraceEdge $trace api-gateway product-service)){throw 'Missing parent'}
if(Test-TraceEdge $trace product-service api-gateway){throw 'Inverted relationship'}
$services='api-gateway','product-service','order-service','user-service','payment-service'
$results=New-Object Collections.Generic.List[object]
function Read-Local($path){
 if($path -notlike '9090/api/v1/query?time=*'){throw 'Unexpected route'}
 $query=[uri]::UnescapeDataString($path)
 if($query -match 'http_server' -and $query -notmatch 'uri!~"/actuator'){throw 'Actuator included'}
 return @{status='success';data=@{result=@(@{metric=@{service='api-gateway'};value=@(1,'0')},@{metric=@{service='product-service'};value=@(1,'NaN')})}}
}
$NormalTraffic=$false
Measure-Prometheus
if($results.Count -ne 55 -or @($results|Where-Object Status -eq PASS).Count -ne 11 -or @($results|Where-Object Status -eq BLOCKED).Count -ne 44){throw 'Missing and finite samples conflated'}
$NormalTraffic=$true
$results.Clear()
Measure-Prometheus
if(@($results|Where-Object Status -eq FAIL).Count -ne 46){throw 'Zero traffic accepted'}
'Offline verification contracts passed'
# Exercise a copy with the web cmdlet replaced. No requests leave this test process.
& {
 function Invoke-WebRequest {
  param($Uri,$Method,$TimeoutSec,$MaximumRedirection,$UseBasicParsing,$Headers,$ErrorAction,$Body,$ContentType)
  if($Uri -eq 'http://127.0.0.1:8080/users/login' -and $Method -eq 'POST'){return @{StatusCode=200;Content='{"token":"offline-fixture"}'}}
  if($Method -ne 'GET' -or $Uri -notmatch '^http://127\.0\.0\.1:8080/(users/me|products|orders|payments)$' -or !$Headers['X-Correlation-ID']){throw 'Invalid contract'}
  return @{StatusCode=200;Content='[]'}
 }
 $prior=$env:ADMIN_PASSWORD
 try {
  $env:ADMIN_PASSWORD='offline-'+[guid]::NewGuid().ToString('N')
  $copy=Join-Path $PSScriptRoot ('../.verify/contract-'+[guid]::NewGuid().ToString('N')+'/scripts')
  New-Item -ItemType Directory -Path $copy -Force | Out-Null
  Copy-Item -LiteralPath "$PSScriptRoot/../scripts/generate-normal-traffic.ps1" -Destination $copy
  & "$copy/generate-normal-traffic.ps1" -DurationSeconds 2 -RequestsPerSecond 3 | Out-Null
  $rows=Import-Csv (Get-ChildItem "$copy/../.verify/traffic-*/requests.csv").FullName
  if(($rows.Path|Sort-Object -Unique).Count -ne 5 -or ($rows.Correlation|Sort-Object -Unique).Count -ne $rows.Count -or ($rows|ConvertTo-Json) -match 'offline-'){throw 'Traffic fixture failed'}
  "Offline read-only generator check passed, rows=$($rows.Count)"
 } finally {$env:ADMIN_PASSWORD=$prior}
}
