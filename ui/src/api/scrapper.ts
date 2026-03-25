import { apiClient } from "./client/apiClient";
import keycloak from "./../auth/keycloak";

export interface Conversation {
    id: string;
    user_id: string;
    title: string;
    created_at: string;
    updated_at: string;
}

export interface ChatResponse {
    conversation_id: string;
    response: string;
}

export interface ConversationListResponse {
    conversations: Conversation[];
    total: number;
    limit: number;
    offset: number;
}

export interface ChatRequest {
    user_id: string;
    message: string;
    streaming?: boolean;
}

export interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
}

export interface HistoryResponse {
    messages: Message[];
}

export interface Tender {
    id: number;
    title: string;
    description?: string;
    source: string;
    published_date: string;
    deadline?: string;
    category?: string;
    amount?: number;
    currency?: string;
    status: string;
    normalized_data?: any;
    created_at: string;
    updated_at: string;
}

export interface TenderStats {
    total_tenders: number;
    by_source: Record<string, number>;
    by_status: Record<string, number>;
    by_category?: Record<string, number>;
    latest_tender_date?: string;
}

export interface SchedulerStatus {
    is_running: boolean;
    last_run?: string;
    next_run?: string;
    total_runs: number;
}

export interface ScrapingResult {
    message: string;
    count?: number;
    status: string;
}

const API_BASE = "/api/scrapper";

export class ScrapperAgentService {
    private currentConversationId: string | null = null;

    // Helper pour les headers avec authentification
    private getAuthHeaders(): Record<string, string> {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json'
        };

        if (keycloak.authenticated && keycloak.token) {
            headers['Authorization'] = `Bearer ${keycloak.token}`;
        }

        return headers;
    }

    private getFormHeaders(): Record<string, string> {
        const headers: Record<string, string> = {
            'Content-Type': 'application/x-www-form-urlencoded'
        };

        if (keycloak.authenticated && keycloak.token) {
            headers['Authorization'] = `Bearer ${keycloak.token}`;
        }

        return headers;
    }

    // ==================== CHAT METHODS ====================

    /**
     * Start a new chat conversation
     */
    async startChat(
        userId: string,
        message: string,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void
    ): Promise<ChatResponse> {
        // Streaming mode with fetch
        if (streaming && onStreamChunk) {
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {
                "Content-Type": "application/x-www-form-urlencoded",
            };

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            console.log(`[SCRAPPER] POST /chat - Streaming mode: "${message.substring(0, 50)}..."`);

            const formData = new URLSearchParams();
            formData.append('user_id', userId);
            formData.append('message', message);
            formData.append('streaming', 'true');

            const response = await fetch(`${baseURL}${API_BASE}/chat`, {
                method: "POST",
                body: formData,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            // Read conversation ID from header
            const streamConversationId = response.headers.get("X-Conversation-Id") || "";
            this.currentConversationId = streamConversationId;

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

            const decoder = new TextDecoder();
            let fullResponse = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                fullResponse += text;
                onStreamChunk(text);
            }

            console.log(`[SCRAPPER] Streaming complete - ID: ${streamConversationId}`);
            return {
                conversation_id: streamConversationId,
                response: fullResponse,
            };
        }

        // Non-streaming mode with axios
        try {
            const formData = new URLSearchParams();
            formData.append('user_id', userId);
            formData.append('message', message);
            formData.append('streaming', 'false');

            console.log(`[SCRAPPER] POST /chat - New conversation: "${message.substring(0, 50)}..."`);

            const response = await apiClient.post<ChatResponse>(
                `${API_BASE}/chat`,
                formData,
                {
                    headers: this.getFormHeaders()
                }
            );

            this.currentConversationId = response.data.conversation_id;
            console.log(`[SCRAPPER] ✅ Conversation created ID: ${response.data.conversation_id}`);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error creating conversation:", {
                status: error.response?.status,
                data: error.response?.data,
                message: error.message
            });
            throw this.handleError(error, "création de conversation");
        }
    }

    /**
     * Continue an existing conversation
     */
    async continueChat(
        userId: string,
        message: string,
        conversationId: string,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void
    ): Promise<ChatResponse> {
        // Streaming mode with fetch
        if (streaming && onStreamChunk) {
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {
                "Content-Type": "application/x-www-form-urlencoded",
            };

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            console.log(`[SCRAPPER] POST /chat/${conversationId} - Streaming mode`);

            const formData = new URLSearchParams();
            formData.append('user_id', userId);
            formData.append('message', message);
            formData.append('streaming', 'true');

            const response = await fetch(`${baseURL}${API_BASE}/chat/${conversationId}`, {
                method: "POST",
                body: formData,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

            const decoder = new TextDecoder();
            let fullResponse = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                fullResponse += text;
                onStreamChunk(text);
            }

            console.log("[SCRAPPER] ✅ Streaming complete");
            return {
                conversation_id: conversationId,
                response: fullResponse,
            };
        }

        // Non-streaming mode with axios
        try {
            const formData = new URLSearchParams();
            formData.append('user_id', userId);
            formData.append('message', message);
            formData.append('streaming', 'false');

            console.log(`[SCRAPPER] POST /chat/${conversationId} - Message: "${message.substring(0, 50)}..."`);

            const response = await apiClient.post<ChatResponse>(
                `${API_BASE}/chat/${conversationId}`,
                formData,
                {
                    headers: this.getFormHeaders()
                }
            );

            console.log("[SCRAPPER] ✅ Message sent");
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error continuing conversation:", {
                status: error.response?.status,
                data: error.response?.data
            });
            throw this.handleError(error, "envoi de message");
        }
    }

    /**
     * Get all conversations for a user
     */
    async getConversations(
        userId: string,
        limit: number = 20,
        offset: number = 0
    ): Promise<Conversation[]> {
        try {
            console.log(`[SCRAPPER] GET /conversations - User: ${userId}, Limit: ${limit}`);

            const response = await apiClient.get<ConversationListResponse>(
                `${API_BASE}/conversations`,
                {
                    params: {
                        user_id: userId,
                        limit: limit,
                        offset: offset
                    },
                    headers: this.getAuthHeaders()
                }
            );

            console.log(`[SCRAPPER] ✅ ${response.data.conversations.length} conversations loaded`);
            return response.data.conversations.sort((a, b) =>
                new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
            );
        } catch (error: any) {
            console.warn("[SCRAPPER] ⚠️ Error loading conversations:", {
                status: error.response?.status,
                data: error.response?.data
            });
            return [];
        }
    }

    /**
     * Get messages from a specific conversation
     */
    async getConversationMessages(conversationId: string, userId: string): Promise<Message[]> {
        try {
            console.log(`[SCRAPPER] GET /conversations/${conversationId}/messages`);

            const response = await apiClient.get<HistoryResponse>(
                `${API_BASE}/conversations/${conversationId}/messages`,
                {
                    params: { user_id: userId },
                    headers: this.getAuthHeaders()
                }
            );

            console.log(`[SCRAPPER] ✅ ${response.data.messages.length} messages loaded`);
            return response.data.messages;
        } catch (error: any) {
            console.warn("[SCRAPPER] ⚠️ Error loading messages:", error);
            return [];
        }
    }

    /**
     * Delete a conversation
     */
    async deleteConversation(conversationId: string, userId: string): Promise<boolean> {
        try {
            console.log(`[SCRAPPER] DELETE /conversations/${conversationId}`);

            await apiClient.delete(
                `${API_BASE}/conversations/${conversationId}`,
                {
                    params: { user_id: userId },
                    headers: this.getAuthHeaders()
                }
            );

            console.log("[SCRAPPER] ✅ Conversation deleted");

            if (this.currentConversationId === conversationId) {
                this.currentConversationId = null;
            }

            return true;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error deleting conversation:", {
                status: error.response?.status,
                data: error.response?.data
            });
            return false;
        }
    }

    // ==================== SCRAPPER SPECIFIC METHODS ====================

    /**
     * Trigger a new scraping session
     */
    async triggerScraping(): Promise<ScrapingResult> {
        try {
            console.log("[SCRAPPER] POST /trigger");
            const response = await apiClient.post<ScrapingResult>(
                `${API_BASE}/trigger`,
                {},
                {
                    headers: this.getAuthHeaders()
                }
            );
            console.log("[SCRAPPER] ✅ Scraping triggered", response.data);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error triggering scraping:", error);
            throw this.handleError(error, "déclenchement du scraping");
        }
    }

    /**
     * Normalize scraped data
     */
    async normalizeData(): Promise<ScrapingResult> {
        try {
            console.log("[SCRAPPER] POST /normalize");
            const response = await apiClient.post<ScrapingResult>(
                `${API_BASE}/normalize`,
                {},
                {
                    headers: this.getAuthHeaders()
                }
            );
            console.log("[SCRAPPER] ✅ Data normalization triggered", response.data);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error normalizing data:", error);
            throw this.handleError(error, "normalisation des données");
        }
    }

    /**
     * Get all tenders with optional filters
     */
    async getTenders(params?: {
        skip?: number;
        limit?: number;
        source?: string;
        status?: string;
        search?: string;
        category?: string;
        from_date?: string;
        to_date?: string;
    }): Promise<Tender[]> {
        try {
            console.log("[SCRAPPER] GET /tenders", params);
            const response = await apiClient.get<Tender[]>(`${API_BASE}/tenders`, {
                params,
                headers: this.getAuthHeaders()
            });
            console.log(`[SCRAPPER] ✅ ${response.data.length} tenders loaded`);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error loading tenders:", error);
            throw this.handleError(error, "chargement des appels d'offres");
        }
    }

    /**
     * Get a specific tender by ID
     */
    async getTenderById(id: number): Promise<Tender> {
        try {
            console.log(`[SCRAPPER] GET /tenders/${id}`);
            const response = await apiClient.get<Tender>(`${API_BASE}/tenders/${id}`, {
                headers: this.getAuthHeaders()
            });
            console.log(`[SCRAPPER] ✅ Tender ${id} loaded`);
            return response.data;
        } catch (error: any) {
            console.error(`[SCRAPPER] ❌ Error loading tender ${id}:`, error);
            throw this.handleError(error, "chargement de l'appel d'offres");
        }
    }

    /**
     * Get tender statistics
     */
    async getTenderStats(): Promise<TenderStats> {
        try {
            console.log("[SCRAPPER] GET /tenders/stats");
            const response = await apiClient.get<TenderStats>(`${API_BASE}/tenders/stats`, {
                headers: this.getAuthHeaders()
            });
            console.log("[SCRAPPER] ✅ Stats loaded", response.data);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error loading stats:", error);
            throw this.handleError(error, "chargement des statistiques");
        }
    }

    /**
     * Get scheduler status
     */
    async getSchedulerStatus(): Promise<SchedulerStatus> {
        try {
            console.log("[SCRAPPER] GET /scheduler/status");
            const response = await apiClient.get<SchedulerStatus>(`${API_BASE}/scheduler/status`, {
                headers: this.getAuthHeaders()
            });
            console.log("[SCRAPPER] ✅ Scheduler status loaded", response.data);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error loading scheduler status:", error);
            throw this.handleError(error, "chargement du statut du scheduler");
        }
    }

    /**
     * Toggle scheduler on/off - CORRIGÉ : utilise POST au lieu de GET
     */
    async toggleScheduler(): Promise<SchedulerStatus> {
        try {
            console.log("[SCRAPPER] POST /scheduler/toggle");
            // Changement de GET à POST
            const response = await apiClient.post<SchedulerStatus>(
                `${API_BASE}/scheduler/toggle`,
                {}, // body vide
                {
                    headers: this.getAuthHeaders()
                }
            );
            console.log("[SCRAPPER] ✅ Scheduler toggled", response.data);
            return response.data;
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error toggling scheduler:", error);
            throw this.handleError(error, "changement d'état du scheduler");
        }
    }

    /**
     * Search tenders with advanced filters
     */
    async searchTenders(query: string): Promise<Tender[]> {
        try {
            console.log(`[SCRAPPER] Searching tenders with query: "${query}"`);
            return this.getTenders({ search: query, limit: 50 });
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error searching tenders:", error);
            throw this.handleError(error, "recherche d'appels d'offres");
        }
    }

    /**
     * Get tenders by source
     */
    async getTendersBySource(source: string, limit: number = 20): Promise<Tender[]> {
        try {
            console.log(`[SCRAPPER] Getting tenders from source: ${source}`);
            return this.getTenders({ source, limit });
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error getting tenders by source:", error);
            throw this.handleError(error, "chargement des appels d'offres par source");
        }
    }

    /**
     * Get recent tenders (last 7 days)
     */
    async getRecentTenders(limit: number = 20): Promise<Tender[]> {
        try {
            console.log("[SCRAPPER] Getting recent tenders");
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

            return this.getTenders({
                from_date: sevenDaysAgo.toISOString().split('T')[0],
                limit
            });
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error getting recent tenders:", error);
            throw this.handleError(error, "chargement des appels d'offres récents");
        }
    }

    /**
     * Get active tenders (not expired)
     */
    async getActiveTenders(limit: number = 20): Promise<Tender[]> {
        try {
            console.log("[SCRAPPER] Getting active tenders");
            return this.getTenders({
                status: 'active',
                limit
            });
        } catch (error: any) {
            console.error("[SCRAPPER] ❌ Error getting active tenders:", error);
            throw this.handleError(error, "chargement des appels d'offres actifs");
        }
    }

    // ==================== UTILITY METHODS ====================

    /**
     * Set current conversation ID
     */
    setCurrentConversation(conversationId: string): void {
        this.currentConversationId = conversationId;
        console.log(`[SCRAPPER] 🎯 Current conversation: ${conversationId}`);
    }

    /**
     * Get current conversation ID
     */
    getCurrentConversation(): string | null {
        return this.currentConversationId;
    }

    /**
     * Clear current conversation
     */
    clearCurrentConversation(): void {
        this.currentConversationId = null;
        console.log("[SCRAPPER] 🎯 Current conversation cleared");
    }

    /**
     * Format date for display
     */
    formatDate(dateString: string): string {
        try {
            const date = new Date(dateString);
            return new Intl.DateTimeFormat('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }).format(date);
        } catch {
            return dateString;
        }
    }

    /**
     * Format date only (without time)
     */
    formatDateOnly(dateString: string): string {
        try {
            const date = new Date(dateString);
            return new Intl.DateTimeFormat('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            }).format(date);
        } catch {
            return dateString;
        }
    }

    /**
     * Truncate title to max length
     */
    truncateTitle(title: string, maxLength: number = 30): string {
        if (!title || title === "Nouvelle conversation") return "Sans titre";
        if (title.length <= maxLength) return title;
        return title.substring(0, maxLength) + '...';
    }

    /**
     * Check if a response contains tender information
     */
    detectTendersInResponse(response: string): boolean {
        const lower = response.toLowerCase();
        return lower.includes('appel d\'offre') ||
            lower.includes('tender') ||
            lower.includes('marché public') ||
            lower.includes('consultation') ||
            lower.includes('AO-') ||
            /AO-\d+/i.test(response);
    }

    /**
     * Extract potential tender IDs from text
     */
    extractTenderIds(text: string): string[] {
        const regex = /AO[-\s]?(\d+)/gi;
        const matches = text.match(regex);
        return matches ? matches.map(m => m.replace(/\s/g, '')) : [];
    }

    /**
     * Handle API errors
     */
    private handleError(error: any, context: string): Error {
        console.error(`[SCRAPPER] ❌ Error ${context}:`, {
            status: error.response?.status,
            data: error.response?.data,
            message: error.message
        });

        let errorMessage = `Erreur lors de la ${context}`;

        if (error.response?.status === 401 || error.response?.status === 403) {
            errorMessage = "Vous devez être connecté pour effectuer cette action";
        } else if (error.response?.status === 404) {
            errorMessage = "Ressource non trouvée";
        } else if (error.response?.status === 500) {
            errorMessage = "Erreur serveur. Veuillez réessayer plus tard.";
        } else if (error.response?.status === 422) {
            errorMessage = "Données invalides";
        } else if (error.response?.data?.detail) {
            errorMessage = error.response.data.detail;
        } else if (error.message?.includes("Network Error")) {
            errorMessage = "Erreur réseau. Vérifiez votre connexion internet.";
        } else if (error.message) {
            errorMessage = error.message;
        }

        return new Error(errorMessage);
    }

    /**
     * Check if the service is available
     */
    async healthCheck(): Promise<boolean> {
        try {
            await apiClient.get(`${API_BASE}/health`, {
                headers: this.getAuthHeaders()
            });
            return true;
        } catch {
            return false;
        }
    }
}

// Export a singleton instance
export const scrapperAgentService = new ScrapperAgentService();