from datetime import datetime
from typing import Optional

from fastapi import Depends, HTTPException, Query, APIRouter
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import LlmUsage, UserModel


router = APIRouter(prefix="/usage", tags=["Usage"])


@router.get("/{user_id}/quota")
async def get_quota(user_id: str, db: Session = Depends(get_db)):
    """Get user quota percentage and breakdown for current month."""
    # 1. Get user limits
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    costs_limit = user.costs_limit or 5.0

    # 2. Get current month usage
    now = datetime.utcnow()
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    records = db.query(LlmUsage).filter(
        LlmUsage.user_id == user_id,
        LlmUsage.timestamp >= start_of_month
    ).all()

    total_cost = sum((r.cost_usd or 0) for r in records)
    total_tokens = sum((r.input_tokens or 0) + (r.output_tokens or 0) for r in records)

    # 3. Breakdown by model
    by_model = {}
    for r in records:
        if r.model not in by_model:
            by_model[r.model] = {"calls": 0, "tokens": 0, "cost_usd": 0.0, "percentage": 0.0}
        by_model[r.model]["calls"] += 1
        by_model[r.model]["tokens"] += (r.input_tokens or 0) + (r.output_tokens or 0)
        by_model[r.model]["cost_usd"] += (r.cost_usd or 0)

    # Calculate percentage per model
    for model in by_model:
        by_model[model]["percentage"] = round((by_model[model]["cost_usd"] / costs_limit) * 100, 1)
        by_model[model]["cost_usd"] = round(by_model[model]["cost_usd"], 6)

    # 4. Overall percentage
    percentage_used = round((total_cost / costs_limit) * 100, 1)

    return {
        "user_id": user_id,
        "percentage_used": min(percentage_used, 100.0),
        "total_cost_usd": round(total_cost, 6),
        "costs_limit_usd": costs_limit,
        "total_tokens": total_tokens,
        "total_requests": len(records),
        "by_model": by_model,
        "period": {
            "start": start_of_month.isoformat(),
            "end": now.isoformat()
        }
    }


@router.get("/{user_id}")
async def get_usage(
        user_id: str,
        db: Session = Depends(get_db),
        model: Optional[str] = Query(None, description="Filter by model name"),
        usage_type: Optional[str] = Query(None, description="Filter by 'chat' or 'embedding'"),
        start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
        end_date: Optional[datetime] = Query(None, description="End date (ISO format)")
):
    query = db.query(LlmUsage).filter(LlmUsage.user_id == user_id)

    if model:
        query = query.filter(LlmUsage.model == model)
    if usage_type:
        query = query.filter(LlmUsage.usage_type == usage_type)
    if start_date:
        query = query.filter(LlmUsage.timestamp >= start_date)
    if end_date:
        query = query.filter(LlmUsage.timestamp <= end_date)

    usage_records = query.all()

    total_input = sum((u.input_tokens or 0) for u in usage_records)
    total_output = sum((u.output_tokens or 0) for u in usage_records)
    total_cost = sum((u.cost_usd or 0) for u in usage_records)

    # Group by model for detailed breakdown
    breakdown = {}
    for u in usage_records:
        if u.model not in breakdown:
            breakdown[u.model] = {"calls": 0, "tokens": 0, "cost": 0.0}
        breakdown[u.model]["calls"] += 1
        breakdown[u.model]["tokens"] += ((u.input_tokens or 0) + (u.output_tokens or 0))
        breakdown[u.model]["cost"] += (u.cost_usd or 0)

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
    query = db.query(LlmUsage)

    if model:
        query = query.filter(LlmUsage.model == model)
    if usage_type:
        query = query.filter(LlmUsage.usage_type == usage_type)
    if start_date:
        query = query.filter(LlmUsage.timestamp >= start_date)
    if end_date:
        query = query.filter(LlmUsage.timestamp <= end_date)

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
        user_summary[u.user_id]["total_input_tokens"] += (u.input_tokens or 0)
        user_summary[u.user_id]["total_output_tokens"] += (u.output_tokens or 0)
        user_summary[u.user_id]["total_cost_usd"] += (u.cost_usd or 0)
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
