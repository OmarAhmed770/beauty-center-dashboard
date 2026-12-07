$ErrorActionPreference = 'Stop'
foreach ($name in 'DEMO_DB_URL','DEMO_DB_PASSWORD','DEMO_JWT_SECRET') {
    if (![Environment]::GetEnvironmentVariable($name)) { throw "Set $name before starting the demo." }
}
$env:SPRING_PROFILES_ACTIVE = 'demo'
$jar = @(Get-ChildItem (Join-Path $PSScriptRoot 'backend/target/*.jar'))
if ($jar.Count -ne 1) { throw 'Build backend with mvn package first.' }
& java -jar $jar[0].FullName
exit $LASTEXITCODE
