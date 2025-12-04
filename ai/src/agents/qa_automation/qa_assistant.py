#ai/src/agents/qa_automation/qa_assistant.py


from __future__ import annotations
from dataclasses import dataclass, field
from datetime import datetime
from typing import List, Dict, Optional
import textwrap
import re


@dataclass
class TestCase:
    id: str
    title: str
    steps: List[str]
    expected: str
    tags: List[str] = field(default_factory=list)


@dataclass
class TestRun:
    id: str
    test_case_id: str
    status: str  # "passed" | "failed" | "blocked" | "not_run"
    last_run_at: datetime
    notes: str = ""


@dataclass
class Bug:
    id: str
    title: str
    status: str  # "open" | "in_progress" | "fixed" | "closed"
    linked_test_cases: List[str] = field(default_factory=list)
    severity: str = "medium"
    description: str = ""


class SimpleKnowledgeBase:
    """
    Very small in-memory knowledge base to demonstrate how the agent
    can reason about tests, runs, and bugs.
    """

    def __init__(self) -> None:
        self.test_cases: Dict[str, TestCase] = {}
        self.test_runs: List[TestRun] = []
        self.bugs: Dict[str, Bug] = {}

    # --- Seed / CRUD helpers -------------------------------------------------

    def seed_example_data(self) -> None:
        tc1 = TestCase(
            id="TC-001",
            title="Login with valid credentials",
            steps=[
                "Open login page",
                "Enter a valid email",
                "Enter a valid password",
                "Click the Login button",
            ],
            expected="User is redirected to the dashboard and sees a welcome message.",
            tags=["smoke", "regression", "auth"],
        )
        tc2 = TestCase(
            id="TC-002",
            title="Login with invalid password",
            steps=[
                "Open login page",
                "Enter a valid email",
                "Enter an invalid password",
                "Click the Login button",
            ],
            expected="User remains on login page and sees an error message.",
            tags=["negative", "auth"],
        )
        tc3 = TestCase(
            id="TC-003",
            title="Create a new task",
            steps=[
                "Login as a valid user",
                "Go to 'My Tasks'",
                "Click 'New Task'",
                "Fill in title and description",
                "Click 'Save'",
            ],
            expected="Task appears in the list with correct data.",
            tags=["regression", "tasks"],
        )
        self.test_cases = {tc.id: tc for tc in (tc1, tc2, tc3)}

        now = datetime.now()
        self.test_runs = [
            TestRun(id="RUN-1001", test_case_id="TC-001", status="passed", last_run_at=now),
            TestRun(id="RUN-1002", test_case_id="TC-002", status="failed", last_run_at=now, notes="Error message not displayed."),
            TestRun(id="RUN-1003", test_case_id="TC-003", status="failed", last_run_at=now, notes="Task not saved when description is long."),
        ]

        bug1 = Bug(
            id="BUG-9001",
            title="Login error message missing",
            status="open",
            linked_test_cases=["TC-002"],
            severity="high",
            description="When logging in with an invalid password, the error message is not displayed.",
        )
        bug2 = Bug(
            id="BUG-9002",
            title="Task creation fails for long description",
            status="in_progress",
            linked_test_cases=["TC-003"],
            severity="medium",
            description="Tasks with descriptions > 500 characters are not saved.",
        )
        self.bugs = {bug1.id: bug1, bug2.id: bug2}

    # --- Query helpers -------------------------------------------------------

    def get_failed_tests(self) -> List[TestRun]:
        return [r for r in self.test_runs if r.status.lower() == "failed"]

    def get_test_case(self, tc_id: str) -> Optional[TestCase]:
        return self.test_cases.get(tc_id)

    def get_bugs_for_test(self, tc_id: str) -> List[Bug]:
        return [b for b in self.bugs.values() if tc_id in b.linked_test_cases]

    def search_test_cases(self, query: str) -> List[TestCase]:
        q = query.lower()
        results = []
        for tc in self.test_cases.values():
            haystack = " ".join([tc.id, tc.title, " ".join(tc.tags)]).lower()
            if q in haystack:
                results.append(tc)
        return results


class QAAssistant:
    """
    A very simple chat-based QA assistant prototype.

    - Keeps short conversation history
    - Detects simple intents using rules
    - Works over an in-memory QA knowledge base
    """

    def __init__(self, kb: Optional[SimpleKnowledgeBase] = None) -> None:
        self.kb = kb or SimpleKnowledgeBase()
        # Seed some demo data
        self.kb.seed_example_data()
        self.history: List[Dict[str, str]] = []

    # --- Public API ----------------------------------------------------------

    def handle_message(self, message: str) -> str:
        message = message.strip()
        if not message:
            return "I didn't catch that. Can you rephrase?"

        self._add_to_history("user", message)
        intent = self._detect_intent(message)
        if intent == "list_failures":
            reply = self._handle_list_failures()
        elif intent == "regression_suggestion":
            reply = self._handle_regression_suggestion(message)
        elif intent == "generate_test_cases":
            reply = self._handle_generate_test_cases(message)
        elif intent == "find_test_case":
            reply = self._handle_find_test_case(message)
        else:
            reply = self._handle_small_talk(message)

        self._add_to_history("assistant", reply)
        return reply

    # --- Intent handling -----------------------------------------------------

    def _detect_intent(self, text: str) -> str:
        t = text.lower()
        if any(kw in t for kw in ["failed tests", "failing tests", "what is failing", "red tests"]):
            return "list_failures"
        if any(kw in t for kw in ["regression tests", "what should we tests", "impacted tests", "impact analysis"]):
            return "regression_suggestion"
        if any(kw in t for kw in ["generate tests", "tests cases for", "add tests cases", "write tests cases"]):
            return "generate_test_cases"
        if any(kw in t for kw in ["tc-", "tests case", "find tests", "show tests"]):
            return "find_test_case"
        return "chit_chat"

    # --- Specific intent implementations ------------------------------------

    def _handle_list_failures(self) -> str:
        failed = self.kb.get_failed_tests()
        if not failed:
            return "✅ All tests in the last run are passing."

        lines = ["Here are the tests currently failing:\n"]
        for run in failed:
            tc = self.kb.get_test_case(run.test_case_id)
            title = tc.title if tc else "(unknown tests case)"
            bugs = self.kb.get_bugs_for_test(run.test_case_id)
            bug_info = ", ".join(b.id for b in bugs) if bugs else "none linked"
            lines.append(
                f"- {run.test_case_id} **{title}**\n"
                f"  • Status: {run.status.upper()} (last run: {run.last_run_at:%Y-%m-%d %H:%M})\n"
                f"  • Notes: {run.notes or '-'}\n"
                f"  • Bugs: {bug_info}"
            )
        return "\n".join(lines)

    def _handle_regression_suggestion(self, message: str) -> str:
        """
        Very naive implementation: use failed tests + smoke/regression tags.
        """
        candidates = []
        for tc in self.kb.test_cases.values():
            score = 0
            if "smoke" in tc.tags:
                score += 2
            if "regression" in tc.tags:
                score += 1
            if "auth" in tc.tags and re.search(r"login|auth|authentication", message, re.I):
                score += 2
            if "tasks" in tc.tags and re.search(r"task|todo|kanban", message, re.I):
                score += 2
            if score > 0:
                candidates.append((score, tc))

        if not candidates:
            return (
                "Based on the limited context I have, I’d start with:\n"
                "- Smoke tests around login and basic navigation\n"
                "- Any tests related to the modules you just changed\n"
                "If you share the affected components or PR description, I can suggest more specific tests."
            )

        candidates.sort(key=lambda x: x[0], reverse=True)
        lines = ["Here are some high-priority regression tests I recommend:\n"]
        for score, tc in candidates[:5]:
            lines.append(f"- {tc.id} **{tc.title}** (tags: {', '.join(tc.tags) or '-'})")
        lines.append(
            "\nThese are chosen based on smoke/regression tags and rough keyword matching "
            "to the feature you mentioned."
        )
        return "\n".join(lines)

    def _handle_generate_test_cases(self, message: str) -> str:
        """
        Generate some templated tests cases from a requirement-like sentence.
        """
        requirement = self._extract_requirement(message)
        if not requirement:
            requirement = message

        core = requirement.strip().rstrip(".")
        if len(core) > 120:
            core = core[:117] + "..."

        base_id_prefix = "GEN"
        scenarios = [
            ("happy path", "User does the expected flow with valid data."),
            ("validation / negative", "User provides invalid or missing data."),
            ("edge case", "User hits limits like max length, boundaries, or special characters."),
            ("security / access", "Check that only authorized users can perform the action."),
            ("usability", "Verify error messages and UX are clear."),
        ]

        lines = [
            f"Here are some candidate tests cases based on your requirement:",
            f"**Requirement:** {core}\n",
        ]

        for idx, (kind, desc) in enumerate(scenarios, start=1):
            tc_id = f"{base_id_prefix}-{idx:03d}"
            lines.append(f"**{tc_id} – {kind.title()} scenario**")
            lines.append(f"- **Goal:** Ensure the feature works for {kind}.\n- **Notes:** {desc}\n")

        lines.append(
            "You can copy these into your tests management tool and refine the steps & data "
            "for your specific system."
        )
        return "\n".join(lines)

    def _handle_find_test_case(self, message: str) -> str:
        # Look for explicit id like TC-001
        m = re.search(r"(TC-\d+)", message, re.I)
        if m:
            tc_id = m.group(1).upper()
            tc = self.kb.get_test_case(tc_id)
            if not tc:
                return f"I couldn’t find a tests case with id `{tc_id}`."
            return self._format_test_case(tc)

        # Try fuzzy search on title/tags
        cleaned = re.sub(r"(find|show|tests case|tests|please|for)", " ", message, flags=re.I)
        cleaned = " ".join(cleaned.split())
        if not cleaned:
            return "Tell me an id (like `TC-001`) or a keyword from the title and I’ll look it up."

        results = self.kb.search_test_cases(cleaned)
        if not results:
            return f"I didn’t find any tests cases matching `{cleaned}`."

        if len(results) == 1:
            return self._format_test_case(results[0])

        lines = [f"I found {len(results)} tests cases matching `{cleaned}`:\n"]
        for tc in results:
            lines.append(f"- {tc.id} **{tc.title}** (tags: {', '.join(tc.tags) or '-'})")
        lines.append("\nAsk me again with a specific id (e.g., `Show TC-001`).")
        return "\n".join(lines)

    def _handle_small_talk(self, message: str) -> str:
        """
        Default fallback when we don't detect a specific QA intent.
        In a real system you’d call an LLM here. We just do a tiny echo.
        """
        # Simple heuristic: if question looks QA-ish, give guidance
        if re.search(r"how.*write.*tests", message, re.I):
            return (
                "A good tests case usually has:\n"
                "1. A clear title\n"
                "2. Preconditions (starting state)\n"
                "3. Well-defined steps\n"
                "4. Expected result\n\n"
                "If you paste a requirement, I can propose some concrete tests cases."
            )

        return (
            "I’m a QA assistant prototype. You can ask things like:\n"
            "- \"What failed tests do we have?\"\n"
            "- \"Suggest regression tests for login changes\"\n"
            "- \"Generate tests cases for user registration\"\n"
            "- \"Show tests case TC-001\"\n"
        )

    # --- Helpers -------------------------------------------------------------

    def _format_test_case(self, tc: TestCase) -> str:
        lines = [
            f"**{tc.id} – {tc.title}**",
            f"- Tags: {', '.join(tc.tags) or '-'}",
            "- Steps:",
        ]
        for i, step in enumerate(tc.steps, start=1):
            lines.append(f"  {i}. {step}")
        lines.append(f"- Expected: {tc.expected}")
        return "\n".join(lines)

    def _extract_requirement(self, text: str) -> str:
        """
        Try to pull out the part after phrases like 'for', 'about', etc.
        Example: 'generate tests cases for user registration with email verification'
        """
        m = re.search(r"for (.+)", text, re.I)
        if m:
            return m.group(1)
        return text

    def _add_to_history(self, role: str, content: str) -> None:
        self.history.append({"role": role, "content": content})
        # Keep history small
        if len(self.history) > 50:
            self.history = self.history[-50:]


def main() -> None:
    print("=" * 60)
    print(" QA Automation Chat Assistant (Prototype)")
    print("=" * 60)
    print("Type your question, or 'quit' to exit.")
    print(
        textwrap.dedent(
            """
        Example prompts:
          • what failed tests do we have?
          • generate tests cases for login with email + password
          • suggest regression tests for the login module
          • show tests case TC-001
        """
        )
    )

    assistant = QAAssistant()
    while True:
        try:
            user_input = input("\nYou: ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nExiting.")
            break

        if user_input.lower() in {"quit", "exit", "q"}:
            print("Bye!")
            break

        response = assistant.handle_message(user_input)
        print("\nAssistant:")
        print(response)


if __name__ == "__main__":
    main()
