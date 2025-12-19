"""
Configuration for QA Automation - Universal environment support
File: ai/src/agents/qa_automation/config.py
"""
import os
import platform
from pathlib import Path


class Config:
    """Configuration for QA automation (dev/prod compatible)"""

    # Test results directory
    TEST_RESULTS_DIR = Path('/app/test_results') if platform.system() == 'Linux' else Path('./test_results')
    TEST_RESULTS_DIR.mkdir(exist_ok=True, parents=True)

    # Headless mode (can be overridden via environment variable)
    SELENIUM_HEADLESS = os.getenv('SELENIUM_HEADLESS', 'true').lower() == 'true'

    @staticmethod
    def get_chrome_options():
        """Get Chrome options that work in both Docker and local environments"""
        from selenium.webdriver.chrome.options import Options

        options = Options()

        # Universal arguments
        options.add_argument('--no-sandbox')
        options.add_argument('--disable-dev-shm-usage')
        options.add_argument('--disable-gpu')
        options.add_argument('--disable-software-rasterizer')
        options.add_argument('--disable-extensions')
        options.add_argument('--disable-blink-features=AutomationControlled')
        options.add_argument('--window-size=1920,1080')

        # Headless mode
        if Config.SELENIUM_HEADLESS:
            options.add_argument('--headless=new')

        # Environment-specific settings
        system = platform.system()

        if system == 'Linux':
            # Docker/Linux specific
            options.add_argument('--remote-debugging-port=9222')
            options.add_argument('--disable-setuid-sandbox')

            # Set binary location - prefer Google Chrome, fallback to Chromium
            chrome_bin = os.getenv('CHROME_BIN', '/usr/bin/google-chrome')
            if not os.path.exists(chrome_bin):
                chrome_bin = '/usr/bin/chromium'

            if os.path.exists(chrome_bin):
                options.binary_location = chrome_bin
                print(f"[Config] Using Chrome binary: {chrome_bin}")

        return options

    @staticmethod
    def get_chrome_service():
        """
        Get Chrome service using webdriver-manager for automatic version matching.
        This works in both Docker and local environments.
        """
        from selenium.webdriver.chrome.service import Service

        system = platform.system()

        try:
            if system == 'Linux':
                # Docker/Linux: Use webdriver-manager with standard Chrome
                from webdriver_manager.chrome import ChromeDriverManager

                print(f"[Config] Detected {system} environment")

                # Always use standard Chrome (not Chromium type)
                # Even if binary is named google-chrome-stable
                print("[Config] Using Google Chrome - installing matching ChromeDriver...")
                driver_path = ChromeDriverManager().install()

                print(f"[Config] ChromeDriver installed at: {driver_path}")
                return Service(driver_path)
            else:
                # Windows/Mac: Use standard Chrome with webdriver-manager
                from webdriver_manager.chrome import ChromeDriverManager

                print(f"[Config] Detected {system} environment")
                print("[Config] Using webdriver-manager to auto-download matching ChromeDriver...")

                driver_path = ChromeDriverManager().install()
                print(f"[Config] ChromeDriver installed at: {driver_path}")
                return Service(driver_path)

        except ImportError:
            print("[Config] WARNING: webdriver-manager not installed!")
            print("[Config] Falling back to system ChromeDriver (may cause version mismatches)")

            # Fallback to system ChromeDriver (not recommended)
            if system == 'Linux':
                return Service('/usr/bin/chromedriver')
            else:
                return Service()  # Assumes chromedriver is in PATH

        except Exception as e:
            print(f"[Config] ERROR setting up ChromeDriver: {e}")
            print("[Config] Falling back to system ChromeDriver")

            if system == 'Linux':
                return Service('/usr/bin/chromedriver')
            else:
                return Service()

    @staticmethod
    def create_driver():
        """
        Create a WebDriver instance with proper configuration.
        This is the recommended way to initialize drivers in your tests.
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