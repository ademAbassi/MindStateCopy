import { apiClient } from "../client/apiClient";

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

const API_BASE = "/api/legal-agent";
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
        ].slice(0, 20);

        localStorage.setItem(SESSIONS_KEY, JSON.stringify(updatedSessions));
        return updatedSessions;
    } catch (error) {
        console.error("Erreur sauvegarde session :", error);
        return getStoredSessions();
    }
};

export const extractDocxFilesFromMessage = (content: string): Array<{ name: string; url: string }> => {
    const files: Array<{ name: string; url: string }> = [];

    if (!content) return files;

    // Chercher les patterns markdown [fichier](url)
    const markdownRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\)/gi;
    let match;
    while ((match = markdownRegex.exec(content)) !== null) {
        files.push({ 
            name: match[1].trim(), 
            url: match[2].trim() 
        });
    }

    // Chercher les URLs directes
    const rawUrlRegex = /(https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))/gi;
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

    return files;
};

export const cleanMessageContent = (content: string): string => {
    if (!content) return "";

    let cleaned = content;

    // Supprimer les URLs de fichiers
    cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.(docx|pdf|txt|rtf|xlsx|xls|csv)/gi, "");
    cleaned = cleaned.replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\.(docx|pdf|txt|rtf|xlsx|xls|csv)\)/gi, "$1");

    const phrases = [
        /Souhaitez-vous que je vous fournisse un lien de téléchargement ou préférez-vous un autre type de document\s*\?/gi,
        /N’hésitez pas à me dire si vous souhaitez apporter des modifications au contenu\./gi,
        /Vous pouvez télécharger le document au format DOCX ici\s*:/gi,
        /Télécharger le document\s*:/gi,
        /Document disponible\s*:/gi,
        /Cliquez sur le lien pour télécharger\s*:/gi,
        /Voici votre document\s*:/gi,
        /Le document est prêt\s*:/gi,
        /Génération de document\s*:/gi,
        /Document généré\s*:/gi,
        /Fichier généré\s*:/gi,
        /Voici le document généré\s*:/gi,
        /Le document a été généré\s*:/gi,
        /Vous pouvez maintenant télécharger\s*:/gi,
    ];
    phrases.forEach((regex) => (cleaned = cleaned.replace(regex, "")));

    cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

    if (!cleaned) {
        cleaned = "Votre document juridique a été généré avec succès.";
    }

    return cleaned;
};

class LegalAgentService {
    async createSession(userId: string = "current_user"): Promise<LegalAgentSession> {
        try {
            const response = await apiClient.post(`${API_BASE}/session`, { user_id: userId });
            return response.data;
        } catch (error: any) {
            console.warn("Création de session échouée, utilisation de session locale:", error);
            // Créer une session locale en cas d'échec
            const localSessionId = `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            return {
                session_id: localSessionId,
                user_id: userId,
                message: "Session locale créée"
            };
        }
    }

    async sendMessage(message: string, sessionId: string): Promise<LegalAgentChatResponse> {
        try {
            const response = await apiClient.post(`${API_BASE}/chat/${sessionId}`, { message });
            return this.parseAgentResponse(response.data);
        } catch (error: any) {
            console.error("Erreur envoi message:", error);
            
            // Réponse de secours pour le développement
            const mockResponse = this.generateMockResponse(message, sessionId);
            return mockResponse;
        }
    }

    async getHistory(sessionId: string): Promise<LegalAgentHistoryResponse> {
        try {
            const response = await apiClient.get(`${API_BASE}/history/${sessionId}`);
            return response.data;
        } catch (error: any) {
            console.warn("Historique non disponible, retour mock:", error);
            
            // Retourner un historique vide pour les nouvelles sessions
            return {
                session_id: sessionId,
                messages: sessionId.includes('local') ? [] : [
                    {
                        role: "assistant" as const,
                        content: "Session précédente chargée. Que souhaitez-vous faire ?",
                        timestamp: new Date()
                    }
                ]
            };
        }
    }

    async downloadDocument(filename: string): Promise<Blob> {
        try {
            // D'abord essayer la route API
            const response = await apiClient.get(`${API_BASE}/download/${encodeURIComponent(filename)}`, {
                responseType: "blob",
            });
            return response.data;
        } catch (error: any) {
            console.warn("Route API non disponible, création de document mock:", error);
            
            // Créer un document de test pour le développement
            return this.createMockDocument(filename);
        }
    }

    async downloadDocumentByUrl(url: string, filename?: string): Promise<void> {
        try {
            const downloadFilename = filename || url.split('/').pop() || "document.docx";
            
            // Si c'est une URL HTTP, ouvrir dans un nouvel onglet
            if (url.startsWith('http')) {
                window.open(url, '_blank', 'noopener,noreferrer');
                return;
            }
            
            // Sinon, créer un lien de téléchargement
            const link = document.createElement("a");
            link.href = url;
            link.download = downloadFilename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (error: any) {
            console.error("Erreur téléchargement direct:", error);
            // Fallback: ouvrir l'URL dans un nouvel onglet
            window.open(url, "_blank", "noopener,noreferrer");
        }
    }

    async uploadFile(file: File): Promise<any> {
        try {
            const formData = new FormData();
            formData.append("file", file);

            const response = await apiClient.post(`${API_BASE}/upload`, formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            return response.data;
        } catch (error: any) {
            console.warn("Upload non disponible, retour mock:", error);
            // Retourner des données mock pour le développement
            return {
                filename: file.name,
                file_url: "#",
                file_info: {
                    size: file.size,
                    type: file.type,
                    uploaded: new Date().toISOString(),
                },
                message: "Fichier traité en mode développement"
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

    private generateMockResponse(message: string, sessionId: string): LegalAgentChatResponse {
        const responses = [
            `J'ai généré un document juridique basé sur votre demande : "${message.substring(0, 50)}...". Le document est prêt à être téléchargé.`,
            `Votre document a été préparé avec succès. Il contient toutes les clauses juridiques nécessaires.`,
            `Document juridique généré. N'hésitez pas à me demander des modifications si nécessaire.`,
            `Voici le document demandé. J'ai inclus les éléments juridiques standard et personnalisé le contenu selon vos besoins.`
        ];

        const files = [
            {
                name: `Document_Juridique_${Date.now()}.docx`,
                url: `#mock-docx-${sessionId}`
            },
            {
                name: `Contrat_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.pdf`,
                url: `#mock-pdf-${sessionId}`
            }
        ];

        return {
            content: responses[Math.floor(Math.random() * responses.length)],
            files: Math.random() > 0.3 ? [files[0]] : files
        };
    }

    private createMockDocument(filename: string): Blob {
        const extension = filename.split('.').pop()?.toLowerCase();
        let content = '';
        let mimeType = 'application/octet-stream';

        switch (extension) {
            case 'docx':
                mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                content = `Document Word généré: ${filename}\n\nContenu juridique simulé.\n\nCeci est un document de test généré par l'assistant juridique.\nDate: ${new Date().toISOString()}\n\n---\nSection 1: Dispositions générales\n---\nSection 2: Obligations des parties\n---\nSection 3: Durée et résiliation\n---\nSignature:\n___________________`;
                break;
                
            case 'pdf':
                mimeType = 'application/pdf';
                content = `PDF Document: ${filename}\n\nDocument juridique généré le ${new Date().toLocaleDateString('fr-FR')}\n\nCe fichier est une simulation pour le développement.`;
                break;
                
            case 'txt':
                mimeType = 'text/plain';
                content = `Document texte: ${filename}\n\n${'-'.repeat(50)}\n\nCeci est un document juridique généré par l'assistant.\n\nDate: ${new Date().toISOString()}\n\nContenu:\n1. Préambule\n2. Définitions\n3. Portée\n4. Confidentialité\n\n${'-'.repeat(50)}`;
                break;
                
            case 'xlsx':
                mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                content = `Feuille de calcul: ${filename}\n\nTableau des clauses juridiques\n\nCette feuille contient une simulation de données pour le développement.`;
                break;
                
            default:
                content = `Document: ${filename}\n\nType: ${extension || 'inconnu'}\n\nGénéré le: ${new Date().toISOString()}\n\nMode développement - Assistant Juridique`;
        }

        return new Blob([content], { type: mimeType });
    }
}

export const legalAgentService = new LegalAgentService();