# 📊 Token Tracking & Cost Monitoring

Both agents now track token consumption and display costs in real-time!

## 🎯 What You'll See

After each agent response, you'll see:

```
────────────────────────────────────────────────────────────
📊 Token Usage (Request #1):
   Input: 2,453 tokens ($0.0061)
   Output: 387 tokens ($0.0039)
   Total: 2,840 tokens ($0.0100)

💰 Session Total: 2,840 tokens ($0.0100)
────────────────────────────────────────────────────────────
```

## 💵 Pricing Models

### Agent.py (OpenAI GPT-4o)
- **Input**: $2.50 per 1M tokens
- **Output**: $10.00 per 1M tokens
- **Best for**: High quality, complex reasoning

### Agent_Groq.py (Llama 3.3 70B)
- **Input**: $0.59 per 1M tokens
- **Output**: $0.79 per 1M tokens  
- **Best for**: Cost efficiency (4-12x cheaper!)

## 📈 Cost Comparison Example

For a typical session with 50,000 total tokens (30k input, 20k output):

| Agent | Input Cost | Output Cost | Total Cost |
|-------|-----------|-------------|------------|
| **GPT-4o** | $0.075 | $0.200 | **$0.275** |
| **Groq Llama** | $0.018 | $0.016 | **$0.034** |

💡 **Groq is ~8x cheaper** for this workload!

## 🔍 What's Tracked

### Per Request:
- ✅ Input tokens (your message + system prompt + tools)
- ✅ Output tokens (agent's response)
- ✅ Cost breakdown per token type
- ✅ Total cost for the request

### Session Total:
- ✅ Cumulative tokens across all requests
- ✅ Running total of costs
- ✅ Request count

## 💡 Cost Optimization Tips

### 1. **Use Groq for Most Tasks** (~8x cheaper)
```powershell
python Agent_Groq.py
```

### 2. **Use GPT-4o for Complex Tasks**
```powershell
python Agent.py
```

### 3. **Tool Optimization**
We've already reduced tools from 27 → 3 (70% token reduction!)
- This saves ~2,000-4,000 tokens per request
- System prompt is much smaller

### 4. **Be Concise**
Short, clear requests = fewer tokens:
- ✅ "Rename KPI table to Logs"
- ❌ "I would like you to please rename the table called KPI to a new name which should be Logs in the Power BI model"

### 5. **Batch Operations**
Combine multiple tasks in one request:
- ✅ "Connect to model and list tables"
- ❌ Two separate requests

## 📊 Typical Token Costs

### Connection + List Tables:
- **GPT-4o**: 2,000-3,000 tokens (~$0.01-0.02)
- **Groq**: 2,000-3,000 tokens (~$0.002-0.004)

### Rename Table:
- **GPT-4o**: 2,500-4,000 tokens (~$0.01-0.03)
- **Groq**: 2,500-4,000 tokens (~$0.002-0.005)

### Create Measure (DAX):
- **GPT-4o**: 3,000-5,000 tokens (~$0.02-0.05)
- **Groq**: 3,000-5,000 tokens (~$0.003-0.007)

## 🎓 Understanding the Numbers

### Input Tokens Include:
- Your user message
- System prompt (~1,500 tokens with 3 tools)
- Conversation history
- Tool descriptions

### Output Tokens Include:
- Agent's text response
- Tool calls (function names + arguments)
- Reasoning/thinking tokens

### Why Input > Output Usually?
The system prompt and tool descriptions add significant input tokens, while agent responses are typically concise.

## 🚀 Real-World Session Example

```
Request 1: "connect to sales model"
  Input: 2,453 tokens | Output: 387 tokens | Cost: $0.0100
  
Request 2: "list all tables"
  Input: 3,102 tokens | Output: 245 tokens | Cost: $0.0123
  
Request 3: "rename Products to Items"
  Input: 3,456 tokens | Output: 512 tokens | Cost: $0.0189

Session Total: 10,155 tokens | $0.0412
```

## 💰 Budget Planning

### Light Usage (10 sessions/day):
- **GPT-4o**: ~$4-5/day = $120-150/month
- **Groq**: ~$0.50-0.70/day = $15-20/month

### Heavy Usage (50 sessions/day):
- **GPT-4o**: ~$20-25/day = $600-750/month
- **Groq**: ~$2.50-3.50/day = $75-100/month

## 🔧 Troubleshooting

**Q: Not seeing token counts?**
A: The LLM provider may not return usage metadata. This is normal for some providers/models.

**Q: Costs seem high?**
A: Check if you're using all 27 tools (old config). You should see "3 Essential Tools" on startup.

**Q: Want to disable tracking?**
A: Comment out the token display section in the code.

---

**Now you can monitor your costs in real-time! 💰📊**
