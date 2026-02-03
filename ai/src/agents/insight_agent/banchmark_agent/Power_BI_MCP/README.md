# Power BI Agent with LangChain and MCP

This is a conversational AI agent that connects to the Power BI MCP (Model Context Protocol) server to provide intelligent assistance for Power BI modeling tasks.

## Features

- 🤖 **Conversational Interface**: Interact with Power BI models using natural language
- 🔧 **MCP Integration**: Leverages Power BI MCP server tools for modeling operations
- 🧠 **GPT-4o Powered**: Uses OpenAI's GPT-4o model for intelligent responses
- 📊 **Power BI Operations**: Create tables, relationships, measures, and more

## Prerequisites

1. **Power BI MCP Server**: Ensure the Power BI MCP server is installed at:
   ```
   C:\Users\Wassim ATTIA\Downloads\analysis-services.powerbi-modeling-mcp-0.1.8@win32-x64\extension\server\powerbi-modeling-mcp.exe
   ```

2. **OpenAI API Key**: You need a valid OpenAI API key

3. **Python 3.8+**: Make sure you have Python 3.8 or higher installed

## Installation

1. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

2. **Configure Environment Variables**:
   - Copy the `.env` file and add your OpenAI API key:
   ```
   OPENAI_API_KEY=your_actual_api_key_here
   ```

## Usage

Run the agent:
```bash
python Agent.py
```

The agent will:
1. Connect to the Power BI MCP server
2. Load available Power BI tools
3. Initialize the conversational interface
4. Wait for your commands

### Example Interactions

```
You: What tools do you have available?
Agent: I have access to Power BI modeling tools including...

You: Create a new measure called TotalSales
Agent: I'll help you create a measure. Let me use the Power BI tools...

You: exit
Agent: Shutting down Power BI agent. Goodbye!
```

## Architecture

```
┌─────────────────┐
│   User Input    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  LangChain      │
│  Agent          │◄─── GPT-4o (OpenAI)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  MCP Adapter    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Power BI MCP   │
│  Server         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Power BI       │
│  Model          │
└─────────────────┘
```

## Configuration

### MCP Server Configuration

The MCP server is configured in `Agent.py`:

```python
SERVER_PARAMS = StdioServerParameters(
    command="C:\\Users\\Wassim ATTIA\\Downloads\\analysis-services.powerbi-modeling-mcp-0.1.8@win32-x64\\extension\\server\\powerbi-modeling-mcp.exe",
    args=["--start"], 
    env={}
)
```

If your Power BI MCP server is installed in a different location, update the `command` path.

### LLM Configuration

The agent uses GPT-4o by default. You can modify the model in `Agent.py`:

```python
llm = ChatOpenAI(
    model="gpt-4o",  # Change to "gpt-3.5-turbo" for faster/cheaper responses
    temperature=0,    # Adjust for more creative responses (0-1)
    max_tokens=None,
    timeout=None,
    max_retries=2,
    api_key=api_key
)
```

## Troubleshooting

### Error: "OPENAI_API_KEY not found"
- Make sure you've created a `.env` file with your API key
- Verify the API key is valid

### Error: "Error connecting to Power BI MCP server"
- Check that the Power BI MCP server path is correct
- Ensure you have permissions to run the executable
- Verify the Power BI MCP server is properly installed

### Error: Module not found
- Run `pip install -r requirements.txt` to install all dependencies
- Make sure you're using Python 3.8 or higher

## Development

### Project Structure
```
Power_BI_MCP/
├── Agent.py           # Main agent implementation
├── requirements.txt   # Python dependencies
├── .env              # Environment variables (API keys)
└── README.md         # This file
```

### Extending the Agent

To customize the agent's behavior, modify the `system_prompt` in `Agent.py`:

```python
agent = create_agent(
    model=llm,
    tools=mcp_tools,
    system_prompt="Your custom instructions here..."
)
```

## License

This project is for educational and development purposes.

## Support

For issues related to:
- **LangChain**: https://github.com/langchain-ai/langchain
- **MCP**: https://github.com/modelcontextprotocol
- **Power BI MCP Server**: Check the Power BI MCP documentation
