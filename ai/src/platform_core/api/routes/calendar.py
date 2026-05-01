# ai/src/platform_core/api/routes/calendar.py
"""
Calendar API — MindState AI branded Microsoft 365 calendar integration.

Proxies the user's Microsoft 365 calendar through Graph API using
delegated access tokens from OAuth connect flow.

Branding: MindState AI — "From Strategy to State of Mind"
Features: Custom HTML email templates with company branding for meeting invites.

Endpoints:
  GET  /me/calendar/connection  — quick status check for the UI
  GET  /me/calendar/events      — events between ?start=ISO&end=ISO
  POST /me/calendar/events      — create branded event with MindState AI template
  PATCH /me/calendar/events/{id}— update existing event
  DELETE /me/calendar/events/{id}— delete event
"""
from __future__ import annotations

import logging
import os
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

# MindState AI Branding Constants
# Logo servi par /ai/static (whitelisté Keycloak), construit depuis BASE_URL env var.
_BASE_URL = os.getenv("BASE_URL", "http://localhost:8000").rstrip("/")
MINDSTATE_LOGO_URL = f"{_BASE_URL}/ai/static/branding/mindstate-logo.png"  # Override possible via payload.custom_logo_url
MINDSTATE_SLOGAN = "From Strategy to State of Mind"
MINDSTATE_COMPANY = "MindState AI"
MINDSTATE_PRIMARY_COLOR = "#6366f1"  # Indigo
MINDSTATE_SECONDARY_COLOR = "#8b5cf6"  # Violet
MINDSTATE_ACCENT_COLOR = "#06b6d4"  # Cyan

# Lucide-style inline SVG icons (no emojis — MindState AI design rule).
# Couleurs hardcodées car certains clients email ne respectent pas currentColor.
_ICON_CALENDAR = (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" '
    f'stroke="{MINDSTATE_PRIMARY_COLOR}" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round">'
    '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>'
    '<line x1="16" y1="2" x2="16" y2="6"/>'
    '<line x1="8" y1="2" x2="8" y2="6"/>'
    '<line x1="3" y1="10" x2="21" y2="10"/></svg>'
)
_ICON_MAP_PIN = (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" '
    f'stroke="{MINDSTATE_PRIMARY_COLOR}" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>'
    '<circle cx="12" cy="10" r="3"/></svg>'
)
_ICON_VIDEO = (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" '
    f'stroke="{MINDSTATE_PRIMARY_COLOR}" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round">'
    '<polygon points="23 7 16 12 23 17 23 7"/>'
    '<rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>'
)
_ICON_USER = (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" '
    f'stroke="{MINDSTATE_PRIMARY_COLOR}" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>'
    '<circle cx="12" cy="7" r="4"/></svg>'
)


def get_mindstate_email_template(
        subject: str,
        body_content: str,
        start_time: Optional[str] = None,
        end_time: Optional[str] = None,
        location: Optional[str] = None,
        is_online: bool = False,
        online_url: Optional[str] = None,
        organizer_name: str = "MindState AI",
        custom_logo_url: Optional[str] = None,
) -> str:
    """
    Génère un template HTML personnalisé pour les invitations MindState AI.
    Utilise des SVG inline (pas d'emoji) pour respecter la charte design.
    """
    formatted_start = ""
    formatted_end = ""
    if start_time:
        try:
            dt = datetime.fromisoformat(start_time.replace('Z', '+00:00'))
            formatted_start = dt.strftime("%A %d %B %Y à %H:%M")
        except Exception:
            formatted_start = start_time
    if end_time:
        try:
            dt = datetime.fromisoformat(end_time.replace('Z', '+00:00'))
            formatted_end = dt.strftime("%H:%M")
        except Exception:
            formatted_end = end_time

    logo_url = custom_logo_url or MINDSTATE_LOGO_URL
    # Logo dans une pastille blanche pour bien ressortir sur le gradient violet.
    # Fallback texte stylisé si le client email bloque les images distantes.
    logo_html = (
        f'<div style="display:inline-block;background:#ffffff;padding:14px 20px;'
        f'border-radius:16px;line-height:0;">'
        f'<img src="{logo_url}" alt="MindState AI" '
        f'style="height:64px;width:auto;display:block;border:0;" />'
        f'</div>'
        if logo_url
        else '<div class="logo-text">MindState <span>AI</span></div>'
    )

    location_html = ""
    if location:
        location_html = f"""
        <div class="info-row">
            <span class="info-icon">{_ICON_MAP_PIN}</span>
            <div class="info-content">
                <strong>Lieu</strong>
                {location}
            </div>
        </div>
        """

    meeting_html = ""
    if is_online and online_url:
        meeting_html = f"""
        <div class="info-row">
            <span class="info-icon">{_ICON_VIDEO}</span>
            <div class="info-content">
                <strong>Réunion en ligne</strong>
                <a href="{online_url}" class="meeting-link">Rejoindre la réunion Teams</a>
            </div>
        </div>
        """

    date_html = ""
    if start_time:
        date_html = f"""
        <div class="info-row">
            <span class="info-icon">{_ICON_CALENDAR}</span>
            <div class="info-content">
                <strong>Date et horaire</strong>
                {formatted_start}{f' — {formatted_end}' if formatted_end else ''}
            </div>
        </div>
        """

    return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{MINDSTATE_COMPANY} — {subject}</title>
    <style>
        body {{
            margin: 0;
            padding: 0;
            background-color: #f3f4f6;
            font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
            color: #111827;
        }}
        .container {{
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 24px;
            overflow: hidden;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.02);
        }}
        .header {{
            background: linear-gradient(135deg, {MINDSTATE_PRIMARY_COLOR} 0%, {MINDSTATE_SECONDARY_COLOR} 100%);
            padding: 40px 32px;
            text-align: center;
            color: #ffffff;
        }}
        .logo-text {{
            font-size: 32px;
            font-weight: 800;
            letter-spacing: -0.02em;
            margin-bottom: 8px;
            color: #ffffff;
        }}
        .logo-text span {{
            font-weight: 400;
            opacity: 0.9;
        }}
        .slogan {{
            font-size: 13px;
            opacity: 0.95;
            letter-spacing: 1.5px;
            font-weight: 500;
            text-transform: uppercase;
            margin-top: 12px;
        }}
        .content {{
            padding: 40px 32px;
        }}
        .event-title {{
            font-size: 24px;
            font-weight: 700;
            color: #111827;
            margin-bottom: 28px;
            padding-bottom: 16px;
            border-bottom: 3px solid {MINDSTATE_PRIMARY_COLOR};
        }}
        .info-row {{
            display: flex;
            margin-bottom: 20px;
            align-items: flex-start;
            gap: 14px;
        }}
        .info-icon {{
            min-width: 32px;
            padding-top: 2px;
            line-height: 0;
        }}
        .info-content {{
            flex: 1;
            line-height: 1.5;
            color: #374151;
            font-size: 14px;
        }}
        .info-content strong {{
            color: #111827;
            display: block;
            margin-bottom: 4px;
            font-size: 13px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #6b7280;
            font-weight: 600;
        }}
        .meeting-link {{
            display: inline-block;
            background-color: {MINDSTATE_PRIMARY_COLOR};
            color: #ffffff !important;
            padding: 10px 20px;
            border-radius: 12px;
            text-decoration: none;
            font-weight: 500;
            margin-top: 8px;
            font-size: 14px;
        }}
        .body-text {{
            background-color: #f9fafb;
            padding: 24px;
            border-radius: 16px;
            margin: 28px 0 8px;
            line-height: 1.6;
            color: #374151;
            font-size: 14px;
            border-left: 3px solid {MINDSTATE_ACCENT_COLOR};
        }}
        .footer {{
            background-color: #f9fafb;
            padding: 28px 32px;
            text-align: center;
            border-top: 1px solid #e5e7eb;
        }}
        .footer-text {{
            color: #6b7280;
            font-size: 12px;
            line-height: 1.6;
        }}
        .mindstate-footer {{
            margin-top: 12px;
            font-weight: 600;
            color: {MINDSTATE_PRIMARY_COLOR};
            font-size: 13px;
            letter-spacing: 0.5px;
        }}
        @media (max-width: 600px) {{
            .container {{ border-radius: 0; }}
            .content {{ padding: 24px 20px; }}
            .header {{ padding: 32px 24px; }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            {logo_html}
            <div class="slogan">{MINDSTATE_SLOGAN}</div>
        </div>

        <div class="content">
            <div class="event-title">{subject}</div>

            {date_html}
            {location_html}
            {meeting_html}

            <div class="info-row">
                <span class="info-icon">{_ICON_USER}</span>
                <div class="info-content">
                    <strong>Organisé par</strong>
                    {organizer_name}
                </div>
            </div>

            <div class="body-text">
                {body_content if body_content else "<em>Aucune description fournie.</em>"}
            </div>
        </div>

        <div class="footer">
            <div class="footer-text">
                Cette invitation vous est envoyée via {MINDSTATE_COMPANY}.<br>
                Nous transformons la stratégie en état d'esprit.
            </div>
            <div class="mindstate-footer">
                {MINDSTATE_COMPANY} — {MINDSTATE_SLOGAN}
            </div>
        </div>
    </div>
</body>
</html>"""


class EventInput(BaseModel):
    """Payload for creating an event with MindState AI branding."""
    subject: str = Field(..., min_length=1, max_length=255)
    body: Optional[str] = None  # Sera enveloppé dans le template MindState
    start: str  # ISO 8601 (with TZ)
    end: str
    timezone_name: Optional[str] = "UTC"
    location: Optional[str] = None
    is_online: Optional[bool] = False
    all_day: Optional[bool] = False
    attendees: Optional[list[str]] = None  # email addresses
    categories: Optional[list[str]] = None
    reminder_minutes: Optional[int] = None
    # Branding optionnel - permet de désactiver le template si besoin
    use_branding: Optional[bool] = True
    custom_logo_url: Optional[str] = None  # URL de logo personnalisé


class EventPatch(BaseModel):
    """Payload for updating an event - supports partial updates."""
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
    use_branding: Optional[bool] = True
    custom_logo_url: Optional[str] = None


def _user_id(request: Request) -> str:
    """Extract user ID from authenticated request."""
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
            "show_as": ev.get("showAs"),
            "categories": ev.get("categories") or [],
        })

    return {"connected": True, "events": events}


def _build_graph_payload(payload: EventInput | EventPatch, organizer_name: str = "MindState AI") -> dict:
    """
    Map our slim DTO to the Graph event JSON shape.
    Intègre le template HTML MindState AI pour le branding.
    """
    out: dict = {}

    if getattr(payload, "subject", None) is not None:
        out["subject"] = payload.subject

    # Gestion du body avec template MindState AI
    if getattr(payload, "subject", None) is not None or getattr(payload, "body", None) is not None:
        use_branding = getattr(payload, "use_branding", True)
        subject = getattr(payload, "subject", "Réunion MindState AI")
        body_content = getattr(payload, "body", "") or ""
        start = getattr(payload, "start", None)
        end = getattr(payload, "end", None)
        location = getattr(payload, "location", None)
        is_online = getattr(payload, "is_online", False)

        if use_branding:
            # Génère le template HTML avec branding MindState AI.
            # online_url sera réinjecté après création si is_online=True (Teams).
            branded_html = get_mindstate_email_template(
                subject=subject,
                body_content=body_content,
                start_time=start,
                end_time=end,
                location=location,
                is_online=is_online,
                online_url=None,
                organizer_name=organizer_name,
                custom_logo_url=getattr(payload, "custom_logo_url", None),
            )
            out["body"] = {"contentType": "HTML", "content": branded_html}
        else:
            # Mode sans branding (texte brut ou HTML simple)
            out["body"] = {"contentType": "HTML", "content": body_content or ""}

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


async def _update_event_with_online_meeting_url(
        event_id: str,
        token: str,
        online_url: str,
        subject: str,
        body_content: str,
        start: Optional[str],
        end: Optional[str],
        location: Optional[str],
        custom_logo_url: Optional[str] = None,
) -> None:
    """
    Met à jour un événement existant avec l'URL de réunion Teams
    et régénère le template HTML avec cette URL.
    """
    headers = {"Authorization": f"Bearer {token}"}
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(f"{GRAPH_EVENTS}/{event_id}", headers=headers)
        if resp.status_code == 200:
            ev_data = resp.json()
            organizer_name = ((ev_data.get("organizer") or {}).get("emailAddress") or {}).get("name", MINDSTATE_COMPANY)
        else:
            organizer_name = MINDSTATE_COMPANY

    branded_html = get_mindstate_email_template(
        subject=subject,
        body_content=body_content,
        start_time=start,
        end_time=end,
        location=location,
        is_online=True,
        online_url=online_url,
        organizer_name=organizer_name,
        custom_logo_url=custom_logo_url,
    )

    update_body = {"body": {"contentType": "HTML", "content": branded_html}}
    async with httpx.AsyncClient(timeout=15.0) as client:
        await client.patch(
            f"{GRAPH_EVENTS}/{event_id}",
            json=update_body,
            headers=headers,
        )


@router.post("/me/calendar/events")
async def create_calendar_event(
        request: Request,
        payload: EventInput = Body(...),
        db: Session = Depends(get_db),
):
    """
    Create a new event in the user's primary M365 calendar.
    Les emails d'invitation intègrent automatiquement le template MindState AI.
    """
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Microsoft 365 not connected")

    # Récupérer le nom de l'utilisateur pour l'organisateur
    user_name = getattr(request.state, "user", {}).get("name", "MindState AI")

    body = _build_graph_payload(payload, organizer_name=user_name)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(GRAPH_EVENTS, json=body, headers=headers)
            if resp.status_code in (401, 403):
                raise HTTPException(status_code=409, detail="Microsoft 365 not connected")
            resp.raise_for_status()
            ev = resp.json()

            # Si Teams meeting créé, ré-injecter l'URL dans le template HTML
            if payload.use_branding and payload.is_online and ev.get("onlineMeeting", {}).get("joinUrl"):
                online_url = ev["onlineMeeting"]["joinUrl"]
                await _update_event_with_online_meeting_url(
                    event_id=ev["id"],
                    token=token,
                    online_url=online_url,
                    subject=payload.subject,
                    body_content=payload.body or "",
                    start=payload.start,
                    end=payload.end,
                    location=payload.location,
                    custom_logo_url=payload.custom_logo_url,
                )
                resp2 = await client.get(f"{GRAPH_EVENTS}/{ev['id']}", headers=headers)
                if resp2.status_code == 200:
                    ev = resp2.json()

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
    """Update an existing event - maintains MindState AI branding."""
    user_id = _user_id(request)
    token = await get_valid_access_token(db, user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Microsoft 365 not connected")

    # Récupérer l'événement existant pour avoir le contexte
    headers = {"Authorization": f"Bearer {token}"}
    existing_event = None
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(f"{GRAPH_EVENTS}/{event_id}", headers=headers)
        if resp.status_code == 200:
            existing_event = resp.json()

    user_name = getattr(request.state, "user", {}).get("name", "MindState AI")
    body = _build_graph_payload(payload, organizer_name=user_name)

    if not body:
        return {"event": None}  # nothing to do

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

            # Si Teams meeting actif, régénérer le template avec l'URL de réunion
            if payload.use_branding and payload.is_online and ev.get("onlineMeeting", {}).get("joinUrl"):
                online_url = ev["onlineMeeting"]["joinUrl"]
                fallback_subject = (existing_event or {}).get("subject", f"Réunion {MINDSTATE_COMPANY}")
                fallback_body = ((existing_event or {}).get("body") or {}).get("content", "")
                fallback_start = ((existing_event or {}).get("start") or {}).get("dateTime")
                fallback_end = ((existing_event or {}).get("end") or {}).get("dateTime")
                fallback_location = ((existing_event or {}).get("location") or {}).get("displayName")

                await _update_event_with_online_meeting_url(
                    event_id=ev["id"],
                    token=token,
                    online_url=online_url,
                    subject=payload.subject or fallback_subject,
                    body_content=payload.body if payload.body is not None else fallback_body,
                    start=payload.start or fallback_start,
                    end=payload.end or fallback_end,
                    location=payload.location if payload.location is not None else fallback_location,
                    custom_logo_url=payload.custom_logo_url,
                )
                resp2 = await client.get(f"{GRAPH_EVENTS}/{ev['id']}", headers=headers)
                if resp2.status_code == 200:
                    ev = resp2.json()

    except httpx.HTTPStatusError as e:
        log.warning(f"[CALENDAR] update failed for event {event_id}: {e.response.text}")
        raise HTTPException(status_code=502, detail=f"Graph error: {e.response.status_code}")
    except httpx.HTTPError as e:
        log.warning(f"[CALENDAR] update failed for event {event_id}: {e}")
        raise HTTPException(status_code=502, detail="Microsoft Graph unreachable")

    tz = payload.timezone_name or "UTC"
    if existing_event and existing_event.get("start", {}).get("timeZone"):
        tz = existing_event["start"]["timeZone"]

    return {"event": _normalize_event(ev, tz)}


@router.delete("/me/calendar/events/{event_id}")
async def delete_calendar_event(
        event_id: str,
        request: Request,
        db: Session = Depends(get_db),
):
    """Delete an event from the user's calendar."""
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
    """Parse ISO 8601 datetime string, handling timezone variations."""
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