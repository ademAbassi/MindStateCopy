#ai/src/agents/qa_automation/tools/run_dynamic_ui_test.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


# ------------------------------------------------------
# INPUT MODELS FOR SELENIUM TEST
# ------------------------------------------------------

class Locator(BaseModel):
    name: Optional[str] = None
    css_selector: Optional[str] = None
    xpath: Optional[str] = None


class Step(BaseModel):
    action: str = Field(..., description="UI action: open_url, input_text, click, wait_for_element, etc.")
    url: Optional[str] = None
    text: Optional[str] = None
    locator: Optional[Locator] = None
    timeout: Optional[int] = 10
    description: Optional[str] = None


class RunDynamicUITestInput(BaseModel):
    steps: List[Step] = Field(..., description="List of UI test steps.")


# ------------------------------------------------------
# SELENIUM HELPERS
# ------------------------------------------------------

def resolve_locator(driver, locator: Locator):
    if locator.name:
        return driver.find_element(By.NAME, locator.name)
    if locator.css_selector:
        return driver.find_element(By.CSS_SELECTOR, locator.css_selector)
    if locator.xpath:
        return driver.find_element(By.XPATH, locator.xpath)
    raise Exception("Invalid locator")


# ------------------------------------------------------
# EXECUTION FUNCTION
# ------------------------------------------------------

def run_dynamic_ui_test_handler(input: RunDynamicUITestInput):
    """Main StructuredTool entry point. Accepts a full Pydantic schema as input."""

    chrome_opts = Options()
    chrome_opts.add_argument("--headless")
    chrome_opts.add_argument("--no-sandbox")
    chrome_opts.add_argument("--disable-dev-shm-usage")

    driver = webdriver.Chrome(options=chrome_opts)
    results = []

    try:
        for step in input.steps:
            try:
                action = step.action.lower()

                if action == "open_url":
                    driver.get(step.url)
                    results.append({"action": "open_url", "status": "OK"})
                    continue

                if action == "input_text":
                    el = resolve_locator(driver, step.locator)
                    el.clear()
                    el.send_keys(step.text)
                    results.append({"action": "input_text", "status": "OK"})
                    continue

                if action == "click":
                    el = resolve_locator(driver, step.locator)
                    el.click()
                    results.append({"action": "click", "status": "OK"})
                    continue

                if action == "wait_for_element":
                    timeout = step.timeout or 10

                    if step.locator.name:
                        WebDriverWait(driver, timeout).until(
                            EC.presence_of_element_located((By.NAME, step.locator.name))
                        )
                    elif step.locator.css_selector:
                        WebDriverWait(driver, timeout).until(
                            EC.presence_of_element_located((By.CSS_SELECTOR, step.locator.css_selector))
                        )
                    elif step.locator.xpath:
                        WebDriverWait(driver, timeout).until(
                            EC.presence_of_element_located((By.XPATH, step.locator.xpath))
                        )

                    results.append({"action": "wait_for_element", "status": "OK"})
                    continue

                if action == "assert_element_present":
                    el = resolve_locator(driver, step.locator)
                    if not el:
                        raise Exception("Element not found")
                    results.append({"action": "assert_element_present", "status": "OK"})
                    continue

                if action == "wait_for_url_contains":
                    timeout = step.timeout or 10
                    WebDriverWait(driver, timeout).until(
                        EC.url_contains(step.text)
                    )
                    results.append({"action": "wait_for_url_contains", "status": "OK"})
                    continue

                if action == "assert_url_contains":
                    if step.text not in driver.current_url:
                        raise Exception(f"URL does not contain '{step.text}'")
                    results.append({"action": "assert_url_contains", "status": "OK"})
                    continue

                results.append({"action": action, "status": "ERROR", "details": "Unknown action"})

            except Exception as e:
                results.append({"action": step.action, "status": "ERROR", "details": str(e)})

        return results

    finally:
        driver.quit()


# ------------------------------------------------------
# TOOL HANDLER WRAPPER
# ------------------------------------------------------

def run_dynamic_ui_test_wrapper(steps: List[Dict[str, Any]]):
    """Wrapper that accepts steps as list of dicts and converts to Step models"""
    # Convert dict steps to Step models
    step_models = []
    for step_dict in steps:
        locator_dict = step_dict.get('locator')
        locator = None
        if locator_dict:
            locator = Locator(**locator_dict)
        
        step_models.append(Step(
            action=step_dict['action'],
            url=step_dict.get('url'),
            text=step_dict.get('text'),
            locator=locator,
            timeout=step_dict.get('timeout', 10),
            description=step_dict.get('description')
        ))
    
    # Create input model
    input_model = RunDynamicUITestInput(steps=step_models)
    return run_dynamic_ui_test_handler(input_model)


# ------------------------------------------------------
# STRUCTURED TOOL DEFINITION  
# ------------------------------------------------------

# Custom schema for the wrapper
class RunDynamicUITestWrapperInput(BaseModel):
    steps: List[Dict[str, Any]] = Field(..., description="List of UI test steps as dictionaries.")

run_dynamic_ui_test_tool = StructuredTool(
    name="run_dynamic_ui_test",
    description="Execute UI test steps using Selenium.",
    func=run_dynamic_ui_test_wrapper,
    args_schema=RunDynamicUITestWrapperInput
)
