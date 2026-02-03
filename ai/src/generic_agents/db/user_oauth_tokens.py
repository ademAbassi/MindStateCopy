# ai/src/generic_agents/db/user_oauth_tokens.py
from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, DateTime, String, Text, Index
from sqlalchemy.dialects.postgresql import JSONB

from ai.src.data.base import Base


class TimestampMixin:
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserOAuthToken(Base, TimestampMixin):
    """
    Stores encrypted OAuth tokens for users per service provider.
    
    This allows the system to make API calls to OneDrive, Teams, etc.
    on behalf of authenticated users without storing credentials in plaintext.
    """
    __tablename__ = "user_oauth_tokens"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)  # Keycloak user ID
    provider = Column(String, nullable=False)  # 'microsoft', 'slack', etc.
    scope = Column(String, nullable=False)  # Space-separated scopes
    
    # Encrypted token data (encrypted with Fernet)
    access_token = Column(Text, nullable=False)  # Encrypted access token
    refresh_token = Column(Text, nullable=True)  # Encrypted refresh token
    expires_at = Column(DateTime, nullable=True)  # When access token expires
    
    # Additional metadata (optional)
    token_metadata = Column(JSONB, nullable=True, default=dict)  # Store extra info like token type
    
    __table_args__ = (
        Index('idx_user_provider', 'user_id', 'provider'),
    )
    
    def __repr__(self):
        return f"<UserOAuthToken(user_id='{self.user_id}', provider='{self.provider}', expires_at='{self.expires_at}')>"
