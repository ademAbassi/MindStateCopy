from fastapi import HTTPException, APIRouter
from pydantic import BaseModel
from typing import List

# Reuse your QA assistant core -----------------------------------------------
from .qa_assistant import QAAssistant, SimpleKnowledgeBase, TestCase, TestRun, Bug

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


# Create a global assistant instance
assistant = QAAssistant()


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


# ------------------------- HEALTHCHECK ---------------------------------------

@router.get("/health")
def health():
    return {"status": "ok", "service": "qa-assistant-api", "version": "1.0.0"}
