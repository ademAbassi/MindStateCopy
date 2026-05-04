from datetime import datetime


PRICES = {
    # OpenAI
    "gpt-4o-mini": {"input": 0.15 / 1_000_000, "output": 0.6 / 1_000_000},
    "gpt-4o": {"input": 2.5 / 1_000_000, "output": 10 / 1_000_000},
    "gpt-4.1": {"input": 2.0 / 1_000_000, "output": 8.0 / 1_000_000},

    "gpt-5-mini": {"input": 0.25 / 1_000_000, "output": 2.0 / 1_000_000},
    "gpt-5": {"input": 1.25 / 1_000_000, "output": 10.0 / 1_000_000},
    "gpt-5.1": {"input": 1.25 / 1_000_000, "output": 10.0 / 1_000_000},
    "gpt-5.2": {"input": 1.75 / 1_000_000, "output": 14.0 / 1_000_000},

    # Anthropic
    "claude-sonnet-4-5": {"input": 3.0 / 1_000_000, "output": 15.0 / 1_000_000},

    # xAI
    "grok-4-1-fast-reasoning": {"input": 0.20 / 1_000_000, "output": 0.50 / 1_000_000},

    # Nebius Token Factory (open-source models)
    "deepseek-ai/DeepSeek-V3.2": {"input": 0.30 / 1_000_000, "output": 0.45 / 1_000_000},
    "deepseek-ai/DeepSeek-R1-0528": {"input": 0.80 / 1_000_000, "output": 2.40 / 1_000_000},
    "Qwen/Qwen3.5-397B-A17B-fast": {"input": 0.25 / 1_000_000, "output": 1.00 / 1_000_000},
    "Qwen/Qwen3-235B-A22B-Thinking-2507": {"input": 0.20 / 1_000_000, "output": 0.80 / 1_000_000},
    "Qwen/Qwen3-30B-A3B-Instruct-2507": {"input": 0.10 / 1_000_000, "output": 0.30 / 1_000_000},
    "meta-llama/Llama-3.3-70B-Instruct": {"input": 0.13 / 1_000_000, "output": 0.40 / 1_000_000},
    "MiniMaxAI/MiniMax-M2.5": {"input": 0.30 / 1_000_000, "output": 1.20 / 1_000_000},
    "MiniMax-M2.7-highspeed": {"input": 0.40 / 1_000_000, "output": 1.60 / 1_000_000},
    "mindstate-ai/pro": {"input": 0.40 / 1_000_000, "output": 1.60 / 1_000_000},
    "moonshotai/Kimi-K2.5": {"input": 0.50 / 1_000_000, "output": 2.50 / 1_000_000},
    "nvidia/Llama-3_1-Nemotron-Ultra-253B-v1": {"input": 0.60 / 1_000_000, "output": 1.80 / 1_000_000},
    # MindState AI Education (same underlying model as Apex)
    "mindstate-ai/education": {"input": 0.20 / 1_000_000, "output": 0.80 / 1_000_000},
    # MindState AI Pro (MiniMax-M2.7-highspeed)
    # Note: mindstate-ai/pro is an alias, pricing is same as MiniMax-M2.7-highspeed

    # Embeddings (kept)
    "text-embedding-3-small": {"input": 0.02 / 1_000_000, "output": 0.0},
    "text-embedding-3-large": {"input": 0.13 / 1_000_000, "output": 0.0},
}


usage_log = []


def log_usage(model, input_tokens, output_tokens, cost):
    usage_log.append({
        "model": model,
        "timestamp": datetime.now().isoformat(),
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "cost_usd": cost
    })


def calculate_cost(model: str, input_tokens: int, output_tokens: int) -> float:

    p = PRICES.get(model, {"input": 0.0, "output": 0.0})
    return (input_tokens * p["input"]) + (output_tokens * p["output"])


# Test :

# from openai import OpenAI
# client = OpenAI()
# response = client.responses.create(model="gpt-4o-mini", input="Explain BM25")
#
# # ✅ Access attributes directly (not like a dict)
# usage = response.usage
# cost = calculate_cost("gpt-4o-mini", usage.input_tokens, usage.output_tokens)
# log_usage("gpt-4o-mini", usage.input_tokens, usage.output_tokens, cost)
#
# # Optional: Print usage summary
# print("Response:", response.output_text)
# print("Cost (USD):", cost)
# print("Usage Log:", usage_log)
