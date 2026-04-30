# ai/src/generic_agents/services/team_context.py
"""
Builds a system-prompt fragment that describes an Agent Team to the LLM
when the user tags a team in the chat composer (e.g. "@Team Marketing").

The LLM running the conversation is the team's *root* agent (first member
by execution_order). The prompt fragment lists the other members and
their roles/descriptions so the root agent can mention or delegate to
them coherently when answering.
"""
from typing import Optional, Tuple

from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import AgentTeam, AgentTeamMember
from ai.src.platform_core.db.models import Agent as AgentModel


def get_team_with_members(db: Session, team_id: int):
    """Return (team, ordered_members, ordered_agents) or (None, [], [])."""
    team = db.get(AgentTeam, team_id)
    if not team:
        return None, [], []
    members = sorted(
        team.members or [],
        key=lambda m: (m.execution_order or 0, m.id),
    )
    agents = []
    for m in members:
        a = db.get(AgentModel, m.agent_id)
        if a:
            agents.append(a)
    return team, members, agents


def resolve_team_root_agent_id(db: Session, team_id: int) -> Optional[int]:
    """Return the agent_id of the team's root member, or None if missing."""
    _, members, _ = get_team_with_members(db, team_id)
    return members[0].agent_id if members else None


def build_multi_agent_prompt(
    db: Session,
    primary_agent_id: int,
    extra_agent_ids: list[int],
) -> Optional[str]:
    """
    Build a prompt fragment describing a set of ad-hoc tagged agents.
    Used when the user mentions several @AgentName in the same chat
    composer turn — the primary agent acts as coordinator, and the
    others are listed as specialists it can delegate to mentally.
    Returns None if there's nothing to add (no extras).
    """
    extra_agent_ids = [int(i) for i in extra_agent_ids if i and int(i) != int(primary_agent_id)]
    if not extra_agent_ids:
        return None

    primary = db.get(AgentModel, int(primary_agent_id))
    extras = []
    for aid in extra_agent_ids:
        a = db.get(AgentModel, aid)
        if a:
            extras.append(a)
    if not extras:
        return None

    lines: list[str] = []
    lines.append("\n\n## Multi-Agent Context (ad-hoc)")
    lines.append(
        "The user tagged several agents in this turn. You are the primary "
        "agent and act as coordinator. The other tagged specialists are "
        "listed below — when relevant, describe their specialties to the "
        "user, delegate sub-tasks mentally, or combine their expertise to "
        "give a coherent, multi-perspective answer."
    )
    if primary:
        prim_desc = (primary.description or "").strip() or (
            (primary.base_prompt or "").strip()[:200] or "(no description)"
        )
        lines.append(f"\n**You — {primary.name}** (coordinator)\n  {prim_desc[:400]}")

    lines.append("\nOther tagged specialists:")
    for i, a in enumerate(extras, 1):
        desc = (a.description or "").strip()
        if not desc:
            desc = (a.base_prompt or "").strip()[:200] or "(no description)"
        lines.append(f"{i}. **{a.name}**\n   {desc[:400]}")

    lines.append(
        "\nWhen the user asks what you/this group can do, summarize each "
        "specialist's expertise in one sentence."
    )
    return "\n".join(lines)


def build_team_prompt(db: Session, team_id: int) -> Tuple[Optional[str], Optional[int]]:
    """
    Returns (prompt_fragment, root_agent_id).
    Caller should append `prompt_fragment` to the agent's base_prompt and
    use `root_agent_id` as the actual conversation agent.
    """
    team, members, agents = get_team_with_members(db, team_id)
    if not team or not members:
        return None, None

    root_agent_id = members[0].agent_id

    lines: list[str] = []
    lines.append(
        f"\n\n## Agent Team Context — \"{team.name}\""
    )
    if team.description:
        lines.append(f"Team mission: {team.description.strip()}")

    lines.append(
        "You are the coordinator of this team. The team has the following "
        "members. When relevant, describe their specialties to the user, "
        "delegate sub-tasks mentally, or combine their expertise to give a "
        "coherent, multi-perspective answer."
    )

    lines.append("\nTeam members:")
    for i, (m, a) in enumerate(zip(members, agents), 1):
        is_root = i == 1
        role_part = f" — role: {m.role}" if m.role else ""
        marker = " (you, the root coordinator)" if is_root else ""
        desc = (a.description or "").strip()
        if not desc:
            desc = a.base_prompt.strip()[:200] if a.base_prompt else "(no description)"
        # Keep each agent line compact — the LLM doesn't need walls of text.
        lines.append(
            f"{i}. **{a.name}**{marker}{role_part}\n"
            f"   {desc[:400]}"
        )

    lines.append(
        "\nWhen the user asks what the team can do, summarize each member's "
        "specialty in one sentence, then offer to route the next question to "
        "the right specialist."
    )

    return "\n".join(lines), root_agent_id
