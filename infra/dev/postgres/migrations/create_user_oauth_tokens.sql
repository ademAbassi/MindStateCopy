-- Create user_oauth_tokens table for storing encrypted OAuth tokens
-- Migration for OAuth token management system

CREATE TABLE IF NOT EXISTS user_oauth_tokens (
    id VARCHAR PRIMARY KEY,
    user_id VARCHAR NOT NULL,
    provider VARCHAR NOT NULL,
    scope VARCHAR NOT NULL,
    
    -- Encrypted tokens
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    expires_at TIMESTAMP,
    
    -- Metadata
    token_metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Index for fast user+provider lookups
    CONSTRAINT idx_user_provider_unique UNIQUE (user_id, provider)
);

-- Create index for user_id + provider queries
CREATE INDEX IF NOT EXISTS idx_user_oauth_tokens_user_provider 
ON user_oauth_tokens(user_id, provider);

-- Add comment
COMMENT ON TABLE user_oauth_tokens IS 'Stores encrypted OAuth tokens for users per service provider (Microsoft, Slack, etc.)';
