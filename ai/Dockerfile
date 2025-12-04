FROM python:3.14.0

WORKDIR /app

# Create a directory inside the container
RUN mkdir -p /app/ai

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY ./ai /app/ai
COPY ./Pipfile /app
COPY ./Pipfile.lock /app

# Upgrade pip and install dependencies using Pipenv
RUN pip install --upgrade pip setuptools wheel
RUN pip install --no-cache-dir pipenv
RUN PIPENV_PIPFILE=/app/Pipfile pipenv lock
RUN PIPENV_PIPFILE=/app/Pipfile pipenv install --deploy --system

EXPOSE 8000

CMD ["uvicorn", "ai.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
