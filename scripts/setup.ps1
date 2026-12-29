$ErrorActionPreference='Stop'
if(Test-Path .env){throw 'Keep existing .env'}
function New-LabSecret {
 $bytes=New-Object byte[] 32
 [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
 [Convert]::ToBase64String($bytes)
}
Get-Content .env.example | ForEach-Object {if($_ -match '^(DB_PASSWORD|JWT_SECRET|ADMIN_PASSWORD)=$'){$_+(New-LabSecret)}else{$_}} | Set-Content .env -Encoding ascii
