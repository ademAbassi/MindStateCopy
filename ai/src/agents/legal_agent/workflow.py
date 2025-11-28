# ai/src/agents/legal_agent/workflow.py
from enum import Enum
from typing import Optional
from dataclasses import dataclass


class WorkflowStage(str, Enum):
    """Enum for workflow stages - provides type safety and prevents typos"""
    COLLECT_DETAILS = "collect_details"
    SEARCH = "search"
    DRAFT = "draft"
    AWAIT_APPROVAL = "await_approval"
    SAVE = "save"
    FINISHED = "finished"


class WorkflowMarker(str, Enum):
    """Centralized workflow transition markers"""
    READY_FOR_WEBSEARCH = "READY_FOR_WEBSEARCH"
    READY_TO_DRAFT = "READY_TO_DRAFT"
    DRAFT_READY = "DRAFT_READY"
    APPROVED = "APPROVED"


@dataclass
class WorkflowTransition:
    """Represents a workflow state transition"""
    from_stage: WorkflowStage
    to_stage: WorkflowStage
    marker: WorkflowMarker
    auto_execute: bool = True  # Whether to automatically trigger next stage


class WorkflowManager:
    """Manages workflow state transitions and auto-execution logic"""
    
    # Define valid transitions
    TRANSITIONS = {
        WorkflowMarker.READY_FOR_WEBSEARCH: WorkflowTransition(
            from_stage=WorkflowStage.COLLECT_DETAILS,
            to_stage=WorkflowStage.SEARCH,
            marker=WorkflowMarker.READY_FOR_WEBSEARCH,
            auto_execute=True
        ),
        WorkflowMarker.READY_TO_DRAFT: WorkflowTransition(
            from_stage=WorkflowStage.SEARCH,
            to_stage=WorkflowStage.DRAFT,
            marker=WorkflowMarker.READY_TO_DRAFT,
            auto_execute=True
        ),
        WorkflowMarker.DRAFT_READY: WorkflowTransition(
            from_stage=WorkflowStage.DRAFT,
            to_stage=WorkflowStage.AWAIT_APPROVAL,
            marker=WorkflowMarker.DRAFT_READY,
            auto_execute=False
        ),
        WorkflowMarker.APPROVED: WorkflowTransition(
            from_stage=WorkflowStage.AWAIT_APPROVAL,
            to_stage=WorkflowStage.SAVE,
            marker=WorkflowMarker.APPROVED,
            auto_execute=True
        ),
    }
    
    @classmethod
    def detect_marker(cls, output: str) -> Optional[WorkflowMarker]:
        """Detect if output contains a workflow transition marker"""
        for marker in WorkflowMarker:
            if marker.value in output:
                return marker
        return None
    
    @classmethod
    def get_transition(cls, marker: WorkflowMarker) -> Optional[WorkflowTransition]:
        """Get the transition definition for a marker"""
        return cls.TRANSITIONS.get(marker)
    
    @classmethod
    def should_auto_execute(cls, marker: WorkflowMarker) -> bool:
        """Check if a transition should auto-execute"""
        transition = cls.get_transition(marker)
        return transition.auto_execute if transition else False
