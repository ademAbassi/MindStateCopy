# ai/src/generic_agents/api/routes/llm_gateway.py
"""
API endpoints for LLM Gateway with cost computation.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional, Dict, Any

from ai.src.data.db import get_db
from ai.src.generic_agents.services.llm_gateway import LLMGateway, gateway
from ai.src.generic_agents.api.schema.llms import DefaultModelIn

router = APIRouter(prefix="/llm-gateway", tags=["LLM Gateway"])


@router.get("/models")
def list_available_models():
    """
    List all available LLM models with their cost information.
    
    Returns:
        Dict: Available models and their cost details
    """
    models_info = []
    available_models = gateway.get_available_models()
    
    for model in available_models:
        try:
            cost_info = gateway.get_model_cost_info(model)
            models_info.append(cost_info)
        except ValueError:
            # Skip invalid models
            continue
    
    return {
        "available_models": available_models,
        "models_with_cost_info": models_info
    }


@router.get("/models/{model}/cost")
def get_model_cost_info(model: str):
    """
    Get detailed cost information for a specific model.
    
    Args:
        model: Model name
        
    Returns:
        Dict: Cost information for the model
        
    Raises:
        HTTPException: If model is not available
    """
    try:
        cost_info = gateway.get_model_cost_info(model)
        return cost_info
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/compute-cost")
def compute_cost_endpoint(model: str, input_tokens: int, output_tokens: int):
    """
    Compute cost for a specific LLM call.
    
    Args:
        model: Model name
        input_tokens: Number of input tokens
        output_tokens: Number of output tokens
        
    Returns:
        Dict: Computed cost information
        
    Raises:
        HTTPException: If model is not available
    """
    if not gateway.validate_model(model):
        raise HTTPException(status_code=400, detail=f"Model {model} is not available")
    
    cost_usd = gateway.compute_cost(model, input_tokens, output_tokens)
    
    return {
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "cost_usd": round(cost_usd, 6),
        "cost_info": gateway.get_model_cost_info(model)
    }


@router.post("/invoke")
def invoke_llm_endpoint(
    user_id: str,
    model: str,
    messages: list,
    usage_type: str = "chat",
    temperature: float = 0.7,
    streaming: bool = False,
    db: Session = Depends(get_db)
):
    """
    Invoke an LLM through the gateway with automatic cost computation and tracking.
    
    Args:
        user_id: User ID for tracking
        model: Model name
        messages: List of messages for the LLM
        usage_type: Type of usage ('chat' or 'embedding')
        temperature: Temperature for LLM
        streaming: Whether to enable streaming
        db: Database session
        
    Returns:
        Dict: LLM response with cost and usage information
        
    Raises:
        HTTPException: If model is not available or invocation fails
    """
    if not gateway.validate_model(model):
        raise HTTPException(status_code=400, detail=f"Model {model} is not available")
    
    # Create gateway instance with database session
    db_gateway = LLMGateway(db_session=db)
    
    try:
        # Convert messages to proper format if needed
        from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
        
        # Simple message format conversion
        processed_messages = []
        for msg in messages:
            if msg.get("role") == "user":
                processed_messages.append(HumanMessage(content=msg.get("content", "")))
            elif msg.get("role") == "system":
                processed_messages.append(SystemMessage(content=msg.get("content", "")))
            elif msg.get("role") == "assistant":
                processed_messages.append(AIMessage(content=msg.get("content", "")))
        
        # Invoke LLM through gateway
        result = db_gateway.invoke_llm(
            user_id=user_id,
            model=model,
            messages=processed_messages,
            usage_type=usage_type,
            temperature=temperature,
            streaming=streaming
        )
        
        # Convert response to JSON-serializable format
        response_content = str(result['response'].content) if hasattr(result['response'], 'content') else str(result['response'])
        
        return {
            "success": True,
            "response": response_content,
            "model": result['model'],
            "input_tokens": result['input_tokens'],
            "output_tokens": result['output_tokens'],
            "cost_usd": round(result['cost_usd'], 6),
            "usage_record_id": result['usage_record'].id if result['usage_record'] else None,
            "timestamp": result['usage_record'].timestamp.isoformat() if result['usage_record'] else None
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM invocation failed: {str(e)}")


@router.get("/validate-model")
def validate_model_endpoint(model: str):
    """
    Validate if a model is available and supported.
    
    Args:
        model: Model name to validate
        
    Returns:
        Dict: Validation result
    """
    is_valid = gateway.validate_model(model)
    
    if is_valid:
        provider = gateway.get_model_provider(model)
        return {
            "model": model,
            "is_valid": True,
            "provider": provider,
            "message": "Model is available and supported"
        }
    else:
        return {
            "model": model,
            "is_valid": False,
            "provider": None,
            "message": "Model is not available or supported"
        }