try:
    import langchain
    print(f"langchain version: {langchain.__version__}")
except ImportError:
    print("langchain not installed")

try:
    from langchain_openai import ChatOpenAI
    print("langchain_openai installed")
except ImportError:
    print("langchain_openai not installed")
