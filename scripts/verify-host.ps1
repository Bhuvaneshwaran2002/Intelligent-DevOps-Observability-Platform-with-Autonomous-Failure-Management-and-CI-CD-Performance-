[CmdletBinding()]
param([switch]$StartCompose,[switch]$TestCluster)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:Path+=";$env:ProgramFiles\apache-maven-3.9.16\bin"
$results=[Collections.Generic.List[object]]::new()
function Invoke-LabCheck([string]$Name,[scriptblock]$Check){
 $global:LASTEXITCODE=0
 try {
  & $Check
  if($LASTEXITCODE -ne 0){throw "process exit $LASTEXITCODE"}
  $status='PASS'
 }catch{ $status='FAILED'; Write-Warning "$Name failed. Check the preceding output." }
 $results.Add([PSCustomObject]@{time=(Get-Date).ToUniversalTime().ToString('o');test=$Name;status=$status})
 $results | Export-Csv -NoTypeInformation -Path 'host-checks.csv'
}
Invoke-LabCheck 'Maven verify' {mvn.cmd -B -f platform-backend verify}
Push-Location dashboard
try {
 if(Test-Path package-lock.json){npm.cmd ci}else{npm.cmd install}
 $installed=$LASTEXITCODE -eq 0
}finally{Pop-Location}
Invoke-LabCheck 'React build' {if(!$installed){throw 'missing npm packages'};npm.cmd --prefix dashboard run build}
Invoke-LabCheck 'ML environment' {
 if(!(Test-Path .venv)){py -3.12 -m venv .venv}
 & .\.venv\Scripts\python.exe -m pip install -r ml-service/requirements.txt
}
Invoke-LabCheck 'ML pytest' {
 Push-Location ml-service
 try{& ..\.venv\Scripts\python.exe -m pytest -q}finally{Pop-Location}
}
Invoke-LabCheck 'Docker engine' {docker version}
Invoke-LabCheck 'Docker info' {docker info --format '{{.ServerVersion}}'}
Invoke-LabCheck 'Compose CLI' {docker compose version}
Invoke-LabCheck 'Chart lint' {helm lint infrastructure/helm -n observer-demo}
Invoke-LabCheck 'Chart render' {helm template lab infrastructure/helm -n observer-demo | Out-Null}
if($TestCluster){
 Invoke-LabCheck 'kubectl client' {kubectl version --client}
 Invoke-LabCheck 'cluster check' {
  $context=kubectl config current-context
  if($context -ne 'docker-desktop'){throw 'Select local Docker Desktop first'}
  kubectl cluster-info
  kubectl get nodes
  kubectl get namespaces
  helm list -A
 }
}
if($StartCompose){
 if(!(Test-Path .env)){& .\scripts\setup.ps1}
 Invoke-LabCheck 'Compose config' {docker compose config --quiet}
 Invoke-LabCheck 'Compose build' {docker compose build platform dashboard ml}
 if($results[-1].status -ne 'PASS'){throw 'Build failed. No containers started.'}
 Invoke-LabCheck 'Compose up' {docker compose up --no-build -d --wait --wait-timeout 360}
 docker compose ps
 docker compose logs --tail=100 --no-color | Select-String -Pattern 'ERROR|WARN' | Measure-Object
 $prior=$env:ADMIN_PASSWORD
 try{
  $env:ADMIN_PASSWORD=((Get-Content .env | Where-Object {$_ -match '^ADMIN_PASSWORD='}) -split '=',2)[1]
  Invoke-LabCheck 'Authorization and commerce' {& .\.venv\Scripts\python.exe tests/api.py}
  Invoke-LabCheck 'Telemetry' {& .\.venv\Scripts\python.exe tests/telemetry.py}
  Invoke-LabCheck 'Chromium' {Push-Location dashboard;try{npx.cmd playwright install chromium}finally{Pop-Location}}
  Invoke-LabCheck '14 views' {npm.cmd --prefix dashboard test}
 }finally{$env:ADMIN_PASSWORD=$prior}
}
$results | Format-Table
if($results.status -contains 'FAILED'){throw 'See host-checks.csv'}
