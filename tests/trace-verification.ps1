$ErrorActionPreference='Stop'
. "$PSScriptRoot\..\scripts\verification-helpers.ps1"
$window=New-TraceWindow 1797819069174 1797819249174
function New-FixtureTrace($id){
 @{traceID=$id;processes=@{p=@{serviceName='product-service'}};spans=@(
   @{spanID='s';processID='p';startTime=$window.StartUs+1000L;duration=120;operationName='GET /products'}
 )}
}
$a=New-FixtureTrace 'abcdef1234567890'
$b=New-FixtureTrace '1234567890abcdef'
$c=New-FixtureTrace ' ABCDEF1234567890 '
function Assert-Contract($name,$condition){
 if(!$condition){throw "Failed: $name"}
 "PASS $name"
}
function Invoke-Pair($left,$right){
 Compare-TraceWindow $window {
  param($side,$path)
  if($side -eq 'Direct'){return @{Rows=$left}}
  return @{Rows=$right}
 } 2 0
}
Assert-Contract 'fixed parameters' ($window.Direct -eq '16686/api/traces?service=product-service&start=1797819069174000&end=1797819249174000&limit=500' -and $window.Backend -eq '3000/ops/explore?service=product-service&metric=traces&minutes=3&startMs=1797819069174&endMs=1797819249174')
Assert-Contract 'identical' (Invoke-Pair @($a) @($a)).Passed
Assert-Contract 'ordering and normalization' (Invoke-Pair @($a,$b) @($b,$c)).Passed
$duplicate=Invoke-Pair @($a,$a) @($a)
Assert-Contract 'duplicates recorded separately' (!$duplicate.Passed -and $duplicate.History[0].DirectDuplicates.Count -eq 1 -and $duplicate.History[0].DirectOnly.Count -eq 0)
$reads=@{n=0}
$late=Compare-TraceWindow $window {
 param($side,$path)
 $reads.n++
 if($reads.n -eq 1){return @{Rows=@($a)}}
 return @{Rows=@($a,$b)}
} 4 0
Assert-Contract 'late arrivals converge' ($late.Passed -and $reads.n -eq 6 -and $late.History[0].BackendOnly.Count -eq 1 -and $late.History[2].DirectPath -eq $late.History[0].DirectPath)
$lost=Invoke-Pair @($a,$b) @($b)
Assert-Contract 'persistent loss' (!$lost.Passed -and $lost.History[-1].DirectOnly.Count -eq 1)
$wrong=New-FixtureTrace $a.traceID
$wrong.spans[0].startTime=$window.EndUs+1
$outside=Invoke-Pair @($a) @($wrong)
Assert-Contract 'outside window' (!$outside.Passed -and $outside.History[0].BackendError -eq 'Wrong service or window')
$rejected=$false
try{$null=New-TraceWindow 30 10}catch{$rejected=$true}
Assert-Contract 'reversed window rejected' $rejected
$cap=Compare-TraceWindow $window {return @{Rows=@($a);Total=2}} 2 0
Assert-Contract 'reported truncation' (!$cap.Passed -and $cap.History[0].DirectTruncated)
$limit=New-TraceWindow 1797819069174 1797819249174
$limit.Limit=1
$cap=Compare-TraceWindow $limit {return @{Rows=@($a)}} 2 0
Assert-Contract 'saturated cap' (!$cap.Passed -and $cap.History[0].BackendTruncated)
$empty=Invoke-Pair @() @()
Assert-Contract 'empty results' (!$empty.Passed -and $empty.Reason -eq 'Empty trace result')
$failed=Compare-TraceWindow $window {throw 'private response'} 2 0
Assert-Contract 'upstream failures' (!$failed.Passed -and $failed.History.Count -eq 2 -and ($failed|ConvertTo-Json -Depth 6) -notmatch 'private response')
$short=New-FixtureTrace $a.traceID
$short.spans[0].duration=1
$partial=Invoke-Pair @($a) @($short)
Assert-Contract 'span changes' (!$partial.Passed -and $partial.Reason -eq 'Span mismatch')
$reads.n=0
$ready=Test-LokiReadiness {
 $reads.n++
 if($reads.n -eq 1){return @{Code=503;Body='Ingester not ready: waiting for 15s after being ready'}}
 return @{Code=200;Body='ready'}
} 3 0
Assert-Contract 'temporary readiness' ($ready.Passed -and $ready.History.Count -eq 2 -and $ready.History[0].HTTP -eq 503)
$down=Test-LokiReadiness {return @{Code=503;Body='private response'}} 3 0
Assert-Contract 'persistent readiness and redaction' (!$down.Passed -and $down.History.Count -eq 3 -and $down.History[0].Response -notmatch 'private')
$down=Test-LokiReadiness {throw 'unreachable'} 2 0
Assert-Contract 'persistent connectivity' (!$down.Passed -and $down.State -eq 'Persistent connectivity failure')
