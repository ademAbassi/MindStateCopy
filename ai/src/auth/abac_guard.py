
from fastapi import HTTPException, Depends

from ai.src.clients.keycloak.keycloak_client import get_current_token
from ai.src.utils import log


def abac_guard():
    def guard(token: dict = Depends(get_current_token)):

        log.info("token: %s", token)

        limits = token.get("requests")

        log.info("limits: %s", limits)

        remaining = int(limits)

        if remaining <= 10:
            raise HTTPException(
                status_code=429,
                detail="Request limit reached"
            )

        # Optional: decrement in Redis / DB here
        # redis.decrby(f"user:{token['sub']}:requests", cost)
        return True

    return guard
