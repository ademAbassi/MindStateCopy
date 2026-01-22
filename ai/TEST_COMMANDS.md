# Finance Agent - Quick Test Commands

## Prerequisites
1. Make sure services are running: `docker-compose up` or start services manually
2. Have a financial Excel/CSV file ready

---

## Test 1: Health Check

```powershell
curl http://localhost:8000/health
```

Expected: `{"status":"ok"}`

---

## Test 2: Upload File & Initialize Session

### PowerShell:
```powershell
$file = "C:\path\to\your\financial_data.xlsx"
$form = @{
    file = Get-Item -Path $file
    sheet_name = "Sheet1"
}

$response = Invoke-RestMethod -Uri "http://localhost:8000/api/finance_agent/initialize" -Method Post -Form $form
$response | ConvertTo-Json

# Save session ID for later
$sessionId = $response.session_id
Write-Host "Session ID: $sessionId"
```

### Using Python test script:
```powershell
cd C:\Users\Wassim` ATTIA\Desktop\mindstat
python app\ai\test_finance_endpoints.py "C:\path\to\your\file.xlsx"
```

---

## Test 3: Ask Standard KPI Question

```powershell
# Use the session ID from Test 2
$body = @{
    session_id = $sessionId
    user_query = "What's my total revenue?"
    sheet_name = "Sheet1"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:8000/api/finance_agent/ask" `
    -Method Post `
    -Body $body `
    -ContentType "application/json"

$response | ConvertTo-Json -Depth 10
```

Expected: Fast response (<1s) with standard KPIs

---

## Test 4: Ask Custom KPI Question (NEW!)

```powershell
$body = @{
    session_id = $sessionId
    user_query = "Calculate the average transaction value"
    sheet_name = "Sheet1"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:8000/api/finance_agent/ask" `
    -Method Post `
    -Body $body `
    -ContentType "application/json"

$response | ConvertTo-Json -Depth 10
```

Expected: Slower response (2-3s), should show SQL query used

---

## Test 5: Get Conversation History

```powershell
$response = Invoke-RestMethod -Uri "http://localhost:8000/api/finance_agent/history/$sessionId" `
    -Method Get

$response | ConvertTo-Json -Depth 10
```

---

## Test 6: Complex Custom Query

```powershell
$body = @{
    session_id = $sessionId
    user_query = "Show me transaction count by category"
    sheet_name = "Sheet1"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:8000/api/finance_agent/ask" `
    -Method Post `
    -Body $body `
    -ContentType "application/json"

$response | ConvertTo-Json -Depth 10
```

---

## Quick Troubleshooting

### Check if services are running:
```powershell
curl http://localhost:8000/docs
# Should open FastAPI Swagger UI
```

### Check logs:
```powershell
docker-compose logs -f ai
```

### Restart services:
```powershell
docker-compose restart ai
```

---

## Expected Results

### ✅ Working correctly:
- Test 2: File uploads without "int64 not JSON serializable" error
- Test 2: No "date column not found" error  
- Test 3: Standard KPI returns quickly with data
- Test 4: Custom KPI shows SQL query and calculated result
- Test 5: History shows all previous messages

### ❌ If errors occur:
- "Connection refused" → Services not running
- "Session not found" → Session expired or invalid ID
- "int64 not serializable" → Fix not applied, check dynamic_kpi.py
- "No date column" → Fix not applied, check file_service.py

---

## Full Test Script

Run this for comprehensive testing:
```powershell
cd C:\Users\Wassim` ATTIA\Desktop\mindstat
python app\ai\test_finance_endpoints.py "path\to\your\file.xlsx"
```

This will:
1. ✅ Upload file
2. ✅ Test standard KPI
3. ✅ Test custom KPI (NEW)
4. ✅ Test complex query
5. ✅ Get history
6. ✅ Show summary

---

Ready to test! 🚀
