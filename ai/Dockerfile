FROM python:3.14.0

WORKDIR /app
RUN mkdir -p /app/ai

# -----------------------------
# System dependencies
# -----------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    build-essential \
    wget \
    gnupg \
    curl \
    chromium \
    chromium-driver \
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
    fonts-dejavu-core \
    nodejs \
    npm \
    && rm -rf /var/lib/apt/lists/*

# -----------------------------
# Google Chrome Stable (v2)
# -----------------------------
RUN wget -q -O - https://dl.google.com/linux/linux_signing_key.pub \
    | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] \
    http://dl.google.com/linux/chrome/deb/ stable main" \
    > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*

# -----------------------------
# Environment variables
# -----------------------------
# v1 (Selenium)
ENV CHROME_BIN=/usr/bin/chromium
ENV CHROMEDRIVER_PATH=/usr/bin/chromedriver

# v2 (MCP / Chrome DevTools)
ENV CHROME_PATH=/opt/google/chrome/chrome
ENV PUPPETEER_EXECUTABLE_PATH=/opt/google/chrome/chrome
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# -----------------------------
# Application code
# -----------------------------
COPY ./ai /app/ai
COPY ./Pipfile /app
COPY ./Pipfile.lock /app

RUN pip install --upgrade pip setuptools wheel
RUN pip install --no-cache-dir pipenv
# Install runtime deps explicitly first — the committed Pipfile.lock is
# stale on Python 3.14 and skips packages added after the last lock run.
RUN pip install --no-cache-dir "numpy>=2.0" "pandas>=2.2" voyageai
RUN PIPENV_PIPFILE=/app/Pipfile pipenv install --system

# -----------------------------
# Playwright browser for Scrapling
# -----------------------------
RUN playwright install --with-deps chromium

# -----------------------------
# Expose API
# -----------------------------
EXPOSE 8000

# -----------------------------
# Start Chrome (v2) + API
# -----------------------------
CMD google-chrome-stable \
      --headless \
      --disable-gpu \
      --no-sandbox \

      --disable-dev-shm-usage \
      --remote-debugging-address=0.0.0.0 \
      --remote-debugging-port=9222 \
    & uvicorn ai.src.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"