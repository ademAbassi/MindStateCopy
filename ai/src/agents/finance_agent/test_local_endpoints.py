"""
Local test script for Finance Agent endpoints
Tests file upload, validation, and KPI calculation
"""
import requests
import json
import sys
from pathlib import Path
from typing import Optional

# Test configuration
BASE_URL = "http://localhost:8001"
API_BASE = f"{BASE_URL}/api/finance_agent"

# Colors
GREEN = '\033[92m'
RED = '\033[91m'
BLUE = '\033[94m'
YELLOW = '\033[93m'
RESET = '\033[0m'


def print_header(text: str):
    print(f"\n{BLUE}{'='*70}")
    print(f"{text}")
    print(f"{'='*70}{RESET}\n")


def test_upload_finance_file(file_path: str) -> Optional[tuple]:
    """Test uploading a finance file"""
    print_header("TEST 1: Upload Finance File with LLM Validation")
    
    if not Path(file_path).exists():
        print(f"{RED}❌ File not found: {file_path}{RESET}")
        return None
    
    try:
        with open(file_path, 'rb') as f:
            files = {'file': (Path(file_path).name, f)}
            data = {'sheet_name': 'Sheet1'}
            
            print(f"{BLUE}📤 Uploading: {Path(file_path).name}{RESET}")
            print(f"{BLUE}🤖 LLM will validate if this is a finance file...{RESET}")
            
            response = requests.post(
                f"{API_BASE}/initialize",
                files=files,
                data=data,
                timeout=60
            )
        
        if response.status_code == 200:
            result = response.json()
            print(f"{GREEN}✅ File accepted as finance file!{RESET}")
            print(f"{BLUE}📋 Session ID: {result.get('session_id')}{RESET}")
            print(f"{BLUE}📄 File ID: {result.get('file_id')}{RESET}")
            print(f"{BLUE}💬 Message: {result.get('message')}{RESET}")
            return result.get('session_id'), result.get('file_id')
        elif response.status_code == 400:
            error = response.json()
            print(f"{YELLOW}⚠️  File rejected:{RESET}")
            print(f"{YELLOW}{error.get('detail')}{RESET}")
            return None
        else:
            print(f"{RED}❌ Upload failed: {response.status_code}{RESET}")
            print(f"{RED}{response.text}{RESET}")
            return None
            
    except Exception as e:
        print(f"{RED}❌ Exception: {str(e)}{RESET}")
        return None


def test_upload_non_finance_file(file_path: str):
    """Test uploading a non-finance file (should be rejected)"""
    print_header("TEST 2: Upload Non-Finance File (Should be Rejected)")
    
    if not Path(file_path).exists():
        print(f"{YELLOW}⚠️  Test file not found: {file_path}{RESET}")
        print(f"{YELLOW}   Skipping test...{RESET}")
        return
    
    try:
        with open(file_path, 'rb') as f:
            files = {'file': (Path(file_path).name, f)}
            data = {'sheet_name': 'Sheet1'}
            
            print(f"{BLUE}📤 Uploading: {Path(file_path).name}{RESET}")
            print(f"{BLUE}🤖 LLM should reject this as non-finance file...{RESET}")
            
            response = requests.post(
                f"{API_BASE}/initialize",
                files=files,
                data=data,
                timeout=60
            )
        
        if response.status_code == 400:
            error = response.json()
            print(f"{GREEN}✅ File correctly rejected!{RESET}")
            print(f"{YELLOW}📝 Rejection message:{RESET}")
            print(f"{YELLOW}{error.get('detail')}{RESET}")
        else:
            print(f"{RED}❌ File was NOT rejected (should have been){RESET}")
            print(f"{RED}Status: {response.status_code}{RESET}")
            
    except Exception as e:
        print(f"{RED}❌ Exception: {str(e)}{RESET}")


def test_ask_question(session_id: str, file_id: str):
    """Test asking a question"""
    print_header("TEST 3: Ask Finance Question")
    
    questions = [
        "Calculate the total revenue",
        "What is the average transaction amount?",
        "Show me the top 5 categories by spending"
    ]
    
    for i, question in enumerate(questions, 1):
        print(f"\n{BLUE}Question {i}: {question}{RESET}")
        
        try:
            data = {
                'session_id': session_id,
                'user_query': question,
                'sheet_name': 'Sheet1'
            }
            
            response = requests.post(
                f"{API_BASE}/ask",
                data=data,
                timeout=60
            )
            
            if response.status_code == 200:
                result = response.json()
                print(f"{GREEN}✅ Answer received{RESET}")
                print(f"{BLUE}📊 Result: {result.get('result')[:200]}...{RESET}")
                
                if result.get('kpis'):
                    print(f"{BLUE}📈 KPIs: {json.dumps(result.get('kpis'), indent=2)[:200]}...{RESET}")
            else:
                print(f"{RED}❌ Failed: {response.status_code}{RESET}")
                print(f"{RED}{response.text}{RESET}")
                
        except Exception as e:
            print(f"{RED}❌ Exception: {str(e)}{RESET}")


def test_history(session_id: str):
    """Test getting conversation history"""
    print_header("TEST 4: Get Conversation History")
    
    try:
        response = requests.get(
            f"{API_BASE}/history/{session_id}",
            timeout=30
        )
        
        if response.status_code == 200:
            result = response.json()
            print(f"{GREEN}✅ History retrieved{RESET}")
            print(f"{BLUE}📝 Messages: {len(result.get('messages', []))}{RESET}")
            
            for i, msg in enumerate(result.get('messages', [])[:3], 1):
                print(f"\n  Message {i}:")
                print(f"    Role: {msg.get('role')}")
                print(f"    Content: {msg.get('content')[:100]}...")
        else:
            print(f"{RED}❌ Failed: {response.status_code}{RESET}")
            print(f"{RED}{response.text}{RESET}")
            
    except Exception as e:
        print(f"{RED}❌ Exception: {str(e)}{RESET}")


def main():
    print(f"\n{BLUE}{'='*70}")
    print("🚀 FINANCE AGENT LOCAL TEST SUITE")
    print(f"{'='*70}{RESET}")
    print(f"{BLUE}🌐 API Base: {API_BASE}{RESET}")
    print(f"{YELLOW}⚠️  Make sure the local server is running on port 8001{RESET}")
    print(f"{YELLOW}   Run: python run_local_test.py{RESET}\n")
    
    # Check if server is running
    try:
        response = requests.get(f"{BASE_URL}/docs", timeout=5)
        if response.status_code != 200:
            print(f"{RED}❌ Server not responding. Start it with: python run_local_test.py{RESET}")
            sys.exit(1)
        print(f"{GREEN}✅ Server is running{RESET}\n")
    except:
        print(f"{RED}❌ Cannot connect to server at {BASE_URL}{RESET}")
        print(f"{YELLOW}   Start it with: python run_local_test.py{RESET}")
        sys.exit(1)
    
    # Test 1: Upload finance file
    if len(sys.argv) > 1:
        finance_file = sys.argv[1]
    else:
        finance_file = r"C:\Users\Wassim ATTIA\Desktop\mindstat\app\ai\src\agents\finance_agent\Financial Sample.xlsx"
    
    result = test_upload_finance_file(finance_file)
    
    if not result:
        print(f"\n{RED}❌ Finance file upload failed - cannot continue{RESET}")
        return
    
    session_id, file_id = result
    
    # Test 2: Try uploading a non-finance file (if provided)
    if len(sys.argv) > 2:
        non_finance_file = sys.argv[2]
        test_upload_non_finance_file(non_finance_file)
    
    # Test 3: Ask questions
    test_ask_question(session_id, file_id)
    
    # Test 4: Get history
    test_history(session_id)
    
    print(f"\n{GREEN}{'='*70}")
    print("✅ ALL TESTS COMPLETED")
    print(f"{'='*70}{RESET}\n")


if __name__ == "__main__":
    main()
