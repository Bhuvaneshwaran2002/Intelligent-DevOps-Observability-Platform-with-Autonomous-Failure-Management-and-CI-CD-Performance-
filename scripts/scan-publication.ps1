# Run from the integration root. No index writes or live services.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
if ((Get-Location).Path -ne $root -or (git branch --show-current) -ne 'phase7-integration' -or
    (git rev-parse --show-toplevel) -ne $root.Replace('\','/')) {
    throw 'Run from the phase7-integration worktree root'
}
$python = Join-Path $root '.venv/Scripts/python.exe'
$report = New-Item -ItemType Directory -Path (Join-Path $root ".verify/security-$([guid]::NewGuid().ToString('N'))")
$lines = & $python ci/publication.py --snapshot
$lines | Write-Host
if ($LASTEXITCODE -ne 0) { throw 'Publication checks failed' }
$candidate = $lines[-1]
if (!(Test-Path -LiteralPath "$candidate/.gitattributes")) { throw 'Incomplete snapshot' }
$results = foreach ($name in 'gitleaks','worktree','candidate','legacy') {
    $output = Join-Path $report.FullName "$name.json"
    $log = Join-Path $report.FullName "$name.log"
    $state = 'BLOCKED'
    $count = $null
    try {
        # Keep native diagnostic text private. Exit 10 distinguishes leaks from tool errors.
        $tool = if ($name -eq 'gitleaks') { 'gitleaks' } else { 'trivy' }
        Get-Command $tool -CommandType Application -ErrorAction Stop | Out-Null
        $ErrorActionPreference = 'Continue'
        if ($name -eq 'gitleaks') {
            & gitleaks dir --redact=100 --no-banner --exit-code 10 --report-format json --report-path $output $candidate *> $log
            $code = $LASTEXITCODE
        } else {
            $options = @('fs','--scanners','vuln','--severity','HIGH,CRITICAL','--exit-code','1','--format','json','--output',$output)
            if ($name -eq 'worktree') {
                $options += @('--skip-dirs','.venv','--skip-dirs','.verify','--skip-dirs','dashboard/node_modules','.')
            } elseif ($name -eq 'legacy') {
                $options += "$candidate/legacy/grafana-dashboard"
            } else {
                $options += $candidate
            }
            & trivy @options *> $log
            $code = $LASTEXITCODE
        }
        $ErrorActionPreference = 'Stop'
        if (!(Test-Path -LiteralPath $output)) { throw 'Missing scanner report' }
        $raw = Get-Content -Raw -LiteralPath $output
        $data = ConvertFrom-Json -InputObject $raw
        if ($name -eq 'gitleaks') {
            if (!$raw.Trim().StartsWith('[')) { throw 'Invalid Gitleaks report' }
            $count = @($data | Where-Object { $_.RuleID }).Count
            if ($code -eq 10 -or $count) { $state = 'FAIL' }
            elseif ($code -eq 0 -and !(Select-String -Path $log -Pattern 'permission denied|access is denied|WRN|ERR\b' -Quiet)) { $state = 'PASS' }
        } else {
            if (!$data.SchemaVersion) { throw 'Invalid Trivy report' }
            $findings = @($data.Results | ForEach-Object { $_.Vulnerabilities } | Where-Object { $_.VulnerabilityID })
            $count = $findings.Count
            if ($count) {
                $state = 'FAIL'
                $findings | Select-Object PkgName,InstalledVersion,VulnerabilityID,Severity,FixedVersion |
                    Export-Csv -NoTypeInformation -Path (Join-Path $report.FullName "$name.csv")
            } elseif ($code -eq 0 -and !(Select-String -Path $log -Pattern 'failed to resolve|unable to resolve|permission denied|access is denied|failed to parse' -Quiet)) {
                $state = 'PASS'
            }
        }
    } catch {
        $state = 'BLOCKED'
    } finally {
        $ErrorActionPreference = 'Stop'
    }
    [pscustomobject]@{ Scan=$name; Status=$state; Findings=$count }
}
$results | Export-Csv -NoTypeInformation -Path (Join-Path $report.FullName 'summary.csv')
$results | Format-Table
Write-Host "Private reports in .verify/$($report.Name)"
if ($results | Where-Object Status -ne 'PASS') { exit 1 }
