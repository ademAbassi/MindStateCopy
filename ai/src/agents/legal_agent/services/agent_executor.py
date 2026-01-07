# ai/src/agents/legal_agent/services/agent_executor.py
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
import re
from sqlalchemy.orm import Session
from typing import List, Optional

from .state_store import ConversationState, update_state
from ..utils.logger import log
from ..workflow import WorkflowManager, WorkflowMarker, WorkflowStage


def extract_document_type(output: str) -> Optional[str]:
    """Extract DOCUMENT_TYPE from structured output."""
    match = re.search(r'DOCUMENT_TYPE:\s*(.+?)(?:\n|DOCUMENT_DETAILS)', output, re.IGNORECASE | re.DOTALL)
    if match:
        return match.group(1).strip()
    return None


def extract_document_details(output: str) -> Optional[str]:
    """Extract DOCUMENT_DETAILS from structured output."""
    match = re.search(r'DOCUMENT_DETAILS:\s*(.+?)(?:\nREADY_FOR_WEBSEARCH|READY_FOR_WEBSEARCH)', output, re.IGNORECASE | re.DOTALL)
    if match:
        return match.group(1).strip()
    return None


def extract_legal_context(output: str) -> Optional[str]:
    """Extract LEGAL_CONTEXT from structured output."""
    # Try structured format first
    match = re.search(r'LEGAL_CONTEXT:\s*(.+?)(?=\nREADY_TO_DRAFT|\bREADY_TO_DRAFT\b)', output, re.IGNORECASE | re.DOTALL)
    if match:
        return match.group(1).strip()
    return None


def extract_draft_content(output: str) -> Optional[str]:
    """Extract DRAFT_CONTENT from structured output."""
    # Try structured format first
    match = re.search(r'DRAFT_CONTENT:\s*(.+?)(?=\nDRAFT_READY|\bDRAFT_READY\b)', output, re.IGNORECASE | re.DOTALL)
    if match:
        return match.group(1).strip()
    
    # Fallback: if no DRAFT_CONTENT label, extract everything before DRAFT_READY
    match = re.search(r'^(.+?)(?=\nDRAFT_READY|\bDRAFT_READY\b)', output, re.IGNORECASE | re.DOTALL)
    if match:
        return match.group(1).strip()
    
    return None


class AgentExecutor:
    """Handles agent execution and workflow orchestration"""
    
    def __init__(self, agent, conversation_id: str, db: Session):
        self.agent = agent
        self.conversation_id = conversation_id
        self.db = db
    
    async def execute_with_messages(self, messages: List[BaseMessage]) -> tuple[str, Optional[WorkflowMarker]]:
        """
        Execute agent with given messages.
        Returns: (output, detected_marker)
        """
        result = await self.agent.ainvoke({"messages": messages})
        final_message = result["messages"][-1]
        output = final_message.content
        
        # Detect workflow marker in output
        detected_marker = WorkflowManager.detect_marker(output)
        
        return output, detected_marker

    @staticmethod
    def build_messages(
        base_messages: List[BaseMessage],
        stage_prompt: str,
        user_input: str = None
    ) -> List[BaseMessage]:
        """Build message list for agent invocation"""
        messages = base_messages.copy()
        messages.append(SystemMessage(content=stage_prompt))
        
        if user_input:
            messages.append(HumanMessage(content=user_input))
        
        return messages
    
    async def handle_transition(
        self,
        marker: WorkflowMarker,
        output: str,
        state: ConversationState,
        base_messages: List[BaseMessage],
        stage_prompt_builder
    ) -> str:
        """
        Handle workflow transition based on detected marker.
        Returns final output after all auto-transitions.
        """
        transition = WorkflowManager.get_transition(marker)
        if not transition:
            return output
        
        log.info(f"[EXECUTOR] Detected marker: {marker.value} - Transitioning from {transition.from_stage.value} to {transition.to_stage.value}")
        
        # Update state based on marker (uses db)
        self._update_state_for_marker(marker, output, state)
        
        # If auto-execute, trigger next stage
        if transition.auto_execute:
            log.info(f"[EXECUTOR] Auto-executing stage: {transition.to_stage.value}")
            
            new_stage_prompt = stage_prompt_builder(state)
            messages = self.build_messages(
                base_messages,
                new_stage_prompt,
                self._get_auto_trigger_message(transition.to_stage)
            )
            
            new_output, new_marker = await self.execute_with_messages(messages)
            
            # Recursively handle any new transitions
            if new_marker:
                return await self.handle_transition(
                    new_marker,
                    new_output,
                    state,
                    base_messages,
                    stage_prompt_builder
                )
            
            return new_output
        
        return output
    
    def _update_state_for_marker(
        self,
        marker: WorkflowMarker,
        output: str,
        state: ConversationState
    ):
        """Update state based on detected workflow marker (writes to database)."""
        
        if marker == WorkflowMarker.READY_FOR_WEBSEARCH:
            # Extract document type and details from structured output
            document_type = extract_document_type(output)
            document_details = extract_document_details(output)
            
            log.info(f"[EXECUTOR] Extracted - Type: {document_type}, Details length: {len(document_details) if document_details else 0}")
            
            update_state(
                self.conversation_id,
                self.db,
                stage=WorkflowStage.SEARCH,
                document_type=document_type or state.document_type or "legal document",
                document_details=document_details or state.document_details or ""
            )
        
        elif marker == WorkflowMarker.READY_TO_DRAFT:
            # Extract legal context from structured output
            legal_context = extract_legal_context(output)
            
            log.info(f"[EXECUTOR] Extracted legal_context length: {len(legal_context) if legal_context else 0}")
            
            update_state(
                self.conversation_id,
                self.db,
                stage=WorkflowStage.DRAFT,
                legal_context=legal_context or state.legal_context or ""
            )
        
        elif marker == WorkflowMarker.DRAFT_READY:
            # Extract draft from structured output
            draft = extract_draft_content(output)
            
            log.info(f"[EXECUTOR] Extracted draft length: {len(draft) if draft else 0}")
            
            update_state(
                self.conversation_id,
                self.db,
                stage=WorkflowStage.AWAIT_APPROVAL,
                draft=draft or state.draft or ""
            )
        
        elif marker == WorkflowMarker.APPROVED:
            update_state(self.conversation_id, self.db, stage=WorkflowStage.SAVE)


    @staticmethod
    def _get_auto_trigger_message(stage: WorkflowStage) -> str:
        """Get the automatic trigger message for a stage"""
        messages = {
            WorkflowStage.SEARCH: "Perform the web search now",
            WorkflowStage.DRAFT: "Generate the document draft now",
            WorkflowStage.SAVE: "Save the document now"
        }
        return messages.get(stage, "Continue")

    @staticmethod
    def format_final_output(output: str, state: ConversationState) -> str:
        """Format the final output for user display"""
        
        # Special formatting for draft ready stage
        if WorkflowMarker.DRAFT_READY.value in output:
            draft = output.replace(WorkflowMarker.DRAFT_READY.value, "").strip()
            return f"Voici le brouillon du document:\n\n{draft}\n\nSouhaitez-vous l'approuver ou faire des modifications?"
        
        return output
