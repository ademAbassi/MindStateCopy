"""
Simple test script for Finance Agent endpoints - with AUTH support
Usage: python test_finance_simple.py <path_to_excel_file>
"""
import sys
import os
import requests
import json
from pathlib import Path

# Configuration
BASE_URL = "http://localhost:8000"
WORKSPACE_ID = "test-workspace-finance"
AUTH_TOKEN = os.getenv("AUTH_TOKEN", "")  # Optional: Set AUTH_TOKEN environment variable

# Colors
GREEN = '\033[92m'
RED = '\033[91m'
BLUE = '\033[94m'
YELLOW = '\033[93m'
RESET = '\033[0m'


def get_headers(content_type='application/json'):
    """Get headers with optional authentication"""
    headers = {}
    if content_type:
        headers['Content-Type'] = content_type
    if AUTH_TOKEN:
        headers['Authorization'] = f'Bearer {AUTH_TOKEN}'
        print(f"{BLUE}🔐 Using authentication token{RESET}")
    else:
        print(f"{YELLOW}⚠️  No AUTH_TOKEN set - requests may fail if auth is required{RESET}")
    return headers


def test_upload(file_path):
    """Upload file and initialize session"""
    print("\n" + "="*70)
    print("TEST 1: Upload File & Initialize Session")
    print("="*70)
    
    if not Path(file_path).exists():
        print(f"{RED}❌ File not found: {file_path}{RESET}")
        return None
    
    try:
        # For file upload, don't set Content-Type (requests will set it with boundary)
        headers = {}
        if AUTH_TOKEN:
            headers['Authorization'] = f'Bearer {AUTH_TOKEN}'
        
        with open(file_path, 'rb') as f:
            files = {'file': (Path(file_path).name, f, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
            data = {'workspace_id': WORKSPACE_ID}
            
            print(f"{BLUE}📤 Uploading: {Path(file_path).name}{RESET}")
            response = requests.post(
                f"{BASE_URL}/api/finance_agent/initialize",
                files=files,
                data=data,
                headers=headers
            )
        
        if response.status_code == 200:
            result = response.json()
            file_id = result.get('file_id')
            print(f"{GREEN}✅ Upload successful!{RESET}")
            print(f"{BLUE}📋 File ID: {file_id}{RESET}")
            print(f"{BLUE}📊 Records: {result.get('records_count', 'N/A')}{RESET}")
            return file_id
        else:
            print(f"{RED}❌ Upload failed: {response.status_code}{RESET}")
            print(f"{RED}Error: {response.text}{RESET}")
            return None
            
    except Exception as e:
        print(f"{RED}❌ Exception: {str(e)}{RESET}")
        return None


def test_standard_kpi(file_id):
    """Test standard KPI calculation"""
    print("\n" + "="*70)
    print("TEST 2: Standard KPI - Total Revenue")
    print("="*70)
    
    headers = get_headers()
    payload = {
        "message": "Calculate the total revenue",
        "workspace_id": WORKSPACE_ID,
        "file_id": file_id
    }
    
    print(f"{BLUE}💬 Query: {payload['message']}{RESET}")
    response = requests.post(f"{BASE_URL}/api/finance_agent/ask", json=payload, headers=headers)
    
    if response.status_code == 200:
        result = response.json()
        print(f"{GREEN}✅ Standard KPI calculated{RESET}")
        print(f"{BLUE}📈 Response: {json.dumps(result, indent=2)[:300]}...{RESET}")
        return True
    else:
        print(f"{RED}❌ Failed: {response.status_code}{RESET}")
        print(f"{RED}{response.text}{RESET}")
        return False


def test_custom_kpi(file_id):
    """Test custom KPI with SQL generation"""
    print("\n" + "="*70)
    print("TEST 3: Custom KPI - Average Profit Margin by Product")
    print("="*70)
    
    headers = get_headers()
    payload = {
        "message": "What is the average profit margin by product?",
        "workspace_id": WORKSPACE_ID,
        "file_id": file_id
    }
    
    print(f"{BLUE}💬 Query: {payload['message']}{RESET}")
    response = requests.post(f"{BASE_URL}/api/finance_agent/ask", json=payload, headers=headers)
    
    if response.status_code == 200:
        result = response.json()
        print(f"{GREEN}✅ Custom KPI calculated{RESET}")
        print(f"{BLUE}📊 Response: {json.dumps(result, indent=2)[:300]}...{RESET}")
        return True
    else:
        print(f"{RED}❌ Failed: {response.status_code}{RESET}")
        print(f"{RED}{response.text}{RESET}")
        return False


def test_complex_query(file_id):
    """Test complex custom query"""
    print("\n" + "="*70)
    print("TEST 4: Complex Query - Top Products with Growth")
    print("="*70)
    
    headers = get_headers()
    payload = {
        "message": "Show me the top 5 products by total sales amount",
        "workspace_id": WORKSPACE_ID,
        "file_id": file_id
    }
    
    print(f"{BLUE}💬 Query: {payload['message']}{RESET}")
    response = requests.post(f"{BASE_URL}/api/finance_agent/ask", json=payload, headers=headers)
    
    if response.status_code == 200:
        result = response.json()
        print(f"{GREEN}✅ Complex query executed{RESET}")
        print(f"{BLUE}📊 Response: {json.dumps(result, indent=2)[:300]}...{RESET}")
        return True
    else:
        print(f"{RED}❌ Failed: {response.status_code}{RESET}")
        print(f"{RED}{response.text}{RESET}")
        return False


def test_history(file_id):
    """Test custom KPI history retrieval"""
    print("\n" + "="*70)
    print("TEST 5: Custom KPI History")
    print("="*70)
    
    headers = {}
    if AUTH_TOKEN:
        headers['Authorization'] = f'Bearer {AUTH_TOKEN}'
    
    print(f"{BLUE}📜 Fetching history for file: {file_id}{RESET}")
    response = requests.get(f"{BASE_URL}/api/finance_agent/history/{file_id}", headers=headers)
    
    if response.status_code == 200:
        result = response.json()
        print(f"{GREEN}✅ History retrieved{RESET}")
        print(f"{BLUE}📋 Results: {json.dumps(result, indent=2)[:300]}...{RESET}")
        return True
    else:
        print(f"{RED}❌ Failed: {response.status_code}{RESET}")
        print(f"{RED}{response.text}{RESET}")
        return False


def main():
    if len(sys.argv) < 2:
        print(f"{RED}Usage: python test_finance_simple.py <path_to_excel_file>{RESET}")
        print(f"{YELLOW}Optional: Set AUTH_TOKEN environment variable for authentication{RESET}")
        print(f"{YELLOW}Example: set AUTH_TOKEN=your_token && python test_finance_simple.py file.xlsx{RESET}")
        sys.exit(1)
    
    file_path = sys.argv[1]
    
    print(f"\n{BLUE}{'='*70}")
    print("🚀 FINANCE AGENT TEST SUITE")
    print(f"{'='*70}{RESET}")
    print(f"{BLUE}📁 File: {file_path}{RESET}")
    print(f"{BLUE}🌐 API: {BASE_URL}{RESET}")
    print(f"{BLUE}📦 Workspace: {WORKSPACE_ID}{RESET}")
    
    # Test 1: Upload
    file_id = test_upload(file_path)
    if not file_id:
        print(f"\n{RED}❌ Upload failed - cannot continue with other tests{RESET}")
        sys.exit(1)
    
    # Test 2: Standard KPI
    test_standard_kpi(file_id)
    
    # Test 3: Custom KPI
    test_custom_kpi(file_id)
    
    # Test 4: Complex Query
    test_complex_query(file_id)
    
    # Test 5: History
    test_history(file_id)
    
    print(f"\n{GREEN}{'='*70}")
    print("✅ ALL TESTS COMPLETED")
    print(f"{'='*70}{RESET}\n")


if __name__ == "__main__":
    main()
