# Scrapper Agent — README

## Overview

The **Scrapper Agent** is a fully automated public procurement intelligence module integrated into the MindState AI platform. It scrapes tender data from the Tunisian public procurement portal ([TUNEPS](https://www.tuneps.tn)), normalizes it using an LLM (GPT-4o), persists it in PostgreSQL, and exposes it through two API surfaces:

1. **Tenders API** — CRUD, filtering, stats, and manual scraping triggers
2. **Chat API** — Natural language Q&A over the tender database (AI-powered, with full conversation memory)

---

## Architecture

```
                    ┌─────────────────────────────────┐
                    │          TUNEPS Portal           │
                    │    (https://www.tuneps.tn)       │
                    └────────────────┬────────────────┘
                                     │ Playwright + Scrapling
                    ┌────────────────▼────────────────┐
                    │        scraper_service.py        │
                    │  - Scrapes listing + detail pages│
                    │  - Deduplicates by tender_number │
                    │  - Persists to raw_tenders table │
                    └────────────────┬────────────────┘
                                     │ SQLAlchemy
                    ┌────────────────▼────────────────┐
                    │     normalization_service.py     │
                    │  - Sends raw JSON to GPT-4o      │
                    │  - Extracts: category, sector,   │
                    │    region, budget, keywords,     │
                    │    multilingual summaries        │
                    │  - Persists to normalized_tenders│
                    └────────────────┬────────────────┘
                                     │
                    ┌────────────────▼────────────────┐
                    │        PostgreSQL Database        │
                    │  - raw_tenders                   │
                    │  - normalized_tenders             │
                    │  - tender_conversations          │
                    │  - tender_chat (history)         │
                    └──────┬──────────────┬────────────┘
                           │              │
              ┌────────────▼──┐    ┌──────▼──────────────┐
              │  Tenders API  │    │       Chat API       │
              │  (tenders.py) │    │  (chat_agent.py +    │
              │               │    │   chat_service.py)   │
              └───────────────┘    └─────────────────────-┘
```

---

## Directory Structure

```
ai/src/agents/scrapper/
├── api/
│   ├── routes/
│   │   ├── tenders.py          # Tender CRUD + scraping + scheduler endpoints
│   │   └── chat.py             # Chat agent (start, continue, list, delete)
│   └── schemas/
│       ├── tender.py           # Pydantic schemas for tenders API
│       └── chat.py             # Pydantic schemas for chat API
├── db/
│   ├── models.py               # RawTender + NormalizedTender SQLAlchemy models
│   └── chat_models.py          # TenderConversation + TenderChatHistory models
├── services/
│   ├── scraper_service.py      # Web scraping with Playwright + Scrapling
│   ├── normalization_service.py# LLM normalization pipeline
│   ├── llm_service.py          # LangChain OpenAI wrapper (call_llm, call_llm_json)
│   ├── chat_agent.py           # LangChain SQL Agent + SQLChatMessageHistory setup
│   ├── chat_service.py         # Conversation CRUD + agent invocation
│   └── history_service.py      # Fetch and delete session messages
├── utils/
│   └── logger.py               # Shared logger instance
├── prompts.py                  # LLM prompt for tender normalization
├── chat_prompt.py              # LLM system prompt for the chat SQL agent
└── scheduler.py                # APScheduler — auto scrape on interval
```

---

## Database Models

### `raw_tenders`

Stores raw scraped data directly from TUNEPS.

| Column | Type | Description |
|---|---|---|
| `id` | Integer | Primary key |
| `tender_number` | String | Unique N° A.O — used for deduplication |
| `raw_json` | JSON | Listing row data (buyer, date, subject, deadline) |
| `detail_json` | JSON | Detail page extracted fields |
| `raw_html` | Text | Original row HTML (debug) |
| `detail_html` | Text | Detail page HTML (debug) |
| `source_url` | String | Always `https://www.tuneps.tn/portail/offres` |
| `scraped_at` | DateTime | UTC timestamp of scrape |
| `is_normalized` | Boolean | Flag — True once LLM normalization has run |

### `normalized_tenders`

LLM-structured clean data, linked 1:1 to `raw_tenders`.

| Column | Type | Description |
|---|---|---|
| `tender_number` | String | Mirrors raw |
| `buyer` | String | Acheteur public |
| `publication_date` | Date | Parsed publication date |
| `subject` | Text | Full object of the tender |
| `submission_deadline` | DateTime | Deadline for offer submission |
| `category` | String | `Fournitures` / `Travaux` / `Services` |
| `sector` | String | e.g. `IT`, `BTP`, `Santé`, `Énergie` |
| `region` | String | Extracted from buyer name |
| `estimated_budget` | Float | If available in detail page |
| `keywords` | JSON | List of descriptive tags |
| `summary_fr` | Text | French summary (LLM-generated) |
| `summary_ar` | Text | Arabic summary (LLM-generated) |
| `language` | String | `fr` or `ar` |
| `detail_fields` | JSON | All extra detail page fields |
| `llm_model` | String | Model used for normalization |

### `tender_conversations`

Stores conversation session metadata for the Chat Agent.

| Column | Type | Description |
|---|---|---|
| `id` | String (UUID) | Primary key |
| `user_id` | String | Owner of the conversation |
| `title` | String | Auto-generated by title service |
| `created_at` / `updated_at` | DateTime | Timestamps |

### `tender_chat`

Auto-populated by LangChain's `SQLChatMessageHistory`. Stores all chat messages.

| Column | Type | Description |
|---|---|---|
| `id` | Integer | Primary key |
| `session_id` | Text | Links to `tender_conversations.id` |
| `message` | Text | JSON-encoded LangChain message |
| `created_at` | DateTime | Timestamp |

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `OPENAI_API_KEY_SCRAPPER` | ✅ | — | OpenAI key for normalization + chat LLM |
| `DATABASE_URL` | ✅ | — | PostgreSQL connection URL |
| `SCRAPE_INTERVAL_HOURS` | ✅ | — | Scheduler interval in hours (production) |
| `SCRAPE_INTERVAL_MINUTES` | ❌ | — | Override in minutes (testing only) |
| `OPENAI_API_KEY_TITLE_GENERATOR` | ✅ | — | OpenAI key for auto-generating chat titles |

---

## API Reference

> All endpoints are prefixed with `/ai/api/` from the main app.

### Tenders API `ai/api/scrapper/...`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/trigger` | Manually trigger a full scrape |
| `POST` | `/normalize` | Run LLM normalization on pending raw tenders |
| `GET` | `/tenders` | List normalized tenders (filterable, paginated) |
| `GET` | `/tenders/stats` | Aggregate stats (total, by category/sector/region) |
| `GET` | `/tenders/{id}` | Get a single tender with all detail fields |
| `GET` | `/scheduler/status` | Get scheduler state and next run time |
| `POST` | `/scheduler/toggle?enable=true/false` | Enable or disable auto-scraping |

#### List Tenders — Query Parameters

| Param | Type | Description |
|---|---|---|
| `page` | int | Page number (default: 1) |
| `page_size` | int | Items per page (max: 100, default: 20) |
| `category` | string | Filter by category |
| `sector` | string | Filter by sector |
| `region` | string | Filter by region |
| `language` | string | Filter by language (`fr` / `ar`) |

---

### Chat API `ai/api/scrapper/...`

> **Body format**: All `POST` endpoints use `multipart/form-data`, not JSON.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/chat` | Start a new conversation |
| `POST` | `/chat/{conversation_id}` | Continue an existing conversation |
| `GET` | `/chat/conversations?user_id=...` | List user conversations |
| `GET` | `/chat/conversations/{id}/messages?user_id=...` | Get full message history |
| `DELETE` | `/chat/conversations/{id}?user_id=...` | Delete conversation and all history |

#### Start / Continue Chat — Form Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `user_id` | string | ✅ | Identifier for the user |
| `message` | string | ✅ | Natural language question |
| `streaming` | bool | ❌ | If `true`, returns `text/plain` streamed tokens |

---

## Scheduler

The scheduler runs in a **background thread** (`BackgroundScheduler` from APScheduler) and automatically executes the full pipeline on a configurable interval.

**Pipeline on each tick:**
1. `scrape_and_persist()` — Scrape TUNEPS → persist new raw tenders
2. `normalize_and_persist_all()` — LLM-normalize all pending raw tenders

**Lifecycle:**
- **Starts** automatically when the FastAPI app boots (via `lifespan` in `main.py`)
- **Stops** cleanly on app shutdown
- **Toggle** via API: `POST /api/scrapper/scheduler/toggle?enable=false`

```bash
# Test with 3-minute interval
export SCRAPE_INTERVAL_MINUTES=5
pipenv run ai
```

---

## Chat Agent — How It Works

The Chat Agent uses [LangChain SQL Agent](https://python.langchain.com/docs/integrations/toolkits/sql_database/) to allow users to ask questions in natural language about the tender database.

```
User: "Show me IT tenders expiring this week"
       ↓
LangChain SQL Agent (GPT-4o)
  ↓ Uses 4 built-in tools:
  - sql_db_list_tables
  - sql_db_schema     → discovers normalized_tenders columns
  - sql_db_query_checker
  - sql_db_query      → executes SELECT against PostgreSQL
       ↓
Formatted answer in user's language (FR / AR / EN)
       ↓ Saved to tender_chat (SQLChatMessageHistory)
```

**Guardrails:**
- Agent is **scoped** to `normalized_tenders` only (other tables are invisible)
- System prompt enforces **read-only** (`SELECT` only — no INSERT/UPDATE/DELETE)
- Responds in the **same language** as the user's message

---

## Running Locally

```bash
# Start the application
pipenv run ai
# Swagger UI (all endpoints)
http://localhost:8000/docs
```

---

## Storage Estimation (Based on Real Data — 32 rows measured)

| Table | Mean Row Size | Notes |
|---|---|---|
| `raw_tenders` | **~865 kB** | Stores raw + detail HTML — dominant cost |
| `normalized_tenders` | **~987 bytes (~1 kB)** | Clean structured JSON only |
| **Per tender pair** | **~866 kB (~0.85 MB)** | Combined cost per new tender |

> The cron job runs every 6 hours. Assuming a maximum of **40 new unique tenders per day**:

| Timeframe | Approx. Storage |
|---|---|
| Per day (40 new tenders) | **~33.8 MB** |
| Per month | **~1 GB** |
| Per year | **~12 GB** |

> [!TIP]
> If storage is a concern, consider setting `raw_html` and `detail_html` columns to `NULL` after normalization is confirmed successful. This would reduce each row from ~865 kB to just the JSON fields (~5–10 kB), cutting storage by ~99%.
