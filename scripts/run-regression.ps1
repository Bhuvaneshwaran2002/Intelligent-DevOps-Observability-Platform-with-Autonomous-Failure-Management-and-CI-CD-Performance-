# Windows PowerShell 5.1 / PowerShell 7. Local suites never contact the deployment.
[CmdletBinding()]
param(
 [string]$MavenRepo = (Join-Path $HOME '.m2\repository'),
 [string]$PythonBase,
 [switch]$StandardMaven,
 [switch]$Live,
 [ValidateRange(30,3600)][int]$TimeoutSeconds = 420
)
$ErrorActionPreference = 'Stop'
$origin = Get-Location
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$run = Join-Path $root ('.verify\regression-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + "-$PID")
New-Item -ItemType Directory -Path $run -Force | Out-Null
$report = Join-Path $run 'report.md'
$results = [Collections.Generic.List[object]]::new()
$dash = Join-Path $root 'dashboard'
$javaDir = Join-Path $run 'java'
$exitStatus = 1
function Add-Result($name,$state,$note='', $pass=0,$fail=0,$skip=0,$blocked=0) {
 $results.Add([pscustomobject]@{Stage=$name;Status=$state;Passed=$pass;Failed=$fail;Skipped=$skip;Blocked=$blocked;Note=$note})
 Write-Host "$name $state $note"
}
function Require-Tool([string]$name) {
 $tool = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
 if(!$tool){throw "Missing prerequisite $name"}
 return $tool.Source
}
function Invoke-Checked([string]$name,[string]$dir,[string]$file,[string[]]$arguments,[hashtable]$vars=@{}) {
 if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw "Missing executable $file"}
 $info = New-Object Diagnostics.ProcessStartInfo
 $info.WorkingDirectory=$dir
 $info.UseShellExecute=$false
 $info.CreateNoWindow=$true
 $info.RedirectStandardOutput=$true
 $info.RedirectStandardError=$true
 foreach($key in $vars.Keys){$info.EnvironmentVariables[$key]=$vars[$key]}
 $quoted = ($arguments | ForEach-Object { '"' + $_ + '"' }) -join ' '
 if($file.EndsWith('.cmd')){
   $info.FileName=$env:ComSpec
   $info.Arguments='/d /s /c ""' + $file + '" ' + $quoted + '"'
 }else{
   $info.FileName=$file
   $info.Arguments=$quoted
 }
 $process=New-Object Diagnostics.Process
 $process.StartInfo=$info
 Write-Host "Running $name"
 try {
   if(!$process.Start()){throw "Could not start $name"}
   $stdout=$process.StandardOutput.ReadToEndAsync()
   $stderr=$process.StandardError.ReadToEndAsync()
   if(!$process.WaitForExit($TimeoutSeconds*1000)){
     $kill=Start-Process -FilePath "$env:SystemRoot\System32\taskkill.exe" -ArgumentList @('/PID',$process.Id,'/T','/F') -PassThru -WindowStyle Hidden
     if(!$kill.WaitForExit(10000) -or $kill.ExitCode -ne 0){if(!$process.HasExited){$process.Kill()}}
     throw "Timeout after $TimeoutSeconds seconds"
   }
   if(!$stdout.Wait(10000) -or !$stderr.Wait(10000)){throw 'Output stream timeout'}
   $text=$stdout.Result + [Environment]::NewLine + $stderr.Result
   # Avoid retaining any authenticated test output containing login details.
   if($name -ne 'live'){Set-Content -LiteralPath (Join-Path $run "$name.log") -Value $text -Encoding UTF8}
   $script:lastOutput=$text
   $script:lastCode=$process.ExitCode
   if($process.ExitCode -ne 0){throw "Exit $($process.ExitCode) in $name"}
 }finally{$process.Dispose()}
}
function Invoke-Stage([string]$name,[scriptblock]$work,[string]$pattern=''){
 $script:lastCode=$null
 $script:lastOutput=''
 $note=''
 $state='PASS'
 $passed=0;$failed=0;$skipped=0;$blocked=0
 try{& $work}catch{
   $note=$_.Exception.Message
   $state=if($null -eq $script:lastCode -or $script:lastCode -eq 0){'BLOCKED'}else{'FAIL'}
 }
 try{
   if($pattern -eq 'trace-contracts'){
     $passed=[regex]::Matches($script:lastOutput,'(?m)^PASS ').Count
     if($passed -lt 16){throw 'Incomplete trace and readiness suite'}
   }elseif($pattern -eq 'node'){
     foreach($key in @('pass','fail','skipped','cancelled','todo')){
       if($script:lastOutput -notmatch "(?m)\b$key\s+(\d+)\s*$"){throw 'Incomplete Node test summary'}
       $count=[int]$Matches[1]
       switch($key){pass{$passed=$count} fail{$failed=$count} cancelled{$blocked=$count} default{$skipped+=$count}}
     }
   }elseif($pattern){
     $files=@(Get-ChildItem -Path (Join-Path $run $pattern) -File -ErrorAction SilentlyContinue)
     if(!$files.Count){throw 'No fresh test XML'}
     foreach($f in $files){
       [xml]$xml=Get-Content -LiteralPath $f.FullName -Raw -Encoding UTF8
       foreach($case in $xml.SelectNodes('//testcase')){
         if($case.SelectSingleNode('failure|error')){$failed++}
         elseif($case.SelectSingleNode('skipped')){$skipped++}
         else{$passed++}
       }
     }
   }
   if($pattern -and ($passed+$failed+$skipped+$blocked) -eq 0){throw 'No test cases recorded'}
   if($failed -gt 0){$state='FAIL'}
   elseif($blocked -gt 0 -or ($pattern -and !$passed)){$state='BLOCKED'}
 }catch{
   $note+=" $($_.Exception.Message)"
   if($state -ne 'FAIL'){$state='BLOCKED'}
 }
 Add-Result $name $state $note $passed $failed $skipped $blocked
}
function Passed-Stage($name){return [bool]($results | Where-Object {$_.Stage -eq $name -and $_.Status -eq 'PASS'})}
function Run-Playwright([string]$suite){
 Invoke-Checked $suite $dash (Require-Tool 'npm.cmd') @('run',"test:$suite",'--','--reporter=junit') @{
   PLAYWRIGHT_JUNIT_OUTPUT_FILE=(Join-Path $run "$suite.xml")
   LAB_SCREENSHOTS=''
   LAB_PREVIEW=''
 }
}
try{
 Set-Location -LiteralPath $root
 Write-Host "Report $report"
 Invoke-Stage 'Trace and readiness contracts' {
   Invoke-Checked 'trace-contracts' $root (Require-Tool 'powershell.exe') @('-NoProfile','-ExecutionPolicy','Bypass','-File','tests/trace-verification.ps1')
 } 'trace-contracts'
 Invoke-Stage 'Java compile' {
   foreach($tool in 'java.exe','jar.exe','javac.exe','mvn.cmd'){Require-Tool $tool | Out-Null}
   if(!(Test-Path -LiteralPath $MavenRepo)){throw 'Missing local Maven repository'}
   $script:repo=(Resolve-Path -LiteralPath $MavenRepo).Path
   $script:mv=@('-B','-o',"-Dmaven.repo.local=$script:repo",'-Dmaven.compiler.fork=true')
   New-Item -ItemType Directory -Path $javaDir | Out-Null
   Copy-Item -LiteralPath 'platform-backend\pom.xml','platform-backend\src' -Destination $javaDir -Recurse
   Invoke-Checked 'compile' $javaDir (Require-Tool 'mvn.cmd') ($script:mv + 'compile')
   if(!(Test-Path "$javaDir\target\classes\lab\Ops.class")){throw 'Main class missing'}
 }
 Invoke-Stage 'Java test compile' {
   if(!(Passed-Stage 'Java compile')){throw 'Requires Java compile'}
   if($StandardMaven){
     Invoke-Checked 'test-compile' $javaDir (Require-Tool 'mvn.cmd') ($script:mv + 'test-compile')
   }else{
     # Use an archive instead of the Windows directory classpath. Never reuse prior class files.
     $lib=New-Item -ItemType Directory -Path "$javaDir\target\support"
     New-Item -ItemType Directory -Path "$javaDir\target\test-classes" -Force | Out-Null
     Invoke-Checked 'main-jar' $javaDir (Require-Tool 'jar.exe') @('cf','target/support/main.jar','-C','target/classes','.')
     # Resolve exactly the POM's test dependencies. The cache can contain other projects' versions.
     Invoke-Checked 'classpath' $javaDir (Require-Tool 'mvn.cmd') ($script:mv + @('dependency:build-classpath','-Dmdep.outputFile=target/test.classpath'))
     $classpath=(Get-Content -LiteralPath "$javaDir\target\test.classpath" -Raw).Trim()
     foreach($jar in $classpath.Split([IO.Path]::PathSeparator)){
       Copy-Item -LiteralPath $jar -Destination $lib.FullName
     }
     $sources=@(Get-ChildItem "$javaDir\src\test\java" -Recurse -Filter '*.java' | ForEach-Object {$_.FullName})
     Invoke-Checked 'javac-tests' $javaDir (Require-Tool 'javac.exe') (@('--release','21','-proc:none','-parameters','-encoding','UTF-8','-cp','target/support/*','-d','target/test-classes')+$sources)
   }
   foreach($f in Get-ChildItem "$javaDir\src\test\java" -Recurse -Filter '*Test.java'){
     if(!(Get-ChildItem "$javaDir\target\test-classes" -Recurse -Filter ($f.BaseName+'.class'))){throw "Missing compiled $($f.Name)"}
   }
 }
 Invoke-Stage 'Java tests' {
   if(!(Passed-Stage 'Java test compile')){throw 'Requires compiled tests'}
   Invoke-Checked 'surefire' $javaDir (Require-Tool 'mvn.cmd') ($script:mv + @('-DfailIfNoTests=true','surefire:test'))
 } 'java\target\surefire-reports\TEST-*.xml'
 Invoke-Stage 'Python tests' {
   $venv=Join-Path $root '.venv'
   $site=Join-Path $venv 'Lib\site-packages'
   if(!(Test-Path "$venv\pyvenv.cfg") -or !(Test-Path $site)){throw 'Missing project .venv'}
   $python=Join-Path $venv 'Scripts\python.exe'
   $vars=@{PYTHONPATH="$root\ml-service;$root";MODEL_DIR="$run\models";PYTHONDONTWRITEBYTECODE='1';EVALUATION_BUNDLE_DIR="$root\ml-service\data\experiments\http-1";PYTEST_DISABLE_PLUGIN_AUTOLOAD='1'}
   if($PythonBase){
     $python=$PythonBase
     $vars.PYTHONPATH="$site;"+$vars.PYTHONPATH
     Write-Host 'Using supplied Python base with project .venv packages'
   }
   Invoke-Checked 'python-check' $root $python @('-c',"import sys,pytest; assert sys.version_info[:2]==(3,12); assert '.venv' in pytest.__file__") $vars
   Invoke-Checked 'pytest' $root $python @('-m','pytest','-q','-p','no:cacheprovider',"--basetemp=$run\pytest-temp","--junitxml=$run\pytest.xml",'ml-service/tests','tests') $vars
 } 'pytest.xml'
 Invoke-Stage 'Frontend tools' {
   Require-Tool 'npm.cmd' | Out-Null
   Invoke-Checked 'node' $dash (Require-Tool 'node.exe') @('--version')
   foreach($pkg in 'typescript','vite','esbuild','@playwright/test'){
     if(!(Test-Path "$dash\node_modules\$pkg\package.json")){throw "Missing $pkg"}
   }
 }
 Invoke-Stage 'TypeScript' {
   Invoke-Checked 'typescript' $dash (Require-Tool 'node.exe') @('node_modules/typescript/bin/tsc','--noEmit')
 }
 Invoke-Stage 'Vite' {
   Invoke-Checked 'vite' $dash (Require-Tool 'node.exe') @('node_modules/vite/bin/vite.js','build','--configLoader','native')
 }
 Invoke-Stage 'Node filters' {
   Invoke-Checked 'filters' $dash (Require-Tool 'npm.cmd') @('run','test:filters')
 } 'node'
 Invoke-Stage 'Static' {Run-Playwright 'static'} 'static.xml'
 Invoke-Stage 'Browser' {
   if(!(Passed-Stage 'Vite')){throw 'Requires fresh production build'}
   Run-Playwright 'browser'
 } 'browser.xml'
 if($Live){
   Invoke-Stage 'Phase 6 authenticated' {
     if(!$env:ADMIN_PASSWORD -or !$env:DASHBOARD_URL){throw 'Supply DASHBOARD_URL and ADMIN_PASSWORD privately'}
     Run-Playwright 'live'
   } 'live.xml'
 }
 $exitStatus=[int]([bool]($results | Where-Object {$_.Status -ne 'PASS'}))
}catch{
 Add-Result 'Runner' 'BLOCKED' $_.Exception.Message
 $exitStatus=1
}finally{
 Set-Location -LiteralPath $origin.Path
 $summary=@("# Signal regression $(Get-Date -Format s)",'',"Optional live mode requested = $([bool]$Live)", "Maven standard test compilation = $([bool]$StandardMaven)", "Python base override = $([bool]$PythonBase)",'',
 '| Stage | Status | Passed | Failed | Skipped | Blocked cases | Notes |','|---|---|---:|---:|---:|---:|---|')
 foreach($r in $results){
   $summary+="| $($r.Stage) | $($r.Status) | $($r.Passed) | $($r.Failed) | $($r.Skipped) | $($r.Blocked) | $($r.Note -replace '[\r\n|]',' ') |"
 }
 foreach($key in 'Passed','Failed','Skipped','Blocked'){
   $summary+="$key cases = $(($results | Measure-Object -Property $key -Sum).Sum)  "
 }
 $summary+="Blocked stages = $(@($results | Where-Object Status -eq 'BLOCKED').Count). Unreported cases in incomplete stages are unknown and excluded from totals."
 $summary+="Exit code = $exitStatus"
 $summary | Set-Content -LiteralPath $report -Encoding UTF8
 $summary | Write-Host
}
exit $exitStatus
