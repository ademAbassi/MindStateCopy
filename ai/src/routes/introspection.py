from fastapi import Request, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware
import requests
import os
import jwt

from ai.src.data.db import get_db
from ai.src.debug import debug_request
from ai.src.platform_core.db.models import UserModel
from ai.src.utils import log
from ai.src.utils.signed_urls import verify_signed_url


WHITELIST = [
    "/docs",
    "/openapi.json",
    "/health",
    "/auth",
]

SIGNED_URL_PATHS = [
    "/ai/insight/generated_report.pdf",
    "/ai/insight/generated_swot.html",
    "/ai/insight/generated_chart.html",
    "/ai/insight/generated_chart.png",
]

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")
INTROSPECT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
INTROSPECT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")


class KeycloakIntrospectionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        debug_request(request)

        # OPTIONS always allowed
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path

        # Whitelisted paths
        if any(path.startswith(w) for w in WHITELIST):
            return await call_next(request)

        # Signed URLs (skip ABAC + auth)
        if path in SIGNED_URL_PATHS:
            conversation_id = request.query_params.get("conversation_id")
            expires = request.query_params.get("expires")
            signature = request.query_params.get("sig")

            if conversation_id and expires and signature:
                if verify_signed_url(conversation_id, expires, signature):
                    return await call_next(request)

                return JSONResponse(
                    {"detail": "Invalid or expired signed URL"},
                    status_code=403
                )

        # Bearer token required
        auth = request.headers.get("Authorization")
        if not auth or not auth.startswith("Bearer "):
            return JSONResponse(
                {"detail": "Missing Bearer token"},
                status_code=401
            )

        token = auth.split(" ", 1)[1]

        introspect_url = (
            f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}"
            f"/protocol/openid-connect/token/introspect"
        )

        try:
            resp = requests.post(
                introspect_url,
                data={"token": token},
                auth=(INTROSPECT_ID, INTROSPECT_SECRET),
                timeout=5
            )
        except Exception as e:
            return JSONResponse(
                {"detail": f"Introspection error: {str(e)}"},
                status_code=401
            )

        if resp.status_code != 200:
            return JSONResponse(
                {"detail": "Introspection failed"},
                status_code=401
            )

        data = resp.json()

        log.info("introspection data : %s", data)

        if not data.get("active"):
            return JSONResponse(
                {"detail": "Token inactive"},
                status_code=401
            )

        # Get user info from Keycloak's userinfo endpoint
        # The access token doesn't contain sub/email, so we need to fetch them
        userinfo_url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/userinfo"
        try:
            userinfo_resp = requests.get(
                userinfo_url,
                headers={"Authorization": f"Bearer {token}"},
                timeout=5
            )
            if userinfo_resp.status_code == 200:
                userinfo = userinfo_resp.json()
                # Add user claims to introspection data
                data["user_id"] = userinfo.get("sub")  # For backward compatibility
                data["sub"] = userinfo.get("sub")
                data["email"] = userinfo.get("email") or data.get("username")  # Fallback to username
                data["given_name"] = userinfo.get("given_name")
                data["family_name"] = userinfo.get("family_name")
                log.info(f"[USERINFO] Extracted user_id={userinfo.get('sub')}, email={data.get('email')}")
            else:
                log.warning(f"[USERINFO] Failed to fetch userinfo: {userinfo_resp.status_code}")
                # Fallback: use username as email if available
                if data.get("username"):
                    data["email"] = data["username"]
                    log.info(f"[USERINFO] Using username as email: {data['username']}")
        except Exception as e:
            log.warning(f"[USERINFO] Exception fetching userinfo: {e}")
            # Fallback: use username as email if available
            if data.get("username"):
                data["email"] = data["username"]

        # =========================
        # 🔐 ABAC ENFORCEMENT HERE
        # =========================
        raw_requests = data.get("requests")

        log.info("raw_requests : %s", raw_requests)

        # if raw_requests is None:
        #     return JSONResponse(
        #         {"detail": "Missing ABAC attribute: requests"},
        #         status_code=403
        #     )

        # try:
        if raw_requests is not None:
            max_requests = int(raw_requests)
        # except (TypeError, ValueError):
        #     return JSONResponse(
        #         {"detail": "Invalid ABAC attribute: requests"},
        #         status_code=403
        #     )

            log.info("max_requests : %d", max_requests)

            user_id = data.get("user_id")

            log.info("user_id : %s", user_id)

            try:
                db = next(get_db())
                user = (db.query(UserModel).filter(UserModel.id == user_id).with_for_update(of=UserModel).one())

                log.info("user requests : %d", user.requests)

                if user.requests > max_requests:
                    return JSONResponse(
                        {"detail": "Request limit reached"},
                        status_code=429
                    )
                else:
                    user.requests += 1
                    db.commit()
                    db.close()

            except Exception as e:
                log.error("Exception : ", e)

        # (Optional) consume in Redis here
        # redis.decrby(f"user:{data['sub']}:requests", REQUEST_COST)

        # Attach user to request
        request.state.user = data

        return await call_next(request)
