# ai/src/utils/signed_urls.py
import hmac
import hashlib
import time
import os
from urllib.parse import urlencode

# Secret key for signing URLs (should be in .env)
SECRET_KEY = os.getenv("SIGNED_URL_SECRET", "default-insecure-secret-change-me")
DEFAULT_EXPIRY_SECONDS = 7 * 24 * 3600  # 7 days — let users share/revisit reports


def sign_url(base_url: str, conversation_id: str, expires_in: int = DEFAULT_EXPIRY_SECONDS) -> str:
    """
    Generate a signed URL with expiration.
    
    Args:
        base_url: The base URL (e.g., "http://localhost:8000/ai/insight/generated_report.pdf")
        conversation_id: The conversation UUID
        expires_in: Time in seconds until expiration (default: 1 hour)
    
    Returns:
        Full signed URL with conversation_id, expires, and sig query parameters
    """
    expires = int(time.time()) + expires_in
    
    # Create signature data: conversation_id + expires timestamp
    data = f"{conversation_id}:{expires}"
    signature = hmac.new(
        SECRET_KEY.encode('utf-8'),
        data.encode('utf-8'),
        hashlib.sha256
    ).hexdigest()
    
    # Build query parameters
    params = {
        'conversation_id': conversation_id,
        'expires': str(expires),
        'sig': signature
    }
    
    # Append to base URL
    separator = '&' if '?' in base_url else '?'
    return f"{base_url}{separator}{urlencode(params)}"


def verify_signed_url(conversation_id: str, expires: str, signature: str) -> bool:
    """
    Verify a signed URL's signature and expiration.
    
    Args:
        conversation_id: The conversation UUID from query params
        expires: The expiration timestamp from query params
        signature: The HMAC signature from query params
    
    Returns:
        True if signature is valid and not expired, False otherwise
    """
    try:
        # Check expiration
        expires_time = int(expires)
        if expires_time < time.time():
            return False  # Expired
        
        # Verify signature
        data = f"{conversation_id}:{expires}"
        expected_signature = hmac.new(
            SECRET_KEY.encode('utf-8'),
            data.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        
        # Use constant-time comparison to prevent timing attacks
        return hmac.compare_digest(signature, expected_signature)
    
    except (ValueError, TypeError):
        return False
