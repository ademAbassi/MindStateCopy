# ai/src/generic_agents/api/schema/llms
from pydantic import BaseModel

class DefaultModelIn(BaseModel):
    scope: str           # "agent" | "workspace" | "global"
    scope_id: str
    model: str