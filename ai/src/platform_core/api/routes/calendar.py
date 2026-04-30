# ai/src/platform_core/api/routes/calendar.py
"""
Calendar API — proxies the user's Microsoft 365 calendar through Graph
using the delegated access token persisted on UserProfile during the
OAuth connect flow (see microsoft_oauth.py).

Two endpoints:
  GET  /me/calendar/connection  — quick status check for the UI
  GET  /me/calendar/events      — events between ?start=ISO&end=ISO
                                  (defaults to "today + 14 days")

Both require the Keycloak token (introspection middleware fills
request.state.user). When the user hasn't connected M365 yet, the
events endpoint returns an empty list with connected=False so the UI
can render a "Connect" CTA.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.services.microsoft_oauth import get_valid_access_token

log = logging.getLogger("platform_core")

router = APIRouter(tags=["Calendar"])

GRAPH_CALENDAR_VIEW = "https://graph.microsoft.com/v1.0/me/calendarView"


def _user_id(request: Request) -> str:
    user = getattr(request.state, "user", None) or {}
    uid = user.get("user_id")
    if not uid:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return uid


@router.get("/me/calendar/connection")
async def calendar_connection_status(
    request: Request,
    db: Session = Depends(get_db),
):
    """Lightweight check used by the sidebar/calendar page."""
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    return {"connected": bool(token)}


@router.get("/me/calendar/events")
async def calendar_events(
    request: Request,
    start: Optional[str] = Query(None, description="ISO 8601 (UTC). Defaults to now."),
    end: Optional[str] = Query(None, description="ISO 8601 (UTC). Defaults to start + 14 days."),
    timezone_name: Optional[str] = Query("UTC", alias="tz"),
    db: Session = Depends(get_db),
):
    """
    Returns the user's M365 events between [start, end] as a normalized list.
    If the user is not connected, returns connected=False with an empty list
    so the UI can prompt them to connect via /profile.
    """
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        return {"connected": False, "events": []}

    # Default window: today → +14 days.
    now = datetime.now(timezone.utc)
    start_dt = _parse_iso(start) or now
    end_dt = _parse_iso(end) or (start_dt + timedelta(days=14))

    params = {
        "startDateTime": start_dt.isoformat().replace("+00:00", "Z"),
        "endDateTime": end_dt.isoformat().replace("+00:00", "Z"),
        "$orderby": "start/dateTime",
        "$top": "100",
        "$select": "id,subject,bodyPreview,start,end,location,isAllDay,isOnlineMeeting,onlineMeeting,organizer,attendees,webLink,categories,showAs",
    }
    headers = {
        "Authorization": f"Bearer {token}",
        "Prefer": f'outlook.timezone="{timezone_name or "UTC"}"',
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(GRAPH_CALENDAR_VIEW, params=params, headers=headers)
            if resp.status_code == 401:
                # Token was revoked between cache and call.
                return {"connected": False, "events": []}
            resp.raise_for_status()
            data = resp.json()
    except httpx.HTTPError as e:
        log.warning(f"[CALENDAR] Graph call failed for user {user_id}: {e}")
        raise HTTPException(status_code=502, detail="Microsoft Graph unreachable")

    events = []
    for ev in data.get("value", []) or []:
        events.append({
            "id": ev.get("id"),
            "subject": ev.get("subject") or "(no subject)",
            "preview": ev.get("bodyPreview") or "",
            "start": (ev.get("start") or {}).get("dateTime"),
            "end": (ev.get("end") or {}).get("dateTime"),
            "tz": (ev.get("start") or {}).get("timeZone") or timezone_name,
            "all_day": bool(ev.get("isAllDay")),
            "location": ((ev.get("location") or {}).get("displayName")) or None,
            "is_online": bool(ev.get("isOnlineMeeting")),
            "online_url": ((ev.get("onlineMeeting") or {}).get("joinUrl")),
            "organizer": ((ev.get("organizer") or {}).get("emailAddress") or {}).get("name"),
            "attendees_count": len(ev.get("attendees") or []),
            "web_link": ev.get("webLink"),
            "show_as": ev.get("showAs"),  # busy/free/tentative/oof
            "categories": ev.get("categories") or [],
        })

    return {"connected": True, "events": events}


def _parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        # Accept both "Z" and "+00:00" terminators.
        v = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(v)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None
