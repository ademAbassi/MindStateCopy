# Finance Agent - Custom KPI Examples & Test Cases

"""
This file demonstrates how to use the new custom KPI calculation feature
with various examples and test cases.
"""

import requests
import json

# Configuration
BASE_URL = "http://localhost:8000/api/finance_agent"
SESSION_ID = "test_custom_kpi_session"

# Example test data
TEST_CASES = {
    "standard_kpis": [
        {
            "query": "What's my total revenue?",
            "expected_tool": "calculate_financial_kpis_tool",
            "description": "Should use standard hardcoded KPI"
        },
        {
            "query": "Show me the top 5 expense categories",
            "expected_tool": "calculate_financial_kpis_tool",
            "description": "Standard KPI with breakdown"
        },
        {
            "query": "Calculate profit margin",
            "expected_tool": "calculate_financial_kpis_tool",
            "description": "Standard ratio calculation"
        },
    ],
    
    "custom_kpis": [
        {
            "query": "Calculate the average transaction value",
            "expected_tool": "calculate_custom_kpi",
            "description": "Simple aggregation",
            "expected_sql_pattern": "AVG(amount)"
        },
        {
            "query": "What's the burn rate for the last 3 months?",
            "expected_tool": "calculate_custom_kpi",
            "description": "Time-based calculation with filtering",
            "expected_sql_pattern": "WHERE.*AND.*amount < 0"
        },
        {
            "query": "Show me transaction count by category",
            "expected_tool": "calculate_custom_kpi",
            "description": "Grouping and counting",
            "expected_sql_pattern": "GROUP BY category"
        },
        {
            "query": "Calculate month-over-month revenue growth",
            "expected_tool": "calculate_custom_kpi",
            "description": "Growth calculation with LAG",
            "expected_sql_pattern": "LAG|LEAD|DATE_TRUNC"
        },
        {
            "query": "What's the average days between transactions?",
            "expected_tool": "calculate_custom_kpi",
            "description": "Date difference calculation",
            "expected_sql_pattern": "transaction_date"
        },
        {
            "query": "Show me the largest expense in each category",
            "expected_tool": "calculate_custom_kpi",
            "description": "MAX with GROUP BY",
            "expected_sql_pattern": "MAX.*GROUP BY"
        },
        {
            "query": "Calculate the cash flow ratio",
            "expected_tool": "calculate_custom_kpi",
            "description": "Custom ratio calculation",
            "expected_sql_pattern": "SUM"
        },
        {
            "query": "What percentage of transactions are above 1000?",
            "expected_tool": "calculate_custom_kpi",
            "description": "Percentage calculation with condition",
            "expected_sql_pattern": "amount > 1000"
        },
    ],
    
    "edge_cases": [
        {
            "query": "Calculate customer lifetime value",
            "expected_behavior": "error_or_approximation",
            "description": "Requires customer data (may not exist)",
            "note": "Should explain missing customer_id column"
        },
        {
            "query": "Show me inventory turnover",
            "expected_behavior": "error_or_approximation",
            "description": "Requires inventory data",
            "note": "Should explain missing inventory columns"
        },
    ]
}


def test_initialize(file_path: str):
    """Initialize a session with a financial file."""
    print("\n" + "="*60)
    print("🚀 INITIALIZING SESSION")
    print("="*60)
    
    with open(file_path, 'rb') as f:
        files = {'file': f}
        data = {'session_id': SESSION_ID}
        
        response = requests.post(
            f"{BASE_URL}/initialize",
            data=data,
            files=files
        )
    
    result = response.json()
    print(f"✅ Session initialized: {result.get('session_id')}")
    print(f"📁 File ID: {result.get('file_id')}")
    return result


def test_standard_kpi(query: str, description: str):
    """Test standard KPI calculation."""
    print("\n" + "-"*60)
    print(f"📊 STANDARD KPI: {description}")
    print(f"Query: {query}")
    print("-"*60)
    
    response = requests.post(
        f"{BASE_URL}/ask",
        json={
            "session_id": SESSION_ID,
            "user_query": query
        }
    )
    
    result = response.json()
    print(f"Response: {result.get('result', {}).get('response', 'No response')[:200]}")
    
    if result.get('result', {}).get('kpis'):
        print("✅ Used standard KPI tool")
    else:
        print("⚠️  May have used custom KPI tool")
    
    return result


def test_custom_kpi(query: str, description: str, expected_sql_pattern: str = None):
    """Test custom KPI calculation."""
    print("\n" + "-"*60)
    print(f"✨ CUSTOM KPI: {description}")
    print(f"Query: {query}")
    print("-"*60)
    
    response = requests.post(
        f"{BASE_URL}/ask",
        json={
            "session_id": SESSION_ID,
            "user_query": query
        }
    )
    
    result = response.json()
    custom_kpi = result.get('result', {}).get('custom_kpi')
    
    if custom_kpi:
        print("✅ Used custom KPI tool")
        print(f"KPI Name: {custom_kpi.get('kpi_name')}")
        print(f"Success: {custom_kpi.get('success')}")
        
        if custom_kpi.get('sql_query'):
            print(f"\n📝 Generated SQL:")
            print(custom_kpi['sql_query'])
            
            if expected_sql_pattern:
                import re
                if re.search(expected_sql_pattern, custom_kpi['sql_query'], re.IGNORECASE):
                    print(f"✅ SQL pattern matched: {expected_sql_pattern}")
                else:
                    print(f"⚠️  SQL pattern not found: {expected_sql_pattern}")
        
        print(f"\n📊 Result:")
        print(json.dumps(custom_kpi.get('result'), indent=2))
    else:
        print("❌ Custom KPI tool not used")
        print(f"Response: {result.get('result', {}).get('response', 'No response')[:200]}")
    
    return result


def test_edge_case(query: str, description: str, note: str):
    """Test edge cases and error handling."""
    print("\n" + "-"*60)
    print(f"⚠️  EDGE CASE: {description}")
    print(f"Query: {query}")
    print(f"Note: {note}")
    print("-"*60)
    
    response = requests.post(
        f"{BASE_URL}/ask",
        json={
            "session_id": SESSION_ID,
            "user_query": query
        }
    )
    
    result = response.json()
    custom_kpi = result.get('result', {}).get('custom_kpi')
    
    if custom_kpi:
        if not custom_kpi.get('success'):
            print(f"✅ Properly handled error")
            print(f"Error: {custom_kpi.get('error')}")
        else:
            print(f"⚠️  Succeeded despite potential data limitations")
            print(f"Result: {custom_kpi.get('result')}")
    else:
        print(f"Response: {result.get('result', {}).get('response', 'No response')[:200]}")
    
    return result


def run_all_tests(file_path: str):
    """Run comprehensive test suite."""
    print("\n" + "="*60)
    print("🧪 FINANCE AGENT - CUSTOM KPI TEST SUITE")
    print("="*60)
    
    # Initialize session
    test_initialize(file_path)
    
    # Test standard KPIs
    print("\n\n" + "="*60)
    print("1️⃣  TESTING STANDARD KPIs (Hardcoded)")
    print("="*60)
    for test in TEST_CASES["standard_kpis"]:
        try:
            test_standard_kpi(test["query"], test["description"])
        except Exception as e:
            print(f"❌ Error: {e}")
    
    # Test custom KPIs
    print("\n\n" + "="*60)
    print("2️⃣  TESTING CUSTOM KPIs (Dynamic SQL)")
    print("="*60)
    for test in TEST_CASES["custom_kpis"]:
        try:
            test_custom_kpi(
                test["query"],
                test["description"],
                test.get("expected_sql_pattern")
            )
        except Exception as e:
            print(f"❌ Error: {e}")
    
    # Test edge cases
    print("\n\n" + "="*60)
    print("3️⃣  TESTING EDGE CASES")
    print("="*60)
    for test in TEST_CASES["edge_cases"]:
        try:
            test_edge_case(
                test["query"],
                test["description"],
                test["note"]
            )
        except Exception as e:
            print(f"❌ Error: {e}")
    
    print("\n\n" + "="*60)
    print("✅ TEST SUITE COMPLETE")
    print("="*60)


def quick_test(query: str, file_path: str = None):
    """Quick single query test."""
    if file_path:
        test_initialize(file_path)
    
    print("\n" + "="*60)
    print(f"🔍 QUICK TEST")
    print(f"Query: {query}")
    print("="*60)
    
    response = requests.post(
        f"{BASE_URL}/ask",
        json={
            "session_id": SESSION_ID,
            "user_query": query
        }
    )
    
    result = response.json()
    print(json.dumps(result, indent=2))
    return result


# Example usage
if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python test_custom_kpi.py <excel_file_path>              # Run full test suite")
        print("  python test_custom_kpi.py <excel_file_path> '<query>'   # Quick test")
        sys.exit(1)
    
    file_path = sys.argv[1]
    
    if len(sys.argv) == 3:
        # Quick test with specific query
        quick_test(sys.argv[2], file_path)
    else:
        # Full test suite
        run_all_tests(file_path)
