import { apiClient } from "./client/apiClient";


export interface DocumentUploadResponse {
  document_id: number;
  message: string;
  analysis?: {
    resume?: string;
    informations_cles?: any;
    service_concerne?: string;
    [key: string]: any;
  };
}

export interface TaskAnalysisResponse {
  document_id: number;
  analysis_id: number;
  result: any;
  message: string;
}

export interface Document {
  id: number;
  filename: string;
  file_path: string;
  upload_date: string;
  file_type: string;
  analysis?: Analysis;
}

export interface Analysis {
  id: number;
  document_id: number;
  resume: string;
  informations_cles: string; // JSON string
  service_concerne: string;
  created_at: string;
}

export interface ResumeResponse {
  document_id: number;
  resume: string;
}

export interface InformationsClesResponse {
  document_id: number;
  informations_cles: any; // JSON object
}

export interface ServiceConcerneResponse {
  document_id: number;
  service_concerne: string;
}

export interface GovFlowConversation {
  id: string;
  documentId?: number;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
  type?: "VAT" | "IS" | "PAYROLL" | "CUSTOMS" | "CVAE" | "DAS2";
  status?: "processing" | "validated" | "anomalies" | "archived";
}

// ---------------------------------------------
// URL (backend: /ai/govflow/...)
// apiClient already adds: http://localhost:8000/ai
// ---------------------------------------------
const API_BASE = "/govflow";

// ---------------------------------------------
// LOCAL STORAGE KEYS
// ---------------------------------------------
const CONVERSATIONS_STORAGE_KEY = "govflow-conversations";

class GovFlowAgentService {
  // Upload and analyze document (sans tâche spécifique)
  async uploadAndAnalyzeDocument(file: File): Promise<DocumentUploadResponse> {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await apiClient.post(`${API_BASE}/analyze`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      // Save to local storage for conversations
      this.saveDocumentToConversations(response.data.document_id, file.name);
      
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de l'upload du document"
      );
    }
  }

 
  async analyzeWithTask(
    file: File,
    userQuery: string
  ): Promise<TaskAnalysisResponse> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("user_query", userQuery);

    try {
      const response = await apiClient.post(`${API_BASE}/task`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      // Save to local storage for conversations
      this.saveDocumentToConversations(response.data.document_id, file.name);
      
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de l'analyse avec tâche"
      );
    }
  }

  // Méthode unifiée pour analyser un document (choisit automatiquement entre /analyze et /task)
  async analyzeDocument(file: File, userQuery?: string): Promise<any> {
    if (userQuery && userQuery.trim()) {
      return await this.analyzeWithTask(file, userQuery);
    } else {
      return await this.uploadAndAnalyzeDocument(file);
    }
  }

  // Get all documents
  async getAllDocuments(): Promise<Document[]> {
    try {
      const response = await apiClient.get(`${API_BASE}/documents`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération des documents"
      );
    }
  }

  // Get specific document
  async getDocument(id: number): Promise<Document> {
    try {
      const response = await apiClient.get(`${API_BASE}/document/${id}`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération du document"
      );
    }
  }

  // Get analysis for document
  async getAnalysis(documentId: number): Promise<Analysis> {
    try {
      const response = await apiClient.get(`${API_BASE}/analysis/${documentId}`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération de l'analyse"
      );
    }
  }

  // Get resume for document
  async getResume(documentId: number): Promise<ResumeResponse> {
    try {
      const response = await apiClient.get(`${API_BASE}/resumes/${documentId}`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération du résumé"
      );
    }
  }

  // Get key information for document
  async getInformationsCles(documentId: number): Promise<InformationsClesResponse> {
    try {
      const response = await apiClient.get(`${API_BASE}/informations-cles/${documentId}`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération des informations clés"
      );
    }
  }

  // Get concerned service for document
  async getServiceConcerne(documentId: number): Promise<ServiceConcerneResponse> {
    try {
      const response = await apiClient.get(`${API_BASE}/services-concernes/${documentId}`);
      return response.data;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || "Erreur lors de la récupération du service concerné"
      );
    }
  }

  // ---------------------------------------------
  // LOCAL STORAGE MANAGEMENT
  // ---------------------------------------------

  // Get stored conversations
  getStoredConversations(): GovFlowConversation[] {
    if (typeof window === "undefined") return [];

    try {
      const stored = localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  // Save conversations to localStorage
  saveConversations(conversations: GovFlowConversation[]): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(conversations));
    } catch (error) {
      console.error("Error saving conversations:", error);
    }
  }

  // Save document to conversations
  private saveDocumentToConversations(documentId: number, filename: string): void {
    const conversations = this.getStoredConversations();
    const newConversation: GovFlowConversation = {
      id: `doc-${documentId}`,
      documentId: documentId,
      title: filename,
      preview: "Document fiscal analysé",
      lastActivity: new Date().toISOString(),
      messageCount: 1,
      type: this.detectDocumentType(filename),
      status: "processing",
    };

    // Add new conversation at the beginning
    const updatedConversations = [
      newConversation,
      ...conversations.filter(c => c.id !== newConversation.id)
    ].slice(0, 20); // Keep last 20 conversations

    this.saveConversations(updatedConversations);
  }

  // Detect document type from filename
  private detectDocumentType(filename: string): GovFlowConversation["type"] {
    const lowerName = filename.toLowerCase();
    
    if (lowerName.includes("tva") || lowerName.includes("vat")) {
      return "VAT";
    } else if (lowerName.includes("is") || lowerName.includes("corporate")) {
      return "IS";
    } else if (lowerName.includes("paye") || lowerName.includes("payroll")) {
      return "PAYROLL";
    } else if (lowerName.includes("douane") || lowerName.includes("customs")) {
      return "CUSTOMS";
    } else if (lowerName.includes("cvae")) {
      return "CVAE";
    } else if (lowerName.includes("das2")) {
      return "DAS2";
    }
    
    return "VAT"; // default
  }

  // Delete conversation
  deleteConversation(conversationId: string): GovFlowConversation[] {
    const conversations = this.getStoredConversations();
    const updated = conversations.filter((c) => c.id !== conversationId);
    this.saveConversations(updated);
    return updated;
  }

  // Get sessions (conversations) from localStorage
  async getSessions(): Promise<GovFlowConversation[]> {
    return this.getStoredConversations();
  }

  // Save session to localStorage
  async saveSession(session: GovFlowConversation): Promise<void> {
    const conversations = this.getStoredConversations();
    const updatedConversations = [
      session,
      ...conversations.filter(s => s.id !== session.id)
    ].slice(0, 20);
    
    this.saveConversations(updatedConversations);
  }

  // Update conversation status
  async updateConversationStatus(
    conversationId: string, 
    status: GovFlowConversation["status"]
  ): Promise<void> {
    const conversations = this.getStoredConversations();
    const updatedConversations = conversations.map(conv => 
      conv.id === conversationId ? { ...conv, status } : conv
    );
    this.saveConversations(updatedConversations);
  }

  // Get recent analysis results
  async getRecentAnalyses(limit: number = 5): Promise<Array<{
    documentId: number;
    filename: string;
    type: string;
    resume: string;
    date: string;
  }>> {
    const conversations = this.getStoredConversations();
    const recent = conversations.slice(0, limit);
    
    const results = [];
    for (const conv of recent) {
      if (conv.documentId) {
        try {
          const resumeData = await this.getResume(conv.documentId);
          results.push({
            documentId: conv.documentId,
            filename: conv.title,
            type: conv.type || "VAT",
            resume: resumeData.resume,
            date: conv.lastActivity,
          });
        } catch (error) {
          console.error(`Error fetching resume for document ${conv.documentId}:`, error);
        }
      }
    }
    
    return results;
  }
}

export const govFlowAgentService = new GovFlowAgentService();