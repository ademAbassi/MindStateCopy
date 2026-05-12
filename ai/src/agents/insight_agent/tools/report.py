# ai/src/agents/insight_agent/tools/report.py
import os
import json
import webbrowser
import base64
from dotenv import load_dotenv
from langchain.tools import tool
from langchain_tavily import TavilySearch
from ..agent.llm_client import tools_llm
from ..agent.prompts import (TODAY, SEARCH_PLANNING_PROMPT, STRUCTURED_EXTRACTION_PROMPT, ANALYSIS_REPORT_PROMPT,
                             TITLE_PROMPT, MARKET_NAME_PROMPT)
from ..services.chart_generator import ChartGenerator
from ..services.html_formatter import HTMLFormatter
from ..utils.logger import log
from ai.src.utils.signed_urls import sign_url

load_dotenv()

# Directories
TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "../templates")

# Dynamically updated by the API
BASE_URL = os.getenv("BASE_URL")

# Global context set by route before agent execution
_CURRENT_CONVERSATION_ID = None
_CURRENT_DB_SESSION = None


def set_tool_context(conversation_id: str, db_session):
    """
    Set the current context for tool access.
    Called by route/service before running agent.
    """
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    _CURRENT_CONVERSATION_ID = conversation_id
    _CURRENT_DB_SESSION = db_session
    log.debug(f"[REPORT_TOOL] Context set - conversation_id: {conversation_id}")


def clear_tool_context():
    """Clear tool context after agent execution."""
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    _CURRENT_CONVERSATION_ID = None
    _CURRENT_DB_SESSION = None
    log.debug("[REPORT_TOOL] Context cleared")


def _save_report_to_db(html_content: str):
    """Save report HTML to database using current context."""
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    
    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[REPORT_TOOL] No context for DB save")
        return False
    
    try:
        # Import inside function to avoid circular import
        from ..services.conversation_service import save_report
        save_report(_CURRENT_CONVERSATION_ID, html_content, _CURRENT_DB_SESSION)
        log.info(f"[REPORT_TOOL] Report saved to DB - conversation_id: {_CURRENT_CONVERSATION_ID}")
        return True
    except Exception as e:
        log.error(f"[REPORT_TOOL] Failed to save report to DB: {e}")
        return False


@tool
def generate_full_report(user_query: str) -> str:
    """
    Generates a comprehensive PDF report with interactive charts.
    Uses web research and existing visualization tools.
    """
    global _CURRENT_CONVERSATION_ID

    log.info(f"[REPORT_TOOL] Generating full report for: {user_query}")

    # 1. TITLE & MARKET CONTEXT
    title_prompt = TITLE_PROMPT.format(user_query=user_query)
    report_title = tools_llm.invoke(title_prompt).content.strip()

    market_prompt = MARKET_NAME_PROMPT.format(user_query=user_query)
    market_name = tools_llm.invoke(market_prompt).content.strip()
    log.debug(f"[REPORT_TOOL] Report title: {report_title}, Market: {market_name}")

    # 2. SEARCH PLANNING
    planning_prompt = SEARCH_PLANNING_PROMPT.format(user_query=user_query)
    try:
        content = tools_llm.invoke(planning_prompt).content.strip()
        if "```" in content:
            content = content.replace("```json", "").replace("```", "")
        plan = json.loads(content)
        search_queries = plan["search_queries"]
        log.debug(f"[REPORT_TOOL] Generated {len(search_queries)} search queries")
    except Exception as e:
        log.warning(f"[REPORT_TOOL] Planning failed: {e}. Using defaults.")
        search_queries = [
            f"{user_query} market statistics 2024",
            f"{user_query} competitors revenue and funding",
            f"{user_query} industry growth report",
            f"top companies in {market_name} market share",
            f"{user_query} trends and forecast 2025",
            f"{user_query} analysis report",
            f"{user_query} latest news and data",
            f"{user_query} market size stats",
            f"{user_query} overview",
            f"{market_name} global market data"
        ]

    # 3. WEB RESEARCH
    # Increased max_results to 30 for deeper research
    tavily = TavilySearch(search_depth="advanced", include_raw_content=True, max_results=30)
    raw_web_texts = []
    all_potential_sources = []
    source_id_counter = 1

    # 8 queries for exhaustive breadth
    for i, query in enumerate(search_queries[:8], 1):
        log.debug(f"[REPORT_TOOL] Searching ({i}/8): {query}")
        try:
            result = tavily.invoke({"query": query})
            if isinstance(result, dict) and "results" in result:
                for res in result["results"]:
                    # Unique check before adding
                    if not any(s["url"] == res.get("url") for s in all_potential_sources):
                        if res.get("raw_content") and res.get("url") and res.get("title"):
                            # Larger truncation for gpt-4.1 (bigger context window)
                            source_content = res['raw_content'][:3000]
                            source_info = {
                                "id": source_id_counter,
                                "title": res["title"],
                                "url": res["url"],
                                "raw_content": source_content
                            }
                            all_potential_sources.append(source_info)
                            # Annotate content with ID for the LLM
                            raw_web_texts.append(f"[Source ID: {source_id_counter}]\n{source_content}")
                            source_id_counter += 1
        except Exception as e:
            log.warning(f"[REPORT_TOOL] Search failed for query '{query}': {e}")

    # Increased total corpus to 100,000 characters for gpt-4.1's larger context
    web_corpus = "\n\n".join(raw_web_texts)[:100000]
    if not web_corpus.strip():
        log.error(f"[REPORT_TOOL] No data found for '{market_name}'")
        return f"❌ No data found for '{market_name}'"

    log.info(f"[REPORT_TOOL] Collected {source_id_counter-1} potential sources.")

    # 4. DATA EXTRACTION
    extraction_prompt = STRUCTURED_EXTRACTION_PROMPT.format(web_corpus=web_corpus)
    used_source_ids = set()
    try:
        content = tools_llm.invoke(extraction_prompt).content.strip()
        start_idx = content.find('{')
        end_idx = content.rfind('}') + 1
        if start_idx != -1 and end_idx != -1:
            json_str = content[start_idx:end_idx]
            extracted = json.loads(json_str)
        else:
            if "```" in content:
                content = content.replace("```json", "").replace("```", "")
            extracted = json.loads(content)
        
        # Track sources cited during extraction
        extracted_source_ids = extracted.get("used_source_ids", [])
        if isinstance(extracted_source_ids, list):
            used_source_ids.update(extracted_source_ids)
            
        log.debug(f"[REPORT_TOOL] Extracted data. AI cited {len(extracted_source_ids)} sources.")
    except Exception as e:
        log.warning(f"[REPORT_TOOL] Extraction failed or no citations: {e}")
        extracted = {
            "companies": [],
            "market_metrics": {},
            "timeline_data": [],
            "regional_breakdown": [],
            "key_facts": []
        }

    # 5. GENERATE ANALYSIS
    analysis_prompt = ANALYSIS_REPORT_PROMPT.format(
        user_query=user_query,
        web_corpus=web_corpus[:30000],
        extracted_data=json.dumps(extracted, indent=2)
    )
    analysis_response = tools_llm.invoke(analysis_prompt).content
    
    # Extract cited sources from the analysis text
    import re
    cite_match = re.search(r'\[CITED_SOURCES:\s*(.*?)\]', analysis_response)
    if cite_match:
        cites_raw = cite_match.group(1)
        # Parse numbers from "1, 2, 3"
        found_ids = [int(s.strip()) for s in re.findall(r'\d+', cites_raw)]
        used_source_ids.update(found_ids)
        # Clean the response from the citation marker
        analysis_text = re.sub(r'\[CITED_SOURCES:.*?\]', '', analysis_response).strip()
    else:
        analysis_text = analysis_response
    
    log.debug(f"[REPORT_TOOL] Analysis generated. Total unique cited sources: {len(used_source_ids)}")

    # Filter sources to only include those RELEVANT (cited by AI)
    final_sources = [s for s in all_potential_sources if s["id"] in used_source_ids]
    
    # Fallback: if AI cited nothing (unlikely but safe), use the top 3
    if not final_sources and all_potential_sources:
        final_sources = all_potential_sources[:3]

    # 6. GENERATE CHARTS
    chart_files = ChartGenerator.generate_all_charts(extracted)

    # 7. FORMAT HTML
    valid_source_ids = {s["id"] for s in final_sources}
    content_html, section_anchors = HTMLFormatter.format_to_html(
        analysis_text, chart_files, valid_source_ids=valid_source_ids,
    )
    metrics_html = HTMLFormatter.generate_metrics_html(extracted)
    toc_html = HTMLFormatter.generate_toc_html(section_anchors)
    sources_html = HTMLFormatter.generate_sources_html(final_sources)

    # 8. LOAD TEMPLATE AND BUILD REPORT
    template_path = os.path.join(TEMPLATES_DIR, "report_template.html")
    try:
        with open(template_path, "r", encoding="utf-8") as f:
            template = f.read()

        # Load Logo
        logo_path = os.path.join(TEMPLATES_DIR, "logo.png")
        logo_base64 = ""
        if os.path.exists(logo_path):
            with open(logo_path, "rb") as img_file:
                logo_base64 = base64.b64encode(img_file.read()).decode('utf-8')

        # Prepare signed download URL (the GET endpoint requires a valid sig).
        if _CURRENT_CONVERSATION_ID:
            download_url = sign_url(
                f"{BASE_URL}/ai/insight/generated_report.pdf?download=true",
                _CURRENT_CONVERSATION_ID,
            )
        else:
            download_url = "#"

        final_html = template.replace("{{REPORT_TITLE}}", report_title)\
                             .replace("{{MARKET_NAME}}", market_name)\
                             .replace("{{DATE}}", TODAY)\
                             .replace("{{METRICS_HTML}}", metrics_html)\
                             .replace("{{TOC_HTML}}", toc_html)\
                             .replace("{{CHARTS_HTML}}", "")\
                             .replace("{{CONTENT_HTML}}", content_html)\
                             .replace("{{SOURCES_HTML}}", sources_html)\
                             .replace("{{DOWNLOAD_URL}}", download_url)\
                             .replace("{{LOGO_BASE64}}", logo_base64)

        # Save to database (primary storage)
        _save_report_to_db(final_html)

        # Build signed report URL with conversation_id if available
        if _CURRENT_CONVERSATION_ID:
            report_url = sign_url(
                f"{BASE_URL}/ai/insight/generated_report.pdf",
                _CURRENT_CONVERSATION_ID,
            )
        else:
            log.warning("[REPORT_TOOL] No conversation_id available, report URL may not work")
            report_url = "#"

        log.info(f"[REPORT_TOOL] Report generated successfully: {report_title}")
        return f"✅ **The report is ready and has been loaded.** (Title: {report_title})\n\n[Open Report]({report_url})"
    except Exception as e:
        log.error(f"[REPORT_TOOL] Error building HTML report: {e}")
        return f"Error building HTML report: {e}"
