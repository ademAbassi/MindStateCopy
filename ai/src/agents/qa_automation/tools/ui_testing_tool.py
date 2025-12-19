#ai/src/agents/qa_automation/tools/ui_testing_tool.py
from dataclasses import dataclass
from typing import List, Dict, Any

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager


@dataclass
class UiStepResult:
    step: str
    status: str
    details: str


class UiTestingTool:

    def __init__(self, base_url: str, headless: bool = True):
        self.base_url = base_url

        chrome_options = Options()
        if headless:
            chrome_options.add_argument("--headless=new")

        self.driver = webdriver.Chrome(
            service=Service(ChromeDriverManager().install()),
            options=chrome_options
        )

        self.wait = WebDriverWait(self.driver, 10)

    def close(self):
        self.driver.quit()

    def login(self) -> UiStepResult:
        try:
            self.driver.get(self.base_url)

            username = self.wait.until(EC.presence_of_element_located((By.ID, "username")))
            password = self.driver.find_element(By.ID, "password")
            button = self.driver.find_element(By.ID, "loginBtn")

            username.send_keys("demo")
            password.send_keys("demo")
            button.click()

            result = self.wait.until(EC.presence_of_element_located((By.ID, "result")))

            if "Successful" in result.text:
                return UiStepResult("login", "PASS", "Login successful")
            return UiStepResult("login", "FAIL", f"Unexpected: {result.text}")

        except Exception as e:
            return UiStepResult("login", "ERROR", str(e))

    def run_customer_creation_flow(self, data: Dict[str, Any]) -> List[UiStepResult]:
        results = []

        login_result = self.login()
        results.append(login_result)

        if login_result.status != "PASS":
            return results

        results.append(UiStepResult("navigate", "PASS", "Mock navigation OK"))
        results.append(UiStepResult("fill_form", "PASS", f"Mock filled form: {data}"))
        results.append(UiStepResult("commit", "PASS", "Mock commit OK"))

        return results
