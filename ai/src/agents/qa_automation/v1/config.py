"""
Configuration for QA Automation - Docker production environment
"""
import os
from pathlib import Path


class Config:
    """Configuration for Docker-based QA automation (production)"""

    # Chrome/ChromeDriver paths (hardcoded for Docker with Chromium)
    CHROMEDRIVER_PATH = '/usr/bin/chromedriver'
    CHROME_BINARY = '/usr/bin/chromium'

    # Headless mode (always true in production)
    SELENIUM_HEADLESS = True

    # Test results directory
    TEST_RESULTS_DIR = Path('/app/test_results')
    TEST_RESULTS_DIR.mkdir(exist_ok=True, parents=True)

    @staticmethod
    def get_chrome_options():
        """Get Chrome options for Docker environment"""
        from selenium.webdriver.chrome.options import Options

        options = Options()
        options.add_argument('--headless=new')
        options.add_argument('--no-sandbox')
        options.add_argument('--disable-dev-shm-usage')
        options.add_argument('--disable-gpu')
        options.add_argument('--disable-blink-features=AutomationControlled')
        options.add_argument('--window-size=1920,1080')
        options.binary_location = Config.CHROME_BINARY

        return options

    @staticmethod
    def get_chrome_service():
        """Get Chrome service for Docker environment"""
        from selenium.webdriver.chrome.service import Service
        return Service(Config.CHROMEDRIVER_PATH)

    @staticmethod
    def create_driver():
        """
        Create a WebDriver instance with proper configuration.
        This is a helper method if needed for manual driver creation.
        """
        from selenium import webdriver

        try:
            service = Config.get_chrome_service()
            options = Config.get_chrome_options()

            print("[Config] Initializing Chrome WebDriver...")
            driver = webdriver.Chrome(service=service, options=options)
            driver.implicitly_wait(10)

            print("[Config] ✅ WebDriver initialized successfully")
            return driver

        except Exception as e:
            print(f"[Config] ❌ Failed to create WebDriver: {e}")
            raise


config = Config()
