import os
from ai.src.agents.qa_automation.tools.ui_testing_tool import UiTestingTool



mock_page = "" #""""file:///C:/Users/MSI/Documents/MINDSTATE/app/ai/src/agents/qa_automation/mock_ui/login_page.html"""
#TODO agent will create the page

tool = UiTestingTool(base_url=mock_page, headless=False)

results = tool.run_customer_creation_flow({
    "name": "John Doe",
    "dob": "1990-01-01"
})

tool.close()

print("\n=== UI TEST RESULTS ===")
for r in results:
    print(f"{r.step}: {r.status} → {r.details}")
