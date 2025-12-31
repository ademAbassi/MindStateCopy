# Generic Agents Module

A flexible, LangChain-based agentic AI system with configurable tools, conversation management, and file access capabilities.

---

## 🏗️ Architecture Overview

```mermaid
graph TD
    A[FastAPI Routes] --> B[Chat Service v2]
    B --> C[Agent Service]
    B --> D[File Service]
    C --> E[LangChain Agent]
    E --> F[Tools]
    F --> G[Web Search]
    F --> H[Code Interpreter]
    F --> I[File Search]
    D --> J[OpenAI Vector Stores]
    D --> K[Conversation VS]
    D --> L[Workspace VS]
    B --> M[SQLChatMessageHistory]
```

---

## 📁 Module Structure

```
generic_agents/
├── api/
│   └── routes/
│       ├── chat.py              # Chat endpoints (start/continue conversation)
│       └── conversations.py      # Conversation management endpoints
├── db/
│   └── models.py                # Conversation database model
├── services/
│   ├── agent.py                 # LangChain agent creation
│   ├── chat_service_v2.py       # Chat logic orchestration
│   └── file_service.py          # Vector store & file management
├── tools/
│   ├── web_search.py            # Tavily web search tool
│   ├── code_interpreter.py      # OpenAI code execution
│   └── file_search.py           # OpenAI file search
├── utils/
│   └── logger.py                # Logging utilities
└── prompt.py                    # System prompts
```

---

## 🚀 Core Features

### 1. **LangChain Agent Framework**
- Uses `langchain.agents.create_agent()` for flexible agent creation
- Configurable tools per conversation
- Automatic conversation history management via `SQLChatMessageHistory`

### 2. **Configurable Tools**
- **Web Search** (Tavily): Real-time internet searches
- **Code Interpreter** (OpenAI): Python code execution in isolated containers
- **File Search** (OpenAI): Search through uploaded documents using vector stores

### 3. **Two-Tiered Vector Store System**
- **Conversation Vector Store**: Files uploaded during chat
- **Workspace Vector Store**: Shared files across multiple conversations
- **Dynamic Sync**: Toggle to give agent access to workspace files

### 4. **Conversation Management**
- Start new conversations
- Continue existing conversations with full history
- List conversations by workspace
- Delete conversations with cascade cleanup

---

## 🔧 API Endpoints

### Chat Endpoints (`/agents`)

#### Start New Conversation
```http
POST /agents/{agent_id}/chat
Content-Type: multipart/form-data

{
  "user_id": "uuid",
  "message": "Hello!",
  "model": "gpt-4o-mini",
  "workspace_id": "uuid",
  "file": <file>,
  "enable_web_search": false,
  "enable_code_interpreter": false,
  "enable_workspace_files": false
}
```

**Response:**
```json
{
  "conversation_id": "uuid",
  "reply": "Hello! How can I help?",
  "agent_id": "uuid",
  "workspace_id": "uuid",
  "enable_workspace_files": false
}
```

#### Continue Conversation
```http
POST /agents/{agent_id}/chat/{conversation_id}
Content-Type: multipart/form-data

{
  "user_id": "uuid",
  "message": "What's 2+2?",
  "model": "gpt-4o-mini",
  "file": <file>,
  "enable_web_search": false,
  "enable_code_interpreter": true,
  "enable_workspace_files": false
}
```

### Conversation Management (`/conversations`)

#### Get Conversation Messages
```http
GET /conversations/{conversation_id}/messages?user_id=uuid
```

**Response:**
```json
{
  "conversation_id": "uuid",
  "messages": [
    {"role": "human", "content": "Hello"},
    {"role": "ai", "content": "Hi there!"}
  ],
  "count": 2
}
```

#### List Conversations
```http
GET /conversations?user_id=uuid&workspace_id=uuid&limit=50&offset=0
```

#### Delete Conversation
```http
DELETE /conversations/{conversation_id}?user_id=uuid
```

---

## 🛠️ Services Layer

### Agent Service (`services/agent.py`)

**Creates LangChain agents with configurable tools:**

```python
create_generic_agent(
    model="gpt-4o-mini",
    temperature=0.7,
    base_prompt="You are a helpful assistant",
    enable_web_search=False,
    enable_code_interpreter=False,
    enable_file_search=False,
    vector_store_id=None
)
```

**Returns:** Configured LangChain agent instance

---

### Chat Service v2 (`services/chat_service_v2.py`)

**Orchestrates chat flow:**

#### File Upload
```python
await handle_file_upload_to_conversation(
    file=uploaded_file,
    conversation_id="uuid",
    db=session
)
```
- Uploads to OpenAI
- Adds to conversation vector store
- Waits for indexing
- Adds system message to history

#### Workspace Toggle Sync
```python
handle_workspace_toggle_sync(
    conversation=conversation,
    enable_workspace_files=True,
    db=session
)
```
- Syncs conversation files to workspace when enabled
- Updates conversation state

#### Agent Execution
```python
run_agent_with_history(
    agent_instance=agent,
    conversation_id="uuid",
    message="Hello"
)
```
- Loads conversation history
- Runs agent
- Saves response

---

### File Service (`services/file_service.py`)

**Manages OpenAI vector stores and file operations:**

#### Upload File to OpenAI
```python
openai_file_id = upload_file_bytes_to_openai(
    file_bytes=bytes,
    filename="document.pdf"
)
```

#### Add File to Conversation Vector Store
```python
add_file_to_conversation_vector_store(
    conversation_id="uuid",
    openai_file_id="file-xxx",
    db=session
)
```
- Creates vector store if needed
- Adds file to existing store
- **Waits for indexing** (critical!)

#### Get Agent Vector Store
```python
vector_store_id = get_agent_vector_store(
    conversation_id="uuid",
    db=session
)
```
- Returns conversation VS if `enable_workspace_files=False`
- Returns workspace VS if `enable_workspace_files=True`

#### Sync Conversation Files to Workspace
```python
sync_conversation_files_to_workspace(
    conversation_id="uuid",
    db=session
)
```

---

## 🔨 Tools

### Web Search (`tools/web_search.py`)

Uses Tavily API for real-time internet searches.

```python
web_search_tool(query="latest AI news")
# Returns: Formatted search results
```

---

### Code Interpreter (`tools/code_interpreter.py`)

Executes Python code in isolated OpenAI containers.

```python
code_interpreter_tool(prompt="Calculate fibonacci(10)")
# Returns: Execution result
```

**Container Lifecycle:**
1. Creates fresh container per execution
2. Executes code
3. Deletes container (cleanup)

**No expiry issues!**

---

### File Search (`tools/file_search.py`)

Searches uploaded documents using OpenAI vector stores.

```python
# Create configured tool
tool = create_file_search_tool(vector_store_id="vs-xxx")

# Tool called by agent
tool.invoke({"query": "What's in the document?"})
# Returns: Search results from vector store
```

**Factory Pattern:**
- `create_file_search_tool(vector_store_id)` returns configured tool
- Vector store ID is baked into the tool
- Agent doesn't need to pass VS ID

---

## 💾 Database Models

### Conversation Model (`db/models.py`)

```python
class Conversation(Base):
    id: str (UUID, PK)
    user_id: str
    client_id: str
    workspace_id: str
    agent_id: str
    title: str
    vector_store_id: str | None          # Conversation vector store
    openai_file_ids: list[str]           # Files in conversation
    enable_workspace_files: bool         # Toggle state
    created_at: datetime
    updated_at: datetime
```

### Message History (LangChain)

Stored in `generic_agent_history` table via `SQLChatMessageHistory`:

```sql
CREATE TABLE generic_agent_history (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(255),           -- conversation_id
    message JSONB                      -- Langchain message format
);
```

**Message Format:**
```json
{
  "type": "human" | "ai" | "system",
  "data": {
    "content": "Message text",
    "additional_kwargs": {},
    "response_metadata": {},
    ...
  }
}
```

---

## 🔄 Workflow Examples

### Example 1: Start Chat with File Upload

1. **Frontend** sends file + message to `POST /agents/{id}/chat`
2. **Backend** processes:
   - Creates workspace (if needed)
   - Ensures agent exists
   - Creates new conversation
   - Uploads file to OpenAI
   - Creates conversation vector store
   - **Waits for file indexing** (30s max)
   - Adds system message: "File uploaded and ready"
   - Creates LangChain agent with file_search tool
   - Runs agent with user message + history
3. **Agent** uses file_search tool to answer
4. **Response** sent to frontend

### Example 2: Continue Conversation with Toggle

1. **Frontend** sends message with `enable_workspace_files=true`
2. **Backend** processes:
   - Gets existing conversation
   - Syncs conversation files to workspace VS (if just enabled)
   - Updates toggle state
   - Creates agent with workspace VS
   - Runs agent (has access to all workspace files)
3. **Agent** can search both conversation and workspace files

---

## ⚙️ Configuration

### Environment Variables

```env
OPENAI_API_KEY_GENERIC_AGENT=sk-...
OPENAI_API_KEY_WORKSPACES_FILES=sk-...
TAVILY_API_KEY=tvly-...
```

### Agent Configuration

- **Model**: `gpt-4o-mini`, `gpt-4o`, etc.
- **Temperature**: 0.0 - 1.0
- **Tools**: Web Search, Code Interpreter, File Search
- **Base Prompt**: Configurable per agent

---

## 🐛 Troubleshooting

### Files Not Searchable on First Message

**Problem:** Agent asks "Please upload the file" even though file was uploaded.

**Cause:** Vector store indexing takes time (2-10 seconds).

**Solution:** `wait_for_vector_store_ready()` function polls until files are indexed.

**Check logs:**
```
[FILE_SERVICE] Vector store status - Total: 1, Completed: 1
[FILE_SERVICE] Vector store ready - 1/1 files indexed
```

---

### Code Interpreter Container Expired

**Problem:** `Error: Container is expired`

**Cause:** Container created at startup expires after ~30 minutes.

**Solution:** Create fresh container for each execution (already implemented).

---

### Duplicate File Uploads

**Problem:** File uploaded twice (workspace + conversation).

**Cause:** Frontend calling workspace upload endpoint before chat endpoint.

**Solution:** Send file directly to chat endpoint only.

---

## 📝 Best Practices

1. **Always wait for vector store indexing** before running agent
2. **Create fresh containers** for code interpreter (don't reuse)
3. **Add system messages** to conversation history when files are uploaded
4. **Use factory pattern** for tools that need configuration (file_search)
5. **Clean up resources** (delete containers after use)
6. **Poll vector store status** don't trust "completed" alone - check file counts

---

## 🚦 Next Steps

- [ ] Add file deletion from vector stores
- [ ] Implement conversation export
- [ ] Add streaming responses
- [ ] Add tool call visibility in frontend
- [ ] Implement token usage tracking
- [ ] Add conversation search
- [ ] Implement workspace-wide agent defaults

---

## 📚 Dependencies

- **LangChain**: Agent framework
- **OpenAI Python SDK**: API client
- **Tavily**: Web search
- **FastAPI**: Web framework
- **SQLAlchemy**: Database ORM
- **PostgreSQL**: Database

---

## 📄 License

Part of MindState AI Platform
