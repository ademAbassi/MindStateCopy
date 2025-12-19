#ai/src/agents/qa_automation/config.py
"""
Configuration for QA Automation - handles Docker vs local environments
"""
import os
from pathlib import Path


class Config:
    """Configuration that auto-detects Docker vs local environment"""

    # Detect if running in Docker container
    IS_DOCKER = os.path.exists('/.dockerenv') or os.getenv('DOCKER_CONTAINER') == 'true'

    # ChromeDriver settings
    CHROMEDRIVER_PATH = os.getenv('CHROMEDRIVER_PATH', '/usr/bin/chromedriver' if IS_DOCKER else None)
    CHROME_BINARY = os.getenv('CHROME_BIN', '/usr/bin/chromium' if IS_DOCKER else None)

    # Headless mode (always true in Docker)
    SELENIUM_HEADLESS = os.getenv('SELENIUM_HEADLESS', 'true').lower() == 'true'

    # Test results directory
    TEST_RESULTS_DIR = Path('/app/test_results' if IS_DOCKER else './test_results')

    @staticmethod
    def get_chrome_options():
        """Get Chrome options that work in Docker and locally"""
        from selenium.webdriver.chrome.options import Options

        options = Options()

        if Config.SELENIUM_HEADLESS:
            options.add_argument('--headless=new')

        # Required for Docker/container environments
        options.add_argument('--no-sandbox')
        options.add_argument('--disable-dev-shm-usage')
        options.add_argument('--disable-gpu')
        options.add_argument('--disable-software-rasterizer')
        options.add_argument('--disable-extensions')
        options.add_argument('--window-size=1920,1080')
        options.add_argument('--disable-blink-features=AutomationControlled')

        if Config.CHROME_BINARY and os.path.exists(Config.CHROME_BINARY):
            options.binary_location = Config.CHROME_BINARY

        return options

    @staticmethod
    def get_chrome_service():
        """Get Chrome service that works in Docker and locally"""
        from selenium.webdriver.chrome.service import Service

        # In Docker, use system ChromeDriver
        if Config.IS_DOCKER and Config.CHROMEDRIVER_PATH and os.path.exists(Config.CHROMEDRIVER_PATH):
            return Service(Config.CHROMEDRIVER_PATH)

        # Locally, use webdriver-manager to auto-download
        from webdriver_manager.chrome import ChromeDriverManager
        return Service(ChromeDriverManager().install())


config = Config()