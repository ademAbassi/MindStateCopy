# ai/src/generic_agents/services/token_service.py
import os
from datetime import datetime, timedelta
from typing import Optional, Dict
from cryptography.fernet import Fernet
from sqlalchemy.orm import Session
from sqlalchemy import and_
import httpx

from ai.src.generic_agents.db.user_oauth_tokens import UserOAuthToken


class TokenService:
    """
    Centralized service for managing OAuth tokens.
    
    Handles:
    - Token encryption/decryption
    - Token storage and retrieval
    - Automatic token refresh when expired
    - Token revocation
    """
    
    def __init__(self, db: Session):
        self.db = db
        
        # Get encryption key from environment
        encryption_key = os.getenv("TOKEN_ENCRYPTION_KEY")
        if not encryption_key:
            raise ValueError("TOKEN_ENCRYPTION_KEY not set in environment")
        
        self.cipher = Fernet(encryption_key.encode())
    
    def _encrypt(self, value: str) -> str:
        """Encrypt a token value."""
        return self.cipher.encrypt(value.encode()).decode()
    
    def _decrypt(self, encrypted_value: str) -> str:
        """Decrypt a token value."""
        return self.cipher.decrypt(encrypted_value.encode()).decode()
    
    def store_user_token(
        self,
        user_id: str,
        provider: str,
        access_token: str,
        refresh_token: Optional[str] = None,
        expires_in: Optional[int] = None,  # Seconds until expiry
        scope: str = "",
        metadata: Optional[Dict] = None
    ) -> UserOAuthToken:
        """
        Store or update user's OAuth tokens for a provider.
        
        Args:
            user_id: Keycloak user ID
            provider: Provider name ('microsoft', 'slack', etc.)
            access_token: OAuth access token
            refresh_token: OAuth refresh token (optional)
            expires_in: Seconds until token expires (optional)
            scope: Space-separated scopes
            metadata: Additional metadata to store
            
        Returns:
            UserOAuthToken instance
        """
        # Calculate expiry time
        expires_at = None
        if expires_in:
            expires_at = datetime.utcnow() + timedelta(seconds=expires_in)
        
        # Check if token already exists
        existing = self.db.query(UserOAuthToken).filter(
            and_(
                UserOAuthToken.user_id == user_id,
                UserOAuthToken.provider == provider
            )
        ).first()
        
        if existing:
            # Update existing token
            existing.access_token = self._encrypt(access_token)
            if refresh_token:
                existing.refresh_token = self._encrypt(refresh_token)
            existing.expires_at = expires_at
            existing.scope = scope
            if metadata:
                existing.token_metadata = metadata
            existing.updated_at = datetime.utcnow()
            
            self.db.commit()
            self.db.refresh(existing)
            return existing
        else:
            # Create new token
            token_record = UserOAuthToken(
                user_id=user_id,
                provider=provider,
                access_token=self._encrypt(access_token),
                refresh_token=self._encrypt(refresh_token) if refresh_token else None,
                expires_at=expires_at,
                scope=scope,
                token_metadata=metadata or {}
            )
            
            self.db.add(token_record)
            self.db.commit()
            self.db.refresh(token_record)
            return token_record
    
    def get_user_token(
        self,
        user_id: str,
        provider: str,
        auto_refresh: bool = True
    ) -> Optional[Dict[str, str]]:
        """
        Retrieve user's OAuth token for a provider.
        
        Automatically refreshes token if expired and auto_refresh=True.
        
        Args:
            user_id: Keycloak user ID
            provider: Provider name
            auto_refresh: Whether to auto-refresh expired tokens
            
        Returns:
            Dict with 'access_token', 'refresh_token', 'expires_at' or None
        """
        token_record = self.db.query(UserOAuthToken).filter(
            and_(
                UserOAuthToken.user_id == user_id,
                UserOAuthToken.provider == provider
            )
        ).first()
        
        if not token_record:
            return None
        
        # Check if token is expired
        is_expired = False
        if token_record.expires_at:
            # Add 5 minute buffer to refresh before actual expiry
            is_expired = datetime.utcnow() >= (token_record.expires_at - timedelta(minutes=5))
        
        # Auto-refresh if expired
        if is_expired and auto_refresh and token_record.refresh_token:
            refreshed = self._refresh_token(user_id, provider, token_record)
            if refreshed:
                token_record = refreshed
        
        # Decrypt and return tokens
        return {
            'access_token': self._decrypt(token_record.access_token),
            'refresh_token': self._decrypt(token_record.refresh_token) if token_record.refresh_token else None,
            'expires_at': token_record.expires_at.isoformat() if token_record.expires_at else None,
            'scope': token_record.scope
        }
    
    def _refresh_token(
        self,
        user_id: str,
        provider: str,
        token_record: UserOAuthToken
    ) -> Optional[UserOAuthToken]:
        """
        Refresh an expired access token using the refresh token.
        
        Args:
            user_id: Keycloak user ID
            provider: Provider name
            token_record: Existing token record
            
        Returns:
            Updated UserOAuthToken or None if refresh failed
        """
        if not token_record.refresh_token:
            return None
        
        try:
            refresh_token = self._decrypt(token_record.refresh_token)
            
            # Refresh logic per provider
            if provider == 'microsoft':
                new_tokens = self._refresh_microsoft_token(refresh_token)
            else:
                print(f"Refresh not implemented for provider: {provider}")
                return None
            
            if new_tokens:
                # Update token record
                token_record.access_token = self._encrypt(new_tokens['access_token'])
                if 'refresh_token' in new_tokens:
                    token_record.refresh_token = self._encrypt(new_tokens['refresh_token'])
                
                if 'expires_in' in new_tokens:
                    token_record.expires_at = datetime.utcnow() + timedelta(seconds=new_tokens['expires_in'])
                
                token_record.updated_at = datetime.utcnow()
                self.db.commit()
                self.db.refresh(token_record)
                
                return token_record
            
        except Exception as e:
            print(f"Error refreshing token for user {user_id}: {e}")
            return None
    
    def _refresh_microsoft_token(self, refresh_token: str) -> Optional[Dict]:
        """
        Refresh Microsoft OAuth token.
        
        Args:
            refresh_token: The refresh token
            
        Returns:
            Dict with new tokens or None
        """
        client_id = os.getenv("MICROSOFT_CLIENT_ID")
        client_secret = os.getenv("MICROSOFT_CLIENT_SECRET")
        tenant_id = os.getenv("MICROSOFT_TENANT_ID")
        
        if not all([client_id, client_secret, tenant_id]):
            raise ValueError("Microsoft OAuth credentials not configured")
        
        token_url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"
        
        data = {
            'client_id': client_id,
            'client_secret': client_secret,
            'grant_type': 'refresh_token',
            'refresh_token': refresh_token,
            'scope': 'https://graph.microsoft.com/.default offline_access'
        }
        
        try:
            response = httpx.post(token_url, data=data, timeout=10)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            print(f"Error refreshing Microsoft token: {e}")
            return None
    
    def revoke_token(self, user_id: str, provider: str) -> bool:
        """
        Revoke and delete user's OAuth token for a provider.
        
        Args:
            user_id: Keycloak user ID
            provider: Provider name
            
        Returns:
            True if token was deleted, False otherwise
        """
        token_record = self.db.query(UserOAuthToken).filter(
            and_(
                UserOAuthToken.user_id == user_id,
                UserOAuthToken.provider == provider
            )
        ).first()
        
        if token_record:
            self.db.delete(token_record)
            self.db.commit()
            return True
        
        return False
    
    def get_authorized_providers(self, user_id: str) -> list[str]:
        """
        Get list of providers the user has authorized.
        
        Args:
            user_id: Keycloak user ID
            
        Returns:
            List of provider names
        """
        tokens = self.db.query(UserOAuthToken).filter(
            UserOAuthToken.user_id == user_id
        ).all()
        
        return [token.provider for token in tokens]
    
    def check_authorization(self, user_id: str, provider: str) -> bool:
        """
        Check if user has authorized a specific provider.
        
        Args:
            user_id: Keycloak user ID
            provider: Provider name
            
        Returns:
            True if authorized, False otherwise
        """
        token = self.db.query(UserOAuthToken).filter(
            and_(
                UserOAuthToken.user_id == user_id,
                UserOAuthToken.provider == provider
            )
        ).first()
        
        return token is not None
