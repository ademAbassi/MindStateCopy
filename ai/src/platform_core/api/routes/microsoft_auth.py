# ai/src/platform_core/api/routes/microsoft_auth.py
"""
Microsoft OAuth2 callback handler.

This route is called by Microsoft after the user authorizes the app.
It exchanges the auth code for tokens and saves them to the user's profile.
Then closes the popup window with a success message.
"""
import logging
import os
from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.services.microsoft_oauth import (
    exchange_code_for_tokens,
    get_user_info,
    save_microsoft_tokens,
)

log = logging.getLogger("platform_core")

router = APIRouter(tags=["Microsoft Auth"])

# Frontend URL for postMessage communication
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")


@router.get("/auth/microsoft/callback")
async def microsoft_callback(
    code: str = Query(None),
    state: str = Query(None),  # state = user_id or "admin_consent"
    error: str = Query(None),
    error_description: str = Query(None),
    admin_consent: str = Query(None),
    tenant: str = Query(None),
    db: Session = Depends(get_db),
):
    """
    Microsoft OAuth2 callback.

    Microsoft redirects here after user authorizes or admin consents.
    """
    # 1. Handle Admin Consent flow
    if admin_consent == "True":
        log.info(f"[MICROSOFT_AUTH] Admin consent granted for tenant: {tenant}")
        return HTMLResponse(content=f"""
        <html><body>
        <script>
            window.opener && window.opener.postMessage({{
                type: 'microsoft-admin-consent',
                success: true,
                tenant: '{tenant}'
            }}, '{FRONTEND_URL}');
            setTimeout(function() {{ window.close(); }}, 1000);
        </script>
        <div style="font-family: -apple-system, sans-serif; text-align: center; padding: 60px;">
            <div style="font-size: 48px; margin-bottom: 16px;">🏢</div>
            <h2 style="color: #1a1a1a;">Consentement Admin accordé !</h2>
            <p style="color: #666;">L'organisation {tenant} a approuvé MindState AI.</p>
            <p style="color: #999; font-size: 14px;">Cette fenêtre va se fermer automatiquement...</p>
        </div>
        </body></html>
        """)

    # 2. Handle error from Microsoft
    if error:
        log.error(f"[MICROSOFT_AUTH] OAuth error: {error} - {error_description}")
        return HTMLResponse(content=f"""
        <html><body>
        <script>
            window.opener && window.opener.postMessage({{
                type: 'microsoft-auth',
                success: false,
                error: '{error_description or error}'
            }}, '{FRONTEND_URL}');
            window.close();
        </script>
        <p>Erreur d'authentification: {error_description or error}</p>
        <p>Vous pouvez fermer cette fenêtre.</p>
        </body></html>
        """)

    if not code or not state:
        return HTMLResponse(content="<html><body><p>Paramètres manquants.</p></body></html>", status_code=400)

    user_id = state

    try:
        # 3. Exchange code for tokens
        log.info(f"[MICROSOFT_AUTH] Exchanging code for tokens for user: {user_id}")
        token_data = await exchange_code_for_tokens(code)

        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token", "")
        expires_in = token_data.get("expires_in", 3600)

        # 4. Get user's Microsoft info (email + account type)
        user_info = await get_user_info(access_token)
        email = user_info["email"]
        account_type = user_info["account_type"]
        log.info(f"[MICROSOFT_AUTH] User {user_id} authenticated as: {email} ({account_type})")

        # 5. Save tokens to profile
        save_microsoft_tokens(
            db=db,
            user_id=user_id,
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=expires_in,
            email=email,
            account_type=account_type,
        )

        log.info(f"[MICROSOFT_AUTH] Microsoft 365 connected for user: {user_id} ({email})")

        # 6. Close popup and notify parent window
        return HTMLResponse(content=f"""
        <html><body>
        <script>
            window.opener && window.opener.postMessage({{
                type: 'microsoft-auth',
                success: true,
                email: '{email}',
                account_type: '{account_type}'
            }}, '{FRONTEND_URL}');
            setTimeout(function() {{ window.close(); }}, 1000);
        </script>
        <div style="font-family: -apple-system, sans-serif; text-align: center; padding: 60px;">
            <div style="font-size: 48px; margin-bottom: 16px;">✅</div>
            <h2 style="color: #1a1a1a;">Microsoft 365 connecté !</h2>
            <p style="color: #666;">Compte {account_type} : {email}</p>
            <p style="color: #999; font-size: 14px;">Cette fenêtre va se fermer automatiquement...</p>
        </div>
        </body></html>
        """)

    except Exception as e:
        log.error(f"[MICROSOFT_AUTH] Token exchange failed: {e}")
        return HTMLResponse(content=f"""
        <html><body>
        <script>
            window.opener && window.opener.postMessage({{
                type: 'microsoft-auth',
                success: false,
                error: 'Token exchange failed'
            }}, '{FRONTEND_URL}');
            window.close();
        </script>
        <p>Erreur lors de l'échange du token. Veuillez réessayer.</p>
        </body></html>
        """)
