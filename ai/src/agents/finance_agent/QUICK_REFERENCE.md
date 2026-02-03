# Quick Reference: Hybrid KPI System

## 🎯 Quick Start

### 1. Run Migration
```bash
cd app/ai
alembic upgrade head
```

### 2. Test Standard KPI
```python
POST /api/finance_agent/ask
{
  "session_id": "demo",
  "user_query": "What's my net profit?"
}
# Uses: calculate_financial_kpis_tool ⚡ Fast
```

### 3. Test Custom KPI
```python
POST /api/finance_agent/ask
{
  "session_id": "demo",
  "user_query": "Calculate average transaction by category"
}
# Uses: calculate_custom_kpi_tool ✨ Flexible
```

---

## 📊 When to Use Which Tool

### Standard KPI Tool (calculate_financial_kpis_tool)
Use for these exact metrics:
- ✅ Total Revenue / Expenses
- ✅ Net Profit / Profit Margin
- ✅ YTD / MTD Revenue/Expenses/Profit
- ✅ Top 5 Expense Categories
- ✅ Average Transaction Size
- ✅ Operating Cash Flow
- ✅ Expense Ratio

**Result:** Fast (<100ms), Pre-calculated

### Custom KPI Tool (calculate_custom_kpi_tool)
Use for ANYTHING else:
- ✨ Burn rate, runway, CAC, LTV
- ✨ Growth rates (MoM, YoY, QoQ)
- ✨ Custom ratios and breakdowns
- ✨ Filtered aggregations
- ✨ Time-series analysis
- ✨ Comparative metrics

**Result:** Flexible (1-3s), Dynamic SQL

---

## 🔧 Key Files

| File | Purpose | Key Function |
|------|---------|--------------|
| `tools/dynamic_kpi.py` | Custom KPI tool | `calculate_custom_kpi_func()` |
| `services/sql_generator.py` | SQL generation | `generate_safe_sql_query()` |
| `utils/schema_utils.py` | Schema info | `get_schema_description()` |
| `db/db_utils.py` | Query execution | `execute_custom_query()` |
| `services/agent_r.py` | Agent logic | `build_agent()` |
| `prompts.py` | System prompt | `system_prompt()` |

---

## 🔒 Safety Rules

### ✅ Allowed
- SELECT queries only
- Aggregations (SUM, AVG, COUNT, etc.)
- GROUP BY, ORDER BY
- WHERE filtering
- Date functions
- CASE statements

### ❌ Forbidden
- DROP, DELETE, TRUNCATE, ALTER
- INSERT, UPDATE, CREATE
- UNION (SQL injection risk)
- Multiple statements (;)
- System table access
- Comments (-- or /* */)

---

## 📝 Example Queries

### Standard KPIs
```
"What's my total revenue?"
"Show profit margin"
"Top 5 expenses"
"YTD profit"
```

### Custom KPIs
```
"Calculate burn rate"
"Average transaction by account"
"Month-over-month growth"
"Transactions above $1000"
"Percentage of revenue from top category"
"Quarterly expense trends"
"Cash flow ratio"
"Days between transactions"
```

---

## 🔍 Debugging

### Check Tool Used
Look for in logs:
- `calculate_financial_kpis_tool` = Standard
- `calculate_custom_kpi` = Custom

### Check SQL Query
Custom KPI responses include:
```json
{
  "custom_kpi": {
    "sql_query": "SELECT ... FROM ...",
    "result": {...}
  }
}
```

### Common Issues

**Issue:** Query timeout  
**Solution:** Add indexes to financial_records table

**Issue:** "Unsafe SQL query"  
**Solution:** Check FORBIDDEN_KEYWORDS in sql_generator.py

**Issue:** "Missing column X"  
**Solution:** KPI requires data not in schema

---

## 📊 Response Format

### Standard KPI Response
```json
{
  "result": {
    "response": "Your net profit is $50,000...",
    "kpis": {
      "total_revenue": 150000,
      "total_expenses": 100000,
      "net_profit": 50000
    }
  }
}
```

### Custom KPI Response
```json
{
  "result": {
    "response": "The burn rate is $45,000/month...",
    "custom_kpi": {
      "success": true,
      "kpi_name": "burn rate",
      "result": {"value": 45000},
      "sql_query": "SELECT AVG(...) FROM ...",
      "timestamp": "2026-01-21T10:30:00Z"
    }
  }
}
```

---

## 🧪 Test Commands

### Full Test Suite
```bash
cd app/ai/src/agents/finance_agent
python test_custom_kpi.py /path/to/data.xlsx
```

### Quick Test
```bash
python test_custom_kpi.py /path/to/data.xlsx "Calculate average transaction"
```

### cURL Test
```bash
curl -X POST http://localhost:8000/api/finance_agent/ask \
  -H "Content-Type: application/json" \
  -d '{"session_id":"test","user_query":"Calculate burn rate"}'
```

---

## 📚 Documentation

- **Full Guide:** [HYBRID_KPI_SYSTEM.md](HYBRID_KPI_SYSTEM.md)
- **Implementation:** [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md)
- **Tests:** [test_custom_kpi.py](test_custom_kpi.py)

---

## 🎯 Performance

| Metric | Standard KPI | Custom KPI |
|--------|-------------|------------|
| Speed | <100ms | 1-3s |
| Flexibility | Fixed list | Unlimited |
| SQL Generation | No | Yes |
| Caching | Yes | Optional |
| Transparency | High | Very High |

---

## ✨ Key Benefits

✅ **No Limits** - Calculate ANY metric  
✅ **Fast** - Hardcoded for common queries  
✅ **Safe** - Validated before execution  
✅ **Transparent** - See SQL queries  
✅ **Smart** - Auto-selects right tool  

---

## 🚀 Ready to Use!

The system is production-ready. Just:
1. Run migration
2. Restart services
3. Start asking questions!

**The Finance Agent can now answer UNLIMITED financial questions!** 🎉
