FROM python:3.14.0

WORKDIR /app

# -----------------------------
# System + Browser Dependencies
# -----------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    wget \
    gnupg \
    ca-certificates \
    build-essential \
    gcc \
    libpq-dev \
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

# -----------------------------
# Install Node.js 22 (REQUIRED by MCP)
# -----------------------------
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && node -v \
    && npm -v

# -----------------------------
# Install Google Chrome Stable
# -----------------------------
RUN wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor \
      > /usr/share/keyrings/google-chrome.gpg \
 && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] \
      http://dl.google.com/linux/chrome/deb/ stable main" \
      > /etc/apt/sources.list.d/google-chrome.list \
 && apt-get update \
 && apt-get install -y google-chrome-stable \
 && rm -rf /var/lib/apt/lists/*

ENV CHROME_PATH=/opt/google/chrome/chrome
ENV PUPPETEER_EXECUTABLE_PATH=/opt/google/chrome/chrome
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# -----------------------------
# Python Dependencies
# -----------------------------
COPY Pipfile Pipfile.lock /app/
RUN pip install --upgrade pip setuptools wheel \
 && pip install pipenv \
 && pipenv install --deploy --system

# -----------------------------
# App Code
# -----------------------------
COPY ./ai /app/ai

# -----------------------------
# Start Chrome + API
# -----------------------------
EXPOSE 8000
EXPOSE 9222

CMD google-chrome-stable \
    --headless=new \
    --no-sandbox \
    --disable-setuid-sandbox \
    --disable-dev-shm-usage \
    --remote-debugging-address=0.0.0.0 \
    --remote-debugging-port=9222 \
    --user-data-dir=/tmp/chrome-profile \
    & uvicorn ai.src.main:app --host 0.0.0.0 --port 8000
