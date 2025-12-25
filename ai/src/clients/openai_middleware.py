from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy.orm import Session
from ai.src.platform_core.db.models import OpenAIUsage
from ai.src.utils.cost import calculate_cost
from datetime import datetime

class OpenAIMonitorMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, db_session_factory):
        super().__init__(app)
        self.db_session_factory = db_session_factory

    async def dispatch(self, request, call_next):
        response = await call_next(request)
        return response

    @staticmethod
    def log_usage(db: Session, user_id: str, model: str, usage_type: str, input_tokens: int, output_tokens: int):
        cost = calculate_cost(model, input_tokens, output_tokens)
        usage = OpenAIUsage(
            user_id=user_id,
            model=model,
            usage_type=usage_type,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=cost,
            timestamp=datetime.utcnow()
        )
        db.add(usage)
        db.commit()
