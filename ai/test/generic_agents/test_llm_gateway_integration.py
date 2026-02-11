#!/usr/bin/env python3

"""
Test script for LLM Gateway integration in generic agent chat.

This script tests:
1. LLM Gateway functionality
2. Cost computation
3. Usage tracking
4. Limit enforcement
"""

import sys
import os

# Add the ai directory to the Python path
sys.path.append(os.path.join(os.path.dirname(__file__), '../..'))

from datetime import datetime
from unittest.mock import Mock, patch
from fastapi import HTTPException

# Mock database models and session
class MockUser:
    def __init__(self, user_id, requests=0, requests_limit=None, costs=0.0, costs_limit=None):
        self.id = user_id
        self.requests = requests
        self.requests_limit = requests_limit
        self.costs = costs
        self.costs_limit = costs_limit

class MockUsageRecord:
    def __init__(self, user_id, model, usage_type, input_tokens, output_tokens, cost_usd):
        self.id = "mock_usage_id"
        self.user_id = user_id
        self.model = model
        self.usage_type = usage_type
        self.input_tokens = input_tokens
        self.output_tokens = output_tokens
        self.cost_usd = cost_usd
        self.timestamp = datetime.utcnow()

class MockSession:
    def __init__(self):
        self.committed = False
        self.added_objects = []
        
    def query(self, model_class):
        return MockQuery(self, model_class)
        
    def add(self, obj):
        self.added_objects.append(obj)
        
    def commit(self):
        self.committed = True
        
    def rollback(self):
        pass

class MockQuery:
    def __init__(self, session, model_class):
        self.session = session
        self.model_class = model_class
        self.filter_criteria = {}
        
    def filter(self, *args, **kwargs):
        self.filter_criteria = kwargs
        return self
        
    def first(self):
        # Return a mock user for testing
        if self.model_class.__name__ == "UserModel":
            user_id = self.filter_criteria.get("id", "test_user")
            return MockUser(user_id)
        return None

def test_cost_calculation():
    """Test cost calculation functionality"""
    print("Testing cost calculation...")
    
    from ai.src.utils.cost import calculate_cost
    
    # Test with gpt-4o-mini
    cost = calculate_cost("gpt-4o-mini", 1000, 500)
    expected_cost = (1000 * 0.15 / 1_000_000) + (500 * 0.6 / 1_000_000)
    expected_cost = 0.00015 + 0.0003
    
    print(f"  Input tokens: 1000, Output tokens: 500")
    print(f"  Calculated cost: ${cost:.6f}")
    print(f"  Expected cost: ${expected_cost:.6f}")
    
    assert abs(cost - expected_cost) < 1e-6, f"Cost calculation mismatch: {cost} vs {expected_cost}"
    print("  ✓ Cost calculation test passed")

def test_llm_gateway_validation():
    """Test LLM Gateway model validation"""
    print("\nTesting LLM Gateway validation...")
    
    from ai.src.generic_agents.services.llm_gateway import LLMGateway
    
    gateway = LLMGateway()
    
    # Test valid model
    assert gateway.validate_model("gpt-4o-mini"), "Valid model should be accepted"
    print("  ✓ Valid model accepted")
    
    # Test invalid model
    assert not gateway.validate_model("invalid-model"), "Invalid model should be rejected"
    print("  ✓ Invalid model rejected")
    
    # Test model provider detection
    assert gateway.get_model_provider("gpt-4o-mini") == "openai", "Should detect OpenAI model"
    assert gateway.get_model_provider("claude-sonnet-4-5") == "anthropic", "Should detect Anthropic model"
    assert gateway.get_model_provider("grok-4-1-fast-reasoning") == "xai", "Should detect xAI model"
    print("  ✓ Model provider detection works")

def test_usage_tracking():
    """Test usage tracking functionality"""
    print("\nTesting usage tracking...")
    
    # Import the function we want to test
    from ai.src.generic_agents.services.chat_service_v2 import check_user_limits_and_update_usage
    
    # Create mock session
    mock_session = MockSession()
    
    # Test with a user that has no limits
    print("  Testing user with no limits...")
    try:
        usage_record = check_user_limits_and_update_usage(
            user_id="test_user",
            model="gpt-4o-mini", 
            input_tokens=1000,
            output_tokens=500,
            db=mock_session
        )
        print("  ✓ User with no limits processed successfully")
        assert usage_record is not None, "Usage record should be created"
        assert usage_record.user_id == "test_user", "Usage record should have correct user ID"
        assert usage_record.model == "gpt-4o-mini", "Usage record should have correct model"
        print("  ✓ Usage record created correctly")
        
    except Exception as e:
        print(f"  ✗ Error: {e}")
        return False
    
    return True

def test_request_limits():
    """Test request limit enforcement"""
    print("\nTesting request limit enforcement...")
    
    from ai.src.generic_agents.services.chat_service_v2 import check_user_limits_and_update_usage
    
    # Create a mock user with request limit
    mock_user = MockUser("limited_user", requests=9, requests_limit=10, costs=0.0, costs_limit=None)
    
    # Create mock session that returns our limited user
    mock_session = MockSession()
    
    # Mock the query to return our limited user
    original_query = mock_session.query
    def mock_query(model_class):
        mock_q = MockQuery(mock_session, model_class)
        if model_class.__name__ == "UserModel":
            mock_q.first = lambda: mock_user
        return mock_q
    
    mock_session.query = mock_query
    
    # Test that user can make one more request
    print("  Testing user at limit-1...")
    try:
        usage_record = check_user_limits_and_update_usage(
            user_id="limited_user",
            model="gpt-4o-mini",
            input_tokens=100,
            output_tokens=50,
            db=mock_session
        )
        print("  ✓ User at limit-1 processed successfully")
        assert mock_user.requests == 10, "User requests should be incremented to limit"
        print("  ✓ Request count updated correctly")
        
    except Exception as e:
        print(f"  ✗ Error: {e}")
        return False
    
    # Test that user cannot exceed limit
    print("  Testing user at limit...")
    try:
        usage_record = check_user_limits_and_update_usage(
            user_id="limited_user",
            model="gpt-4o-mini",
            input_tokens=100,
            output_tokens=50,
            db=mock_session
        )
        print("  ✗ User at limit should have been rejected")
        return False
        
    except HTTPException as e:
        if e.status_code == 429 and "Request limit exceeded" in str(e.detail):
            print("  ✓ User at limit correctly rejected")
        else:
            print(f"  ✗ Wrong exception: {e}")
            return False
    except Exception as e:
        print(f"  ✗ Unexpected error: {e}")
        return False
    
    return True

def test_cost_limits():
    """Test cost limit enforcement"""
    print("\nTesting cost limit enforcement...")
    
    from ai.src.generic_agents.services.chat_service_v2 import check_user_limits_and_update_usage
    
    # Create a mock user with cost limit
    mock_user = MockUser("cost_limited_user", requests=0, requests_limit=None, costs=0.95, costs_limit=1.00)
    
    # Create mock session that returns our cost-limited user
    mock_session = MockSession()
    
    # Mock the query to return our cost-limited user
    def mock_query(model_class):
        mock_q = MockQuery(mock_session, model_class)
        if model_class.__name__ == "UserModel":
            mock_q.first = lambda: mock_user
        return mock_q
    
    mock_session.query = mock_query
    
    # Test that user can make a small request that stays under limit
    print("  Testing small request under limit...")
    try:
        usage_record = check_user_limits_and_update_usage(
            user_id="cost_limited_user",
            model="gpt-4o-mini",  # $0.15 per 1M input, $0.60 per 1M output
            input_tokens=100,     # $0.000015
            output_tokens=50,     # $0.000030
            db=mock_session
        )
        print("  ✓ Small request under limit processed successfully")
        total_cost = 0.95 + 0.000015 + 0.000030
        assert abs(mock_user.costs - total_cost) < 1e-6, f"Cost should be updated: {mock_user.costs} vs {total_cost}"
        print("  ✓ Cost updated correctly")
        
    except Exception as e:
        print(f"  ✗ Error: {e}")
        return False
    
    # Test that user cannot exceed cost limit
    print("  Testing request that would exceed limit...")
    try:
        usage_record = check_user_limits_and_update_usage(
            user_id="cost_limited_user",
            model="gpt-4o-mini",
            input_tokens=100000,  # $0.015
            output_tokens=50000,  # $0.030
            db=mock_session
        )
        print("  ✗ Request exceeding cost limit should have been rejected")
        return False
        
    except HTTPException as e:
        if e.status_code == 429 and "Cost limit exceeded" in str(e.detail):
            print("  ✓ Request exceeding cost limit correctly rejected")
        else:
            print(f"  ✗ Wrong exception: {e}")
            return False
    except Exception as e:
        print(f"  ✗ Unexpected error: {e}")
        return False
    
    return True

def main():
    """Run all tests"""
    print("=" * 60)
    print("LLM Gateway Integration Test Suite")
    print("=" * 60)
    
    tests = [
        test_cost_calculation,
        test_llm_gateway_validation,
        test_usage_tracking,
        test_request_limits,
        test_cost_limits,
    ]
    
    passed = 0
    failed = 0
    
    for test in tests:
        try:
            result = test()
            if result is False:
                failed += 1
            else:
                passed += 1
        except Exception as e:
            print(f"  ✗ Test failed with exception: {e}")
            failed += 1
    
    print("\n" + "=" * 60)
    print(f"Test Results: {passed} passed, {failed} failed")
    print("=" * 60)
    
    if failed == 0:
        print("🎉 All tests passed! LLM Gateway integration is working correctly.")
        return True
    else:
        print("❌ Some tests failed. Please check the implementation.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)