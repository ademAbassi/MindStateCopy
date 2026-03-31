import React, {useEffect, useMemo, useRef, useState} from "react";
import WorkspaceDetail, {WorkspaceDetailHandle} from "./WorkspaceDetail";
import ChatInterface from "../Conversation/ChatInterface";
import WorkspaceHeader from "./WorkspaceHeader";
import {useNavigate, useParams} from "react-router-dom";
import {getWorkspace} from "../../api/workspaces";
import {toast} from "react-hot-toast";
import {Workspace} from "../../types";

interface DashboardChatContext {
    prompt: string;
    agentId: string | null;
    modelId: string | null;
    file: File | null;
    webSearch: boolean;
    codeIntegrator: boolean;
    workspaceFiles: boolean;
    conversationId: string | null;
}

export default function WorkspaceDashboard() {
    const {workspaceId} = useParams<{ workspaceId: string }>();
    const navigate = useNavigate();

    const [view, setView] = useState<"dashboard" | "chat">("dashboard");
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [loadingWs, setLoadingWs] = useState(true);
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const translations = {
        Français: {
            loadError: "Impossible de charger l'espace de travail",
        },
        English: {
            loadError: "Unable to load the workspace",
        },
        Espagnol: {
            loadError: "No se pudo cargar el espacio de trabajo",
        },
        Deutsch: {
            loadError: "Arbeitsbereich konnte nicht geladen werden",
        },
    };

    const t = useMemo(
        () => translations[currentLanguage as keyof typeof translations] || translations.Français,
        [currentLanguage]
    );

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    // SIMPLIFIED: Only store context when explicitly starting chat
    const [chatContext, setChatContext] = useState<DashboardChatContext>({
        prompt: "",
        agentId: null,
        modelId: null,
        file: null,
        webSearch: false,
        codeIntegrator: false,
        workspaceFiles: false,
        conversationId: null
    });

    // Ref to WorkspaceDetail to call its methods
    const workspaceDetailRef = useRef<WorkspaceDetailHandle>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!workspaceId) return;
        setLoadingWs(true);
        getWorkspace(workspaceId)
            .then(setWorkspace)
            .catch((err) => {
                console.error(err);
                toast.error(t.loadError);
            })
            .finally(() => setLoadingWs(false));
    }, [workspaceId]);

    const handleStartChat = (
        prompt: string,
        agentId: string | null,
        modelId: string | null,
        file: File | null,
        webSearch: boolean,
        codeIntegrator: boolean,
        workspaceFiles: boolean,
        conversationId: string | null = null
    ) => {
        console.log("🟢 Dashboard - handleStartChat called");
        console.log("🟢 Dashboard - prompt:", prompt);

        // ONLY set context, DON'T send message
        setChatContext({
            prompt,
            agentId,
            modelId,
            file,
            webSearch,
            codeIntegrator,
            workspaceFiles,
            conversationId
        });

        // Switch view
        setView("chat");
    };

    // Handler to add an agent - calls WorkspaceDetail's method via ref
    const handleAddAgent = () => {
        if (workspaceDetailRef.current) {
            workspaceDetailRef.current.openAddAgentModal();
        }
    };

    // Handler to add a document - calls WorkspaceDetail's method via ref
    const handleAddDocument = () => {
        if (workspaceDetailRef.current) {
            workspaceDetailRef.current.triggerFileUpload();
        }
    };

    return (
        <div style={{width: "100%", minHeight: "100dvh"}}>
            {view === "dashboard" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <WorkspaceHeader
                        workspace={workspace}
                        loadingWs={loadingWs}
                        onNavigate={navigate}
                        onTitleClick={() => setView("dashboard")}
                        onAddAgent={handleAddAgent}
                        onAddDocument={handleAddDocument}
                        onFileChange={() => {
                        }}
                        uploading={false}
                        fileInputRef={fileInputRef}
                    />
                    <WorkspaceDetail ref={workspaceDetailRef} onStartChat={handleStartChat}/>
                </div>
            ) : (
                <ChatInterface
                    key={chatContext.conversationId || "new-chat"} // Added key to force remount when conversation changes
                    workspaceId={workspaceId}
                    workspaceNameFromParent={workspace?.name}
                    initialPrompt={chatContext.prompt}
                    agentId={chatContext.agentId}
                    initialModelId={chatContext.modelId || undefined}
                    initialFile={chatContext.file}
                    initialWebSearch={chatContext.webSearch}
                    initialCodeIntegrator={chatContext.codeIntegrator}
                    initialWorkspaceFiles={chatContext.workspaceFiles}
                    conversationId={chatContext.conversationId}
                    onPromptHandled={() => {
                        console.log("✅ onPromptHandled called");
                        setChatContext(prev => ({...prev, prompt: ""}));
                    }}
                    headerSlot={
                        <WorkspaceHeader
                            workspace={workspace}
                            loadingWs={loadingWs}
                            onNavigate={navigate}
                            onTitleClick={() => setView("dashboard")}
                            onAddAgent={() => {
                                // In chat view, switch back to dashboard and open modal
                                setView("dashboard");
                                // Use setTimeout to ensure the dashboard is rendered before calling the method
                                setTimeout(() => {
                                    workspaceDetailRef.current?.openAddAgentModal();
                                }, 100);
                            }}
                            onAddDocument={() => {
                                // In chat view, switch back to dashboard and trigger upload
                                setView("dashboard");
                                setTimeout(() => {
                                    workspaceDetailRef.current?.triggerFileUpload();
                                }, 100);
                            }}
                            onFileChange={() => {
                            }}
                            uploading={false}
                            fileInputRef={fileInputRef}
                        />
                    }
                />
            )}
        </div>
    );
}
