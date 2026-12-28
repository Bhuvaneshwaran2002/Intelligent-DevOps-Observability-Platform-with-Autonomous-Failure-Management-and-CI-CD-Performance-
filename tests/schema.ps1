$ErrorActionPreference='Stop'
$bin="$env:ProgramFiles\PostgreSQL\18\bin"
$dir=Join-Path $env:TEMP ('observer-'+[Guid]::NewGuid())
$pw=$dir+'.pass'
$env:PGPASSWORD=[Guid]::NewGuid().ToString('N')
try {
 Set-Content $pw $env:PGPASSWORD -Encoding ascii
 & "$bin\initdb.exe" -D $dir -U lab --auth=scram-sha-256 --pwfile=$pw --no-locale -E UTF8
 if($LASTEXITCODE){throw 'init failed'}
 & "$bin\pg_ctl.exe" -D $dir -l "$dir\test.log" -o "-h 127.0.0.1 -p 55492" -w start
 if($LASTEXITCODE){Get-Content "$dir\test.log";throw 'start failed'}
 try {
  & "$bin\psql.exe" -X -U lab -h 127.0.0.1 -p 55492 -d postgres -v ON_ERROR_STOP=1 -f platform-backend/src/main/resources/db/migration/V1__schema.sql -f platform-backend/src/main/resources/db/migration/V2__trials.sql -f tests/schema.sql
  if($LASTEXITCODE){throw 'schema failed'}
 } finally { & "$bin\pg_ctl.exe" -D $dir -m fast -w stop }
} finally {
 Remove-Item -LiteralPath $pw -ErrorAction SilentlyContinue
 Remove-Item Env:PGPASSWORD
}
