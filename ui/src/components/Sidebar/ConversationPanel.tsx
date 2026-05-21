import React from "react";
import { ChevronDown, ChevronRight, MessageSquareText, Plus, Search } from "lucide-react";
import { useConversationSidebar, Conversation } from "../../contexts/ConversationSidebarContext";
import DeleteConversationModal from "../Conversation/DeleteConversationModal";

/* ── ConversationItem ── */
const formatConversationTime = (conv: Conversation) => {
    const rawDate = conv.updated_at || conv.created_at;
    if (!rawDate) return "";

    const date = new Date(rawDate);
    if (Number.isNaN(date.getTime())) return "";

    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "short",
    }).format(date);
};

const ConversationItem: React.FC<{
    conv: Conversation;
    isActive: boolean;
    onSelect: () => void;
    onDelete: () => void;
    untitledLabel: string;
}> = ({ conv, isActive, onSelect, onDelete, untitledLabel }) => (
    <div
        className={`conversation-history__item ${isActive ? "active" : ""}`}
        onClick={onSelect}
    >
        <div className="conversation-history__item-content">
            <div className="conversation-history__item-leading">
                <MessageSquareText size={15} strokeWidth={2} />
            </div>
            <div className="conversation-history__item-copy">
                <div className="conversation-history__item-title">{conv.title || untitledLabel}</div>
                <div className="conversation-history__item-meta">
                    {conv.last_message && <span>{conv.last_message}</span>}
                    <span>{formatConversationTime(conv)}</span>
                </div>
            </div>
        </div>
        <button
            type="button"
            className="conversation-history__item-menu-btn"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
        >
            <div className="conversation-history__item-menu-dot" />
            <div className="conversation-history__item-menu-dot" />
            <div className="conversation-history__item-menu-dot" />
        </button>
    </div>
);

/* ── ConversationPanel ── */
const ConversationPanel: React.FC<{
    onSelectConversation?: () => void;
}> = ({ onSelectConversation }) => {
    const {
        searchQuery, setSearchQuery,
        handleNewConversation,
        loadingWorkspace, workspaceError,
        defaultWorkspace,
        loadingConversations, conversationError,
        filteredConversations, groupedConversations,
        selectedConversationId, setSelectedConversationId,
        setSelectedAgentId, setChatKey,
        expandedGroups, toggleGroup,
        openDeleteModal,
        showDeleteModal, setShowDeleteModal, confirmDelete,
        t,
    } = useConversationSidebar();
    const visibleCount = filteredConversations.length;
    const totalCount = groupedConversations.reduce((total, [, groupConvs]) => total + (groupConvs as Conversation[]).length, 0);

    return (
        <div className="conversation-panel">
            <div className="conversation-panel__header">
                <div>
                    <h2 className="conversation-panel__title">{t.historyTitle}</h2>
                </div>
                <span className="conversation-panel__count">
                    {searchQuery ? visibleCount : totalCount}
                </span>
            </div>

            {/* Search */}
            <div className="conversation-panel__search">
                <Search size={16} color="currentColor" className="conversation-panel__search-icon" />
                <input
                    type="text"
                    placeholder={t.searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="conversation-panel__search-input"
                />
            </div>

            {/* New Conversation */}
            <button
                type="button"
                className="conversation-panel__new-btn"
                onClick={handleNewConversation}
            >
                <Plus size={18} strokeWidth={2.5} />
                <span>{t.newConversation}</span>
            </button>

            {/* Status */}
            {loadingWorkspace && <p className="conversation-panel__status">{t.loading}</p>}
            {workspaceError && <p className="conversation-panel__error">{workspaceError}</p>}

            {/* Conversations List */}
            {defaultWorkspace && (
                <div className="conversation-panel__list">
                    {loadingConversations && <p className="conversation-panel__status">{t.loadingConversations}</p>}
                    {conversationError && <p className="conversation-panel__error">{conversationError}</p>}

                    {!loadingConversations && !conversationError && filteredConversations.length === 0 && (
                        <p className="conversation-panel__empty">
                            {searchQuery ? t.noConversationsSearch : t.noConversationsWorkspace}
                        </p>
                    )}

                    <div className="conversation-panel__groups">
                        {groupedConversations.map(([groupName, groupConvs]) => {
                            const groupTitle = t.groups[groupName as keyof typeof t.groups];
                            const isExpanded = expandedGroups.has(groupName);

                            return (
                                <div key={groupName} className="conversation-panel__group">
                                    <div
                                        className="conversation-panel__group-header"
                                        onClick={() => toggleGroup(groupName)}
                                    >
                                        <span className="conversation-panel__group-title">{groupTitle}</span>
                                        <button type="button" className="conversation-panel__group-toggle">
                                            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                        </button>
                                    </div>
                                    {isExpanded && (
                                        <div className="conversation-panel__group-items">
                                            {(groupConvs as Conversation[]).map(conv => (
                                                <ConversationItem
                                                    key={conv.id}
                                                    conv={conv}
                                                    isActive={selectedConversationId === conv.id}
                                                    untitledLabel={t.untitledConversation}
                                                    onSelect={() => {
                                                        setSelectedConversationId(conv.id);
                                                        setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
                                                        setChatKey(prev => prev + 1);
                                                        onSelectConversation?.();
                                                    }}
                                                    onDelete={() => openDeleteModal(conv.id)}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Delete Modal */}
            <DeleteConversationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
            />
        </div>
    );
};

export default ConversationPanel;
