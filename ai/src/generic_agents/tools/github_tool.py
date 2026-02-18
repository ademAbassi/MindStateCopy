# ai/src/generic_agents/tools/github_tool.py
"""
GitHub tool for the generic agent.
Allows creating Pull Requests.
"""
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..services.github_service import create_pull_request, get_repository_info
from ..utils.logger import log

class GitHubAnalyzeInput(BaseModel):
    repository: str = Field(
        ...,
        description="The GitHub repository URL or 'owner/repo' string to analyze."
    )

class GitHubPRInput(BaseModel):
    repository: str = Field(
        ...,
        description="The GitHub repository (e.g. 'owner/repo' or full URL)."
    )
    title: str = Field(
        ...,
        description="The title of the Pull Request."
    )
    head: str = Field(
        ..., 
        description="The name of the branch where changes are implemented (the source branch)."
    )
    base: str = Field(
        default="main",
        description="The name of the branch you want the changes pulled into (the target branch). Defaults to 'main'."
    )
    body: Optional[str] = Field(
        default="",
        description="The description of the Pull Request."
    )

def github_pr_creator(
    repository: str,
    title: str,
    head: str,
    base: str = "main",
    body: str = "",
) -> dict:
    log.info(f"[GITHUB_TOOL] Creating PR for repo={repository}, head={head}")
    result = create_pull_request(
        repo=repository,
        title=title,
        head=head,
        base=base,
        body=body
    )
    return result

def github_repo_analyzer(
    repository: str,
) -> dict:
    log.info(f"[GITHUB_TOOL] Analyzing repo={repository}")
    result = get_repository_info(repo=repository)
    return result

create_github_pr_tool = StructuredTool(
    name="create_github_pull_request",
    description=(
        "Create a Pull Request on GitHub. "
        "Use this when the user specifically asks to create a PR. "
        "Requires repository, title, and head branch."
    ),
    func=github_pr_creator,
    args_schema=GitHubPRInput,
)

analyze_github_repo_tool = StructuredTool(
    name="analyze_github_repository",
    description=(
        "Analyze a GitHub repository to see its description, language, and root file structure. "
        "Use this when a user provides a GitHub URL and asks you to analyze, explore, or tell them about the repository."
    ),
    func=github_repo_analyzer,
    args_schema=GitHubAnalyzeInput,
)

# Export for agent
github_tools = [create_github_pr_tool, analyze_github_repo_tool]
