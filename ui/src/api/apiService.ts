import axios from 'axios';

// URL de base selon votre log
const API_BASE = "http://127.0.0.1:8000/ai/finance";

export interface StartSessionResponse {
  session_id: string;
  file_id: string;
  message: string;
}

export interface ChatRequest {
  user_query: string;
  session_id: string;
}

export interface ChatResponse {
  session_id: string;
  result: {
    response?: string;
    kpis?: Record<string, any>;
    pdf_url?: string;
  };
}

export interface AskResponse {
  session_id: string;
  result: string;
  task: string;
}

export interface MessageHistory {
  role: string;
  content: string;
  task?: string;
}

export interface HistoryResponse {
  session_id: string;
  messages: MessageHistory[];
}

class FinanceAgentService {
  // Upload file and start session - ENDPOINT: /file/initialize
  async uploadFile(file: File, sheetName: string = "Sheet1"): Promise<StartSessionResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('sheet_name', sheetName);

    try {
      const response = await axios.post(`${API_BASE}/file/initialize`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Erreur lors de l\'upload du fichier');
    }
  }

  // Send message to agent - TOUJOURS utiliser /file/ask (car /api/chat/chat n'existe pas)
  async sendMessage(userQuery: string, sessionId: string): Promise<ChatResponse> {
    const formData = new FormData();
    formData.append('session_id', sessionId);
    formData.append('user_query', userQuery);
    formData.append('sheet_name', 'Sheet1');

    try {
      const response = await axios.post(`${API_BASE}/file/ask`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const askResponse: AskResponse = response.data;
      
      // Parser la réponse pour extraire KPIs et PDF URL
      return this.parseAgentResponse(askResponse);
      
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Erreur lors de l\'envoi du message');
    }
  }

  // Parser intelligent des réponses de l'agent
  private parseAgentResponse(askResponse: AskResponse): ChatResponse {
    const { result, task } = askResponse;
    
    const parsedResult: ChatResponse['result'] = {
      response: result
    };

    console.log("🔍 Réponse de l'agent:", { task, result });

    // Analyser selon le type de tâche
    switch (task) {
      case "analyse_transactions":
        // Essayer d'extraire les KPIs du JSON
        const kpis = this.extractKPIsFromResponse(result);
        if (kpis) {
          parsedResult.kpis = kpis;
          // Nettoyer la réponse pour enlever le JSON
          parsedResult.response = this.cleanResponseFromJSON(result);
        }
        break;

      case "generate_daily_report":
        // Chercher l'URL PDF
        const pdfUrl = this.extractPDFUrlFromResponse(result);
        if (pdfUrl) {
          parsedResult.pdf_url = pdfUrl;
          parsedResult.response = "📊 **Rapport PDF généré avec succès !**\n\nVotre rapport financier détaillé est prêt au format PDF.";
        }
        break;

      case "summarize_kpis":
        // Pour les résumés de KPIs, on garde la réponse textuelle
        parsedResult.response = result;
        break;

      default:
        // Pour le chat normal, on garde la réponse telle quelle
        parsedResult.response = result;
    }

    return {
      session_id: askResponse.session_id,
      result: parsedResult
    };
  }

  // Extraire les KPIs d'une réponse JSON
  private extractKPIsFromResponse(response: string): Record<string, any> | null {
    try {
      // Chercher un pattern JSON dans la réponse
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const jsonStr = jsonMatch[0];
        const kpisData = JSON.parse(jsonStr);
        
        // Vérifier si c'est bien un objet de KPIs
        if (typeof kpisData === 'object' && kpisData !== null) {
          console.log("✅ KPIs extraits:", kpisData);
          return kpisData;
        }
      }
    } catch (error) {
      console.log("❌ Impossible de parser les KPIs JSON:", error);
    }
    return null;
  }

  // Nettoyer la réponse en enlevant le JSON
  private cleanResponseFromJSON(response: string): string {
    return response.replace(/\{[\s\S]*\}/, '').trim() || "Analyse des transactions complétée avec les KPIs ci-dessus.";
  }

  // Extraire l'URL PDF de la réponse
  private extractPDFUrlFromResponse(response: string): string | null {
    // Chercher une URL qui ressemble à un PDF
    const pdfUrlMatch = response.match(/(https?:\/\/[^\s]+\.pdf)/);
    if (pdfUrlMatch) {
      console.log("✅ PDF URL trouvée:", pdfUrlMatch[0]);
      return pdfUrlMatch[0];
    }
    
    // Si pas de .pdf, chercher n'importe quelle URL
    const urlMatch = response.match(/(https?:\/\/[^\s]+)/);
    return urlMatch ? urlMatch[0] : null;
  }

  // Get chat history - ENDPOINT: /file/history/{session_id}
  async getHistory(sessionId: string): Promise<HistoryResponse> {
    try {
      const response = await axios.get(`${API_BASE}/file/history/${sessionId}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Erreur lors de la récupération de l\'historique');
    }
  }

  // Check if session is active
  async checkSession(sessionId: string): Promise<boolean> {
    try {
      await this.getHistory(sessionId);
      return true;
    } catch {
      return false;
    }
  }
}

export const financeAgentService = new FinanceAgentService();