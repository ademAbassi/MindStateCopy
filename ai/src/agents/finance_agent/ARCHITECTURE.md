# Finance Agent Architecture - Hybrid KPI System

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          USER REQUEST                                │
│              "Calculate month-over-month revenue growth"             │
└────────────────────────────┬────────────────────────────────────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────────┐
│                     API ENDPOINT                                     │
│                  /api/finance_agent/ask                              │
│                  (file_route.py)                                     │
└────────────────────────────┬────────────────────────────────────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   FINANCE AGENT (agent_r.py)                         │
│  ┌───────────────────────────────────────────────────────────┐      │
│  │  1. Load Context (file data + KPIs)                        │      │
│  │  2. Get Schema Description (schema_utils)                  │      │
│  │  3. Build Agent with Schema-Aware Prompt                   │      │
│  │  4. Initialize LangChain ReAct Agent                       │      │
│  └───────────────────────────────────────────────────────────┘      │
└────────────────────────────┬────────────────────────────────────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────────┐
│                 LLM DECISION (gpt-4o-mini)                           │
│                                                                       │
│  System Prompt Analysis:                                             │
│  "Is this a standard KPI or custom KPI?"                             │
│                                                                       │
│  Standard List: Revenue, Profit, YTD/MTD, Top 5 Expenses...         │
│  Custom: Everything else                                             │
└────────────┬────────────────────────────────┬───────────────────────┘
             ↓                                ↓
   ┌─────────────────┐              ┌──────────────────────┐
   │  STANDARD KPI   │              │   CUSTOM KPI         │
   │                 │              │                      │
   │ calculate_      │              │ calculate_custom_kpi │
   │ financial_kpis  │              │                      │
   └────────┬────────┘              └──────────┬───────────┘
            ↓                                   ↓
   ┌─────────────────┐              ┌──────────────────────┐
   │ kpi_service.py  │              │ dynamic_kpi.py       │
   │                 │              │                      │
   │ • Hardcoded     │              │ 1. Get Schema Info   │
   │   calculations  │              │    (schema_utils)    │
   │ • Fast (<100ms) │              │                      │
   │ • 13 KPIs       │              │ 2. Generate SQL      │
   │                 │              │    (sql_generator +  │
   │                 │              │     LLM)             │
   │                 │              │                      │
   │                 │              │ 3. Validate Safety   │
   │                 │              │    (check forbidden) │
   │                 │              │                      │
   │                 │              │ 4. Execute Query     │
   │                 │              │    (db_utils)        │
   │                 │              │                      │
   │                 │              │ • Flexible (1-3s)    │
   │                 │              │ • Unlimited KPIs     │
   └────────┬────────┘              └──────────┬───────────┘
            ↓                                   ↓
   ┌─────────────────┐              ┌──────────────────────┐
   │ RETURN JSON     │              │ RETURN JSON          │
   │ {               │              │ {                    │
   │   kpis: {...}   │              │   custom_kpi: {      │
   │ }               │              │     success: true,   │
   └────────┬────────┘              │     kpi_name: "...", │
            │                       │     result: {...},   │
            │                       │     sql_query: "..." │
            │                       │   }                  │
            │                       │ }                    │
            │                       └──────────┬───────────┘
            │                                  │
            └──────────────┬───────────────────┘
                           ↓
           ┌───────────────────────────────┐
           │   AGENT FORMATS RESPONSE      │
           │   (natural language + data)   │
           └───────────────┬───────────────┘
                           ↓
           ┌───────────────────────────────┐
           │   SAVE TO CHAT HISTORY        │
           │   (SQLChatMessageHistory)     │
           └───────────────┬───────────────┘
                           ↓
           ┌───────────────────────────────┐
           │   RETURN TO USER              │
           └───────────────────────────────┘
```

---

## 🔄 Data Flow: Custom KPI Calculation

```
User: "Calculate burn rate"
         ↓
┌──────────────────────────────────────┐
│ 1. Agent Receives Query              │
│    - file_id: 123                    │
│    - session_id: abc                 │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 2. Get Database Schema               │
│    schema_utils.get_table_schema()   │
│                                      │
│    Returns:                          │
│    • transaction_date (DateTime)     │
│    • amount (Float)                  │
│    • category (String)               │
│    • account (String)                │
│    • file_id (Integer)               │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 3. Build SQL Generation Prompt       │
│    sql_generator.py                  │
│                                      │
│    Prompt includes:                  │
│    • KPI description: "burn rate"    │
│    • Schema info (columns)           │
│    • Safety rules                    │
│    • file_id: 123                    │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 4. LLM Generates SQL Query           │
│    (GPT-4o-mini, temp=0.0)           │
│                                      │
│    Generated:                        │
│    SELECT                            │
│      ROUND(AVG(CASE                  │
│        WHEN amount < 0               │
│        THEN ABS(amount)              │
│        ELSE 0                        │
│      END), 2) as burn_rate           │
│    FROM financial_records            │
│    WHERE file_id = 123               │
│      AND transaction_date >= ...     │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 5. Validate SQL Safety               │
│    sql_generator.validate_sql_safety │
│                                      │
│    Checks:                           │
│    ✅ Starts with SELECT              │
│    ✅ No forbidden keywords           │
│    ✅ No multiple statements          │
│    ✅ Contains file_id filter         │
│    ✅ No comments                     │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 6. Execute Query on PostgreSQL       │
│    db_utils.execute_custom_query()   │
│                                      │
│    Result:                           │
│    { "value": 45000 }                │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 7. Save to Database (Optional)       │
│    db_utils.save_custom_kpi_result() │
│                                      │
│    Stores in: custom_kpi_results     │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 8. Format Response                   │
│    {                                 │
│      "success": true,                │
│      "kpi_name": "burn rate",        │
│      "result": {"value": 45000},     │
│      "sql_query": "SELECT ...",      │
│      "timestamp": "2026-01-21..."    │
│    }                                 │
└────────────┬─────────────────────────┘
             ↓
┌──────────────────────────────────────┐
│ 9. Return to User                    │
│    "Your burn rate is $45,000/month" │
└──────────────────────────────────────┘
```

---

## 🛠️ Component Interaction

```
┌─────────────────────────────────────────────────────────────┐
│                    FINANCE AGENT CORE                        │
│                                                              │
│  ┌────────────┐  ┌─────────────┐  ┌──────────────┐         │
│  │  Agent     │  │   Prompt    │  │  LLM         │         │
│  │  (agent_r) │←→│  (prompts)  │←→│  (OpenAI)    │         │
│  └────────────┘  └─────────────┘  └──────────────┘         │
│         ↓                ↓                  ↓                │
│  ┌──────────────────────────────────────────────────┐       │
│  │           TOOLS REGISTRY                          │       │
│  │  ┌──────────┐ ┌──────────┐ ┌────────────┐       │       │
│  │  │Standard  │ │Custom    │ │PDF         │       │       │
│  │  │KPI Tool  │ │KPI Tool  │ │Report Tool │       │       │
│  │  └────┬─────┘ └────┬─────┘ └────┬───────┘       │       │
│  └───────┼────────────┼────────────┼───────────────┘       │
│          ↓            ↓            ↓                        │
└──────────┼────────────┼────────────┼────────────────────────┘
           ↓            ↓            ↓
    ┌──────────┐  ┌──────────────────────────────┐
    │   KPI    │  │    CUSTOM KPI PIPELINE       │
    │ Service  │  │                              │
    └──────────┘  │  1. Schema Utils             │
                  │     • get_schema_description  │
                  │     • validate_feasibility   │
                  │                              │
                  │  2. SQL Generator            │
                  │     • generate_safe_sql      │
                  │     • validate_safety        │
                  │                              │
                  │  3. DB Utils                 │
                  │     • execute_custom_query   │
                  │     • save_result            │
                  └──────────────┬───────────────┘
                                 ↓
                  ┌──────────────────────────────┐
                  │    DATABASE LAYER            │
                  │                              │
                  │  • financial_records         │
                  │  • custom_kpi_results (NEW)  │
                  │  • financial_kpi_reports     │
                  └──────────────────────────────┘
```

---

## 🔐 Security Layers

```
User Query: "Calculate X"
      ↓
┌─────────────────────────┐
│ Layer 1: Prompt Guard   │  ← Agent prompt includes safety guidelines
└───────────┬─────────────┘
            ↓
┌─────────────────────────┐
│ Layer 2: LLM Generation │  ← Temperature=0 for deterministic output
└───────────┬─────────────┘
            ↓
┌─────────────────────────┐
│ Layer 3: Keyword Filter │  ← Check FORBIDDEN_KEYWORDS list
│ • DROP, DELETE, ALTER   │
│ • UNION, INSERT, UPDATE │
└───────────┬─────────────┘
            ↓
┌─────────────────────────┐
│ Layer 4: Structure Check│  ← Must be SELECT, no ; in middle
└───────────┬─────────────┘
            ↓
┌─────────────────────────┐
│ Layer 5: file_id Check  │  ← Query MUST filter by file_id
└───────────┬─────────────┘
            ↓
┌─────────────────────────┐
│ Layer 6: SQLAlchemy     │  ← Parameterized queries prevent injection
└───────────┬─────────────┘
            ↓
        EXECUTE ✅
```

---

## 📊 Decision Tree

```
                    User Query
                        ↓
            ┌───────────────────────┐
            │ Parse Query Intent    │
            └───────────┬───────────┘
                        ↓
         ┌──────────────┴──────────────┐
         ↓                             ↓
    [Standard KPI?]              [Custom KPI?]
         │                             │
    ┌────┴─────┐                  ┌────┴─────┐
    │ Yes      │ No               │ Yes      │ No
    ↓          ↓                  ↓          ↓
calculate_ [Check if]      calculate_  [Report?]
financial_ [custom]        custom_kpi      ↓
kpis                           ↓          generate_
    ↓                          ↓          pdf_report
[Return]                  [Check Schema]
Standard                        ↓
KPIs                    [Feasible?]
                              ↓
                    ┌─────────┴─────────┐
                    ↓                   ↓
                  [Yes]               [No]
                    ↓                   ↓
            [Generate SQL]      [Explain Missing
                    ↓            Columns]
            [Validate]
                    ↓
            [Execute]
                    ↓
            [Return Result]
```

---

## 🎯 Performance Profile

```
Request Type     | Time   | Complexity | Flexibility
─────────────────┼────────┼────────────┼────────────
Standard KPI     | <100ms | Low        | Fixed
Custom KPI       | 1-3s   | Medium     | Unlimited
PDF Report       | 2-5s   | High       | Fixed

Bottlenecks:
• LLM API call (500-1000ms)
• SQL generation (200-500ms)
• Query execution (100-500ms)
• JSON formatting (50-100ms)

Optimizations:
✓ Cache frequent queries
✓ Index database columns
✓ Batch similar requests
✓ Use connection pooling
```

---

## 🔄 State Management

```
┌────────────────────────────────────┐
│         Session State              │
│  • session_id                      │
│  • file_id                         │
│  • cached_payload                  │
│  • cached_kpis                     │
└────────────┬───────────────────────┘
             ↓
┌────────────────────────────────────┐
│      Chat History (SQL)            │
│  • User messages                   │
│  • AI responses                    │
│  • Tool invocations                │
└────────────┬───────────────────────┘
             ↓
┌────────────────────────────────────┐
│    Persistent Storage (Postgres)   │
│  • financial_records               │
│  • custom_kpi_results              │
│  • financial_kpi_reports           │
│  • pdf_reports                     │
└────────────────────────────────────┘
```

This architecture provides flexibility, safety, and transparency! 🚀
