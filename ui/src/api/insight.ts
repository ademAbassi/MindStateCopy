import { apiClient } from "./client/apiClient";
import { getKeycloak } from "../auth/keycloak-singleton.ts";

const keycloak = getKeycloak();  // ← shared instance

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatResponse {
  conversation_id: string;
  answer: string;
}

export interface ConversationListResponse {
  conversations: Conversation[];
  total: number;
  limit: number;
  offset: number;
}

export interface ChatRequest {
  user_id: string;
  question: string;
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

export interface ActivityStep {
  id: string;
  event: "start" | "end";
  name: string;
  label: string;
  duration_ms?: number;
}

const API_BASE = "/insight";

export class InsightAgentService {
  private currentConversationId: string | null = null;

  // 🔥 Helper pour obtenir les headers avec authentification
  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (keycloak.authenticated && keycloak.token) {
      headers['Authorization'] = `Bearer ${keycloak.token}`;
    }

    return headers;
  }


  async createConversation(
    userId: string,
    question: string,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void,
    onActivityStep?: (step: ActivityStep) => void
  ): Promise<ChatResponse> {
    // Streaming mode with fetch
    if (streaming && onStreamChunk) {
      const baseURL = apiClient.defaults.baseURL || "";
      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };

      if (keycloak.authenticated && keycloak.token) {
        headers["Authorization"] = `Bearer ${keycloak.token}`;
      }

      console.log(`[INSIGHT] POST /v2/chat - Streaming mode: "${question.substring(0, 50)}..."`);

      const response = await fetch(`${baseURL}${API_BASE}/v2/chat`, {
        method: "POST",
        body: JSON.stringify({
          user_id: userId,
          question: question,
          streaming: true,
        }),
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
      let lineBuffer = "";
      let isNdjson: boolean | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        if (!text) continue;

        // Auto-detect format on first chunk
        if (isNdjson === null) {
          isNdjson = text.trimStart().startsWith("{");
        }

        if (!isNdjson) {
          fullResponse += text;
          onStreamChunk(text);
          continue;
        }

        // NDJSON parsing
        lineBuffer += text;
        const lines = lineBuffer.split("\n");
        lineBuffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const data = JSON.parse(trimmed);
            if (data.type === "token") {
              fullResponse += data.content;
              onStreamChunk(data.content);
            } else if (data.type === "step" && onActivityStep) {
              onActivityStep(data as ActivityStep);
            }
          } catch {
            // Non-JSON line, treat as plain text
            fullResponse += trimmed;
            onStreamChunk(trimmed);
          }
        }
      }

      console.log(`[INSIGHT] Streaming complete - ID: ${streamConversationId}`);
      return {
        conversation_id: streamConversationId,
        answer: fullResponse,
      };
    }

    // Non-streaming mode with axios
    try {
      const requestBody: ChatRequest = {
        user_id: userId,
        question: question,
        streaming: false
      };

      console.log(`[INSIGHT] POST /v2/chat - Nouvelle conversation: "${question.substring(0, 50)}..."`);

      const response = await apiClient.post<ChatResponse>(
        `${API_BASE}/v2/chat`,
        requestBody,
        {
          headers: this.getAuthHeaders()
        }
      );

      this.currentConversationId = response.data.conversation_id;
      console.log(`[INSIGHT] ✅ Conversation créée ID: ${response.data.conversation_id}`);
      return response.data;
    } catch (error: any) {
      console.error("[INSIGHT] ❌ Erreur création conversation:", {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      throw this.handleError(error, "création de conversation");
    }
  }


  async continueConversation(
    userId: string,
    question: string,
    conversationId: string,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void,
    onActivityStep?: (step: ActivityStep) => void
  ): Promise<ChatResponse> {
    // Streaming mode with fetch
    if (streaming && onStreamChunk) {
      const baseURL = apiClient.defaults.baseURL || "";
      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };

      if (keycloak.authenticated && keycloak.token) {
        headers["Authorization"] = `Bearer ${keycloak.token}`;
      }

      console.log(`[INSIGHT] POST /v2/chat/${conversationId} - Streaming mode`);

      const response = await fetch(`${baseURL}${API_BASE}/v2/chat/${conversationId}`, {
        method: "POST",
        body: JSON.stringify({
          user_id: userId,
          question: question,
          streaming: true,
        }),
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
      let lineBuffer = "";
      let isNdjson: boolean | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        if (!text) continue;

        if (isNdjson === null) {
          isNdjson = text.trimStart().startsWith("{");
        }

        if (!isNdjson) {
          fullResponse += text;
          onStreamChunk(text);
          continue;
        }

        lineBuffer += text;
        const lines = lineBuffer.split("\n");
        lineBuffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const data = JSON.parse(trimmed);
            if (data.type === "token") {
              fullResponse += data.content;
              onStreamChunk(data.content);
            } else if (data.type === "step" && onActivityStep) {
              onActivityStep(data as ActivityStep);
            }
          } catch {
            fullResponse += trimmed;
            onStreamChunk(trimmed);
          }
        }
      }

      console.log("[INSIGHT] Streaming complete");
      return {
        conversation_id: conversationId,
        answer: fullResponse,
      };
    }

    // Non-streaming mode with axios
    try {
      const requestBody: ChatRequest = {
        user_id: userId,
        question: question,
        streaming: false
      };

      console.log(`[INSIGHT] POST /v2/chat/${conversationId} - Message: "${question.substring(0, 50)}..."`);

      const response = await apiClient.post<ChatResponse>(
        `${API_BASE}/v2/chat/${conversationId}`,
        requestBody,
        {
          headers: this.getAuthHeaders()
        }
      );

      console.log("[INSIGHT] ✅ Message envoyé");
      return response.data;
    } catch (error: any) {
      console.error("[INSIGHT] ❌ Erreur continuation conversation:", {
        status: error.response?.status,
        data: error.response?.data
      });
      throw this.handleError(error, "envoi de message");
    }
  }


  async getConversations(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<Conversation[]> {
    try {
      console.log(`[INSIGHT] GET /v2/conversations - User: ${userId}, Limit: ${limit}`);

      const response = await apiClient.get<ConversationListResponse>(
        `${API_BASE}/v2/conversations`,
        {
          params: {
            user_id: userId,
            limit: limit,
            offset: offset
          },
          headers: this.getAuthHeaders()
        }
      );

      console.log(`[INSIGHT] ✅ ${response.data.conversations.length} conversations chargées`);
      return response.data.conversations.sort((a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    } catch (error: any) {
      console.warn("[INSIGHT] ⚠️ Erreur chargement conversations:", {
        status: error.response?.status,
        data: error.response?.data
      });
      return [];
    }
  }


  async getConversationMessages(conversationId: string, userId: string): Promise<Message[]> {
    try {
      console.log(`[INSIGHT] GET /v2/conversations/${conversationId}/messages`);

      const response = await apiClient.get<HistoryResponse>(
        `${API_BASE}/v2/conversations/${conversationId}/messages`,
        {
          params: { user_id: userId },
          headers: this.getAuthHeaders()
        }
      );

      console.log(`[INSIGHT] ✅ ${response.data.messages.length} messages chargés`);
      return response.data.messages;
    } catch (error: any) {
      console.warn("[INSIGHT] ⚠️ Erreur chargement messages:", error);
      return [];
    }
  }


  async deleteConversation(conversationId: string, userId: string): Promise<boolean> {
    try {
      console.log(`[INSIGHT] DELETE /v2/conversations/${conversationId}`);

      await apiClient.delete(
        `${API_BASE}/v2/conversations/${conversationId}`,
        {
          params: { user_id: userId },
          headers: this.getAuthHeaders()
        }
      );

      console.log("[INSIGHT] ✅ Conversation supprimée");

      if (this.currentConversationId === conversationId) {
        this.currentConversationId = null;
      }

      return true;
    } catch (error: any) {
      console.error("[INSIGHT] ❌ Erreur suppression conversation:", {
        status: error.response?.status,
        data: error.response?.data
      });
      return false;
    }
  }

  async downloadReport(conversationId: string): Promise<void> {
    try {
      console.log(`[INSIGHT] GET /generated_report.pdf?download=true - ID: ${conversationId}`);

      const response = await apiClient.get(
        `${API_BASE}/generated_report.pdf`,
        {
          responseType: 'blob',
          params: {
            conversation_id: conversationId,
            download: true
          },
          headers: this.getAuthHeaders()
        }
      );

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `rapport_analyse_${conversationId.substring(0, 8)}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      console.log("[INSIGHT] ✅ Rapport téléchargé");

    } catch (error: any) {
      console.error("[INSIGHT] ❌ Erreur téléchargement:", {
        status: error.response?.status,
        data: error.response?.data
      });

      let errorMessage = "Impossible de télécharger le rapport";

      if (error.response?.status === 404) {
        errorMessage = "Aucun rapport disponible pour cette conversation";
      } else if (error.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      } else if (error.message?.includes("Network Error")) {
        errorMessage = "Erreur réseau. Vérifiez votre connexion.";
      } else if (error.response?.status === 401 || error.response?.status === 403) {
        errorMessage = "Vous devez être connecté pour télécharger ce rapport";
      }

      throw new Error(errorMessage);
    }
  }


  async checkReportAvailable(conversationId: string): Promise<boolean> {
    try {
      console.log(`[INSIGHT] GET /generated_report.pdf - Check: ${conversationId}`);

      await apiClient.get(
        `${API_BASE}/generated_report.pdf`,
        {
          params: { conversation_id: conversationId },
          headers: this.getAuthHeaders()
        }
      );

      console.log("[INSIGHT] ✅ Rapport disponible");
      return true;
    } catch (error: any) {
      console.log("[INSIGHT] ℹ️ Aucun rapport disponible:", error.response?.status);
      return false;
    }
  }


  async getReportHtml(conversationId: string): Promise<string> {
    try {
      console.log(`[INSIGHT] GET /generated_report.pdf - HTML: ${conversationId}`);

      const response = await apiClient.get(
        `${API_BASE}/generated_report.pdf`,
        {
          params: { conversation_id: conversationId },
          headers: this.getAuthHeaders()
        }
      );

      return response.data;
    } catch (error: any) {
      console.error("[INSIGHT] ❌ Erreur chargement HTML:", error);
      throw new Error("Impossible de charger le rapport");
    }
  }

  /**
   * Support pour le streaming (optionnel)
   */
  async streamResponse(conversationId: string, question: string, userId: string): Promise<ReadableStream> {
    try {
      const requestBody: ChatRequest = {
        user_id: userId,
        question: question,
        streaming: true
      };

      console.log(`[INSIGHT] POST /v2/chat/${conversationId} - Mode streaming`);

      // Utilisation de fetch pour streaming avec auth
      const baseURL = apiClient.defaults.baseURL || '';
      const url = `${baseURL}${API_BASE}/v2/chat/${conversationId}`;

      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };

      // Ajout du token Keycloak si disponible
      if (keycloak.authenticated && keycloak.token) {
        headers['Authorization'] = `Bearer ${keycloak.token}`;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      return response.body;
    } catch (error) {
      console.error('[INSIGHT] ❌ Erreur streaming:', error);
      throw error;
    }
  }

  // Gestion de la conversation courante
  setCurrentConversation(conversationId: string): void {
    this.currentConversationId = conversationId;
    console.log(`[INSIGHT] 🎯 Conversation courante: ${conversationId}`);
  }

  getCurrentConversation(): string | null {
    return this.currentConversationId;
  }

  clearCurrentConversation(): void {
    this.currentConversationId = null;
    console.log("[INSIGHT] 🎯 Conversation courante effacée");
  }

  // Helpers
  formatDate(dateString: string): string {
    try {
      const date = new Date(dateString);
      return new Intl.DateTimeFormat('fr-FR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(date);
    } catch {
      return dateString;
    }
  }

  formatTime(date: Date): string {
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  truncateTitle(title: string, maxLength: number = 30): string {
    if (!title || title === "Nouvelle conversation") return "Sans titre";
    if (title.length <= maxLength) return title;
    return title.substring(0, maxLength) + '...';
  }

  detectReportInResponse(response: string): boolean {
    // Check for the actual URL patterns that backend tools return
    return response.includes('generated_report.pdf');
  }

  private handleError(error: any, context: string): Error {
    console.error(`[INSIGHT] ❌ Erreur ${context}:`, {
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
}

export const insightAgentService = new InsightAgentService();