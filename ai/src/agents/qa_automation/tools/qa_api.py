#ai/src/agents/qa_automation/qa_api.py

from fastapi import HTTPException, APIRouter
from pydantic import BaseModel
from typing import List, Optional

# Reuse your QA assistant core -----------------------------------------------
from ai.src.agents.qa_automation.tools.qa_assistant import QAAssistant
from ai.src.agents.qa_automation.tools.qa_codegen import CodeGenerator

router = APIRouter(prefix="/qa", tags=["QA Automation"])

# ------------------------- API MODELS ----------------------------------------

class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    reply: str


class TestCaseResponse(BaseModel):
    id: str
    title: str
    steps: List[str]
    expected: str
    tags: List[str]


class TestRunResponse(BaseModel):
    id: str
    test_case_id: str
    status: str
    last_run_at: str
    notes: str


class BugResponse(BaseModel):
    id: str
    title: str
    status: str
    severity: str
    description: str
    linked_test_cases: List[str]


class CodeGenRequest(BaseModel):
    test_case_id: Optional[str] = None
    natural_language: Optional[str] = None


class CodeGenResponse(BaseModel):
    code: str
    framework: str = "playwright-python"


# Create a global assistant instance
assistant = QAAssistant()

codegen = CodeGenerator()

# ------------------------- ENDPOINTS -----------------------------------------

@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    """Send a message to the QA assistant and get a response."""
    reply = assistant.handle_message(request.message)
    return ChatResponse(reply=reply)


@router.get("/testcases", response_model=List[TestCaseResponse])
def list_test_cases():
    """List all test cases in the knowledge base."""
    test_cases = []
    for tc in assistant.kb.test_cases.values():
        test_cases.append(TestCaseResponse(
            id=tc.id,
            title=tc.title,
            steps=tc.steps,
            expected=tc.expected,
            tags=tc.tags
        ))
    return test_cases


@router.get("/testcases/{test_id}", response_model=TestCaseResponse)
def get_test_case(test_id: str):
    """Retrieve a specific test case."""
    tc = assistant.kb.get_test_case(test_id)
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")

    return TestCaseResponse(
        id=tc.id,
        title=tc.title,
        steps=tc.steps,
        expected=tc.expected,
        tags=tc.tags
    )


@router.get("/failed-tests", response_model=List[TestRunResponse])
def failed_tests():
    """List all currently failing test runs."""
    runs = assistant.kb.get_failed_tests()
    return [
        TestRunResponse(
            id=r.id,
            test_case_id=r.test_case_id,
            status=r.status,
            last_run_at=r.last_run_at.isoformat(),
            notes=r.notes
        )
        for r in runs
    ]


@router.get("/bugs", response_model=List[BugResponse])
def list_bugs():
    """List all bugs in the knowledge base."""
    bugs = assistant.kb.bugs.values()
    return [
        BugResponse(
            id=b.id,
            title=b.title,
            status=b.status,
            severity=b.severity,
            description=b.description,
            linked_test_cases=b.linked_test_cases,
        )
        for b in bugs
    ]


@router.get("/bugs/{bug_id}", response_model=BugResponse)
def get_bug(bug_id: str):
    """Retrieve a specific bug."""
    if bug_id not in assistant.kb.bugs:
        raise HTTPException(status_code=404, detail="Bug not found")
    b = assistant.kb.bugs[bug_id]

    return BugResponse(
        id=b.id,
        title=b.title,
        status=b.status,
        severity=b.severity,
        description=b.description,
        linked_test_cases=b.linked_test_cases,
    )


@router.post("/generate-code", response_model=CodeGenResponse)
def generate_code(req: CodeGenRequest):
    """
    Generate QA automation code from:
    - an existing test case id
    - natural language description
    """

    # Case 1: generate from existing test case
    if req.test_case_id:
        tc = assistant.kb.get_test_case(req.test_case_id)
        if not tc:
            raise HTTPException(status_code=404, detail="Test case not found")

        code = codegen.generate_test_from_manual(tc)
        return CodeGenResponse(code=code)

    # Case 2: natural language → code
    if req.natural_language:
        # Use assistant to generate a test case first
        gen = assistant.handle_message(f"generate test cases for {req.natural_language}")

        # very rough extraction of the first generated scenario
        title = f"Generated test for: {req.natural_language}"
        steps = [
            f"Interpret requirement: {req.natural_language}",
            "Visit relevant page",
            "Fill required fields",
            "Click submit"
        ]
        expected = "Feature behaves as described."

        code = codegen.generate_playwright_test(title, steps, expected)
        return CodeGenResponse(code=code)

    raise HTTPException(status_code=400, detail="Please provide either test_case_id or natural_language.")


# ------------------------- HEALTHCHECK ---------------------------------------

@router.get("/health")
def health():
    return {"status": "ok", "service": "qa-assistant-api", "version": "1.0.0"}
