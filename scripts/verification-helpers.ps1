# Pure comparison and bounded polling. Readers return complete trace objects.
function New-TraceWindow([long]$StartMs,[long]$EndMs){
 if($StartMs -le 0 -or $EndMs-$StartMs -ne 180000){throw 'Expected a three-minute trace window'}
 $service='product-service'
 $limit=500 # Sources.window fixes the upstream limit. The controller has no limit parameter.
 [pscustomobject]@{
  Service=$service;StartUs=$StartMs*1000L;EndUs=$EndMs*1000L;Limit=$limit
  Direct="16686/api/traces?service=$service&start=$($StartMs*1000L)&end=$($EndMs*1000L)&limit=$limit"
  Backend="3000/ops/explore?service=$service&metric=traces&minutes=3&startMs=$StartMs&endMs=$EndMs"
 }
}

function Get-TraceIndex($rows,$window){
 $index=@{}
 $duplicates=@{}
 foreach($trace in $rows){
  $id=([string]$trace.traceID).Trim().ToLowerInvariant()
  if($id -notmatch '^(?:[0-9a-f]{16}|[0-9a-f]{32})$'){throw 'Malformed trace ID'}
  $id=$id.PadLeft(32,'0')
  if($index.ContainsKey($id)){$duplicates[$id]=$true}
  $inWindow=$false
  $spans=foreach($span in $trace.spans){
   if(!$span.spanID -or !$span.processID){throw 'Incomplete span'}
   $svc=$trace.processes.($span.processID).serviceName
   if(!$svc){throw 'Unknown span service'}
   # Child spans may extend past either boundary. Never strip them.
   if($svc -eq $window.Service -and [long]$span.startTime -ge $window.StartUs -and [long]$span.startTime -le $window.EndUs){$inWindow=$true}
   "$($span.spanID)/$svc/$($span.startTime)/$($span.duration)/$($span.operationName)"
  }
  if(!$inWindow){throw 'Trace outside requested service or window'}
  $index[$id]=(@($spans | Sort-Object -CaseSensitive) -join '|')
 }
 [pscustomobject]@{Ids=$index;Duplicates=@($duplicates.Keys|Sort-Object)}
}

function Compare-TraceWindow($window,[scriptblock]$read,[int]$attempts=4,[int]$pauseMs=1500){
 $history=New-Object Collections.Generic.List[object]
 $previous=$null
 $seen=@{}
 $passed=$false
 for($attempt=1;$attempt -le $attempts;$attempt++){
  $entry=[ordered]@{Attempt=$attempt;DirectPath=$window.Direct;BackendPath=$window.Backend;Limit=$window.Limit}
  $sets=@{}
  foreach($side in 'Direct','Backend'){
   $entry[$side+'UTC']=[datetime]::UtcNow.ToString('o')
   try{
    $response=& $read $side $window.$side
    if($null -eq $response -or $null -eq $response.Rows){throw 'Unavailable'}
    $rows=@($response.Rows)
    $entry[$side+'Count']=$rows.Count
    $entry[$side+'Truncated']=($rows.Count -ge $window.Limit -or $response.Total -gt $rows.Count)
    $set=Get-TraceIndex $rows $window
    $entry[$side+'Duplicates']=$set.Duplicates
    $entry[$side+'Unique']=$set.Ids.Count
    $entry[$side+'Added']=@($set.Ids.Keys|Where-Object {!$seen.ContainsKey($_)}|Sort-Object)
    foreach($id in $set.Ids.Keys){$seen[$id]=$true}
    $sets[$side]=$set.Ids
   }catch{
    $entry[$side+'Error']=switch($_.Exception.Message){
     'Trace outside requested service or window' {'Wrong service or window'}
     'Malformed trace ID' {'Malformed trace ID'}
     'Incomplete span' {'Incomplete span'}
     'Unknown span service' {'Unknown span service'}
     default {'Upstream unavailable or invalid response'}
    }
   }
   $entry[$side+'FinishedUTC']=[datetime]::UtcNow.ToString('o')
  }
  $reason='Upstream or invalid result'
  if($sets.Count -eq 2){
   $directIndex=$sets.Direct
   $backendIndex=$sets.Backend
   $entry.DirectOnly=@($directIndex.Keys|Where-Object {!$backendIndex.ContainsKey($_)}|Sort-Object)
   $entry.BackendOnly=@($backendIndex.Keys|Where-Object {!$directIndex.ContainsKey($_)}|Sort-Object)
   $entry.MissingFromBoth=@($seen.Keys|Where-Object {!$directIndex.ContainsKey($_) -and !$backendIndex.ContainsKey($_)}|Sort-Object)
   $entry.SpanDifferences=@($directIndex.Keys|Where-Object {$backendIndex.ContainsKey($_) -and $directIndex[$_] -cne $backendIndex[$_]}|Sort-Object)
   if($entry.DirectTruncated -or $entry.BackendTruncated){$reason='Result truncated or limit reached'}
   elseif(!$directIndex.Count -or !$backendIndex.Count){$reason='Empty trace result'}
   elseif($entry.DirectDuplicates.Count -or $entry.BackendDuplicates.Count){$reason='Duplicate trace IDs'}
   elseif($entry.DirectOnly.Count -or $entry.BackendOnly.Count -or $entry.MissingFromBoth.Count){$reason='Trace ID mismatch'}
   elseif($entry.SpanDifferences.Count){$reason='Span mismatch'}
   elseif($null -ne $previous -and $previous.Count -eq $directIndex.Count -and !@($directIndex.Keys|Where-Object {$previous[$_] -cne $directIndex[$_]}).Count){
    $passed=$true
    $reason='Stable exact match'
   }else{$reason='Awaiting stable repeat'}
  }
  $entry.Result=$reason
  $history.Add([pscustomobject]$entry)
  if($passed){break}
  $previous=if($reason -eq 'Awaiting stable repeat'){$directIndex}else{$null}
  if($attempt -lt $attempts -and $pauseMs){Start-Sleep -Milliseconds $pauseMs}
 }
 [pscustomobject]@{Passed=$passed;History=$history.ToArray();Reason=$reason}
}

function Test-LokiReadiness([scriptblock]$read,[int]$attempts=3,[int]$pauseMs=1000){
 $history=New-Object Collections.Generic.List[object]
 for($i=1;$i -le $attempts;$i++){
  $at=[datetime]::UtcNow.ToString('o')
  $code=0
  $body=''
  try{
   $reply=& $read
   $code=[int]$reply.Code
   $body=([string]$reply.Body).Trim()
  }catch{$code=0}
  # Only publish recognized status text. Never echo arbitrary responses.
  $safe=switch -Regex ($body){
   '^ready$' {'ready';break}
   '^Ingester not ready: waiting for [0-9.]+s after being ready$' {$body;break}
   '^Ingester not ready' {'Ingester not ready';break}
   '^Some services are not Running' {'Some services are not Running';break}
   default {if($code){'Unrecognized response withheld'}else{'Connection failed or timed out'}}
  }
  $ok=$code -eq 200 -and $safe -eq 'ready'
  $history.Add([pscustomobject]@{UTC=$at;Attempt=$i;HTTP=$code;Response=$safe})
  if($ok){break}
  if($i -lt $attempts -and $pauseMs){Start-Sleep -Milliseconds $pauseMs}
 }
 $state=if($ok -and $i -gt 1){'Recovered after retry'}elseif($ok){'Ready'}elseif(!$code){'Persistent connectivity failure'}else{'Persistent readiness failure'}
 [pscustomobject]@{Passed=$ok;State=$state;History=$history.ToArray()}
}
