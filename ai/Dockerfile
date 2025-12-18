FROM python:3.14.0

WORKDIR /app
RUN mkdir -p /app/ai

# RECOMMENDED: Balance between size and reliability
RUN apt-get update && apt-get install -y --no-install-recommends \
    # Your existing dependencies
    gcc \
    libpq-dev \
    build-essential \
    # Core Selenium (MUST HAVE)
    chromium \
    chromium-driver \
    # Prevent crashes (HIGHLY RECOMMENDED)
    libnss3 \
    libgbm1 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgtk-3-0 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

ENV CHROME_BIN=/usr/bin/chromium
ENV CHROMEDRIVER_PATH=/usr/bin/chromedriver

COPY ./ai /app/ai
COPY ./Pipfile /app
COPY ./Pipfile.lock /app

RUN pip install --upgrade pip setuptools wheel
RUN pip install --no-cache-dir pipenv
RUN PIPENV_PIPFILE=/app/Pipfile pipenv lock
RUN PIPENV_PIPFILE=/app/Pipfile pipenv install --deploy --system

EXPOSE 8000
CMD ["uvicorn", "ai.src.main:app", "--host", "0.0.0.0", "--port", "8000"]