#ai/src/agents/qa_automation/qa_codegen.py

import re
from typing import List
from ai.src.agents.qa_automation.tools.qa_assistant import TestCase


class CodeGenerator:
    """
    Very simple rule-based test code generator.
    Later you can replace this with OpenAI or a local LLM.
    """

    def generate_playwright_test(self, test_title: str, steps: List[str], expected: str) -> str:
        safe_title = re.sub(r"[^a-zA-Z0-9]+", "_", test_title).lower()

        header = f"""# Auto-generated Playwright test
# Title: {test_title}

import pytest
from playwright.sync_api import Page, expect


@pytest.mark.test_generated
def test_{safe_title}(page: Page):
"""

        body_lines = []
        for i, step in enumerate(steps, start=1):
            code_line = self._convert_step_to_code(step)
            body_lines.append(f"    # Step {i}: {step}")
            body_lines.append(f"    {code_line}")

        body_lines.append("\n    # Expected result")
        body_lines.append(f"    # {expected}")

        return header + "\n".join(body_lines)

    def generate_test_from_manual(self, tc: TestCase) -> str:
        """Generate code for an existing TestCase object."""
        return self.generate_playwright_test(tc.title, tc.steps, tc.expected)

    # ------------------------------------------------------------------

    def _convert_step_to_code(self, step: str) -> str:
        """
        Naive rule-based conversion.
        Replace later with LLM calls for real accuracy.
        """
        step_l = step.lower()

        # Open page
        if "open" in step_l and "login" in step_l:
            return 'page.goto("https://yourapp.com/login")'

        if "enter" in step_l and "email" in step_l:
            return 'page.fill("input[name=email]", "test@example.com")'

        if "enter" in step_l and "password" in step_l:
            return 'page.fill("input[name=password]", "Password123!")'

        if "click" in step_l:
            return 'page.click("button:has-text(\'Login\')")'

        if "save" in step_l:
            return 'page.click("button:has-text(\'Save\')")'

        # Fallback
        return "pass  # TODO: implement"
