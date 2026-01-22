"""
Test script for Finance Agent endpoints
Run this to verify all fixes are working
"""
import requests
import json
import time
from pathlib import Path

BASE_URL = "http://localhost:8000"
FINANCE_API = f"{BASE_URL}/api/finance_agent"

# Colors for output
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RESET = '\033[0m'

def print_success(msg):
    print(f"{GREEN}✅ {msg}{RESET}")

def print_error(msg):
    print(f"{RED}❌ {msg}{RESET}")

def print_info(msg):
    print(f"{BLUE}ℹ️  {msg}{RESET}")

def print_warning(msg):
    print(f"{YELLOW}⚠️  {msg}{RESET}")


def test_1_upload_file(file_path: str):
    """Test 1: Upload a financial file and initialize session"""
    print("\n" + "="*60)
    print("TEST 1: Upload File & Initialize Session")
    print("="*60)
    
    if not Path(file_path).exists():
        print_error(f"File not found: {file_path}")
        print_info("Please provide a valid Excel/CSV file path")
        return None, None
    
    try:
        with open(file_path, 'rb') as f:
            files = {'file': (Path(file_path).name, f)}
            data = {'sheet_name': 'Sheet1'}
            
            print_info(f"Uploading file: {Path(file_path).name}")
            response = requests.post(f"{FINANCE_API}/initialize", files=files, data=data)
            
        if response.status_code == 200:
            result = response.json()
            session_id = result.get('session_id')
            file_id = result.get('file_id')
            
            print_success(f"File uploaded successfully!")
            print_info(f"Session ID: {session_id}")
            print_info(f"File ID: {file_id}")
            print_info(f"Message: {result.get('message')}")
            
            return session_id, file_id
        else:
            print_error(f"Upload failed with status {response.status_code}")
            print_error(f"Error: {response.text}")
            return None, None
            
    except Exception as e:
        print_error(f"Exception during upload: {str(e)}")
        return None, None


def test_2_standard_kpi(session_id: str):
    """Test 2: Ask for standard KPI (should be fast)"""
    print("\n" + "="*60)
    print("TEST 2: Standard KPI Query")
    print("="*60)
    
    if not session_id:
        print_error("No session ID - skipping test")
        return
    
    try:
        data = {
            'session_id': session_id,
            'user_query': "What's my total revenue?",
            'sheet_name': 'Sheet1'
        }
        
        print_info("Query: What's my total revenue?")
        start = time.time()
        response = requests.post(f"{FINANCE_API}/ask", data=data)
        duration = time.time() - start
        
        if response.status_code == 200:
            result = response.json()
            print_success(f"Response received in {duration:.2f}s")
            print_info(f"Task: {result.get('task')}")
            print_info(f"Result: {result.get('result', '')[:200]}...")
            
            if result.get('kpis'):
                print_success("Standard KPIs returned (as expected)")
                kpis = result['kpis']
                print(f"  - Total Revenue: {kpis.get('total_revenue', 'N/A')}")
                print(f"  - Total Expenses: {kpis.get('total_expenses', 'N/A')}")
                print(f"  - Net Profit: {kpis.get('net_profit', 'N/A')}")
        else:
            print_error(f"Query failed with status {response.status_code}")
            print_error(f"Error: {response.text}")
            
    except Exception as e:
        print_error(f"Exception during standard KPI test: {str(e)}")


def test_3_custom_kpi(session_id: str):
    """Test 3: Ask for custom KPI (should use new dynamic tool)"""
    print("\n" + "="*60)
    print("TEST 3: Custom KPI Query (NEW FEATURE)")
    print("="*60)
    
    if not session_id:
        print_error("No session ID - skipping test")
        return
    
    try:
        data = {
            'session_id': session_id,
            'user_query': "Calculate the average transaction value",
            'sheet_name': 'Sheet1'
        }
        
        print_info("Query: Calculate the average transaction value")
        print_warning("This should trigger custom KPI tool (may take 2-3 seconds)")
        start = time.time()
        response = requests.post(f"{FINANCE_API}/ask", data=data)
        duration = time.time() - start
        
        if response.status_code == 200:
            result = response.json()
            print_success(f"Response received in {duration:.2f}s")
            print_info(f"Result: {result.get('result', '')[:300]}...")
            
            # Check if custom KPI was used
            result_text = str(result)
            if 'custom_kpi' in result_text or 'SQL' in result_text:
                print_success("Custom KPI tool was used! ✨")
            else:
                print_warning("May have used standard tool instead")
        else:
            print_error(f"Query failed with status {response.status_code}")
            print_error(f"Error: {response.text}")
            
    except Exception as e:
        print_error(f"Exception during custom KPI test: {str(e)}")


def test_4_complex_query(session_id: str):
    """Test 4: Complex custom query"""
    print("\n" + "="*60)
    print("TEST 4: Complex Custom Query")
    print("="*60)
    
    if not session_id:
        print_error("No session ID - skipping test")
        return
    
    try:
        data = {
            'session_id': session_id,
            'user_query': "Show me transaction count by category",
            'sheet_name': 'Sheet1'
        }
        
        print_info("Query: Show me transaction count by category")
        start = time.time()
        response = requests.post(f"{FINANCE_API}/ask", data=data)
        duration = time.time() - start
        
        if response.status_code == 200:
            result = response.json()
            print_success(f"Response received in {duration:.2f}s")
            print_info(f"Result: {result.get('result', '')[:300]}...")
        else:
            print_error(f"Query failed with status {response.status_code}")
            print_error(f"Error: {response.text}")
            
    except Exception as e:
        print_error(f"Exception during complex query test: {str(e)}")


def test_5_history(session_id: str):
    """Test 5: Get conversation history"""
    print("\n" + "="*60)
    print("TEST 5: Get Conversation History")
    print("="*60)
    
    if not session_id:
        print_error("No session ID - skipping test")
        return
    
    try:
        print_info(f"Fetching history for session: {session_id}")
        response = requests.get(f"{FINANCE_API}/history/{session_id}")
        
        if response.status_code == 200:
            result = response.json()
            messages = result.get('messages', [])
            print_success(f"History retrieved: {len(messages)} messages")
            
            for i, msg in enumerate(messages[:5], 1):  # Show first 5
                role = msg.get('role', 'unknown')
                content = msg.get('content', '')[:100]
                print(f"  {i}. [{role}] {content}...")
                
        else:
            print_error(f"History fetch failed with status {response.status_code}")
            print_error(f"Error: {response.text}")
            
    except Exception as e:
        print_error(f"Exception during history test: {str(e)}")


def run_all_tests(file_path: str):
    """Run all tests in sequence"""
    print("\n" + "🚀 "*30)
    print("FINANCE AGENT - COMPREHENSIVE TEST SUITE")
    print("🚀 "*30)
    
    # Test 1: Upload file
    session_id, file_id = test_1_upload_file(file_path)
    
    if not session_id:
        print_error("\nCannot continue - upload failed")
        return
    
    # Wait a bit for session to initialize
    time.sleep(2)
    
    # Test 2: Standard KPI
    test_2_standard_kpi(session_id)
    
    # Test 3: Custom KPI (NEW FEATURE)
    test_3_custom_kpi(session_id)
    
    # Test 4: Complex query
    test_4_complex_query(session_id)
    
    # Test 5: History
    test_5_history(session_id)
    
    # Summary
    print("\n" + "="*60)
    print("✅ TEST SUITE COMPLETE")
    print("="*60)
    print(f"Session ID: {session_id}")
    print(f"File ID: {file_id}")
    print("\nAll endpoints tested!")


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("Usage: python test_finance_endpoints.py <path_to_excel_or_csv>")
        print("\nExample:")
        print('  python test_finance_endpoints.py "C:\\path\\to\\financial_data.xlsx"')
        sys.exit(1)
    
    file_path = sys.argv[1]
    run_all_tests(file_path)
