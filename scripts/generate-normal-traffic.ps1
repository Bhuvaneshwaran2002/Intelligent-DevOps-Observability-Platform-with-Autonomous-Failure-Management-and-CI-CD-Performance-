[CmdletBinding()]
param(
 [ValidateRange(1,600)][int]$DurationSeconds=60,
 [ValidateRange(0.1,5)][double]$RequestsPerSecond=1,
 [ValidateRange(1,20)][int]$TimeoutSeconds=5,
 [switch]$CreateDemoOrder
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$dir=Join-Path $root ('.verify\traffic-'+(Get-Date -Format yyyyMMdd-HHmmss-fff)+"-$PID")
New-Item -ItemType Directory -Path $dir | Out-Null
$base='http://127.0.0.1:8080'
$rows=New-Object Collections.Generic.List[object]
function Invoke-BusinessRequest($method,$path,$body=$null){
 $start=[DateTime]::UtcNow
 $timer=[Diagnostics.Stopwatch]::StartNew()
 $status=0
 $correlation=[guid]::NewGuid().ToString('N')
 $headers['X-Correlation-ID']=$correlation
 $options=@{Uri=$base+$path;Method=$method;TimeoutSec=$TimeoutSeconds;MaximumRedirection=0;UseBasicParsing=$true;Headers=$headers;ErrorAction='Stop'}
 if($null -ne $body){$options.Body=ConvertTo-Json $body -Compress;$options.ContentType='application/json'}
 try {
  $response=Invoke-WebRequest @options
  $status=[int]$response.StatusCode
  return ($response.Content | ConvertFrom-Json)
 } catch {
  if($_.Exception.Response){$status=[int]$_.Exception.Response.StatusCode}
 } finally {
  $rows.Add([pscustomobject]@{UTC=$start.ToString('o');Correlation=$correlation;Method=$method;Path=$path;Status=$status;Milliseconds=$timer.ElapsedMilliseconds;Success=($status -ge 200 -and $status -lt 300)})
 }
}
$headers=@{}
try {
 $pw=$env:ADMIN_PASSWORD
 if(!$pw){$pw=((Get-Content (Join-Path $root '.env') | Where-Object {$_ -match '^ADMIN_PASSWORD='}) -split '=',2)[1].Trim('"',"'")}
 if(!$pw){throw 'Local authentication is not configured.'}
 $login=Invoke-BusinessRequest POST /users/login @{name='admin';password=$pw}
 if(!$login.token){throw 'Local authentication failed.'}
 $headers=@{Authorization="Bearer $($login.token)"}
 if($CreateDemoOrder){
  # A separate new customer and single-use catalog item. No retries or cleanup.
  $name='demo_'+[guid]::NewGuid().ToString('N')
  $item=Invoke-BusinessRequest POST /products @{name=$name;price=1;stock=1}
  if(!$item.id -or $item.name -ne $name){throw 'Demo product unavailable.'}
  $headers=@{}
  $buyer=@{name=$name;password=[guid]::NewGuid().ToString('N')}
  $registered=Invoke-BusinessRequest POST /users/register $buyer
  if($registered.name -ne $name){throw 'Demo account unavailable.'}
  $session=Invoke-BusinessRequest POST /users/login $buyer
  if(!$session.token){throw 'Demo login failed.'}
  $headers=@{Authorization="Bearer $($session.token)"}
  $payment=Invoke-BusinessRequest POST ("/orders?product="+[long]$item.id)
  if($payment.status -ne 'PAID'){throw 'Demo checkout did not confirm payment.'}
 }
 $paths='/products','/orders','/payments','/users/me'
 $clock=[Diagnostics.Stopwatch]::StartNew()
 $n=0
 # One in-flight request. Do not catch up with bursts after a slow response.
 while($clock.Elapsed.TotalSeconds -lt $DurationSeconds){
  $next=$clock.Elapsed.TotalMilliseconds+1000/$RequestsPerSecond
  $null=Invoke-BusinessRequest GET $paths[($n%4)]
  $n++
  $wait=[Math]::Min($next,1000.0*$DurationSeconds)-$clock.Elapsed.TotalMilliseconds
  if($wait -gt 0){Start-Sleep -Milliseconds ([Math]::Ceiling($wait))}
 }
} finally {
 $rows | Export-Csv (Join-Path $dir 'requests.csv') -NoTypeInformation -Encoding UTF8
 $ok=@($rows|Where-Object Success).Count
 Write-Output "Success=$ok Failed=$($rows.Count-$ok) including setup. $dir"
}
if($ok -ne $rows.Count){throw 'One or more business requests failed.'}
