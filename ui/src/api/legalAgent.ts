import { apiClient } from "./client/apiClient";

// =============================================
// Environment – AUCUNE URL EN DUR
// =============================================
const AI_BASE_URL = (() => {
    const url = import.meta.env.VITE_AI_URL?.trim();

    if (!url) {
        throw new Error(
            "VITE_AI_URL est manquant dans les variables d'environnement !\n" +
            "Ajoute cette ligne dans ton fichier .env :\n" +
            "VITE_AI_URL=http://localhost:8000  (en dev)\n" +
            "ou\n" +
            "VITE_AI_URL=https://api.tondomaine.com  (en prod)"
        );
    }

    // Supprime les trailing slashes pour éviter les doubles //
    return url.replace(/\/+$/, "");
})();

const API_BASE = `${AI_BASE_URL}/api/legal-agent`;

// =============================================
// Types
// =============================================
export interface LegalAgentSession {
    session_id: string;
    user_id: string;
    message: string;
}

export interface LegalAgentMessage {
    role: "user" | "assistant";
    content: string;
    files?: { name: string; url: string }[];
    timestamp?: Date;
}

export interface LegalAgentChatRequest {
    message: string;
    file_info?: any;
}

export interface LegalAgentChatResponse {
    content: string;
    response?: string;
    files?: Array<{ name: string; url: string }>;
    error?: string;
}

export interface LegalAgentHistoryResponse {
    session_id: string;
    messages: LegalAgentMessage[];
}

export interface LegalAgentSessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

// =============================================
// Local Storage
// =============================================
const STORAGE_KEY = "legal_conversations";
const SESSIONS_KEY = "legal_sessions";

export const getStoredConversations = (): any[] => {
    if (typeof window === "undefined") return [];
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
};

export const saveConversations = (conversations: any[]): void => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {}
};

export const deleteConversation = (conversationId: string): any[] => {
    const conversations = getStoredConversations();
    const updated = conversations.filter((c) => c.id !== conversationId);
    saveConversations(updated);
    return updated;
};

export const getStoredSessions = (): LegalAgentSessionInfo[] => {
    if (typeof window === "undefined") return [];
    try {
        const stored = localStorage.getItem(SESSIONS_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
};

export const saveSession = (session: LegalAgentSessionInfo): LegalAgentSessionInfo[] => {
    if (typeof window === "undefined") return [];

    try {
        const existingSessions = getStoredSessions();
        const updatedSessions = [
            session,
            ...existingSessions.filter((s) => s.id !== session.id),
        ].slice(0, 20); // Garde les 20 dernières

        localStorage.setItem(SESSIONS_KEY, JSON.stringify(updatedSessions));
        return updatedSessions;
    } catch (error) {
        console.error("Erreur sauvegarde session :", error);
        return getStoredSessions();
    }
};

// =============================================
// Extraction & nettoyage des fichiers
// =============================================
export const extractDocxFilesFromMessage = (content: string): Array<{ name: string; url: string }> => {
    const files: Array<{ name: string; url: string }> = [];

    if (!content) return files;

    // 1. Liens Markdown [texte](url)
    const markdownRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.docx)\)/gi;
    let match;
    while ((match = markdownRegex.exec(content)) !== null) {
        files.push({ name: match[1].trim(), url: match[2].trim() });
    }

    // 2. URLs brutes .docx
    const rawUrlRegex = /(https?:\/\/[^\s]+\.docx)/gi;
    const rawMatches = content.match(rawUrlRegex) || [];
    rawMatches.forEach((url) => {
        if (!files.some((f) => f.url === url.trim())) {
            const fileName = decodeURIComponent(url.split("/").pop() || `document_${Date.now()}.docx`).replace(
                /[?#].*$/,
                ""
            );
            files.push({ name: fileName, url: url.trim() });
        }
    });

    // 3. Chemins relatifs générés par le backend (/api/legal-agent/download/...)
    const relativeRegex = /\/api\/legal-agent\/download\/([^\/\s"']+\.docx)/gi;
    const relativeMatches = content.match(relativeRegex) || [];
    relativeMatches.forEach((path) => {
        const fileName = decodeURIComponent(path.split("/").pop() || "document.docx");
        const fullUrl = `${AI_BASE_URL}${path.startsWith("/") ? "" : "/"}${path.replace(/^\/+/, "/")}`;

        if (!files.some((f) => f.url === fullUrl || f.name === fileName)) {
            files.push({ name: fileName, url: fullUrl });
        }
    });

    return files;
};

export const cleanMessageContent = (content: string): string => {
    if (!content) return "";

    let cleaned = content;

    // Supprime les URLs .docx brutes
    cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.docx/gi, "");

    // Garde le texte des liens Markdown, enlève l'URL
    cleaned = cleaned.replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\.docx\)/gi, "$1");

    // Supprime les chemins relatifs de téléchargement
    cleaned = cleaned.replace(/\/api\/legal-agent\/download\/[^\/\s"']+\.docx/gi, "");

    // Phrases courantes de téléchargement
    const phrases = [
        /Vous pouvez télécharger le document au format DOCX ici\s*:/gi,
        /Télécharger le document\s*:/gi,
        /Document disponible\s*:/gi,
        /Cliquez sur le lien pour télécharger\s*:/gi,
        /Voici votre document\s*:/gi,
        /Le document est prêt\s*:/gi,
    ];
    phrases.forEach((regex) => (cleaned = cleaned.replace(regex, "")));

    // Nettoyage final
    cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

    if (!cleaned) {
        cleaned = "Votre document a été généré avec succès. Vous pouvez le télécharger ci-dessous.";
    }

    return cleaned;
};

// =============================================
// Service
// =============================================
class LegalAgentService {
    async createSession(userId: string = "current_user"): Promise<LegalAgentSession> {
        try {
            const response = await apiClient.post(`${API_BASE}/session`, { user_id: userId });
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || "Erreur lors de la création de la session");
        }
    }

    async sendMessage(message: string, sessionId: string): Promise<LegalAgentChatResponse> {
        try {
            const response = await apiClient.post(`${API_BASE}/chat/${sessionId}`, { message });
            return this.parseAgentResponse(response.data);
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || "Erreur lors de l'envoi du message");
        }
    }

    async getHistory(sessionId: string): Promise<LegalAgentHistoryResponse> {
        try {
            const response = await apiClient.get(`${API_BASE}/history/${sessionId}`);
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || "Erreur lors de la récupération de l'historique");
        }
    }

    async downloadDocument(filename: string): Promise<Blob> {
        try {
            const response = await apiClient.get(`${API_BASE}/download/${encodeURIComponent(filename)}`, {
                responseType: "blob",
            });
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || "Erreur lors du téléchargement");
        }
    }

    async downloadDocumentByUrl(url: string, filename?: string): Promise<void> {
        try {
            let downloadUrl = url;
            const downloadFilename = filename || "document.docx";

            // Si l'URL est relative → la rendre absolue avec VITE_AI_URL
            if (url.startsWith("/") || url.startsWith("api/legal-agent")) {
                downloadUrl = `${AI_BASE_URL}${url.startsWith("/") ? "" : "/"}${url.replace(/^\/+/, "/")}`;
            }

            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = downloadFilename;
            link.target = "_blank";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (error: any) {
            console.error("Erreur téléchargement :", error);
            window.open(url, "_blank", "noopener,noreferrer");
        }
    }

    async uploadFile(file: File): Promise<any> {
        const formData = new FormData();
        formData.append("file", file);

        try {
            const response = await apiClient.post(`${API_BASE}/upload`, formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            return response.data;
        } catch (error: any) {
            console.warn("Upload endpoint non disponible (mode dev ?)", error);
            return {
                filename: file.name,
                file_url: "#",
                file_info: {
                    size: file.size,
                    type: file.type,
                    uploaded: new Date().toISOString(),
                },
            };
        }
    }

    async getSessions(): Promise<LegalAgentSessionInfo[]> {
        return getStoredSessions();
    }

    async saveSession(session: LegalAgentSessionInfo): Promise<void> {
        saveSession(session);
    }

    async checkSession(sessionId: string): Promise<boolean> {
        try {
            await this.getHistory(sessionId);
            return true;
        } catch {
            return false;
        }
    }

    private parseAgentResponse(data: any): LegalAgentChatResponse {
        const rawContent =
            data.content ||
            data.response ||
            (typeof data === "string" ? data : JSON.stringify(data, null, 2));

        const extractedFiles = extractDocxFilesFromMessage(rawContent);
        const cleanContent = cleanMessageContent(rawContent);

        const allFiles = [...(data.files || []), ...extractedFiles];
        const uniqueFiles = allFiles.filter(
            (file, index, self) =>
                index === self.findIndex((f) => f.url === file.url || f.name === file.name)
        );

        return {
            content: cleanContent,
            files: uniqueFiles.length > 0 ? uniqueFiles : undefined,
        };
    }
}

export const legalAgentService = new LegalAgentService();