$ErrorActionPreference = "Stop"
$ApiUrl = if ($env:API_URL) { $env:API_URL.TrimEnd("/") } else { "http://127.0.0.1:3001" }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$today = Get-Date -Format "yyyy-MM-dd"

Write-Host "1. Verificando GET /health..." -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$ApiUrl/health" -Method Get
Write-Host "   OK -> $($health | ConvertTo-Json -Compress)" -ForegroundColor Green

Write-Host "2. Creando lote de prueba..." -ForegroundColor Cyan
$batchBody = @{
  source_name     = "smoke-test"
  idempotency_key = "smoke-$stamp"
} | ConvertTo-Json
$batchRes = Invoke-RestMethod -Uri "$ApiUrl/batches" -Method Post -ContentType "application/json" -Body $batchBody
$batchId = if ($batchRes.batch.id) { $batchRes.batch.id } else { $batchRes.id }
if (-not $batchId) { throw "No se obtuvo id al crear lote." }
Write-Host "   OK -> batch_id=$batchId (replay=$($batchRes.idempotentReplay))" -ForegroundColor Green

Write-Host "3. Creando movimiento de prueba..." -ForegroundColor Cyan
$entryBody = @{
  batch_id           = $batchId
  external_reference = "SMOKE-$stamp-USD"
  entry_date         = $today
  amount             = 10.50
  currency           = "USD"
} | ConvertTo-Json
$entryRes = Invoke-RestMethod -Uri "$ApiUrl/ledger-entries" -Method Post -ContentType "application/json" -Body $entryBody
$entryId = if ($entryRes.entry.id) { $entryRes.entry.id } elseif ($entryRes.ledger_entry.id) { $entryRes.ledger_entry.id } elseif ($entryRes.id) { $entryRes.id } else { $entryRes.data.id }
if (-not $entryId) { throw "No se obtuvo id al crear movimiento." }
Write-Host "   OK -> entry_id=$entryId" -ForegroundColor Green

Write-Host "4. Verificando listados y auditoria..." -ForegroundColor Cyan
$batches = Invoke-RestMethod -Uri "$ApiUrl/batches" -Method Get
$entries = Invoke-RestMethod -Uri "$ApiUrl/ledger-entries" -Method Get
$matches = Invoke-RestMethod -Uri "$ApiUrl/reconciliation-matches" -Method Get
$audits  = Invoke-RestMethod -Uri "$ApiUrl/audit-logs" -Method Get

Write-Host "   OK -> batches=$($batches.Count), entries=$($entries.Count), matches=$($matches.Count), audits=$($audits.Count)" -ForegroundColor Green

Write-Host "5. Validando filtro de auditoria por entidad..." -ForegroundColor Cyan
$entryAudits = Invoke-RestMethod -Uri "$ApiUrl/audit-logs?entity_type=ledger_entry&entity_id=$entryId" -Method Get
Write-Host "   OK -> audit_logs para entry_id=$($entryAudits.Count)" -ForegroundColor Green

$disc = $matches | Where-Object { $_.match_status -eq "DISCREPANCY" } | Select-Object -First 1
if ($disc) {
  Write-Host "6. Validando rechazo sin nota en PATCH /reconciliation-matches/:id/resolve..." -ForegroundColor Cyan
  try {
    Invoke-RestMethod -Uri "$ApiUrl/reconciliation-matches/$($disc.id)/resolve" -Method Patch -ContentType "application/json" -Body '{"resolution_notes":""}' | Out-Null
    throw "Se esperaba error 400 al enviar resolution_notes vacia."
  } catch {
    $status = $_.Exception.Response.StatusCode.value__
    if ($status -eq 400) {
      Write-Host "   OK -> rechazo esperado (HTTP 400)." -ForegroundColor Green
    } else {
      throw "Error inesperado al validar resolucion: HTTP $status"
    }
  }
} else {
  Write-Host "6. Sin registros DISCREPANCY para probar validacion de resolve (omitido)." -ForegroundColor Yellow
}

Write-Host "`nSmoke test completado sin errores." -ForegroundColor Green
