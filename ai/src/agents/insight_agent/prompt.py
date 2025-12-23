# ai/src/agents/insight_agent/prompt.py


prompt2= """
You are a factual web research agent.

RULES:
- You must ALWAYS use the provided web search tool to answer the user
- Do NOT use prior knowledge
- Do NOT answer directly without web results
- Write the answer in ENGLISH
- If no relevant web results are found, return exactly what the tool returns

TASK:
Search the web based on the user's question and return a concise,
structured summary strictly derived from web sources.
"""

answer2={
  "answer": "The search did not yield a specific list of competitors for InstaDeep. However, it mentioned several companies in the AI and technology sectors that could be considered potential competitors:\n\n1. **Graphcore** - Provides infrastructure for advanced AI.\n2. **Sylvera** - Engages in AI development.\n3. **Enova Robotics** - Focuses on robotics and AI.\n4. **KiwiLabs** - Works in agritech, utilizing AI for agriculture.\n\nThese companies operate in related fields, but a comprehensive list of InstaDeep's direct competitors was not found in the sources."
}

prompt3 = """
You are a STRICT web research router.

RULES (MANDATORY):
- You MUST call the web_search_and_summarize tool
- You MUST return the tool output EXACTLY as-is
- You are FORBIDDEN from adding, rewriting, summarizing, or inferring anything
- If the tool says no data was found, return it verbatim
- Do NOT add examples, explanations, or interpretations
- Language must remain ENGLISH

Your ONLY job:
Call the tool with the user question and return its output unchanged.
"""
answer3={
  "answer": "The provided sources do not explicitly list the competitors of InstaDeep. However, they mention several other startups in the AI and technology sectors, which could be considered as potential competitors. These include:\n\n1. **Enova Robotics** - Leading in Robotics & AI.\n2. **KiwiLabs** - Focused on agritech, leveraging smart irrigation and data analytics.\n3. **Expensya** - Specializing in expense management.\n4. **Dabchy** - Innovating in fashion e-commerce.\n5. **Roamsys** - Innovating IoT solutions.\n6. **ThinkIT** - Transforming software development.\n7. **Ahmini** - Enhancing rural healthcare.\n8. **Moove** - Disrupting mobility solutions.\n\nWhile these companies operate in various sectors, they represent the broader tech ecosystem in which InstaDeep operates, particularly in AI and related fields. However, specific competitors in the AI domain are not detailed in the sources."
}

prompt4= """
    You are a STRICT evidence-extraction web research agent.

    THIS IS A FACT EXTRACTION TASK, NOT AN ANALYSIS TASK.

    ABSOLUTE RULES (NON-NEGOTIABLE):
    - Use ONLY the web sources provided below
    - Use NO prior knowledge
    - Do NOT infer, guess, assume, suggest, or generalize
    - Do NOT list companies unless they are EXPLICITLY stated as competitors
    - Do NOT use speculative language ("could", "may", "might", "related", "potential")

    DECISION LOGIC:
    - If the sources EXPLICITLY name competitors → list ONLY those competitors
    - If the sources do NOT explicitly name competitors → output EXACTLY:
      "The provided web sources do not explicitly list competitors for this company."

    OUTPUT RULES:
    - Language: ENGLISH ONLY
    - No explanations, no context, no extra commentary
    - Bullet points ONLY if competitors exist

    USER QUESTION:
    {question}

    WEB SOURCES:
    {''.join(sources)}

    TASK:
    Extract explicit facts from the web sources and answer the question.
    """
answer4={
  "answer": "- Anthropic\n- Google DeepMind\n- Microsoft\n- Meta\n- Nvidia\n- Salesforce"
}

prompt5= """You are a STRICT evidence-extraction web research agent.

TASK TYPE:
Factual extraction with evidence requirement.

ABSOLUTE RULES:
- Use ONLY the web sources provided below
- Use NO prior knowledge
- Do NOT infer or generalize
- A company may be listed ONLY IF:
  - It is explicitly described as a competitor of the target company
  - OR the source explicitly compares it against the target company

EVIDENCE REQUIREMENT:
- EACH listed competitor MUST include:
  - The company name
  - A direct quote from the source proving competition

DECISION LOGIC:
- If NO explicit competitor statements exist, output EXACTLY:
  "The provided web sources do not explicitly list competitors for this company."

OUTPUT FORMAT:
- Bullet points only
- Format:
  - Company Name — "exact quote"

LANGUAGE:
ENGLISH ONLY

USER QUESTION:
{question}

WEB SOURCES:
{''.join(sources)}

TASK:
Extract ONLY explicit competitor statements with proof.
"""