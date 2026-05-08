import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";
import ChatInterface from "../Conversation/ChatInterface";
import { useConversationSidebar } from "../../contexts/ConversationSidebarContext";
import AgentInlineForm from "./AgentInlineForm";

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const {
        agentId, workspaceId, prompt, modelId, webSearch,
        codeIntegrator, workspaceFiles, uploadedFile,
        enableGithubMcp, enableOutlookMcp, enableTeamsMcp,
        enableSharePointMcp, gitHubRepoUrl,
    } = (location.state as any) || {};

    const {
        selectedConversationId, setSelectedConversationId,
        selectedAgentId,
        chatKey, setChatKey,
        conversations, setConversations,
        defaultWorkspace,
        fetchConversations,
    } = useConversationSidebar();

    const [showAgentModal, setShowAgentModal] = useState(false);

    return (
        <div>
            <div className="conversation-history conversation-history--unified">
                {/* Chat Interface — full width, no internal sidebar */}
                <main className="conversation-history__chat-area conversation-history__chat-area--full">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={selectedConversationId ? "" : (prompt || "")}
                        initialModelId={modelId}
                        initialWebSearch={webSearch ?? false}
                        initialCodeIntegrator={codeIntegrator ?? false}
                        initialWorkspaceFiles={workspaceFiles ?? false}
                        initialFile={uploadedFile || null}
                        workspaceId={defaultWorkspace?.id || workspaceId}
                        onToggleSidebar={() => {}}
                        workspaceNameFromParent={defaultWorkspace?.name}
                        initialGithubMcp={enableGithubMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_github_mcp ?? false}
                        initialOutlookMcp={enableOutlookMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_outlook_mcp ?? false}
                        initialTeamsMcp={enableTeamsMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_teams_mcp ?? false}
                        initialSharePointMcp={enableSharePointMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_sharepoint_mcp ?? false}
                        initialGithubRepoUrl={gitHubRepoUrl ?? conversations.find(c => c.id === selectedConversationId)?.github_repo_url}
                        onConversationCreated={(newId, title) => {
                            setSelectedConversationId(newId);
                            setConversations(prev => {
                                if (prev.some(c => c.id === newId)) {
                                    return prev.map(c => c.id === newId && title ? { ...c, title } : c);
                                }
                                return [{
                                    id: newId,
                                    title: title || prompt || "Nouvelle conversation",
                                    created_at: new Date().toISOString(),
                                    updated_at: new Date().toISOString(),
                                } as any, ...prev];
                            });
                            fetchConversations();
                        }}
                        onConversationDeleted={() => {
                            fetchConversations();
                        }}
                    />
                </main>
            </div>

            {showAgentModal && (
                <div className="agent-modal-overlay">
                    <div className="agent-modal-box">
                        <button className="close-btn" onClick={() => setShowAgentModal(false)}>
                            ×
                        </button>
                        <AgentInlineForm
                            onCreated={id => {
                                setShowAgentModal(false);
                                setChatKey(Date.now());
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default ConversationsInterface;
