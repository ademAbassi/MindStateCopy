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
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.services.microsoft_oauth import get_valid_access_token

log = logging.getLogger("platform_core")

router = APIRouter(tags=["Calendar"])

GRAPH_CALENDAR_VIEW = "https://graph.microsoft.com/v1.0/me/calendarView"
GRAPH_EVENTS = "https://graph.microsoft.com/v1.0/me/events"


class EventInput(BaseModel):
    """Payload for creating/updating an event. Both endpoints accept the same
    shape; PATCH ignores fields that are None."""
    subject: str = Field(..., min_length=1, max_length=255)
    body: Optional[str] = None
    start: str  # ISO 8601 (with TZ)
    end: str
    timezone_name: Optional[str] = "UTC"
    location: Optional[str] = None
    is_online: Optional[bool] = False
    all_day: Optional[bool] = False
    attendees: Optional[list[str]] = None  # email addresses
    categories: Optional[list[str]] = None
    reminder_minutes: Optional[int] = None  # None → keep Outlook default


class EventPatch(BaseModel):
    subject: Optional[str] = None
    body: Optional[str] = None
    start: Optional[str] = None
    end: Optional[str] = None
    timezone_name: Optional[str] = None
    location: Optional[str] = None
    is_online: Optional[bool] = None
    all_day: Optional[bool] = None
    attendees: Optional[list[str]] = None
    categories: Optional[list[str]] = None
    reminder_minutes: Optional[int] = None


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


def _build_graph_payload(payload: EventInput | EventPatch) -> dict:
    """Map our slim DTO to the Graph event JSON shape."""
    out: dict = {}
    if getattr(payload, "subject", None) is not None:
        out["subject"] = payload.subject
    if getattr(payload, "body", None) is not None:
        out["body"] = {"contentType": "Text", "content": payload.body or ""}
    tz = getattr(payload, "timezone_name", None) or "UTC"
    if getattr(payload, "start", None) is not None:
        out["start"] = {"dateTime": payload.start, "timeZone": tz}
    if getattr(payload, "end", None) is not None:
        out["end"] = {"dateTime": payload.end, "timeZone": tz}
    if getattr(payload, "location", None) is not None:
        out["location"] = {"displayName": payload.location or ""}
    if getattr(payload, "is_online", None) is not None:
        out["isOnlineMeeting"] = bool(payload.is_online)
        if payload.is_online:
            out["onlineMeetingProvider"] = "teamsForBusiness"
    if getattr(payload, "all_day", None) is not None:
        out["isAllDay"] = bool(payload.all_day)
    if getattr(payload, "attendees", None) is not None:
        out["attendees"] = [
            {
                "emailAddress": {"address": a, "name": a},
                "type": "required",
            }
            for a in (payload.attendees or [])
            if a
        ]
    if getattr(payload, "categories", None) is not None:
        out["categories"] = list(payload.categories or [])
    if getattr(payload, "reminder_minutes", None) is not None:
        out["reminderMinutesBeforeStart"] = int(payload.reminder_minutes)
        out["isReminderOn"] = True
    return out


def _normalize_event(ev: dict, fallback_tz: str) -> dict:
    """Convert a Graph event payload to our slim shape (same as in calendar_events)."""
    return {
        "id": ev.get("id"),
        "subject": ev.get("subject") or "(no subject)",
        "preview": ev.get("bodyPreview") or "",
        "start": (ev.get("start") or {}).get("dateTime"),
        "end": (ev.get("end") or {}).get("dateTime"),
        "tz": (ev.get("start") or {}).get("timeZone") or fallback_tz,
        "all_day": bool(ev.get("isAllDay")),
        "location": ((ev.get("location") or {}).get("displayName")) or None,
        "is_online": bool(ev.get("isOnlineMeeting")),
        "online_url": ((ev.get("onlineMeeting") or {}).get("joinUrl")),
        "organizer": ((ev.get("organizer") or {}).get("emailAddress") or {}).get("name"),
        "attendees_count": len(ev.get("attendees") or []),
        "web_link": ev.get("webLink"),
        "show_as": ev.get("showAs"),
        "categories": ev.get("categories") or [],
    }


@router.post("/me/calendar/events")
async def create_calendar_event(
    request: Request,
    payload: EventInput = Body(...),
    db: Session = Depends(get_db),
):
    """Create a new event in the user's primary M365 calendar."""
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Microsoft 365 not connected")

    body = _build_graph_payload(payload)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(GRAPH_EVENTS, json=body, headers=headers)
            if resp.status_code in (401, 403):
                raise HTTPException(status_code=409, detail="Microsoft 365 not connected")
            resp.raise_for_status()
            ev = resp.json()
    except httpx.HTTPStatusError as e:
        log.warning(f"[CALENDAR] create failed for user {user_id}: {e.response.text}")
        raise HTTPException(status_code=502, detail=f"Graph error: {e.response.status_code}")
    except httpx.HTTPError as e:
        log.warning(f"[CALENDAR] create failed for user {user_id}: {e}")
        raise HTTPException(status_code=502, detail="Microsoft Graph unreachable")

    return {"event": _normalize_event(ev, payload.timezone_name or "UTC")}


@router.patch("/me/calendar/events/{event_id}")
async def update_calendar_event(
    event_id: str,
    request: Request,
    payload: EventPatch = Body(...),
    db: Session = Depends(get_db),
):
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Microsoft 365 not connected")

    body = _build_graph_payload(payload)
    if not body:
        return {"event": None}  # nothing to do

    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.patch(
                f"{GRAPH_EVENTS}/{event_id}",
                json=body,
                headers=headers,
            )
            if resp.status_code in (401, 403):
                raise HTTPException(status_code=409, detail="Microsoft 365 not connected")
            if resp.status_code == 404:
                raise HTTPException(status_code=404, detail="Event not found")
            resp.raise_for_status()
            ev = resp.json()
    except httpx.HTTPStatusError as e:
        log.warning(f"[CALENDAR] update failed for event {event_id}: {e.response.text}")
        raise HTTPException(status_code=502, detail=f"Graph error: {e.response.status_code}")
    except httpx.HTTPError as e:
        log.warning(f"[CALENDAR] update failed for event {event_id}: {e}")
        raise HTTPException(status_code=502, detail="Microsoft Graph unreachable")

    return {"event": _normalize_event(ev, payload.timezone_name or "UTC")}


@router.delete("/me/calendar/events/{event_id}")
async def delete_calendar_event(
    event_id: str,
    request: Request,
    db: Session = Depends(get_db),
):
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Microsoft 365 not connected")

    headers = {"Authorization": f"Bearer {token}"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.delete(f"{GRAPH_EVENTS}/{event_id}", headers=headers)
            if resp.status_code in (401, 403):
                raise HTTPException(status_code=409, detail="Microsoft 365 not connected")
            if resp.status_code == 404:
                raise HTTPException(status_code=404, detail="Event not found")
            resp.raise_for_status()
    except httpx.HTTPStatusError as e:
        log.warning(f"[CALENDAR] delete failed for event {event_id}: {e.response.text}")
        raise HTTPException(status_code=502, detail=f"Graph error: {e.response.status_code}")
    except httpx.HTTPError as e:
        log.warning(f"[CALENDAR] delete failed for event {event_id}: {e}")
        raise HTTPException(status_code=502, detail="Microsoft Graph unreachable")

    return {"ok": True, "id": event_id}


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
