import React from "react";
import { BreadcrumbIcon, AddAgentIcon, AddDocumentIcon, ThreeDotsIcon } from "./WorkspaceDetail";
import { Workspace } from "../../types";

interface WorkspaceHeaderProps {
    workspace: Workspace | null;
    loadingWs: boolean;
    onNavigate: (path: string) => void;
    onTitleClick?: () => void;
    onAddAgent: () => void;
    onAddDocument: () => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    uploading: boolean;
    fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export default function WorkspaceHeader({
    workspace,
    loadingWs,
    onNavigate,
    onTitleClick,
    onAddAgent,
    onAddDocument,
    onFileChange,
    uploading,
    fileInputRef
}: WorkspaceHeaderProps) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", alignSelf: "stretch", padding: 24, border: "0.5px solid #D9D9D9", background: "#FFF", borderRadius: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ color: "#A3A3A3", fontSize: 16, fontWeight: 500, cursor: "pointer" }} onClick={() => onNavigate("/workspaces")}>
                    Espaces de travail
                </div>
                <BreadcrumbIcon />
                <div
                    style={{ color: "#262626", fontSize: 16, fontWeight: 500, cursor: onTitleClick ? "pointer" : "default" }}
                    onClick={onTitleClick}
                >
                    {loadingWs ? "Chargement..." : workspace?.name || "Projet"}
                </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <button
                    onClick={onAddAgent}
                    style={{
                        display: "flex",
                        padding: "12px 20px",
                        justifyContent: "center",
                        alignItems: "center",
                        gap: 8,
                        borderRadius: 32,
                        background: "#7C3AED",
                        border: "none",
                        color: "#FFF",
                        fontSize: 16,
                        fontWeight: 600,
                        cursor: "pointer",
                    }}
                    className="hover:bg-purple-800 transition-colors"
                >
                    <AddAgentIcon />
                    Ajouter un agent
                </button>
                <button
                    onClick={onAddDocument}
                    disabled={uploading}
                    style={{
                        display: "flex",
                        padding: "12px 20px",
                        justifyContent: "center",
                        alignItems: "center",
                        gap: 8,
                        borderRadius: 32,
                        background: "#FAFAFA",
                        border: "1px solid #D9D9D9",
                        color: "#454545",
                        fontSize: 16,
                        fontWeight: 600,
                        cursor: "pointer",
                        opacity: uploading ? 0.6 : 1,
                    }}
                    className="hover:bg-neutral-100 transition-colors"
                >
                    <AddDocumentIcon />
                    {uploading ? "Téléversement..." : "Ajouter un document"}
                </button>
                <input
                    type="file"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={onFileChange}
                    key="file-input-main"
                />
                <ThreeDotsIcon />

            </div>
        </div>
    );
}
