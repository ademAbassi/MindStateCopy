FROM python:3.14.0

WORKDIR /app
RUN mkdir -p /app/ai

# Install system dependencies FIRST (without chromium/chromedriver yet)
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    build-essential \
    wget \
    unzip \
    gnupg \
    # Dependencies for headless Chrome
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
    libxkbcommon0 \
    libxshmfence1 \
    libglib2.0-0 \
    libasound2 \
    fonts-liberation \
    xdg-utils \
    && rm -rf /var/lib/apt/lists/*

# Install Google Chrome (stable) instead of Chromium
# This ensures consistent versioning with ChromeDriver
RUN wget -q -O /tmp/google-chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
    && apt-get update \
    && apt-get install -y /tmp/google-chrome.deb \
    && rm /tmp/google-chrome.deb \
    && rm -rf /var/lib/apt/lists/*

# Set environment variables
ENV CHROME_BIN=/usr/bin/google-chrome
ENV DISPLAY=:99

# Copy application files
COPY ./ai /app/ai
COPY ./Pipfile /app
COPY ./Pipfile.lock /app

# Install Python dependencies
RUN pip install --upgrade pip setuptools wheel
RUN pip install --no-cache-dir pipenv

# Install webdriver-manager for automatic ChromeDriver management
RUN pip install --no-cache-dir webdriver-manager

RUN PIPENV_PIPFILE=/app/Pipfile pipenv lock
RUN PIPENV_PIPFILE=/app/Pipfile pipenv install --deploy --system

# Create directory for webdriver cache with proper permissions
RUN mkdir -p /root/.wdm && chmod -R 777 /root/.wdm

# Verify Chrome installation and version
RUN google-chrome --version

# Pre-download ChromeDriver using webdriver-manager
# This ensures the correct version is cached at build time
RUN python3 -c "from webdriver_manager.chrome import ChromeDriverManager; ChromeDriverManager().install()"

EXPOSE 8000
CMD ["uvicorn", "ai.src.main:app", "--host", "0.0.0.0", "--port", "8000"]