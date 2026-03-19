from fastapi import Request, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware
import requests
import os
import json
import base64

from ai.src.data.db import get_db
from ai.src.debug import debug_request
from ai.src.platform_core.db.models import UserModel
from ai.src.utils import log
from ai.src.utils.signed_urls import verify_signed_url


WHITELIST = [
    "/docs",
    "/openapi.json",
    "/health",
    "/ai/auth",
    "/ai/api/finance-agent/v2/reports/",  # Finance report PDFs — public permanent links
]
#open this links expire when you try to open it in browser it related to the signed url that we generate for the report and chart, these links are protected by signature and expiration time .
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


def _decode_jwt_claims_unverified(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return {}
        payload = parts[1]
        padded = payload + "=" * (-len(payload) % 4)
        raw = base64.urlsafe_b64decode(padded.encode("utf-8"))
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return {}


class KeycloakIntrospectionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        #debug_request(request)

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

        post_kwargs: dict = {"timeout": 5}
        post_data = {"token": token}
        
        # If we have a secret, use Basic Auth (confidential client)
        # If not, send client_id in body (public client)
        if INTROSPECT_SECRET:
            post_kwargs["auth"] = (INTROSPECT_ID, INTROSPECT_SECRET)
        else:
            post_data["client_id"] = INTROSPECT_ID

        try:
            resp = requests.post(
                introspect_url,
                data=post_data,
                **post_kwargs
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

        # Introspection may omit user claims; merge unverified JWT payload to recover them.
        jwt_claims = _decode_jwt_claims_unverified(token)
        for key, value in jwt_claims.items():
            if key not in data or data.get(key) is None:
                data[key] = value

        # Normalize identity claims so downstream routes can rely on user_id.
        if not data.get("user_id"):
            data["user_id"] = data.get("sub")

        #log.info("introspection data : %s", data)

        if not data.get("active"):
            return JSONResponse(
                {"detail": "Token inactive"},
                status_code=401
            )

        # =========================
        # 🔐 ABAC ENFORCEMENT HERE
        # =========================
        raw_requests = data.get("requests")

        #log.info("raw_requests : %s", raw_requests)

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

            #log.info("max_requests : %d", max_requests)

            user_id = data.get("user_id")

            #log.info("user_id : %s", user_id)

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
