// src/api/govflowAgentService.ts
import { apiClient } from "./client/apiClient";

export interface TaskAnalysisResponse {
  document_id: number;
  analysis_id: number;
  result: {
    task: string;
    result: {
      type_document?: string;
      author?: string;
      date?: string;
      key_information?: string;
      summary?: string;
      relevant_department?: string;
      [key: string]: any;
    };
  };
  message: string;
}

export interface GovFlowConversation {
  id: string;
  documentId?: number;
  analysisId?: number;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
  type?: string;
  status?: "processing" | "validated" | "anomalies" | "archived";
  analysisData?: {
    type_document?: string;
    author?: string;
    relevant_department?: string;
    [key: string]: any;
  };
}

const API_BASE = "/govflow";
const CONVERSATIONS_STORAGE_KEY = "govflow-conversations";
const SESSION_ID_KEY = "govflow_session_id";

class GovFlowAgentService {
  private sessionId: string;

  constructor() {
    // Récupérer ou générer session_id (persiste après expiration token)
    this.sessionId = this.getOrCreateSessionId();
  }

  private getOrCreateSessionId(): string {
    if (typeof window === "undefined") return this.generateUUID();

    let sessionId = localStorage.getItem(SESSION_ID_KEY);
    if (!sessionId) {
      sessionId = this.generateUUID();
      localStorage.setItem(SESSION_ID_KEY, sessionId);
      console.log("[GovFlow] New session created:", sessionId);
    } else {
      console.log("[GovFlow] Session restored:", sessionId);
    }
    return sessionId;
  }

  private generateUUID(): string {
    return crypto.randomUUID();
  }

  // Méthode pour reset la session si nécessaire
  resetSession(): void {
    this.sessionId = this.generateUUID();
    localStorage.setItem(SESSION_ID_KEY, this.sessionId);
    console.log("[GovFlow] Session reset:", this.sessionId);
  }

  // Méthode principale pour analyser un document
  async analyzeDocument(file: File, userQuery?: string): Promise<TaskAnalysisResponse> {
    const formData = new FormData();
    formData.append("file", file);

    // Utiliser la requête de l'utilisateur ou une requête par défaut
    const query = userQuery?.trim() || "Analyse complète du document: type, auteur, informations clés et service concerné";
    formData.append("user_query", query);

    try {
      // Inclure session_id dans l'URL pour persistence de la conversation
      const response = await apiClient.post(`${API_BASE}/task/${this.sessionId}`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const result = response.data;

      this.saveDocumentToConversations(
        result.document_id,
        file.name,
        result.analysis_id,
        result.result?.result
      );

      return result;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de l'analyse du document"
      );
    }
  }

  // Récupérer l'analyse d'un document
  async getAnalysis(documentId: number): Promise<any> {
    try {
      const response = await apiClient.get(`${API_BASE}/analysis/${documentId}`);
      return response.data;
    } catch (error: any) {
      throw new Error("Impossible de récupérer l'analyse");
    }
  }

  // Récupérer le résumé
  async getResume(documentId: number): Promise<{ document_id: number; summary: string }> {
    try {
      const analysis = await this.getAnalysis(documentId);
      return {
        document_id: documentId,
        summary: analysis.summary || "Résumé non disponible"
      };
    } catch (error) {
      console.error("Error getting resume:", error);
      return {
        document_id: documentId,
        summary: "Résumé non disponible"
      };
    }
  }

  // Récupérer les informations clés
  async getInformationsCles(documentId: number): Promise<{ document_id: number; key_information: string }> {
    try {
      const analysis = await this.getAnalysis(documentId);
      return {
        document_id: documentId,
        key_information: analysis.key_information || "Informations non disponibles"
      };
    } catch (error) {
      console.error("Error getting key information:", error);
      return {
        document_id: documentId,
        key_information: "Informations non disponibles"
      };
    }
  }

  // Récupérer le service concerné
  async getServiceConcerne(documentId: number): Promise<{ document_id: number; relevant_department: string }> {
    try {
      const analysis = await this.getAnalysis(documentId);
      return {
        document_id: documentId,
        relevant_department: analysis.relevant_department || "Service non spécifié"
      };
    } catch (error) {
      console.error("Error getting service:", error);
      return {
        document_id: documentId,
        relevant_department: "Service non spécifié"
      };
    }
  }

  // Gestion du stockage local
  getStoredConversations(): GovFlowConversation[] {
    if (typeof window === "undefined") return [];

    try {
      const stored = localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  saveConversations(conversations: GovFlowConversation[]): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(conversations));
    } catch (error) {
      console.error("Error saving conversations:", error);
    }
  }

  private saveDocumentToConversations(
    documentId: number,
    filename: string,
    analysisId?: number,
    analysisData?: any
  ): void {
    const conversations = this.getStoredConversations();
    const newConversation: GovFlowConversation = {
      id: `doc-${documentId}`,
      documentId: documentId,
      analysisId: analysisId,
      title: filename,
      preview: analysisData?.type_document || "Document analysé",
      lastActivity: new Date().toISOString(),
      messageCount: 1,
      type: analysisData?.type_document || this.detectDocumentType(filename),
      status: "processing",
      analysisData: analysisData
    };

    const updatedConversations = [
      newConversation,
      ...conversations.filter(c => c.id !== newConversation.id)
    ].slice(0, 20);

    this.saveConversations(updatedConversations);
  }

  private detectDocumentType(filename: string): string {
    const lowerName = filename.toLowerCase();

    if (lowerName.includes("tva") || lowerName.includes("vat")) return "TVA";
    if (lowerName.includes("cv") || lowerName.includes("resume")) return "CV";
    if (lowerName.includes("contrat") || lowerName.includes("contract")) return "Contrat";
    if (lowerName.includes("facture") || lowerName.includes("invoice")) return "Facture";
    if (lowerName.includes("is") || lowerName.includes("corporate")) return "Impôt Société";

    return "Document";
  }

  // Interface publique
  async getSessions(): Promise<GovFlowConversation[]> {
    return this.getStoredConversations();
  }

  // Mettre à jour une conversation
  async updateConversation(conversationId: string, updates: Partial<GovFlowConversation>): Promise<void> {
    const conversations = this.getStoredConversations();
    const updatedConversations = conversations.map(conv =>
      conv.id === conversationId ? { ...conv, ...updates } : conv
    );
    this.saveConversations(updatedConversations);
  }
}

export const govFlowAgentService = new GovFlowAgentService();