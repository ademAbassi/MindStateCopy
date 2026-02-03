# Local Testing Guide - Finance Agent

## 🚀 Quick Start

### 1. Set Environment Variables

```powershell
# Required
$env:OPENAI_API_KEY = "your-openai-api-key"

# Database (use SQLite for local testing)
$env:DATABASE_URL = "sqlite:///./test_finance.db"

# MinIO (optional - if not set, will skip storage tests)
$env:MINIO_URL = "localhost:9000"
$env:MINIO_ACCESS_KEY = "minioadmin"
$env:MINIO_SECRET_KEY = "minioadmin"
```

### 2. Install Dependencies

```bash
cd app/ai
pip install uvicorn fastapi sqlalchemy pandas openpyxl langchain-openai
```

### 3. Start Local Server

```bash
cd app/ai/src/agents/finance_agent
python run_local_test.py
```

This will start the server on **http://localhost:8001**

Access API docs at: **http://localhost:8001/docs**

### 4. Run Tests (in another terminal)

```bash
cd app/ai/src/agents/finance_agent

# Test with your finance file
python test_local_endpoints.py "path\to\your\finance_file.xlsx"

# Test with non-finance file rejection (optional)
python test_local_endpoints.py "finance_file.xlsx" "non_finance_file.xlsx"
```

---

## 📋 What Gets Tested

### ✅ Test 1: Finance File Upload with LLM Validation
- **What**: Uploads a file and uses GPT-4o-mini to validate if it's finance-related
- **Expected**: 
  - ✅ Finance files: Accepted with session_id and file_id
  - ❌ Non-finance files: Rejected with friendly message

### ✅ Test 2: Non-Finance File Rejection
- **What**: Uploads a non-finance file (e.g., employee roster, product catalog)
- **Expected**: Returns 400 with message: "This doesn't appear to be a finance file. I can only help you with financial data..."

### ✅ Test 3: KPI Questions
- **What**: Asks 3 finance questions:
  1. "Calculate the total revenue"
  2. "What is the average transaction amount?"
  3. "Show me the top 5 categories by spending"
- **Expected**: Returns answers with calculated KPIs

### ✅ Test 4: Conversation History
- **What**: Retrieves chat history for the session
- **Expected**: Returns list of messages with role and content

---

## 🧪 Manual Testing with Swagger UI

1. Go to: **http://localhost:8001/docs**

2. **Test POST /api/finance_agent/initialize**
   ```json
   {
     "file": "<upload your file>",
     "sheet_name": "Sheet1"
   }
   ```
   
   **Expected Response (Finance File):**
   ```json
   {
     "session_id": "abc-123-def",
     "file_id": "file-456",
     "message": "File uploaded & agent ready with loaded financial data!"
   }
   ```
   
   **Expected Response (Non-Finance File):**
   ```json
   {
     "detail": "❌ This doesn't appear to be a finance file. The file appears to contain employee data with columns like 'Name', 'Address', 'Phone'. I can only help you with financial data files containing columns like: Date, Amount, Revenue, Sales, Expenses, etc."
   }
   ```

3. **Test POST /api/finance_agent/ask**
   ```json
   {
     "session_id": "abc-123-def",
     "user_query": "Calculate total revenue",
     "sheet_name": "Sheet1"
   }
   ```

---

## 🎯 LLM Validation Logic

The system uses **GPT-4o-mini** to analyze column headers and determine if a file is finance-related.

### Finance File Indicators:
- **Date columns**: Date, Transaction Date, Period, Month, Year
- **Amount columns**: Amount, Revenue, Sales, Cost, Profit, Price, Total
- **Category columns**: Category, Account, Product, Department
- **Financial metrics**: ROI, Margin, Discount, Tax, Interest

### Confidence Threshold:
- ✅ **>= 0.6**: File accepted as finance file
- ❌ **< 0.6**: File rejected with explanation

### Example LLM Responses:

**Finance File:**
```json
{
  "is_finance_file": true,
  "confidence": 0.95,
  "reason": "File contains financial columns: Segment (date), Gross Sales (amount), Product (category)",
  "detected_columns": {
    "date_columns": ["Segment"],
    "amount_columns": ["Gross Sales", "COGS", "Profit"],
    "category_columns": ["Product", "Country"]
  }
}
```

**Non-Finance File:**
```json
{
  "is_finance_file": false,
  "confidence": 0.2,
  "reason": "File appears to contain contact/employee data with Name, Address, Phone columns. No financial metrics detected.",
  "detected_columns": {}
}
```

---

## 🐛 Troubleshooting

### Server won't start
```bash
# Check if port 8001 is in use
netstat -ano | findstr :8001

# Kill process if needed
taskkill /PID <process_id> /F

# Or use a different port in run_local_test.py:
# uvicorn.run(..., port=8002)
```

### Import errors
```bash
# Make sure you're in the right directory
cd app/ai/src/agents/finance_agent

# Or add to PYTHONPATH
$env:PYTHONPATH = "C:\Users\Wassim ATTIA\Desktop\mindstat\app"
```

### Database errors
```bash
# Remove old test database
rm test_finance.db

# Or use in-memory SQLite
$env:DATABASE_URL = "sqlite:///:memory:"
```

### LLM validation always fails
```bash
# Check OpenAI API key
echo $env:OPENAI_API_KEY

# Check OpenAI API quota/billing
# Visit: https://platform.openai.com/usage
```

---

## 📊 Sample Test Files

### ✅ Valid Finance Files:
- **Financial Sample.xlsx**: Contains Segment (date), Gross Sales (amount), Product (category)
- **Transactions.csv**: Contains Date, Amount, Description, Category
- **Revenue Report.xlsx**: Contains Period, Revenue, Cost, Profit

### ❌ Non-Finance Files (for testing rejection):
- **Employee Roster.xlsx**: Contains Name, Department, Salary, Hire Date
- **Contact List.csv**: Contains Name, Address, Phone, Email
- **Product Catalog.xlsx**: Contains Product Name, SKU, Description

---

## 🔄 Development Workflow

1. **Make code changes** in `services/`, `api/routes/`, etc.
2. **Server auto-reloads** (thanks to uvicorn reload=True)
3. **Run tests** to verify changes
4. **Check logs** in terminal for debugging

---

## 📚 Related Files

- **run_local_test.py**: Uvicorn server launcher
- **test_local_endpoints.py**: Automated test suite
- **services/file_validator.py**: LLM-based file validation
- **services/file_service.py**: File processing with detected columns
- **api/routes/file_route.py**: FastAPI endpoints

---

## 🎉 Success Indicators

### ✅ Finance file uploaded successfully
```
✅ Finance file validated: Valid finance file detected...
📊 Detected columns: {'date_columns': [...], 'amount_columns': [...]}
✅ File accepted as finance file!
```

### ❌ Non-finance file correctly rejected
```
⚠️  File rejected:
❌ This doesn't appear to be a finance file. The file appears to contain...
I can only help you with financial data files containing columns like: Date, Amount, Revenue...
```

Happy testing! 🚀
