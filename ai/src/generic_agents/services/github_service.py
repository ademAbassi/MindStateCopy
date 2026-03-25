# ai/src/generic_agents/services/github_service.py
"""
GitHub API service.
Handles repository analysis and Pull Request creation.
"""
import os
import json
import re
import requests
from typing import Optional, Tuple
from dotenv import load_dotenv

from ..utils.logger import log

load_dotenv()

GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

def parse_github_repo(repo_input: str) -> Tuple[Optional[str], Optional[str]]:
    """
    Extract owner and repo name from various formats:
    - https://github.com/owner/repo
    - owner/repo
    """
    clean_input = repo_input.strip().rstrip("/")
    
    # Try owner/repo format first
    if re.match(r"^[\w.-]+/[\w.-]+$", clean_input):
        parts = clean_input.split("/")
        return parts[0], parts[1]
    
    # Try full URL
    pattern = r"github\.com/([\w.-]+)/([\w.-]+)"
    match = re.search(pattern, clean_input)
    if match:
        return match.group(1), match.group(2)
        
    return None, None

def create_pull_request(
    repo: str,
    title: str,
    head: str,
    base: str = "main",
    body: str = "",
) -> dict:
    """
    Create a Pull Request on GitHub.
    
    Args:
        repo: Repository identifier (owner/repo or full URL).
        title: PR title.
        head: The name of the branch where your changes are implemented.
        base: The name of the branch you want the changes pulled into.
        body: The contents of the pull request.
        
    Returns:
        dict with status and details.
    """
    owner, repo_name = parse_github_repo(repo)
    if not owner or not repo_name:
        return {"status": "error", "message": f"Invalid repository format: {repo}. Expected 'owner/repo' or GitHub URL."}

    log.info(f"[GITHUB] Creating PR for {owner}/{repo_name}: {head} -> {base}")

    if not GITHUB_TOKEN:
        error_msg = "GITHUB_TOKEN is not set in environment variables."
        log.info(f"[GITHUB] {error_msg}")
        return {"status": "error", "message": error_msg}

    url = f"https://api.github.com/repos/{owner}/{repo_name}/pulls"
    
    payload = {
        "title": title,
        "head": head,
        "base": base,
        "body": body,
    }
    
    headers = {
        "Authorization": f"token {GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            url,
            headers=headers,
            json=payload,
            timeout=30
        )
    except Exception as e:
        error_msg = f"Request to GitHub failed: {str(e)}"
        log.info(f"[GITHUB] {error_msg}")
        return {"status": "error", "message": error_msg}

    if response.status_code in [201, 200]:
        data = response.json()
        pr_url = data.get("html_url")
        log.info(f"[GITHUB] PR created successfully: {pr_url}")
        return {
            "status": "success",
            "url": pr_url,
            "number": data.get("number"),
            "note": f"Pull Request #{data.get('number')} created successfully: {pr_url}"
        }
    else:
        try:
            error_data = response.json()
            github_msg = error_data.get("message", "Unknown GitHub error")
            if "errors" in error_data:
                details = "; ".join([e.get("message", "") for e in error_data["errors"]])
                github_msg = f"{github_msg}: {details}"
        except:
            github_msg = response.text
            
        error_msg = f"GitHub API error ({response.status_code}): {github_msg}"
        log.info(f"[GITHUB] {error_msg}")
        return {"status": "error", "message": error_msg}

def get_repository_info(repo: str) -> dict:
    """
    Fetch metadata and the root file structure of a GitHub repository.
    """
    owner, repo_name = parse_github_repo(repo)
    if not owner or not repo_name:
        return {"status": "error", "message": f"Invalid repository: {repo}"}

    log.info(f"[GITHUB] Fetching info for {owner}/{repo_name}")

    if not GITHUB_TOKEN:
        # Fallback to public API if token missing, but rate limits are low
        headers = {"Accept": "application/vnd.github.v3+json"}
    else:
        headers = {
            "Authorization": f"token {GITHUB_TOKEN}",
            "Accept": "application/vnd.github.v3+json",
        }

    try:
        # 1. Get Repo Metadata
        repo_url = f"https://api.github.com/repos/{owner}/{repo_name}"
        repo_res = requests.get(repo_url, headers=headers, timeout=20)
        if repo_res.status_code != 200:
            return {"status": "error", "message": f"Repo not found or inaccessible ({repo_res.status_code})"}
        
        meta = repo_res.json()
        
        # 2. Get Root Contents
        contents_url = f"https://api.github.com/repos/{owner}/{repo_name}/contents/"
        cont_res = requests.get(contents_url, headers=headers, timeout=20)
        
        structure = []
        if cont_res.status_code == 200:
            for item in cont_res.json():
                item_type = item.get("type", "file")
                structure.append(f"{'📁' if item_type == 'dir' else '📄'} {item.get('name')}")

        return {
            "status": "success",
            "full_name": meta.get("full_name"),
            "description": meta.get("description"),
            "language": meta.get("language"),
            "stars": meta.get("stargazers_count"),
            "files_root": structure[:30], # Limit to first 30 items
            "note": f"Successfully retrieved info for {meta.get('full_name')}."
        }

    except Exception as e:
        return {"status": "error", "message": str(e)}
