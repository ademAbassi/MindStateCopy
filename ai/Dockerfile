FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Create a directory inside the container
RUN mkdir -p /app/ai

COPY . /app/ai

# Upgrade pip and install dependencies
RUN pip install --upgrade pip setuptools wheel && \
    pip install --no-cache-dir -r /app/ai/requirements.txt

EXPOSE 8000

CMD ["uvicorn", "ai.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
