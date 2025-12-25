from datetime import datetime
from typing import Optional

from fastapi import Depends, Query, APIRouter
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import OpenAIUsage


router = APIRouter(prefix="/usage", tags=["Usage"])

@router.get("/{user_id}")
async def get_usage(
        user_id: str,
        db: Session = Depends(get_db),
        model: Optional[str] = Query(None, description="Filter by model name"),
        usage_type: Optional[str] = Query(None, description="Filter by 'chat' or 'embedding'"),
        start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
        end_date: Optional[datetime] = Query(None, description="End date (ISO format)")
):
    query = db.query(OpenAIUsage).filter(OpenAIUsage.user_id == user_id)

    if model:
        query = query.filter(OpenAIUsage.model == model)
    if usage_type:
        query = query.filter(OpenAIUsage.usage_type == usage_type)
    if start_date:
        query = query.filter(OpenAIUsage.timestamp >= start_date)
    if end_date:
        query = query.filter(OpenAIUsage.timestamp <= end_date)

    usage_records = query.all()

    total_input = sum(u.input_tokens for u in usage_records)
    total_output = sum(u.output_tokens for u in usage_records)
    total_cost = sum(u.cost_usd for u in usage_records)

    # Group by model for detailed breakdown
    breakdown = {}
    for u in usage_records:
        if u.model not in breakdown:
            breakdown[u.model] = {"calls": 0, "tokens": 0, "cost": 0.0}
        breakdown[u.model]["calls"] += 1
        breakdown[u.model]["tokens"] += (u.input_tokens + (u.output_tokens or 0))
        breakdown[u.model]["cost"] += u.cost_usd

    return {
        "user_id": user_id,
        "filters": {
            "model": model,
            "usage_type": usage_type,
            "start_date": start_date,
            "end_date": end_date
        },
        "total_requests": len(usage_records),
        "total_input_tokens": total_input,
        "total_output_tokens": total_output,
        "total_cost_usd": round(total_cost, 6),
        "by_model": breakdown,
    }


@router.get("/")
async def get_all_usage(
        db: Session = Depends(get_db),
        model: Optional[str] = Query(None, description="Filter by model name"),
        usage_type: Optional[str] = Query(None, description="Filter by 'chat' or 'embedding'"),
        start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
        end_date: Optional[datetime] = Query(None, description="End date (ISO format)")
):
    query = db.query(OpenAIUsage)

    if model:
        query = query.filter(OpenAIUsage.model == model)
    if usage_type:
        query = query.filter(OpenAIUsage.usage_type == usage_type)
    if start_date:
        query = query.filter(OpenAIUsage.timestamp >= start_date)
    if end_date:
        query = query.filter(OpenAIUsage.timestamp <= end_date)

    usage_records = query.all()

    # Aggregate totals per user
    user_summary = {}
    for u in usage_records:
        if u.user_id not in user_summary:
            user_summary[u.user_id] = {
                "total_calls": 0,
                "total_input_tokens": 0,
                "total_output_tokens": 0,
                "total_cost_usd": 0.0,
                "models_used": set(),
            }
        user_summary[u.user_id]["total_calls"] += 1
        user_summary[u.user_id]["total_input_tokens"] += u.input_tokens
        user_summary[u.user_id]["total_output_tokens"] += (u.output_tokens or 0)
        user_summary[u.user_id]["total_cost_usd"] += u.cost_usd
        user_summary[u.user_id]["models_used"].add(u.model)

    # Convert sets to lists for JSON serialization
    for user_id, summary in user_summary.items():
        summary["models_used"] = list(summary["models_used"])
        summary["total_cost_usd"] = round(summary["total_cost_usd"], 6)

    total_system_cost = sum(u["total_cost_usd"] for u in user_summary.values())

    return {
        "filters": {
            "model": model,
            "usage_type": usage_type,
            "start_date": start_date,
            "end_date": end_date,
        },
        "total_users": len(user_summary),
        "total_system_cost_usd": round(total_system_cost, 6),
        "users": user_summary,
    }
