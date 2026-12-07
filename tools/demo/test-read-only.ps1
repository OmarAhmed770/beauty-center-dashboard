param([int]$Port = 8082)
$ErrorActionPreference = 'Stop'
$root = "http://127.0.0.1:$Port/api/v1"
$view = Invoke-WebRequest "$root/dashboard" -UseBasicParsing
if (($view.Headers['X-Beauty-Demo'] -join ',') -ne 'read-only') { throw 'Expected a local demo.' }
foreach ($method in 'POST','PUT','PATCH','DELETE') {
    foreach ($path in 'auth/login','auth/register','setup/owner','invoices/quick-orders','closings/monthly/record/purge') {
        $result = Invoke-WebRequest "$root/$path" -Method $method -Body '{}' -ContentType 'application/json' -SkipHttpErrorCheck
        if ($result.StatusCode -ne 403 -or ($result.Content | ConvertFrom-Json).message -ne 'النسخة التجريبية للعرض فقط') {
            throw "Unexpected response for $method $path"
        }
    }
}
'Anonymous dashboard and 20 write denials passed.'
