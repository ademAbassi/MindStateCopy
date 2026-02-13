import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Upload, Send, Plus, Trash2, AlertTriangle, CheckCircle, Download, FileText } from 'lucide-react';
import {
  initializeSession,
  getSessionsByUserId,
  analyzeWithTaskStream,
  getAllCompanyIU,
  getGovflowHistory,
  deleteGovflowHistory,
  type TaskResponse,
  type CompanyIUResponse,
  type GovFlowMessage,
  type GovFlowHistoryResponse
} from '../../../api/govflowAgent';
import ReactMarkdown from 'react-markdown';
import { useKeycloakUser } from "../../../auth/KeycloakProvider";

const getSelectedLanguage = () => {
  return localStorage.getItem('selectedLanguage') || 'Français';
};

const getLocaleForLanguage = (language: string) => {
  switch (language) {
    case 'English':
      return 'en-US';
    case 'Espagnol':
      return 'es-ES';
    case 'Deutsch':
      return 'de-DE';
    case 'Français':
    default:
      return 'fr-FR';
  }
};

const govFlowChatTranslations = {
  Français: {
    errorProcessing: 'Une erreur est survenue lors du traitement de votre demande.',
    confirmationYes: 'Oui',
    confirmationNo: 'Non',
    confirmationYesAnswer: 'oui',
    companySelectionMessage: (companyName: string, iu: string) =>
      `non, c'est la companie ${companyName} avec iu : ${iu}`,
    fraudAlert: 'ALERTE FRAUDE DÉTECTÉE',
    noAnomaly: 'Aucune anomalie détectée',
    companyLabel: 'Entreprise:',
    anomaliesLabel: 'Anomalies:',
    availableFiles: 'Fichiers disponibles:',
    globalCrosscheck: 'Fichier de recoupement global',
    monthlyIs: 'Calcul IS mensuel',
    annualIs: 'Récapitulatif IS annuel',
    newConversation: 'Nouvelle Conversation',
    sessionFallback: 'Nouvelle conversation',
    messageCount: (count: number) => `${count} message${count > 1 ? 's' : ''}`,
    headerTitle: 'GovFlow Assistant',
    headerSubtitle: 'Contrôle fiscal automatisé',
    welcomeTitle: 'Bienvenue sur GovFlow',
    welcomeSubtitle: 'Commencez une nouvelle conversation pour analyser vos documents fiscaux',
    selectCompanyPrompt: "Sélectionnez l'entreprise correcte:",
    inputPlaceholder: 'Posez votre question ou téléchargez un fichier...',
    fileRemoveLabel: 'Retirer le fichier'
  },
  English: {
    errorProcessing: 'An error occurred while processing your request.',
    confirmationYes: 'Yes',
    confirmationNo: 'No',
    confirmationYesAnswer: 'yes',
    companySelectionMessage: (companyName: string, iu: string) =>
      `no, it's the company ${companyName} with iu: ${iu}`,
    fraudAlert: 'FRAUD ALERT DETECTED',
    noAnomaly: 'No anomalies detected',
    companyLabel: 'Company:',
    anomaliesLabel: 'Anomalies:',
    availableFiles: 'Available files:',
    globalCrosscheck: 'Global cross-check file',
    monthlyIs: 'Monthly IS calculation',
    annualIs: 'Annual IS summary',
    newConversation: 'New Conversation',
    sessionFallback: 'New conversation',
    messageCount: (count: number) => `${count} message${count === 1 ? '' : 's'}`,
    headerTitle: 'GovFlow Assistant',
    headerSubtitle: 'Automated tax control',
    welcomeTitle: 'Welcome to GovFlow',
    welcomeSubtitle: 'Start a new conversation to analyze your tax documents',
    selectCompanyPrompt: 'Select the correct company:',
    inputPlaceholder: 'Ask your question or upload a file...',
    fileRemoveLabel: 'Remove file'
  },
  Espagnol: {
    errorProcessing: 'Ocurrió un error al procesar su solicitud.',
    confirmationYes: 'Sí',
    confirmationNo: 'No',
    confirmationYesAnswer: 'sí',
    companySelectionMessage: (companyName: string, iu: string) =>
      `no, es la empresa ${companyName} con iu: ${iu}`,
    fraudAlert: 'ALERTA DE FRAUDE DETECTADA',
    noAnomaly: 'No se detectaron anomalías',
    companyLabel: 'Empresa:',
    anomaliesLabel: 'Anomalías:',
    availableFiles: 'Archivos disponibles:',
    globalCrosscheck: 'Archivo de cruce global',
    monthlyIs: 'Cálculo mensual de IS',
    annualIs: 'Resumen anual de IS',
    newConversation: 'Nueva conversación',
    sessionFallback: 'Nueva conversación',
    messageCount: (count: number) => `${count} mensaje${count === 1 ? '' : 's'}`,
    headerTitle: 'Asistente GovFlow',
    headerSubtitle: 'Control fiscal automatizado',
    welcomeTitle: 'Bienvenido a GovFlow',
    welcomeSubtitle: 'Comience una nueva conversación para analizar sus documentos fiscales',
    selectCompanyPrompt: 'Seleccione la empresa correcta:',
    inputPlaceholder: 'Haga su pregunta o cargue un archivo...',
    fileRemoveLabel: 'Quitar archivo'
  },
  Deutsch: {
    errorProcessing: 'Bei der Verarbeitung Ihrer Anfrage ist ein Fehler aufgetreten.',
    confirmationYes: 'Ja',
    confirmationNo: 'Nein',
    confirmationYesAnswer: 'ja',
    companySelectionMessage: (companyName: string, iu: string) =>
      `nein, es ist das Unternehmen ${companyName} mit iu: ${iu}`,
    fraudAlert: 'BETRUGSWARNUNG ERKANNT',
    noAnomaly: 'Keine Anomalien erkannt',
    companyLabel: 'Unternehmen:',
    anomaliesLabel: 'Anomalien:',
    availableFiles: 'Verfügbare Dateien:',
    globalCrosscheck: 'Globale Abgleichdatei',
    monthlyIs: 'Monatliche IS-Berechnung',
    annualIs: 'Jährliche IS-Zusammenfassung',
    newConversation: 'Neue Konversation',
    sessionFallback: 'Neue Konversation',
    messageCount: (count: number) => `${count} Nachricht${count === 1 ? '' : 'en'}`,
    headerTitle: 'GovFlow-Assistent',
    headerSubtitle: 'Automatisierte Steuerprüfung',
    welcomeTitle: 'Willkommen bei GovFlow',
    welcomeSubtitle: 'Starten Sie eine neue Konversation, um Ihre Steuerdokumente zu analysieren',
    selectCompanyPrompt: 'Wählen Sie das richtige Unternehmen aus:',
    inputPlaceholder: 'Stellen Sie Ihre Frage oder laden Sie eine Datei hoch...',
    fileRemoveLabel: 'Datei entfernen'
  }
};

const GovFlowChat: React.FC = () => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<GovFlowMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [companies, setCompanies] = useState<CompanyIUResponse[]>([]);
  const [showCompanySelect, setShowCompanySelect] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [streamingContent, setStreamingContent] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { userId, isAuthenticated } = useKeycloakUser();
  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
  const t = useMemo(
    () => govFlowChatTranslations[currentLanguage as keyof typeof govFlowChatTranslations] || govFlowChatTranslations.Français,
    [currentLanguage]
  );
  const locale = useMemo(() => getLocaleForLanguage(currentLanguage), [currentLanguage]);

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const syncLanguage = () => {
      const lang = getSelectedLanguage();
      if (lang !== currentLanguage) setCurrentLanguage(lang);
    };
    window.addEventListener('storage', syncLanguage);
    const intervalId = window.setInterval(syncLanguage, 500);
    return () => {
      window.removeEventListener('storage', syncLanguage);
      window.clearInterval(intervalId);
    };
  }, [currentLanguage]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadSessions = async () => {
    if (!isAuthenticated || !userId) return;
    try {
      const sessionsData = await getSessionsByUserId(userId);
      setSessions(sessionsData);
    } catch (error) {
      console.error('Error loading sessions:', error);
    }
  };

  const handleNewConversation = async () => {
    try {
      const response = await initializeSession();
      setCurrentSessionId(response.session_id);
      setMessages([]);
      await loadSessions();
    } catch (error) {
      console.error('Error initializing session:', error);
    }
  };

  const handleSessionClick = async (sessionId: string) => {
    try {
      const historyResponse: GovFlowHistoryResponse = await getGovflowHistory(sessionId);
      setCurrentSessionId(sessionId);
      setMessages(historyResponse.messages);
    } catch (error) {
      console.error('Error loading session history:', error);
    }
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteGovflowHistory(sessionId);
      if (currentSessionId === sessionId) {
        setCurrentSessionId(null);
        setMessages([]);
      }
      await loadSessions();
    } catch (error) {
      console.error('Error deleting session:', error);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleSendMessage = async (customContent?: string) => {
    
    let contentToSend: string;
    let fileToSend: File | null = null;
    let clearAfter = false;

    if (customContent === undefined) {
      if (!inputValue.trim() && !selectedFile) return;
      contentToSend = inputValue;
      fileToSend = selectedFile;
      clearAfter = true;
    } else {
      if (!customContent.trim()) return;
      contentToSend = customContent;
    }

    let sessionId = currentSessionId;

    if (!sessionId) {
      try {
        const response = await initializeSession();
        sessionId = response.session_id;
        setCurrentSessionId(sessionId);
        await loadSessions();
      } catch (error) {
        console.error('Error initializing session:', error);
        return;
      }
    }

    const userMessage: GovFlowMessage = {
      role: 'user',
      content: contentToSend,
    };

    if (fileToSend) {
      userMessage.attachedFile = fileToSend.name;
    }

    setMessages(prev => [...prev, userMessage]);

    if (clearAfter) {
      setInputValue('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }

    setIsLoading(true);

    // Add placeholder for streaming response
    setStreamingContent('');
    const streamingMsgIndex = messages.length + 1; // +1 because we just added user message

    try {
      await analyzeWithTaskStream(
        sessionId,
        contentToSend,
        {
          onToken: (token: string) => {
            
            setStreamingContent(prev => {
              
              return prev + token;
            });
          },
          onDone: (response: TaskResponse) => {

            
            const assistantMessage: GovFlowMessage = {
              role: 'assistant',
              content: response.result,
              task: response.task,
              raw: response.raw,
            };
            setMessages(prev => [...prev, assistantMessage]);
            setStreamingContent('');

            if (response.task === 'company_confirmation_needed') {
              setPendingConfirmation(true);
            }
          },
          onError: (error: string) => {
            console.error('Streaming error:', error);
            const errorMessage: GovFlowMessage = {
              role: 'assistant',
              content: t.errorProcessing,
            };
            setMessages(prev => [...prev, errorMessage]);
            setStreamingContent('');
          }
        },
        userId,
        fileToSend
      );

      await loadSessions();
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage: GovFlowMessage = {
        role: 'assistant',
        content: t.errorProcessing,
      };
      setMessages(prev => [...prev, errorMessage]);
      setStreamingContent('');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmationYes = async () => {
    setPendingConfirmation(false);
    await handleSendMessage(t.confirmationYesAnswer);
  };

  const handleConfirmationNo = async () => {
    setPendingConfirmation(false);
    setShowCompanySelect(true);
    try {
      const companiesData = await getAllCompanyIU();
      setCompanies(companiesData);
    } catch (error) {
      console.error('Error loading companies:', error);
    }
  };

  const handleCompanySelect = async (company: CompanyIUResponse) => {
    setShowCompanySelect(false);
    await handleSendMessage(t.companySelectionMessage(company.company_name, company.iu));
  };

  const handleDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderMessage = (message: GovFlowMessage, index: number) => {
    const isUser = message.role === 'user';

    return (
      <div key={index} className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
        <div className={`max-w-3xl ${isUser ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-900'} rounded-lg px-4 py-3 shadow`}>
          {message.content && <div className="whitespace-pre-wrap break-words"><ReactMarkdown>{message.content}</ReactMarkdown></div>}

          {message.attachedFile && (
            <div className="mt-2 flex items-center gap-2 bg-blue-700 text-white px-3 py-2 rounded-lg">
              <FileText className="w-4 h-4" />
              <span className="text-sm flex-1 truncate">{message.attachedFile}</span>
            </div>
          )}

          {message.task === 'tax_control_task' && message.raw && (
            <div className="mt-4 pt-4 border-t border-gray-300">
              <div className={`flex items-center gap-2 mb-3 ${message.raw.suspicion && message.raw.anomalies_count > 0 ? 'text-red-600' : 'text-green-600'}`}>
                {message.raw.suspicion && message.raw.anomalies_count > 0 ? (
                  <>
                    <AlertTriangle className="w-5 h-5" />
                    <span className="font-semibold">{t.fraudAlert}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    <span className="font-semibold">{t.noAnomaly}</span>
                  </>
                )}
              </div>

              <div className="space-y-2 mb-3 text-gray-900">
                <p><span className="font-semibold">{t.companyLabel}</span> {message.raw.company_name}</p>
                <p><span className="font-semibold">{t.anomaliesLabel}</span> {message.raw.anomalies_count}</p>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-gray-900 mb-2">{t.availableFiles}</p>
                {message.raw.global_file && (
                  <button
                    onClick={() => handleDownload(message.raw!.global_file, 'global_crosscheck.xlsx')}
                    className="flex items-center gap-2 w-full bg-white text-blue-600 px-3 py-2 rounded hover:bg-blue-50 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span className="text-sm">{t.globalCrosscheck}</span>
                  </button>
                )}
                {message.raw.is_mensuel && (
                  <button
                    onClick={() => handleDownload(message.raw!.is_mensuel, 'is_mensuel.xlsx')}
                    className="flex items-center gap-2 w-full bg-white text-blue-600 px-3 py-2 rounded hover:bg-blue-50 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span className="text-sm">{t.monthlyIs}</span>
                  </button>
                )}
                {message.raw.is_annuel && (
                  <button
                    onClick={() => handleDownload(message.raw!.is_annuel, 'is_annuel.xlsx')}
                    className="flex items-center gap-2 w-full bg-white text-blue-600 px-3 py-2 rounded hover:bg-blue-50 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span className="text-sm">{t.annualIs}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {message.task === 'company_confirmation_needed' && index === messages.length - 1 && pendingConfirmation && (
            <div className="mt-4 flex gap-2">
              <button
                onClick={handleConfirmationYes}
                className="flex-1 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
              >
                {t.confirmationYes}
              </button>
              <button
                onClick={handleConfirmationNo}
                className="flex-1 bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
              >
                {t.confirmationNo}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <button
            onClick={handleNewConversation}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-3 rounded-lg hover:bg-blue-700 transition font-medium"
          >
            <Plus className="w-5 h-5" />
            {t.newConversation}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {sessions.map((session) => (
            <div
              key={session.session_id}
              onClick={() => handleSessionClick(session.session_id)}
              className={`p-3 rounded-lg cursor-pointer transition group relative ${
                currentSessionId === session.session_id
                ? 'bg-blue-50 border border-blue-200'
                : 'bg-gray-50 hover:bg-gray-100 border border-gray-200'
                }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {session.first_user_preview || t.sessionFallback}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {t.messageCount(session.message_count)}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(session.created_at).toLocaleDateString(locale)}
                  </p>
                </div>
                <button
                  onClick={(e) => handleDeleteSession(session.session_id, e)}
                  className="opacity-0 group-hover:opacity-100 transition p-1 hover:bg-red-100 rounded"
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <h1 className="text-xl font-semibold text-gray-900">{t.headerTitle}</h1>
          <p className="text-sm text-gray-500 mt-1">{t.headerSubtitle}</p>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                  {t.welcomeTitle}
                </h2>
                <p className="text-gray-500">
                  {t.welcomeSubtitle}
                </p>
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto">
              {messages.map((message, index) => renderMessage(message, index))}
              {isLoading && (
                <div className="flex justify-start mb-4">
                  <div className="bg-gray-100 rounded-lg px-4 py-3 shadow max-w-3xl">
                    {streamingContent ? (
                      <div className="text-gray-800 prose prose-sm">
                        <ReactMarkdown>{streamingContent}</ReactMarkdown>
                        <span className="inline-block w-2 h-4 bg-blue-500 animate-pulse ml-1"></span>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {showCompanySelect && (
          <div className="border-t border-gray-200 bg-white p-4">
            <div className="max-w-4xl mx-auto">
              <p className="text-sm font-medium text-gray-900 mb-3">
                {t.selectCompanyPrompt}
              </p>
              <div className="max-h-60 overflow-y-auto space-y-2">
                {companies.map((company) => (
                  <button
                    key={company.id}
                    onClick={() => handleCompanySelect(company)}
                    className="w-full text-left p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition"
                  >
                    <p className="font-medium text-gray-900">{company.company_name}</p>
                    <p className="text-sm text-gray-500">IU: {company.iu}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-gray-200 bg-white p-4">
          <div className="max-w-4xl mx-auto">
            {selectedFile && (
              <div className="mb-3 flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-2 rounded-lg">
                <FileText className="w-4 h-4" />
                <span className="text-sm flex-1 truncate">{selectedFile.name}</span>
                <button
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-blue-700 hover:text-blue-900"
                  aria-label={t.fileRemoveLabel}
                >
                  ×
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept=".xlsx,.xls,.csv,.pdf"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-3 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                disabled={isLoading}
              >
                <Upload className="w-5 h-5 text-gray-600" />
              </button>

              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                placeholder={t.inputPlaceholder}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={isLoading}
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={isLoading || (!inputValue.trim() && !selectedFile)}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GovFlowChat;
