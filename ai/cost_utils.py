import openai
from datetime import datetime

usage_log = []

def log_usage(model, input_tokens, output_tokens, cost):
    usage_log.append({
        "model": model,
        "timestamp": datetime.now(),
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "cost_usd": cost
    })

def calculate_cost(model, input_tokens, output_tokens):
    PRICES = {
        "gpt-4o-mini": {"input": 0.15 / 1_000_000, "output": 0.6 / 1_000_000},
        "gpt-4o": {"input": 2.5 / 1_000_000, "output": 10 / 1_000_000},
        "text-embedding-3-small": {"input": 0.02 / 1_000_000, "output": 0},
        "text-embedding-3-large": {"input": 0.13 / 1_000_000, "output": 0},
    }
    p = PRICES.get(model, {"input": 0, "output": 0})
    return (input_tokens * p["input"]) + (output_tokens * p["output"])

response = openai.ChatCompletion.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "Explain BM25"}]
)

usage = response["usage"]
cost = calculate_cost("gpt-4o-mini", usage["prompt_tokens"], usage["completion_tokens"])
log_usage("gpt-4o-mini", usage["prompt_tokens"], usage["completion_tokens"], cost)
