import json
from langchain_core.tools import Tool

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.options import Options
from webdriver_manager.chrome import ChromeDriverManager

def execute_actions(steps_json: str):
    steps = json.loads(steps_json)

    options = Options()
    options.add_argument("--headless=new")

    driver = webdriver.Chrome(
        service=Service(ChromeDriverManager().install()),
        options=options
    )

    results = []

    try:
        for step in steps:
            action = step["action"]

            if action == "navigate":
                driver.get(step["url"])
                results.append({"navigate": step["url"]})

            elif action == "type":
                driver.find_element(By.CSS_SELECTOR, step["selector"]).send_keys(step["value"])
                results.append({"type": step["selector"]})

            elif action == "click":
                driver.find_element(By.CSS_SELECTOR, step["selector"]).click()
                results.append({"click": step["selector"]})

    except Exception as e:
        results.append({"error": str(e)})

    finally:
        driver.quit()

    return json.dumps(results, indent=2)

run_dynamic_ui_test_tool = Tool(
    name="run_dynamic_ui_test",
    description="Run Selenium steps. Args: { 'steps_json': '[...]' }",
    func=lambda args: execute_actions(**args),
)
