FROM python:3.14.0

WORKDIR /app
RUN mkdir -p /app/ai

# Install system dependencies including Google Chrome, Chromium, Node.js and npm
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    build-essential \
    wget \
    gnupg \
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
    nodejs \
    npm \
    && rm -rf /var/lib/apt/lists/*

# Install Google Chrome Stable (for chrome-devtools-mcp)
RUN wget -q -O - https://dl-ssl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*

ENV CHROME_BIN=/usr/bin/chromium
ENV CHROMEDRIVER_PATH=/usr/bin/chromedriver
ENV CHROME_PATH=/opt/google/chrome/chrome
ENV PUPPETEER_EXECUTABLE_PATH=/opt/google/chrome/chrome
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/google/chrome
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY ./ai /app/ai
COPY ./Pipfile /app
COPY ./Pipfile.lock /app

RUN pip install --upgrade pip setuptools wheel
RUN pip install --no-cache-dir pipenv
RUN PIPENV_PIPFILE=/app/Pipfile pipenv lock
RUN PIPENV_PIPFILE=/app/Pipfile pipenv install --deploy --system

EXPOSE 8000
CMD ["uvicorn", "ai.src.main:app", "--host", "0.0.0.0", "--port", "8000"]