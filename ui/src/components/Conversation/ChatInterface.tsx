import React, { ChangeEvent, JSX, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState, } from "react";
import { useNavigate } from "react-router-dom";
import ChatContextMenu, { type ChatContextMenuAction } from "./ChatContextMenu";
import MessageCommentsThread from "./MessageCommentsThread";
import { listMessageComments, truncateConversationMessages, type MessageComment as MessageCommentRow } from "../../api/conversations";
import grokIcon from "/icons/grok.png";
import claudeIcon from "/icons/claude.png";
import openaiIcon from "/icons/openai.png";
import qwenIcon from "/icons/qwen.svg";
import deepseekIcon from "/icons/deepseek.svg";
import nvidiaIcon from "/icons/nvidia.svg";
import minimaxIcon from "/icons/minimax.svg";
import moonshotIcon from "/icons/moonshot.svg";
import mindstateIcon from "../../assets/lastfav.png";
import teamsIcon from "/icons/teams.png";
import githubIcon from "/icons/github.png";
import slackIcon from "/icons/slack.png";
import outlookIcon from "/icons/outlook.png";
import sharepointIcon from "/icons/sharepoint.png";
import { FileIcon } from "@untitledui/file-icons";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { IconX } from "@tabler/icons-react";
import { FaAddressBook, FaCheck, FaCopy, FaDownload, FaEnvelope, FaPlus, FaRobot, FaStop, FaTimes, FaTrash, FaUsers } from "react-icons/fa";
import { createAgent, getAgentsByUser, sendMessage, type ActivityStep, type StreamDoneMetadata, type TeamEvent, type ToolSuggestion } from "../../api/agents";
import TeamRunPanel, { reduceTeamEvent, type TeamRunState } from "./TeamRunPanel";
import { ensureSapDemoAgent } from "../../api/sapDemo";
import { getTeamsByUser } from "../../api/agentTeams";
import { getContactsByUser, createContact, deleteContact, type EmailContact } from "../../api/contacts";
import { STATIC_AGENTS_BASE, translateStaticAgent } from "../../constants/staticAgents";
import { useRealtimeVoice } from "../../hooks/useRealtimeVoice";
import { deleteConversation, deleteConversationFeedback, forkConversation, generateConversationReport, getConversationMessages, saveConversationFeedback, shareConversation, updateConversationMcpSettings } from "../../api/conversations";
import ConversationAssetsPanel from "./ConversationAssetsPanel";
import { getLLMs, getUserEffectiveDefault, setDefaultLLM } from "../../api/llms";
import { getUser } from "../../api/users";
import { listWorkspaces } from "../../api/workspaces";
import { apiClient } from "../../api/client/apiClient";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { useBranding } from "../../contexts/BrandingContext";
import { usePlatformAccess } from "../../contexts/PlatformAccessContext";
import { Zap, ChevronDown, Loader2, Check, Search, Code, X, Eye, Download, ThumbsUp, ThumbsDown, Copy, RotateCcw, Clock3, MessageSquare } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import html2pdf from "html2pdf.js";
import "./ChatInterface.css";
import QuotaIndicator from "./QuotaIndicator";
import ThinkingSteps from "./ThinkingSteps";
import VoiceAssistantOverlay from "./VoiceAssistantOverlay";
import NoMessages from "../../../lastfav.png";
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { AgentConfig } from "../../types";

type UntitledFileType =
    | "file"
    | "pdf"
    | "doc"
    | "spreadsheet"
    | "image"
    | "video"
    | "audio"
    | "zip"
    | "code"
    | "text";

const mapToUntitledType = (file: File): UntitledFileType => {
    const ext = file.name.split(".").pop()?.toLowerCase();

    switch (ext) {
        case "pdf":
            return "pdf";
        case "doc":
        case "docx":
            return "doc";
        case "xls":
        case "xlsx":
            return "spreadsheet";
        case "png":
        case "jpg":
        case "jpeg":
        case "gif":
            return "image";
        case "mp4":
            return "video";
        case "mp3":
            return "audio";
        case "zip":
        case "rar":
            return "zip";
        case "js":
        case "ts":
        case "json":
            return "code";
        case "txt":
            return "text";
        default:
            return "file"; // 🔐 SAFE fallback
    }
};

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

// Map UI language names to backend language codes
const getLanguageCode = (languageName: string): string => {
    const languageMap: { [key: string]: string } = {
        "Français": "fr",
        "English": "en",
        "Español": "es",
        "Deutsch": "de"
    };
    return languageMap[languageName] || "en";
};

const chatTranslations = {
    Français: {
        agentModalTitle: "Créer un agent",
        agentNameLabel: "Nom de l'agent",
        agentNamePlaceholder: "Entrer le nom de l'agent",
        agentDescriptionLabel: "Description",
        agentDescriptionPlaceholder: "Entrer la description",
        agentBasePromptLabel: "Invite du système de base",
        agentBasePromptPlaceholder: "Entrer l'invite",
        agentWorkspaceLabel: "Espace de travail",
        agentWorkspaceFallback: "Espace actuel",
        creativityLabel: "Créativité",
        cancel: "Annuler",
        create: "Créer",
        creating: "En cours...",
        agentCreatedToast: "Agent créé !",
        agentCreateErrorToast: "Erreur lors de la création",
        agentCreatedSuccessToast: "Agent créé avec succès !",
        deleteConversationError: "Impossible de supprimer la conversation.",
        loadConversationError: "Impossible de charger cette conversation.",
        speechStartError: "Impossible de démarrer la reconnaissance vocale.",
        speechConnectionError: "Erreur de connexion aux services de reconnaissance vocale.",
        speechNetworkError: "Erreur réseau persistante : la reconnaissance vocale nécessite une connexion internet stable.",
        speechRecognitionError: "Erreur de reconnaissance vocale : {error}. Veuillez réessayer.",
        agentsLoadError: "Erreur de chargement des agents.",
        pdfError: "Erreur lors de la génération du PDF",
        sendMessageError: "Erreur lors de l'envoi du message.",
        speechPlaceholder: "Parlez maintenant...",
        loadingConversation: "Chargement de la conversation...",
        addAgentMenu: "Créer un agent",
        addFilesMenu: "Ajouter fichiers/images",
        webSearchMenu: "Recherche Web",
        codeInterpreterMenu: "Interpréteur de code",
        workspaceFilesMenu: "Fichiers de l'espace",
        addButtonLabel: "Ajouter",
        integrationsButtonLabel: "Intégrations",
        voiceButtonLabel: "Voix",
        sendButtonLabel: "Envoyer",
        modelButtonLabel: "Modèles",
        noModelsAvailable: "Aucun modèle disponible",
        githubMCPMenu: "Outils GitHub avancés (MCP)",
        teamsMCPMenu: "Outils Teams avancés (MCP)",
        sharePointMCPMenu: "Outils SharePoint avancés (MCP)",
        stopRecordingTitle: "Arrêter l'enregistrement",
        startRecordingTitle: "Reconnaissance vocale",
        uploadingLabel: "Téléversement...",
        removeFileTitle: "Annuler le fichier",
        fileLabel: "Fichier",
        inputHint: "Appuyez sur Entrée pour envoyer, Shift + Entrée pour une nouvelle ligne",
        copyCodeTitle: "Copier le code",
        copiedTitle: "Copié !",
        copyLabel: "Copier",
        downloadCodeTitle: "Télécharger le code",
        downloadedTitle: "Téléchargé !",
        downloadLabel: "Télécharger",
        generateReportLabel: "Générer un rapport",
        generatingReportLabel: "Génération en cours...",
        reportError: "Erreur lors de la génération du rapport",
        deleteLabel: "Supprimer",
        workspaceFallback: "Pas d'espace sélectionné",
        emptyStateAlt: "Aucun message",
        emptyStateTitle: "Démarrons ! Quel sujet souhaitez-vous aborder ?",
        emptyStateSubtitle: "Sélectionnez un agent et un modèle, puis tapez votre message pour commencer.",
        removeAgentAria: "Supprimer l'agent sélectionné",
        inputPlaceholderWithAgent: "Décrivez la mission de votre agent...",
        inputPlaceholderNoAgent: "Décrivez la mission de votre agent ou mentionnez-le avec @agent...",
        conversationSubjectDefault: "Sujet de la conversation",
        teamsLabel: "Microsoft Teams",
        githubLabel: "GitHub",
        slackLabel: "Slack",
        outlookLabel: "Outlook",
        sharepointLabel: "SharePoint",
        outlookMCPMenu: "Outils Outlook avancés (MCP)",
        // Static agent names
        Recruiter: "Recruteur", recruiterDescription: "Assistant recrutement",
        QaTester: "QA Testeur", qaTesterDescription: "Tests et assurance qualité",
        BankChat: "Agent Bancaire", bankChatDescription: "Assistant bancaire",
        InsuranceChat: "Agent Assurance", insuranceChatDescription: "Assistant assurance",
        SmartDocs: "Smart Docs", smartDocsDescription: "Gestion documentaire",
        LegalAgent: "Agent Juridique", legalDescription: "Conformité et contrats",
        FinanceBot: "Agent Finance", financeDescription: "Performance financière",
        GovFlow: "GovFlow", govFlowDescription: "Conformité fiscale",
        Travel: "Agent Voyage", travelDescription: "Voyages et hébergements",
        Scrapper: "Scrapper", scrapperDescription: "Veille automatisée",
    },
    English: {
        agentModalTitle: "Create an agent",
        agentNameLabel: "Agent name",
        agentNamePlaceholder: "Enter the agent name",
        agentDescriptionLabel: "Description",
        agentDescriptionPlaceholder: "Enter the description",
        agentBasePromptLabel: "Base system prompt",
        agentBasePromptPlaceholder: "Enter the prompt",
        agentWorkspaceLabel: "Workspace",
        agentWorkspaceFallback: "Current workspace",
        creativityLabel: "Creativity",
        cancel: "Cancel",
        create: "Create",
        creating: "Creating...",
        agentCreatedToast: "Agent created!",
        agentCreateErrorToast: "Error while creating",
        agentCreatedSuccessToast: "Agent created successfully!",
        deleteConversationError: "Unable to delete the conversation.",
        loadConversationError: "Unable to load this conversation.",
        speechStartError: "Unable to start speech recognition.",
        speechConnectionError: "Connection error to speech recognition services.",
        speechNetworkError: "Persistent network error: speech recognition requires a stable internet connection.",
        speechRecognitionError: "Speech recognition error: {error}. Please try again.",
        agentsLoadError: "Error loading agents.",
        pdfError: "Error generating PDF",
        sendMessageError: "Error sending message.",
        speechPlaceholder: "Speak now...",
        loadingConversation: "Loading conversation...",
        addAgentMenu: "Create an agent",
        addFilesMenu: "Add files/images",
        webSearchMenu: "Web search",
        codeInterpreterMenu: "Code Interpreter",
        workspaceFilesMenu: "Workspace files",
        addButtonLabel: "Add",
        integrationsButtonLabel: "Integrations",
        voiceButtonLabel: "Voice",
        sendButtonLabel: "Send",
        modelButtonLabel: "Models",
        noModelsAvailable: "No models available",
        githubMCPMenu: "Advanced GitHub Tools (MCP)",
        teamsMCPMenu: "Advanced Teams Tools (MCP)",
        sharePointMCPMenu: "Advanced SharePoint Tools (MCP)",
        stopRecordingTitle: "Stop recording",
        startRecordingTitle: "Speech recognition",
        uploadingLabel: "Uploading...",
        removeFileTitle: "Remove file",
        fileLabel: "File",
        inputHint: "Press Enter to send, Shift + Enter for a new line",
        copyCodeTitle: "Copy code",
        copiedTitle: "Copied!",
        copyLabel: "Copy",
        downloadCodeTitle: "Download code",
        downloadedTitle: "Downloaded!",
        downloadLabel: "Download",
        generateReportLabel: "Generate Report",
        generatingReportLabel: "Generating...",
        reportError: "Failed to generate report",
        deleteLabel: "Delete",
        workspaceFallback: "No workspace selected",
        emptyStateAlt: "No messages",
        emptyStateTitle: "Let's get started! What topic would you like to discuss?",
        emptyStateSubtitle: "Select an agent and a model, then type your message to start.",
        removeAgentAria: "Remove selected agent",
        inputPlaceholderWithAgent: "Describe your agent's mission...",
        inputPlaceholderNoAgent: "Describe your agent's mission or mention @agent...",
        conversationSubjectDefault: "Conversation subject",
        teamsLabel: "Microsoft Teams",
        githubLabel: "GitHub",
        slackLabel: "Slack",
        outlookLabel: "Outlook",
        sharepointLabel: "SharePoint",
        outlookMCPMenu: "Advanced Outlook Tools (MCP)",
        Recruiter: "Recruiter", recruiterDescription: "Recruitment assistant",
        QaTester: "QA Tester", qaTesterDescription: "Testing & quality assurance",
        BankChat: "Bank Agent", bankChatDescription: "Banking assistant",
        InsuranceChat: "Insurance Agent", insuranceChatDescription: "Insurance assistant",
        SmartDocs: "Smart Docs", smartDocsDescription: "Document management",
        LegalAgent: "Legal Agent", legalDescription: "Compliance & contracts",
        FinanceBot: "Finance Agent", financeDescription: "Financial performance",
        GovFlow: "GovFlow", govFlowDescription: "Tax compliance",
        Travel: "Travel Agent", travelDescription: "Travel & accommodation",
        Scrapper: "Scrapper", scrapperDescription: "Automated monitoring",
    },
    Espagnol: {
        agentModalTitle: "Crear un agente",
        agentNameLabel: "Nombre del agente",
        agentNamePlaceholder: "Ingrese el nombre del agente",
        agentDescriptionLabel: "Descripción",
        agentDescriptionPlaceholder: "Ingrese la descripción",
        agentBasePromptLabel: "Prompt del sistema base",
        agentBasePromptPlaceholder: "Ingrese el prompt",
        agentWorkspaceLabel: "Espacio de trabajo",
        agentWorkspaceFallback: "Espacio actual",
        creativityLabel: "Creatividad",
        cancel: "Cancelar",
        create: "Crear",
        creating: "Creando...",
        agentCreatedToast: "¡Agente creado!",
        agentCreateErrorToast: "Error al crear",
        agentCreatedSuccessToast: "¡Agente creado con éxito!",
        deleteConversationError: "No se pudo eliminar la conversación.",
        loadConversationError: "No se pudo cargar esta conversación.",
        speechStartError: "No se pudo iniciar el reconocimiento de voz.",
        speechConnectionError: "Error de conexión a los servicios de reconocimiento de voz.",
        speechNetworkError: "Error de red persistente: el reconocimiento de voz requiere una conexión estable.",
        speechRecognitionError: "Error de reconocimiento de voz: {error}. Inténtelo de nuevo.",
        agentsLoadError: "Error al cargar los agentes.",
        pdfError: "Error al generar el PDF",
        sendMessageError: "Error al enviar el mensaje.",
        speechPlaceholder: "Hable ahora...",
        loadingConversation: "Cargando la conversación...",
        addAgentMenu: "Crear un agente",
        addFilesMenu: "Agregar archivos/imágenes",
        webSearchMenu: "Búsqueda web",
        codeInterpreterMenu: "Intérprete de código",
        workspaceFilesMenu: "Archivos del espacio",
        addButtonLabel: "Agregar",
        integrationsButtonLabel: "Integraciones",
        voiceButtonLabel: "Voz",
        sendButtonLabel: "Enviar",
        modelButtonLabel: "Modelos",
        noModelsAvailable: "No hay modelos disponibles",
        stopRecordingTitle: "Detener grabación",
        startRecordingTitle: "Reconocimiento de voz",
        uploadingLabel: "Cargando...",
        removeFileTitle: "Quitar archivo",
        fileLabel: "Archivo",
        inputHint: "Pulse Enter para enviar, Shift + Enter para una nueva línea",
        copyCodeTitle: "Copiar código",
        copiedTitle: "¡Copiado!",
        copyLabel: "Copiar",
        downloadCodeTitle: "Descargar código",
        downloadedTitle: "¡Descargado!",
        downloadLabel: "Descargar",
        deleteLabel: "Eliminar",
        workspaceFallback: "No hay espacio seleccionado",
        emptyStateAlt: "Sin mensajes",
        emptyStateTitle: "¡Empecemos! ¿Qué tema desea abordar?",
        emptyStateSubtitle: "Seleccione un agente y un modelo, luego escriba su mensaje para comenzar.",
        removeAgentAria: "Eliminar el agente seleccionado",
        inputPlaceholderWithAgent: "Describa la misión de su agente...",
        inputPlaceholderNoAgent: "Describa la misión de su agente o mencione @agent...",
        conversationSubjectDefault: "Asunto de la conversation",
        teamsLabel: "Microsoft Teams",
        githubLabel: "GitHub",
        slackLabel: "Slack",
        outlookLabel: "Outlook",
        sharepointLabel: "SharePoint",
        githubMCPMenu: "Herramientas avanzadas de GitHub (MCP)",
        teamsMCPMenu: "Herramientas avanzadas de Teams (MCP)",
        sharePointMCPMenu: "Herramientas avanzadas de SharePoint (MCP)",
        outlookMCPMenu: "Herramientas avanzadas de Outlook (MCP)",
        Recruiter: "Reclutador", recruiterDescription: "Asistente de reclutamiento",
        QaTester: "QA Tester", qaTesterDescription: "Pruebas y calidad",
        BankChat: "Agente Bancario", bankChatDescription: "Asistente bancario",
        InsuranceChat: "Agente de Seguros", insuranceChatDescription: "Asistente de seguros",
        SmartDocs: "Smart Docs", smartDocsDescription: "Gestión documental",
        LegalAgent: "Agente Legal", legalDescription: "Cumplimiento y contratos",
        FinanceBot: "Agente Finanzas", financeDescription: "Rendimiento financiero",
        GovFlow: "GovFlow", govFlowDescription: "Cumplimiento fiscal",
        Travel: "Agente de Viajes", travelDescription: "Viajes y alojamientos",
        Scrapper: "Scrapper", scrapperDescription: "Monitoreo automatizado",
    },
    Deutsch: {
        agentModalTitle: "Agent erstellen",
        agentNameLabel: "Agentenname",
        agentNamePlaceholder: "Agentennamen eingeben",
        agentDescriptionLabel: "Beschreibung",
        agentDescriptionPlaceholder: "Beschreibung eingeben",
        agentBasePromptLabel: "Basis-Systemprompt",
        agentBasePromptPlaceholder: "Prompt eingeben",
        agentWorkspaceLabel: "Arbeitsbereich",
        agentWorkspaceFallback: "Aktueller Arbeitsbereich",
        creativityLabel: "Kreativität",
        cancel: "Abbrechen",
        create: "Erstellen",
        creating: "Wird erstellt...",
        agentCreatedToast: "Agent erstellt!",
        agentCreateErrorToast: "Fehler beim Erstellen",
        agentCreatedSuccessToast: "Agent erfolgreich erstellt!",
        deleteConversationError: "Unterhaltung konnte nicht gelöscht werden.",
        loadConversationError: "Diese Unterhaltung konnte nicht geladen werden.",
        speechStartError: "Spracherkennung konnte nicht gestartet werden.",
        speechConnectionError: "Verbindungsfehler bei den Spracherkennungsdiensten.",
        speechNetworkError: "Anhaltender Netzwerkfehler: Spracherkennung benötigt eine stabile Internetverbindung.",
        speechRecognitionError: "Spracherkennungsfehler: {error}. Bitte erneut versuchen.",
        agentsLoadError: "Fehler beim Laden der Agenten.",
        pdfError: "Fehler beim Generieren der PDF",
        sendMessageError: "Fehler beim Senden der Nachricht.",
        speechPlaceholder: "Sprechen Sie jetzt...",
        loadingConversation: "Unterhaltung wird geladen...",
        addAgentMenu: "Agent erstellen",
        addFilesMenu: "Dateien/Bilder hinzufügen",
        webSearchMenu: "Websuche",
        codeInterpreterMenu: "Code-Interpreter",
        workspaceFilesMenu: "Arbeitsbereichsdateien",
        addButtonLabel: "Hinzufügen",
        integrationsButtonLabel: "Integrationen",
        voiceButtonLabel: "Sprache",
        sendButtonLabel: "Senden",
        modelButtonLabel: "Modelle",
        noModelsAvailable: "Keine Modelle verfügbar",
        stopRecordingTitle: "Aufnahme stoppen",
        startRecordingTitle: "Spracherkennung",
        uploadingLabel: "Hochladen...",
        removeFileTitle: "Datei entfernen",
        fileLabel: "Datei",
        inputHint: "Enter zum Senden, Shift + Enter für eine neue Zeile",
        copyCodeTitle: "Code kopieren",
        copiedTitle: "Kopiert!",
        copyLabel: "Kopieren",
        downloadCodeTitle: "Code herunterladen",
        downloadedTitle: "Heruntergeladen!",
        downloadLabel: "Herunterladen",
        generateReportLabel: "Bericht erstellen",
        generatingReportLabel: "Wird erstellt...",
        reportError: "Fehler beim Erstellen des Berichts",
        deleteLabel: "Löschen",
        workspaceFallback: "Kein Arbeitsbereich ausgewählt",
        emptyStateAlt: "Keine Nachrichten",
        emptyStateTitle: "Los geht's! Welches Thema möchten Sie besprechen?",
        emptyStateSubtitle: "Wählen Sie einen Agenten und ein Modell, und geben Sie dann Ihre Nachricht ein, um zu beginnen.",
        removeAgentAria: "Ausgewählten Agenten entfernen",
        inputPlaceholderWithAgent: "Beschreiben Sie die Aufgabe Ihres Agenten...",
        inputPlaceholderNoAgent: "Beschreiben Sie die Mission Ihres Agenten oder erwähnen Sie @agent...",
        conversationSubjectDefault: "Gesprächsthema",
        teamsLabel: "Microsoft Teams",
        githubLabel: "GitHub",
        slackLabel: "Slack",
        outlookLabel: "Outlook",
        sharepointLabel: "SharePoint",
        githubMCPMenu: "Erweiterte GitHub-Tools (MCP)",
        teamsMCPMenu: "Erweiterte Teams-Tools (MCP)",
        sharePointMCPMenu: "Erweiterte SharePoint-Tools (MCP)",
        outlookMCPMenu: "Erweiterte Outlook-Tools (MCP)",
        Recruiter: "Recruiter", recruiterDescription: "Rekrutierungsassistent",
        QaTester: "QA Tester", qaTesterDescription: "Tests & Qualitätssicherung",
        BankChat: "Bankagent", bankChatDescription: "Bankassistent",
        InsuranceChat: "Versicherungsagent", insuranceChatDescription: "Versicherungsassistent",
        SmartDocs: "Smart Docs", smartDocsDescription: "Dokumentenmanagement",
        LegalAgent: "Rechtsagent", legalDescription: "Compliance & Verträge",
        FinanceBot: "Finanzagent", financeDescription: "Finanzleistung",
        GovFlow: "GovFlow", govFlowDescription: "Steuerkonformität",
        Travel: "Reiseagent", travelDescription: "Reisen & Unterkünfte",
        Scrapper: "Scrapper", scrapperDescription: "Automatisierte Überwachung",
    },
};

const getChatTranslations = (language?: string) => {
    const key = language || getSelectedLanguage();
    return chatTranslations[key as keyof typeof chatTranslations] || chatTranslations.Français;
};

/* ── Time-based dynamic greeting ── */
const getTimeBasedGreeting = (language?: string, firstName?: string): { title: string; subtitle: string } => {
    const hour = new Date().getHours();
    const lang = language || getSelectedLanguage();
    const name = firstName || '';

    // Determine time period
    // 5-12: morning, 12-17: afternoon, 17-21: evening, 21-5: night
    type TimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';
    let period: TimePeriod;
    if (hour >= 5 && hour < 12) period = 'morning';
    else if (hour >= 12 && hour < 17) period = 'afternoon';
    else if (hour >= 17 && hour < 21) period = 'evening';
    else period = 'night';

    const greetings: Record<string, Record<TimePeriod, { greeting: string; question: string; subtitle: string }>> = {
        Français: {
            morning: {
                greeting: 'Bonjour',
                question: 'Comment puis-je vous aider ce matin ?',
                subtitle: 'Sélectionnez un agent et commençons la journée ensemble.',
            },
            afternoon: {
                greeting: 'Bon après-midi',
                question: 'Que souhaitez-vous accomplir ?',
                subtitle: 'Je suis prêt à vous accompagner sur n\'importe quel sujet.',
            },
            evening: {
                greeting: 'Bonsoir',
                question: 'Sur quoi puis-je vous aider ce soir ?',
                subtitle: 'Discutons ensemble avant la fin de journée.',
            },
            night: {
                greeting: 'Bonsoir',
                question: 'Encore au travail ? Je suis là pour vous.',
                subtitle: 'Posez-moi n\'importe quelle question, je veille avec vous.',
            },
        },
        English: {
            morning: {
                greeting: 'Good morning',
                question: 'How can I help you this morning?',
                subtitle: 'Select an agent and let\'s kick off the day together.',
            },
            afternoon: {
                greeting: 'Good afternoon',
                question: 'What would you like to work on?',
                subtitle: 'I\'m ready to assist you with anything you need.',
            },
            evening: {
                greeting: 'Good evening',
                question: 'How can I help you tonight?',
                subtitle: 'Let\'s wrap up the day with a productive conversation.',
            },
            night: {
                greeting: 'Hello',
                question: 'Still working? I\'m here for you.',
                subtitle: 'Ask me anything, I\'m here with you.',
            },
        },
        Espagnol: {
            morning: {
                greeting: 'Buenos días',
                question: '¿Cómo puedo ayudarle esta mañana?',
                subtitle: 'Seleccione un agente y comencemos el día juntos.',
            },
            afternoon: {
                greeting: 'Buenas tardes',
                question: '¿En qué desea trabajar?',
                subtitle: 'Estoy listo para acompañarle en cualquier tema.',
            },
            evening: {
                greeting: 'Buenas noches',
                question: '¿En qué puedo ayudarle esta noche?',
                subtitle: 'Conversemos antes de terminar el día.',
            },
            night: {
                greeting: 'Buenas noches',
                question: '¿Aún trabajando? Estoy aquí para usted.',
                subtitle: 'Pregúnteme lo que necesite, le acompaño.',
            },
        },
        Deutsch: {
            morning: {
                greeting: 'Guten Morgen',
                question: 'Wie kann ich Ihnen heute Morgen helfen?',
                subtitle: 'Wählen Sie einen Agenten und starten wir den Tag gemeinsam.',
            },
            afternoon: {
                greeting: 'Guten Tag',
                question: 'Woran möchten Sie arbeiten?',
                subtitle: 'Ich bin bereit, Sie bei jedem Thema zu unterstützen.',
            },
            evening: {
                greeting: 'Guten Abend',
                question: 'Wie kann ich Ihnen heute Abend helfen?',
                subtitle: 'Lassen Sie uns den Tag mit einem Gespräch abrunden.',
            },
            night: {
                greeting: 'Hallo',
                question: 'Noch wach? Ich bin für Sie da.',
                subtitle: 'Fragen Sie mich alles, ich bin bei Ihnen.',
            },
        },
    };

    const langGreetings = greetings[lang] || greetings.Français;
    const { greeting, question, subtitle } = langGreetings[period];

    const title = name
        ? `${greeting}, ${name} ! ${question}`
        : `${greeting} ! ${question}`;

    return { title, subtitle };
};

//agent config modal

interface AgentModalProps {
    isOpen: boolean;
    onClose: () => void;
    workspaceId: string;
    workspaceName: string;
    userId: string;
    onAgentCreated: (agent: any) => void;
    language: string;
}

const AgentModal: React.FC<AgentModalProps> = ({
    isOpen,
    onClose,
    workspaceId,
    workspaceName,
    userId,
    onAgentCreated,
    language,
}) => {
    const t = getChatTranslations(language);
    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        workspaceId,
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        setAgent(prev => ({ ...prev, workspaceId }));
    }, [workspaceId, isOpen]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const res = await createAgent({ ...agent, userId });
            toast.success(t.agentCreatedToast);
            onAgentCreated(res);
            onClose();
        } catch (err: any) {
            toast.error(err?.message || t.agentCreateErrorToast);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return createPortal(
        <div
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 9999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                background: "rgba(0,0,0,0.4)",
            }}
            onClick={onClose}
        >
            <div
                style={{
                    width: 420,
                    maxWidth: "100%",
                    maxHeight: "calc(100dvh - 32px)",
                    overflowY: "auto",
                    padding: "20px 24px",
                    background: "#fff",
                    boxShadow: "0px 0px 20px rgba(0,0,0,0.1)",
                    borderRadius: 16,
                    border: "1px solid #D9D9D9",
                }}
                onClick={e => e.stopPropagation()}
            >
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 24,
                    }}
                >
                    <span style={{ color: "#262626", fontSize: 24, fontWeight: 600 }}>
                        {t.agentModalTitle}
                    </span>
                    <button
                        style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }}
                        onClick={onClose}
                    >
                        <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
                    </button>
                </div>
                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
                            {t.agentNameLabel} <span style={{ color: "#F87171" }}>*</span>
                        </label>
                        <input
                            type="text"
                            name="name"
                            placeholder={t.agentNamePlaceholder}
                            value={agent.name}
                            onChange={handleChange}
                            required
                            style={{
                                width: "100%",
                                height: 44,
                                padding: "0 12px",
                                background: "#fff",
                                borderRadius: 12,
                                border: "1px solid #D9D9D9",
                                fontSize: 14,
                                color: "#262626",
                                boxSizing: "border-box",
                            }}
                        />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
                            {t.agentDescriptionLabel}
                        </label>
                        <textarea
                            name="description"
                            placeholder={t.agentDescriptionPlaceholder}
                            value={agent.description}
                            onChange={handleChange}
                            rows={2}
                            style={{
                                width: "100%",
                                padding: 12,
                                background: "#fff",
                                borderRadius: 12,
                                border: "1px solid #D9D9D9",
                                fontSize: 14,
                                color: "#262626",
                                resize: "none",
                                boxSizing: "border-box",
                            }}
                        />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
                            {t.agentBasePromptLabel} <span style={{ color: "#F87171" }}>*</span>
                        </label>
                        <textarea
                            name="basePrompt"
                            placeholder={t.agentBasePromptPlaceholder}
                            value={agent.basePrompt}
                            onChange={handleChange}
                            required
                            rows={4}
                            style={{
                                width: "100%",
                                padding: 12,
                                background: "#fff",
                                borderRadius: 12,
                                border: "1px solid #D9D9D9",
                                fontSize: 14,
                                color: "#262626",
                                resize: "none",
                                boxSizing: "border-box",
                            }}
                        />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
                            {t.agentWorkspaceLabel}
                        </label>
                        <div
                            style={{
                                width: "100%",
                                height: 44,
                                padding: "0 12px",
                                background: "#FAFAFA",
                                borderRadius: 12,
                                border: "1px solid #D9D9D9",
                                fontSize: 14,
                                color: "#A3A3A3",
                                display: "flex",
                                alignItems: "center",
                                boxSizing: "border-box",
                            }}
                        >
                            {workspaceName || t.agentWorkspaceFallback}
                        </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <span style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
                                {t.creativityLabel}
                            </span>
                            <span style={{ color: "#262626", fontSize: 14, fontWeight: 500 }}>
                                {agent.temperature.toFixed(1)}
                            </span>
                        </div>
                        <div style={{ position: "relative", height: 20 }}>
                            <div
                                style={{
                                    position: "absolute",
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    height: 20,
                                    background: "#f5f5f5",
                                    borderRadius: 9999,
                                    overflow: "hidden",
                                }}
                            >
                                <div
                                    style={{
                                        height: "100%",
                                        width: `${agent.temperature * 100}%`,
                                        background: "var(--brand-primary, #C43A92)",
                                        borderRadius: "9999px 0 0 9999px",
                                    }}
                                />
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.1"
                                name="temperature"
                                value={agent.temperature}
                                onChange={handleChange}
                                style={{
                                    position: "absolute",
                                    top: -6,
                                    left: 0,
                                    width: "100%",
                                    height: 32,
                                    WebkitAppearance: "none",
                                    appearance: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                }}
                            />
                        </div>
                    </div>
                    <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{
                                flex: 1,
                                padding: "12px 8px",
                                background: "#FAFAFA",
                                borderRadius: 12,
                                border: "1px solid #D9D9D9",
                                color: "#52525B",
                                fontSize: 16,
                                fontWeight: 500,
                                cursor: "pointer",
                            }}
                        >
                            {t.cancel}
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting || !agent.name.trim() || !agent.basePrompt.trim()}
                            style={{
                                flex: 1,
                                padding: "12px 16px",
                                background: "var(--brand-primary, #C43A92)",
                                borderRadius: 12,
                                border: "none",
                                color: "#fff",
                                fontSize: 16,
                                fontWeight: 500,
                                cursor: "pointer",
                                opacity: isSubmitting ? 0.5 : 1,
                            }}
                        >
                            {isSubmitting ? t.creating : t.create}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

//end of agent config modal


// File attachment interface for messages
interface FileAttachment {
    id: string;
    filename: string;
    content_type: string;
    size?: number;
}

interface Message {
    from: "user" | "assistant";
    text: string;
    id?: string;
    file?: FileAttachment;
    feedback?: "like" | "dislike" | null;
    metrics?: ResponseMetrics;
    teamRun?: TeamRunState;
}

interface ResponseMetrics {
    firstBlockMs?: number;
    firstTokenMs?: number;
    totalMs?: number;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
}

interface Agent {
    id: string | number;
    name?: string;
    isTeam?: boolean;
    isContact?: boolean;
    contactEmail?: string;
    contactId?: number;
}

interface LLM {
    id: string;
    name?: string;
    provider?: string;
}

interface WorkspaceOption {
    id: string;
    name: string;
    description?: string | null;
    default?: boolean;
    is_default?: boolean;
}

interface LLMListResponse {
    llms: LLM[];
}

interface DefaultLLMResponse {
    id: string;
}

const createMessageId = () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const formatDuration = (ms?: number) => {
    if (typeof ms !== "number" || Number.isNaN(ms)) return "--";
    return `${(ms / 1000).toFixed(1)}s`;
};

const WorkspaceFolderIcon: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
    >
        <g>
            <path
                d="M5 19L7.757 11.649C7.82844 11.4584 7.95632 11.2942 8.12357 11.1782C8.29082 11.0623 8.48948 11.0001 8.693 11H21M5 19H19.026C19.4913 18.9999 19.942 18.8375 20.3004 18.5409C20.6589 18.2443 20.9028 17.832 20.99 17.375L21.986 12.164C22.0098 12.0208 22.0022 11.8741 21.9636 11.7342C21.925 11.5943 21.8564 11.4644 21.7626 11.3536C21.6688 11.2429 21.5519 11.1539 21.4203 11.0928C21.2886 11.0317 21.1452 11.0001 21 11M5 19C4.46957 19 3.96086 18.7893 3.58579 18.4142C3.21071 18.0391 3 17.5304 3 17V6C3 5.46957 3.21071 4.96086 3.58579 4.58579C3.96086 4.21071 4.46957 4 5 4H9L12 7H19C19.5304 7 20.0391 7.21071 20.4142 7.58579C20.7893 7.96086 21 8.46957 21 9V11"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </g>
    </svg>
);

const formatTokenCount = (count?: number) => {
    if (typeof count !== "number" || Number.isNaN(count)) return "--";
    return new Intl.NumberFormat("fr-FR").format(count);
};

interface AssistantResponseActionsProps {
    message: Message;
    onFeedback: (feedback: "like" | "dislike") => void;
    onCopy: () => void;
    onRegenerate: () => void;
    onComment?: () => void;
    commentCount?: number;
}

const AssistantResponseActions: React.FC<AssistantResponseActionsProps> = ({
    message,
    onFeedback,
    onCopy,
    onRegenerate,
    onComment,
    commentCount = 0,
}) => {
    const metrics = message.metrics;
    const hasMetrics = Boolean(metrics);
    const visibleDuration = formatDuration(metrics?.totalMs);

    return (
        <div className="assistant-response-actions" aria-label="Actions sur la réponse">
            <button
                type="button"
                className={`assistant-action-btn ${message.feedback === "like" ? "active" : ""}`}
                onClick={onFeedback.bind(null, "like")}
                title="J'aime cette réponse"
                aria-label="J'aime cette réponse"
            >
                <ThumbsUp size={17} />
            </button>
            <button
                type="button"
                className={`assistant-action-btn ${message.feedback === "dislike" ? "active" : ""}`}
                onClick={onFeedback.bind(null, "dislike")}
                title="Je n'aime pas cette réponse"
                aria-label="Je n'aime pas cette réponse"
            >
                <ThumbsDown size={17} />
            </button>
            <button
                type="button"
                className="assistant-action-btn"
                onClick={onCopy}
                title="Copier la réponse"
                aria-label="Copier la réponse"
            >
                <Copy size={17} />
            </button>
            {onComment && (
                <button
                    type="button"
                    className={`assistant-action-btn ${commentCount > 0 ? "has-comments" : ""}`}
                    onClick={onComment}
                    title={commentCount > 0 ? `${commentCount} commentaire${commentCount > 1 ? "s" : ""}` : "Commenter cette réponse"}
                    aria-label="Commenter cette réponse"
                >
                    <MessageSquare size={17} />
                    {commentCount > 0 && <span className="assistant-action-badge">{commentCount}</span>}
                </button>
            )}
            <button
                type="button"
                className="assistant-action-btn"
                onClick={onRegenerate}
                title="Régénérer autrement"
                aria-label="Régénérer autrement"
            >
                <RotateCcw size={17} />
            </button>
            {hasMetrics && (
                <div className="assistant-metrics-trigger" tabIndex={0}>
                    <Clock3 size={14} />
                    <span>{visibleDuration}</span>
                    <div className="assistant-metrics-popover" role="tooltip">
                        <div className="assistant-metrics-title">Temps de réponse</div>
                        <div className="assistant-metrics-row">
                            <span>Temps jusqu'au premier bloc :</span>
                            <strong>{formatDuration(metrics?.firstBlockMs)}</strong>
                        </div>
                        <div className="assistant-metrics-row">
                            <span>Temps jusqu'au premier token :</span>
                            <strong>{formatDuration(metrics?.firstTokenMs)}</strong>
                        </div>
                        <div className="assistant-metrics-row">
                            <span>Durée de réponse :</span>
                            <strong>{formatDuration(metrics?.totalMs)}</strong>
                        </div>
                        <div className="assistant-metrics-separator" />
                        <div className="assistant-metrics-title">Utilisation des tokens</div>
                        <div className="assistant-metrics-row">
                            <span>Tokens en entrée :</span>
                            <strong>{formatTokenCount(metrics?.inputTokens)}</strong>
                        </div>
                        <div className="assistant-metrics-row">
                            <span>Tokens en sortie :</span>
                            <strong>{formatTokenCount(metrics?.outputTokens)}</strong>
                        </div>
                        <div className="assistant-metrics-row">
                            <span>Total :</span>
                            <strong>{formatTokenCount(metrics?.totalTokens)}</strong>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const OpenAIIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img
        className={className}
        src={openaiIcon}
        alt="OpenAI"
        width={18}
        height={18}
    />
);

const AnthropicIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img
        className={className}
        src={claudeIcon}
        alt="Claude"
        width={18}
        height={18}
    />
);

const GoogleIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M20.945 11a9 9 0 1 1 -3.284 -5.997l-2.655 2.392a5.5 5.5 0 1 0 2.119 6.605h-4.125v-3h7.945" />
    </svg>
);

const MetaIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M12 10.174c1.766 -2.784 3.315 -4.174 4.648 -4.174c2 0 3.263 2.213 4 5.217c.704 2.869 .5 6.783 -2 6.783c-1.114 0 -2.648 -1.565 -4.148 -3.652a27.627 27.627 0 0 1 -2.5 -4.174" />
        <path d="M12 10.174c-1.766 -2.784 -3.315 -4.174 -4.648 -4.174c-2 0 -3.263 2.213 -4 5.217c-.704 2.869 -.5 6.783 2 6.783c1.114 0 2.648 -1.565 4.148 -3.652c1 -1.391 1.833 -2.783 2.5 -4.174" />
    </svg>
);

const GrokIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img
        className={className}
        src={grokIcon}
        alt="Grok"
        width={18}
        height={18}
    />
);

const MistralIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M4 19V5l4 6l4 -6l4 6l4 -6v14" />
    </svg>
);

const CohereIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <circle cx="9" cy="12" r="4" />
        <circle cx="15" cy="12" r="4" />
    </svg>
);

const NebiusIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M4 4l8 8l8 -8" />
        <path d="M4 20l8 -8l8 8" />
    </svg>
);

const DeepSeekIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img className={className} src={deepseekIcon} alt="DeepSeek" width={18} height={18} />
);

const QwenIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img
        className={className}
        src={qwenIcon}
        alt="Qwen"
        width={18}
        height={18}
    />
);

const NvidiaIcon: React.FC<{ className?: string }> = ({ className }) => (
    <img className={className} src={nvidiaIcon} alt="NVIDIA" width={18} height={18} />
);

const MindStateIcon: React.FC<{ className?: string; src?: string | null }> = ({ className, src }) => (
    <img className={className} src={src || mindstateIcon} alt="MindState AI" width={18} height={18} style={{ borderRadius: 4, objectFit: "contain" }} />
);

const getModelIcon = (llm: LLM, brandedIconUrl?: string | null) => {
    const source = `${llm.provider || llm.name || llm.id || ""}`.toLowerCase();
    // Check for MiniMax-based MindState models first (Pro)
    if (source.includes("mindstate-ai/pro") || (source.includes("mindstate") && source.includes("pro"))) {
        return { node: <img src={minimaxIcon} alt="MiniMax" width={18} height={18} />, color: "#EC4899" };
    }
    if (source.includes("mindstate")) {
        return { node: <MindStateIcon src={brandedIconUrl} />, color: "var(--brand-primary, #C43A92)" };
    }
    if (source.includes("anthropic") || source.includes("claude")) {
        return { node: <AnthropicIcon />, color: "#F97316" };
    }
    if (source.includes("grok") || source.includes("xai")) {
        return { node: <GrokIcon />, color: "#111827" };
    }
    if (source.includes("deepseek")) {
        return { node: <DeepSeekIcon />, color: "#4F46E5" };
    }
    if (source.includes("qwen")) {
        return { node: <QwenIcon />, color: "var(--brand-primary, #C43A92)" };
    }
    if (source.includes("nvidia") || source.includes("nemotron")) {
        return { node: <NvidiaIcon />, color: "#76B900" };
    }
    if (source.includes("minimax")) {
        return { node: <img src={minimaxIcon} alt="MiniMax" width={18} height={18} />, color: "#EC4899" };
    }
    if (source.includes("moonshot") || source.includes("kimi")) {
        return { node: <MindStateIcon src={brandedIconUrl} />, color: "var(--brand-primary, #C43A92)" };
    }
    if (source.includes("google") || source.includes("gemini")) {
        return { node: <GoogleIcon />, color: "#2563EB" };
    }
    if (source.includes("meta") || source.includes("llama")) {
        return { node: <MetaIcon />, color: "#0B5FFF" };
    }
    if (source.includes("mistral")) {
        return { node: <MistralIcon />, color: "#F59E0B" };
    }
    if (source.includes("cohere")) {
        return { node: <CohereIcon />, color: "#0EA5E9" };
    }
    if (source.includes("openai") || source.includes("gpt")) {
        return { node: <OpenAIIcon />, color: "#111827" };
    }
    return { node: <NebiusIcon />, color: "#6B7280" };
};



interface ChatInterfaceProps {
    agentId?: number | string | null,
    userId?: string,
    onSendFromDashboard?: (agentId: string | number, prompt: string) => void,
    initialPrompt?: string,
    conversationId?: string | null,
    onConversationCreated?: (id: string, title?: string) => void,
    workspaceId?: string | null,
    workspaceName?: string;                    // fallback (ancien)
    workspaceNameFromParent?: string;          // ← NEW: vrai nom passé par le parent
    onConversationDeleted?: () => void;
    headerSlot?: React.ReactNode | boolean;      // ← NEW: boolean to hide header, ReactNode to replace it
    initialWebSearch?: boolean;
    initialCodeIntegrator?: boolean;
    initialFile?: File | null;
    initialModelId?: string;
    hideHeader?: boolean;
    onPromptHandled?: () => void;
    initialWorkspaceFiles?: boolean;
    initialGithubMcp?: boolean;
    initialOutlookMcp?: boolean;
    initialTeamsMcp?: boolean;
    initialSharePointMcp?: boolean;
    initialGithubRepoUrl?: string | null;
    onAddAgentClick?: () => void;
    onToggleSidebar?: () => void;
}


/*charting libs */
// MindState premium palette — Stripe/Notion-inspired
const CHART_COLORS = ['var(--brand-primary, #C43A92)', 'var(--brand-accent, #EF4D7A)', 'var(--brand-gradient-from, #F5822E)', '#7C3AED', '#06B6D4', '#10B981', '#FBBF24', '#6366F1'];

// Enhanced chart info carrier
type ChartInfo = {
    type: 'line' | 'bar' | 'pie' | 'area';
    data: any[];
    title?: string;
    subtitle?: string;
    insight?: string;
    xKey?: string;
    yKey?: string;
    raw?: string; // original JSON source so we can hide it from markdown
};

const buildPlainTableText = (table: HTMLTableElement): string => {
    return Array.from(table.rows)
        .map((row) =>
            Array.from(row.cells)
                .map((cell) => cell.textContent?.replace(/\s+/g, " ").trim() || "")
                .join("\t")
        )
        .join("\n");
};

const buildWordTableHtml = (table: HTMLTableElement): string => {
    const cloned = table.cloneNode(true) as HTMLTableElement;
    cloned.removeAttribute("class");
    cloned.setAttribute(
        "style",
        [
            "border-collapse:collapse",
            "width:100%",
            "font-family:Arial, sans-serif",
            "font-size:10.5pt",
            "color:#111827",
        ].join(";")
    );

    cloned.querySelectorAll("th").forEach((cell) => {
        cell.setAttribute(
            "style",
            [
                "border:1px solid #b7c2d0",
                "background:#eef2f7",
                "color:#111827",
                "font-weight:700",
                "padding:7px 9px",
                "text-align:left",
                "vertical-align:top",
            ].join(";")
        );
    });

    cloned.querySelectorAll("td").forEach((cell) => {
        cell.setAttribute(
            "style",
            [
                "border:1px solid #d6dde7",
                "padding:7px 9px",
                "text-align:left",
                "vertical-align:top",
                "background:#ffffff",
            ].join(";")
        );
    });

    return [
        "<html>",
        "<head><meta charset=\"utf-8\"></head>",
        "<body>",
        cloned.outerHTML,
        "</body>",
        "</html>",
    ].join("");
};

const ChatDataTable = ({ children }: { children: React.ReactNode }) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const [copied, setCopied] = useState(false);

    const handleCopyTable = useCallback(async () => {
        const table = wrapperRef.current?.querySelector("table");
        if (!table) return;

        const html = buildWordTableHtml(table);
        const plain = buildPlainTableText(table);

        try {
            if (navigator.clipboard && "write" in navigator.clipboard && typeof ClipboardItem !== "undefined") {
                await navigator.clipboard.write([
                    new ClipboardItem({
                        "text/html": new Blob([html], { type: "text/html" }),
                        "text/plain": new Blob([plain], { type: "text/plain" }),
                    }),
                ]);
            } else {
                await navigator.clipboard.writeText(plain);
            }
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
        } catch (error) {
            console.error("Table copy failed:", error);
            try {
                await navigator.clipboard.writeText(plain);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
            } catch {
                toast.error("Impossible de copier le tableau.");
            }
        }
    }, []);

    return (
        <div className="chat-data-table-card" ref={wrapperRef}>
            <button type="button" className="chat-data-table-copy" onClick={handleCopyTable}>
                {copied ? <FaCheck className="w-3 h-3" /> : <FaCopy className="w-3 h-3" />}
                <span>{copied ? "Copié" : "Copier"}</span>
            </button>
            <div className="table-wrapper-modern">
                {children}
            </div>
        </div>
    );
};

// Tolerant JSON parse: strips // and /* */ comments and trailing commas
const tolerantJsonParse = (src: string): any | null => {
    try {
        return JSON.parse(src);
    } catch {
        try {
            const cleaned = src
                .replace(/\/\/[^\n\r]*/g, '')
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/,\s*([}\]])/g, '$1');
            return JSON.parse(cleaned);
        } catch {
            return null;
        }
    }
};

// Auto-detect chart type from a data array
const inferChartType = (data: any[], hintText: string = ''): 'line' | 'bar' | 'pie' => {
    const lower = hintText.toLowerCase();
    if (/\bpie\b|distribution|percentage|proportion|répartition|part\s+de/.test(lower)) return 'pie';
    if (/\bbar\b|comparison|comparaison|classement|ranking|top\s+\d/.test(lower)) return 'bar';
    if (/\bline\b|trend|tendance|over\s+time|evolution|évolution|timeline|historique/.test(lower)) return 'line';

    if (!data.length) return 'bar';
    const keys = Object.keys(data[0] || {});
    const nameKey = keys[0] || '';
    const sample = data[0]?.[nameKey];

    // Time series? → line
    if (typeof sample === 'string' && /\d{4}|jan|fév|feb|mar|avr|apr|mai|may|juin|jun|juil|jul|août|aug|sep|oct|nov|déc|dec|lun|mar|mer|jeu|ven|sam|dim/i.test(sample)) {
        return 'line';
    }
    // Small set with single value → pie
    if (data.length <= 7 && keys.length === 2) return 'pie';
    return 'bar';
};

// Auto-generate a short insight when LLM didn't provide one
const generateInsight = (type: string, data: any[], yKey: string): string | undefined => {
    if (!data.length) return undefined;
    const values = data.map(d => Number(d[yKey])).filter(v => Number.isFinite(v));
    if (values.length < 2) return undefined;

    if (type === 'line' || type === 'area') {
        const first = values[0];
        const last = values[values.length - 1];
        const delta = last - first;
        const pct = first !== 0 ? (delta / Math.abs(first)) * 100 : 0;
        if (Math.abs(pct) < 1) return 'Tendance stable sur la période.';
        const dir = delta >= 0 ? 'hausse' : 'baisse';
        return `Tendance à la ${dir} de ${Math.abs(pct).toFixed(1)}% entre le début et la fin de la période.`;
    }

    if (type === 'bar' || type === 'pie') {
        const maxIdx = values.indexOf(Math.max(...values));
        const nameKey = Object.keys(data[0])[0];
        const total = values.reduce((a, b) => a + b, 0);
        const share = total > 0 ? (values[maxIdx] / total) * 100 : 0;
        return `« ${data[maxIdx][nameKey]} » domine avec ${share.toFixed(1)}% du total.`;
    }
    return undefined;
};

// Function to detect chart data in a message — UPGRADED (title/insight/xKey/yKey aware)
const detectChartData = (text: string): ChartInfo[] | null => {
    const charts: ChartInfo[] = [];

    // Accept ```json / ```chart / ``` (with object-shape auto-detect inside)
    const fencePattern = /```(json|chart)?\s*([\s\S]*?)\s*```/g;
    const matches = Array.from(text.matchAll(fencePattern));

    for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        const body = match[2];
        const lang = match[1];

        // Only auto-detect on unlabelled fences if it really looks like chart JSON
        if (!lang && !/"\s*(type|data|chart)\s*"/.test(body)) continue;

        const parsed = tolerantJsonParse(body);
        if (!parsed) continue;

        let chart: ChartInfo | null = null;

        // Object with {type, data, title, insight, xKey, yKey}
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.data) && parsed.data.length > 0) {
            const allowed: Array<ChartInfo['type']> = ['line', 'bar', 'pie', 'area'];
            const rawType = String(parsed.type || parsed.chart || '').toLowerCase() as ChartInfo['type'];
            const matchIndex = match.index || 0;
            const ctxBefore = text.substring(Math.max(0, matchIndex - 500), matchIndex);
            const ctxTitle = parsed.title || parsed.name || '';
            const type = allowed.includes(rawType) ? rawType : inferChartType(parsed.data, ctxBefore + ' ' + ctxTitle);

            const keys = Object.keys(parsed.data[0] || {});
            const xKey = parsed.xKey || parsed.x || keys[0];
            const yKey = parsed.yKey || parsed.y || parsed.valueKey || keys[1] || keys[0];

            chart = {
                type,
                data: parsed.data,
                title: parsed.title,
                subtitle: parsed.subtitle,
                insight: parsed.insight || generateInsight(type, parsed.data, yKey),
                xKey,
                yKey,
                raw: match[0],
            };
        }
        // Array format — infer type from context
        else if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
            const matchIndex = match.index || 0;
            const ctxBefore = text.substring(Math.max(0, matchIndex - 500), matchIndex);
            const type = inferChartType(parsed, ctxBefore);
            const keys = Object.keys(parsed[0]);
            chart = {
                type,
                data: parsed,
                xKey: keys[0],
                yKey: keys[1] || keys[0],
                insight: generateInsight(type, parsed, keys[1] || keys[0]),
                raw: match[0],
            };
        }

        if (chart) charts.push(chart);
    }

    // Also try markdown tables (as before, but with insight)
    const tableMatches = Array.from(text.matchAll(/\|(.+)\|\n\|[-:\s|]+\|\n((?:\|.+\|\n?)+)/g));

    for (let i = 0; i < tableMatches.length; i++) {
        const m = tableMatches[i];
        const headers = m[1].split('|').map(h => h.trim()).filter(Boolean);
        const rows = m[2].trim().split('\n');

        const data = rows.map(row => {
            const values = row.split('|').map(v => v.trim()).filter(Boolean);
            const obj: any = {};
            headers.forEach((h, k) => {
                const value = values[k];
                const numValue = parseFloat(value);
                obj[h] = isNaN(numValue) ? value : numValue;
            });
            return obj;
        });

        if (data.length > 0) {
            const matchIndex = m.index || 0;
            const prevEnd = i > 0 ? (tableMatches[i - 1].index || 0) + tableMatches[i - 1][0].length : 0;
            const ctxSegment = text.substring(Math.max(prevEnd, matchIndex - 300), matchIndex);
            const type = inferChartType(data, ctxSegment);
            const xKey = headers[0];
            const yKey = headers[1] || headers[0];
            charts.push({
                type,
                data,
                xKey,
                yKey,
                insight: generateInsight(type, data, yKey),
            });
        }
    }

    return charts.length > 0 ? charts : null;
};

const renderTextWithInterleavedCharts = (
    text: string,
    chartInfos: ChartInfo[]
) => {
    // Same fence pattern as detectChartData so we stay in sync
    const jsonMatches = Array.from(
        text.matchAll(/```(json|chart)?\s*([\s\S]*?)\s*```/g)
    ).filter(m => {
        const lang = m[1];
        const body = m[2];
        // Only keep fences that are chart JSON (parsed & used)
        if (lang === 'json' || lang === 'chart') {
            const p = tolerantJsonParse(body);
            return p && (Array.isArray(p) || (p && Array.isArray(p.data)));
        }
        // Untagged fence w/ chart-like object
        return /"\s*(type|data|chart)\s*"/.test(body) && tolerantJsonParse(body);
    });

    const parts: React.ReactNode[] = [];
    let lastEnd = 0;

    const markdownComponents = {
        table: ({ node, ...props }: any) => (
            <ChatDataTable>
                <table {...props} />
            </ChatDataTable>
        ),
        code: ({ node, className, children, ...props }: any) => {
            const match = /language-(\w+)/.exec(className || '');
            return match ? (
                <CodeBlock className={className}>{children}</CodeBlock>
            ) : (
                <code className="inline-code-modern" {...props}>{children}</code>
            );
        },
        a: ({ href, children, ...props }: any) => (
            <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>
        ),
        blockquote: ({ node, ...props }: any) => (
            <blockquote className="blockquote-modern" {...props} />
        ),
        h1: ({ node, children, ...props }: any) => (
            <h1 className="heading-modern h1-modern" {...props}>{children}</h1>
        ),
        h2: ({ node, children, ...props }: any) => (
            <h2 className="heading-modern h2-modern" {...props}>{children}</h2>
        ),
        h3: ({ node, children, ...props }: any) => (
            <h3 className="heading-modern h3-modern" {...props}>{children}</h3>
        ),
        hr: ({ node, ...props }: any) => (
            <hr className="hr-modern" {...props} />
        ),
        p: ({ node, children, ...props }: any) => (
            <p className="paragraph-modern" {...props}>{children}</p>
        ),
        ul: ({ node, ...props }: any) => (
            <ul className="list-modern ul-modern" {...props} />
        ),
        ol: ({ node, ...props }: any) => (
            <ol className="list-modern ol-modern" {...props} />
        ),
        li: ({ node, children, ...props }: any) => (
            <li className="list-item-modern" {...props}>{children}</li>
        ),
        strong: ({ node, ...props }: any) => (
            <strong className="strong-modern" {...props} />
        ),
    };

    jsonMatches.forEach((match, idx) => {
        // Text segment before this chart
        const textBefore = text.substring(lastEnd, match.index!).trim();
        if (textBefore) {
            parts.push(
                <ReactMarkdown
                    key={`text-${idx}`}
                    remarkPlugins={[remarkGfm]}
                    components={markdownComponents}
                >
                    {normalizeNewlines(textBefore)}
                </ReactMarkdown>
            );
        }

        // Insert the corresponding chart at the correct position
        if (chartInfos[idx]) {
            const ci = chartInfos[idx];
            parts.push(
                <ChartRenderer
                    key={`chart-${idx}`}
                    type={ci.type}
                    data={ci.data}
                    title={ci.title}
                    subtitle={ci.subtitle}
                    insight={ci.insight}
                    xKey={ci.xKey}
                    yKey={ci.yKey}
                />
            );
        }

        lastEnd = match.index! + match[0].length;
    });

    // Remaining text after the last chart
    const textAfter = text.substring(lastEnd).trim();
    if (textAfter) {
        parts.push(
            <ReactMarkdown
                key="text-after"
                remarkPlugins={[remarkGfm]}
                components={markdownComponents}
            >
                {normalizeNewlines(textAfter)}
            </ReactMarkdown>
        );
    }

    return <>{parts}</>;
};

// Helper function to get file icon based on content type
const getFileIcon = (contentType: string, filename: string): string => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';

    if (contentType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
        return '🖼️';
    }
    if (contentType === 'application/pdf' || ext === 'pdf') {
        return '📄';
    }
    if (contentType.includes('word') || ['doc', 'docx'].includes(ext)) {
        return '📝';
    }
    if (contentType.includes('excel') || contentType.includes('spreadsheet') || ['xls', 'xlsx', 'csv'].includes(ext)) {
        return '📊';
    }
    if (contentType.includes('powerpoint') || contentType.includes('presentation') || ['ppt', 'pptx'].includes(ext)) {
        return '📽️';
    }
    if (contentType.startsWith('text/') || ['txt', 'md', 'json', 'xml'].includes(ext)) {
        return '📃';
    }
    if (contentType.includes('zip') || contentType.includes('archive') || ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
        return '🗜️';
    }
    return '📎';
};

// Helper function to format file size
const formatFileSize = (bytes?: number): string => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Helper function to normalize excessive newlines in text
const normalizeNewlines = (text: string): string => {
    return text
        // Ensure headers have proper blank line before them (required for markdown rendering)
        .replace(/([^\n])\n(#{1,6}\s)/g, '$1\n\n$2')
        // Replace 3+ consecutive newlines with 2 (preserve paragraph breaks for markdown)
        .replace(/\n{3,}/g, '\n\n')
        // Fix numbered lists where number is ALONE on a line (e.g., "1.\n  Title" -> "1. Title")
        // Only match if number+dot is followed by newline (not by content on same line)
        // And NOT if the next line starts with # (markdown header) or - or * (sub-bullets)
        .replace(/^(\d+[\.\)]\s*)\n\s*(?![#\-\*•])/gm, '$1')
        .trim();
};

// Helper function to get file type label
const getFileTypeLabel = (contentType: string, filename: string): string => {
    const t = getChatTranslations();
    const ext = filename.split('.').pop()?.toUpperCase() || '';

    if (contentType.startsWith('image/')) return 'Image';
    if (contentType === 'application/pdf') return 'PDF';
    if (contentType.includes('word')) return 'Word';
    if (contentType.includes('excel') || contentType.includes('spreadsheet')) return 'Excel';
    if (contentType.includes('powerpoint') || contentType.includes('presentation')) return 'PowerPoint';
    if (contentType.startsWith('text/')) return 'Texte';
    if (ext) return ext;
    return t.fileLabel;
};

// Custom theme with only RGB/HEX colors (PDF-safe)
const pdfSafeTheme: { [key: string]: React.CSSProperties } = {
    'code[class*="language-"]': {
        color: '#d4d4d4',
        background: '#1e1e1e',
        fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
        fontSize: '0.875rem',
        textAlign: 'left',
        whiteSpace: 'pre',
        wordSpacing: 'normal',
        wordBreak: 'normal',
        wordWrap: 'normal',
        lineHeight: '1.5',
        tabSize: '4',
        hyphens: 'none' as const,
    },
    'pre[class*="language-"]': {
        color: '#d4d4d4',
        background: '#1e1e1e',
        fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
        fontSize: '0.875rem',
        textAlign: 'left',
        whiteSpace: 'pre',
        wordSpacing: 'normal',
        wordBreak: 'normal',
        wordWrap: 'normal',
        lineHeight: '1.5',
        tabSize: '4',
        hyphens: 'none' as const,
        padding: '1em',
        margin: '0',
        overflow: 'auto',
    },
    'comment': { color: '#6A9955' },
    'prolog': { color: '#6A9955' },
    'doctype': { color: '#6A9955' },
    'cdata': { color: '#6A9955' },
    'punctuation': { color: '#d4d4d4' },
    'property': { color: '#9CDCFE' },
    'tag': { color: '#569CD6' },
    'boolean': { color: '#569CD6' },
    'number': { color: '#B5CEA8' },
    'constant': { color: '#9CDCFE' },
    'symbol': { color: '#9CDCFE' },
    'deleted': { color: '#CE9178' },
    'selector': { color: '#D7BA7D' },
    'attr-name': { color: '#9CDCFE' },
    'string': { color: '#CE9178' },
    'char': { color: '#CE9178' },
    'builtin': { color: '#4EC9B0' },
    'inserted': { color: '#B5CEA8' },
    'operator': { color: '#d4d4d4' },
    'entity': { color: '#569CD6' },
    'url': { color: '#CE9178' },
    'variable': { color: '#9CDCFE' },
    'atrule': { color: '#C586C0' },
    'attr-value': { color: '#CE9178' },
    'function': { color: '#DCDCAA' },
    'class-name': { color: '#4EC9B0' },
    'keyword': { color: '#569CD6' },
    'regex': { color: '#D16969' },
    'important': { color: '#569CD6', fontWeight: 'bold' },
    'bold': { fontWeight: 'bold' },
    'italic': { fontStyle: 'italic' },
};

const CodeBlock: React.FC<{ children: any; className?: string }> = ({
    children,
    className
}) => {
    const [copied, setCopied] = useState(false);
    const [downloaded, setDownloaded] = useState(false);

    const handleCopy = () => {
        const code = String(children).replace(/\n$/, '');
        navigator.clipboard.writeText(code).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    // 🆕 Download handler - plain code file
    const handleDownload = () => {
        const code = String(children).replace(/\n$/, '');
        const match = /language-(\w+)/.exec(className || '');
        const language = match ? match[1] : 'txt';

        // Map language names to proper file extensions
        const extensionMap: { [key: string]: string } = {
            'javascript': 'js',
            'typescript': 'ts',
            'typescriptreact': 'tsx',
            'javascriptreact': 'jsx',
            'python': 'py',
            'java': 'java',
            'csharp': 'cs',
            'cpp': 'cpp',
            'c': 'c',
            'php': 'php',
            'ruby': 'rb',
            'go': 'go',
            'rust': 'rs',
            'swift': 'swift',
            'kotlin': 'kt',
            'scala': 'scala',
            'html': 'html',
            'css': 'css',
            'scss': 'scss',
            'json': 'json',
            'xml': 'xml',
            'yaml': 'yaml',
            'yml': 'yml',
            'markdown': 'md',
            'sql': 'sql',
            'bash': 'sh',
            'shell': 'sh',
            'powershell': 'ps1',
            'text': 'txt',
        };

        const extension = extensionMap[language.toLowerCase()] || 'txt';

        // Download as plain text file
        const blob = new Blob([code], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `code.${extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        setDownloaded(true);
        setTimeout(() => setDownloaded(false), 2000);
    };

    const match = /language-(\w+)/.exec(className || '');
    const language = match ? match[1] : 'text';
    const isCodeBlock = className?.includes('language-');

    if (!isCodeBlock) {
        return (
            <code
                className="px-1.5 py-0.5 rounded text-sm"
                style={{
                    backgroundColor: '#1e1e1e',
                    color: '#d4d4d4'
                }}
            >
                {children}
            </code>
        );
    }

    const t = getChatTranslations(language);

    return (
        <div className="relative group my-4 rounded-lg overflow-hidden">
            {/* Language badge */}
            <div className="code-block-header">
                <span className="code-block-language-badge">
                    {language}
                </span>
                <div className="code-block-actions">
                    {/* Copy button */}
                    <button
                        className="code-block-btn"
                        onClick={handleCopy}
                        title={copied ? t.copiedTitle : t.copyCodeTitle}
                    >
                        {copied ? (
                            <>
                                <FaCheck className="w-3 h-3" />
                                <span>{t.copiedTitle}</span>
                            </>
                        ) : (
                            <>
                                <FaCopy className="w-3 h-3" />
                                <span>{t.copyLabel}</span>
                            </>
                        )}
                    </button>

                    {/* Download button */}
                    <button
                        className="code-block-btn"
                        onClick={handleDownload}
                        title={downloaded ? t.downloadedTitle : t.downloadCodeTitle}
                    >
                        {downloaded ? (
                            <>
                                <FaCheck className="w-3 h-3" />
                                <span>{t.downloadedTitle}</span>
                            </>
                        ) : (
                            <>
                                <FaDownload className="w-3 h-3" />
                                <span>{t.downloadLabel}</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Code with syntax highlighting - PDF safe */}
            <SyntaxHighlighter
                language={language}
                style={pdfSafeTheme}
                customStyle={{
                    margin: 0,
                    padding: '1rem',
                    fontSize: '0.875rem',
                    lineHeight: '1.5',
                    backgroundColor: '#1e1e1e',
                }}
                showLineNumbers={true}
                wrapLines={true}
                lineNumberStyle={{
                    color: '#858585',
                    paddingRight: '1em',
                    userSelect: 'none',
                }}
            >
                {String(children).replace(/\n$/, '')}
            </SyntaxHighlighter>
        </div>
    );
};

// 🆕 Helper function for HTML escaping
function escapeHtml(text: string): string {
    const map: { [key: string]: string } = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
}

// ── Professional Chart Helpers ──────────────────────────────────────
const formatNumber = (value: number): string => {
    if (Math.abs(value) >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return value.toLocaleString();
};

const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="chart-tooltip-pro">
            <div className="chart-tooltip-label">{label}</div>
            {payload.map((entry: any, i: number) => (
                <div key={i} className="chart-tooltip-row">
                    <span className="chart-tooltip-dot" style={{ background: entry.color }} />
                    <span className="chart-tooltip-name">{entry.name}</span>
                    <span className="chart-tooltip-value">{formatNumber(entry.value)}</span>
                </div>
            ))}
        </div>
    );
};

const PieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const item = payload[0];
    return (
        <div className="chart-tooltip-pro">
            <div className="chart-tooltip-row">
                <span className="chart-tooltip-dot" style={{ background: item.payload.fill }} />
                <span className="chart-tooltip-name">{item.name}</span>
                <span className="chart-tooltip-value">{formatNumber(item.value)}</span>
            </div>
        </div>
    );
};

const renderPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }: any) => {
    const RADIAN = Math.PI / 180;
    const radius = outerRadius + 28;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    if (percent < 0.04) return null;
    return (
        <text x={x} y={y} fill="#374151" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={12} fontWeight={500}>
            {`${name} ${(percent * 100).toFixed(0)}%`}
        </text>
    );
};

// ── Chart Renderer Component (Premium SaaS-grade) ──────────────────
type ChartRendererProps = {
    type: ChartInfo['type'];
    data: any[];
    title?: string;
    subtitle?: string;
    insight?: string;
    xKey?: string;
    yKey?: string;
};

const TYPE_LABEL: Record<string, string> = {
    line: 'Ligne',
    area: 'Aire',
    bar: 'Barres',
    pie: 'Camembert',
};

const downloadChartPNG = async (container: HTMLElement | null, filename: string) => {
    if (!container) return;
    // Capture the chart body (recharts svg + everything inside the card body)
    // as a bitmap. html-to-image handles SVG, computed styles, and gradients
    // properly — far more reliable than serializing the raw <svg> ourselves,
    // which previously picked up an icon SVG and produced a tiny garbage PNG.
    const body = container.querySelector<HTMLElement>('.chart-card-body') || container;
    try {
        const { toPng } = await import('html-to-image');
        const dataUrl = await toPng(body, {
            backgroundColor: '#ffffff',
            pixelRatio: 2,
            cacheBust: true,
        });
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.click();
    } catch (err) {
        console.error('Chart PNG export failed:', err);
    }
};

const downloadChartCSV = (data: any[], filename: string) => {
    if (!data || !data.length) return;
    const keys = Object.keys(data[0]);
    const rows = [keys.join(',')];
    data.forEach(row => {
        rows.push(keys.map(k => {
            const v = row[k];
            const s = v == null ? '' : String(v);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        }).join(','));
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
};

const ChartRenderer: React.FC<ChartRendererProps> = ({ type: initialType, data, title, subtitle, insight, xKey, yKey }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [type, setType] = useState<ChartInfo['type']>(initialType);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => setMounted(true), 30);
        return () => clearTimeout(t);
    }, []);

    if (!data || data.length === 0) return null;

    const keys = Object.keys(data[0]);
    const nameKey = xKey && keys.includes(xKey) ? xKey : keys[0];
    const primaryYKey = yKey && keys.includes(yKey) ? yKey : keys[1] || keys[0];
    const valueKeys = keys.filter(k => k !== nameKey).length > 0 ? keys.filter(k => k !== nameKey) : [primaryYKey];

    const canSwitch = type === 'line' || type === 'area' || type === 'bar';
    const slug = (title || 'chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'chart';

    // --- Card shell (header / chart body / insight / actions) ---
    const Header = (
        <div className="chart-card-header">
            <div className="chart-card-title-wrap">
                {title && <div className="chart-card-title">{title}</div>}
                {subtitle && <div className="chart-card-subtitle">{subtitle}</div>}
            </div>
            <div className="chart-card-actions">
                <span className="chart-type-badge" aria-label={`Type : ${TYPE_LABEL[type]}`}>
                    <span className="chart-type-dot" />
                    {TYPE_LABEL[type] || type}
                </span>
                {canSwitch && (
                    <button
                        className="chart-action-btn"
                        onClick={() => setType(type === 'bar' ? 'line' : 'bar')}
                        title={type === 'bar' ? 'Voir en courbe' : 'Voir en barres'}
                        aria-label="Changer le type de graphique"
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 3v18h18"/>
                            <path d="M7 16l4-4 4 2 5-6"/>
                        </svg>
                    </button>
                )}
                <button
                    className="chart-action-btn"
                    onClick={() => downloadChartPNG(containerRef.current, `${slug}.png`)}
                    title="Télécharger en PNG"
                    aria-label="Télécharger en PNG"
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="7 10 12 15 17 10"/>
                        <line x1="12" y1="15" x2="12" y2="3"/>
                    </svg>
                </button>
                <button
                    className="chart-action-btn"
                    onClick={() => downloadChartCSV(data, `${slug}.csv`)}
                    title="Télécharger les données (CSV)"
                    aria-label="Télécharger les données"
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="9" y1="13" x2="15" y2="13"/>
                        <line x1="9" y1="17" x2="15" y2="17"/>
                    </svg>
                </button>
            </div>
        </div>
    );

    const Footer = insight ? (
        <div className="chart-card-insight">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18h6"/>
                <path d="M10 22h4"/>
                <path d="M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2z"/>
            </svg>
            <span>{insight}</span>
        </div>
    ) : null;

    // ── Pie Chart ──
    if (type === 'pie') {
        const pieData = data.map(item => ({
            name: item[nameKey],
            value: typeof item[primaryYKey] === 'number' ? item[primaryYKey] : parseFloat(item[primaryYKey]) || 0,
        }));

        return (
            <div className={`chart-container-modern chart-card chart-card-pie ${mounted ? 'chart-card-mounted' : ''}`} ref={containerRef}>
                {Header}
                <div className="chart-card-body">
                    <ResponsiveContainer width="100%" height={360}>
                        <PieChart>
                            <defs>
                                {pieData.map((_e, i) => (
                                    <linearGradient key={`pieGrad-${i}`} id={`pieGradient-${i}`} x1="0" y1="0" x2="1" y2="1">
                                        <stop offset="0%" stopColor={CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={1} />
                                        <stop offset="100%" stopColor={CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={0.78} />
                                    </linearGradient>
                                ))}
                            </defs>
                            <Pie
                                data={pieData}
                                cx="50%"
                                cy="48%"
                                labelLine={true}
                                label={renderPieLabel}
                                outerRadius={110}
                                innerRadius={62}
                                dataKey="value"
                                stroke="#ffffff"
                                strokeWidth={2}
                                paddingAngle={3}
                                animationDuration={900}
                                animationBegin={80}
                            >
                                {pieData.map((_entry, index) => (
                                    <Cell key={`cell-${index}`} fill={`url(#pieGradient-${index})`} />
                                ))}
                            </Pie>
                            <Tooltip content={<PieTooltip />} />
                            <Legend
                                layout="horizontal"
                                verticalAlign="bottom"
                                iconType="circle"
                                iconSize={8}
                                formatter={(value: string) => <span style={{ color: 'var(--chart-legend, #4B5563)', fontSize: 13, fontWeight: 500 }}>{value}</span>}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                {Footer}
            </div>
        );
    }

    // ── Line / Area Chart ──
    if (type === 'line' || type === 'area') {
        return (
            <div className={`chart-container-modern chart-card chart-card-line ${mounted ? 'chart-card-mounted' : ''}`} ref={containerRef}>
                {Header}
                <div className="chart-card-body">
                    <ResponsiveContainer width="100%" height={360}>
                        <AreaChart data={data} margin={{ top: 16, right: 20, left: 8, bottom: 10 }}>
                            <defs>
                                {valueKeys.map((key, index) => (
                                    <linearGradient key={`grad-${key}`} id={`gradient-${index}`} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor={CHART_COLORS[index % CHART_COLORS.length]} stopOpacity={0.38} />
                                        <stop offset="95%" stopColor={CHART_COLORS[index % CHART_COLORS.length]} stopOpacity={0.02} />
                                    </linearGradient>
                                ))}
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                            <XAxis
                                dataKey={nameKey}
                                stroke="currentColor"
                                tick={{ fontSize: 11.5, fill: 'currentColor', opacity: 0.72 }}
                                axisLine={{ stroke: 'currentColor', strokeOpacity: 0.12 }}
                                tickLine={false}
                                angle={data.length > 8 ? -35 : 0}
                                textAnchor={data.length > 8 ? 'end' : 'middle'}
                                interval={0}
                                height={data.length > 8 ? 60 : 34}
                            />
                            <YAxis
                                stroke="currentColor"
                                tick={{ fontSize: 11.5, fill: 'currentColor', opacity: 0.72 }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={formatNumber}
                                width={52}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'var(--brand-primary, #C43A92)', strokeOpacity: 0.3, strokeWidth: 1.5 }} />
                            <Legend
                                layout="horizontal"
                                verticalAlign="bottom"
                                height={30}
                                iconType="circle"
                                iconSize={8}
                                formatter={(value: string) => <span style={{ color: 'var(--chart-legend, #4B5563)', fontSize: 13, fontWeight: 500 }}>{value}</span>}
                            />
                            {valueKeys.map((key, index) => (
                                <Area
                                    key={key}
                                    type="monotone"
                                    dataKey={key}
                                    stroke={CHART_COLORS[index % CHART_COLORS.length]}
                                    strokeWidth={2.5}
                                    fill={`url(#gradient-${index})`}
                                    dot={{ fill: '#fff', stroke: CHART_COLORS[index % CHART_COLORS.length], strokeWidth: 2, r: 3.5 }}
                                    activeDot={{ r: 6, stroke: CHART_COLORS[index % CHART_COLORS.length], strokeWidth: 2.5, fill: '#fff' }}
                                    animationDuration={900}
                                />
                            ))}
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                {Footer}
            </div>
        );
    }

    // ── Bar Chart (default) ──
    return (
        <div className={`chart-container-modern chart-card chart-card-bar ${mounted ? 'chart-card-mounted' : ''}`} ref={containerRef}>
            {Header}
            <div className="chart-card-body">
                <ResponsiveContainer width="100%" height={360}>
                    <BarChart data={data} margin={{ top: 16, right: 20, left: 8, bottom: 10 }} barCategoryGap="25%">
                        <defs>
                            {valueKeys.map((key, index) => (
                                <linearGradient key={`barGrad-${key}`} id={`barGradient-${index}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={CHART_COLORS[index % CHART_COLORS.length]} stopOpacity={1} />
                                    <stop offset="100%" stopColor={CHART_COLORS[index % CHART_COLORS.length]} stopOpacity={0.72} />
                                </linearGradient>
                            ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                        <XAxis
                            dataKey={nameKey}
                            stroke="currentColor"
                            tick={{ fontSize: 11.5, fill: 'currentColor', opacity: 0.72 }}
                            axisLine={{ stroke: 'currentColor', strokeOpacity: 0.12 }}
                            tickLine={false}
                            angle={data.length > 6 ? -35 : 0}
                            textAnchor={data.length > 6 ? 'end' : 'middle'}
                            interval={0}
                            height={data.length > 6 ? 60 : 34}
                        />
                        <YAxis
                            stroke="currentColor"
                            tick={{ fontSize: 11.5, fill: 'currentColor', opacity: 0.72 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={formatNumber}
                            width={52}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(196, 58, 146, 0.06)' }} />
                        <Legend
                            layout="horizontal"
                            iconType="circle"
                            iconSize={8}
                            formatter={(value: string) => <span style={{ color: 'var(--chart-legend, #4B5563)', fontSize: 13, fontWeight: 500 }}>{value}</span>}
                        />
                        {valueKeys.map((key, index) => (
                            <Bar
                                key={key}
                                dataKey={key}
                                fill={`url(#barGradient-${index})`}
                                radius={[8, 8, 0, 0]}
                                animationDuration={900}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            </div>
            {Footer}
        </div>
    );
};



// File Attachment Card Component
interface FileAttachmentCardProps {
    file: FileAttachment;
    workspaceId: string | null;
    isUserMessage?: boolean;
}

const FileAttachmentCard: React.FC<FileAttachmentCardProps> = ({ file, workspaceId, isUserMessage }) => {
    const t = getChatTranslations();
    // Create a temporary File object for the icon
    const tempFile = new File([], file.filename, { type: file.content_type });

    return (
        <div
            style={{
                paddingLeft: 12,
                paddingRight: 12,
                paddingTop: 8,
                paddingBottom: 8,
                background: "white",
                borderRadius: 12,
                outline: "1px #F0F0F0 solid",
                outlineOffset: "-1px",
                justifyContent: "flex-start",
                alignItems: "center",
                gap: 12,
                display: "inline-flex",
            }}
        >
            <div style={{ justifyContent: "flex-start", alignItems: "center", gap: 4, display: "flex" }}>
                <div
                    style={{
                        width: 36,
                        height: 36,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                    }}
                >
                    <FileIcon type={mapToUntitledType(tempFile)} size={28} />
                </div>
                <div
                    style={{
                        flexDirection: "column",
                        justifyContent: "flex-start",
                        alignItems: "flex-start",
                        gap: 4,
                        display: "inline-flex",
                    }}
                >
                    <div
                        style={{
                            width: 220,
                            color: "#454545",
                            fontSize: 14,
                            fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial',
                            fontWeight: 500,
                            wordWrap: "break-word",
                        }}
                    >
                        {file.filename}
                    </div>
                    <div
                        style={{
                            alignSelf: "stretch",
                            color: "#8C8C8C",
                            fontSize: 12,
                            fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial',
                            fontWeight: 500,
                            wordWrap: "break-word",
                        }}
                    >
                        {formatFileSize(file.size)}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Stars Icon Component for LLM selector
const StarsIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"
        className={className}>
        <g clipPath="url(#clip0_1387_6776)">
            <path
                d="M10.832 5.83333C11.2655 5.7185 11.6882 5.56626 12.0954 5.37833C12.8545 5.01333 13.3404 4.5325 13.7095 3.76833C13.882 3.41167 14.0279 2.995 14.1654 2.5C14.3029 2.99583 14.4487 3.4125 14.6212 3.7675C14.9904 4.5325 15.4762 5.01333 16.2354 5.37833C16.5904 5.54917 17.0062 5.695 17.4987 5.83333C17.0652 5.94843 16.6425 6.10095 16.2354 6.28917C15.4762 6.65417 14.9904 7.135 14.6212 7.89917C14.4315 8.30714 14.279 8.73135 14.1654 9.16667C14.0279 8.67167 13.882 8.25417 13.7095 7.89917C13.3404 7.13417 12.8545 6.65417 12.0954 6.28917C11.6887 6.09975 11.2659 5.94719 10.832 5.83333Z"
                stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path
                d="M2.5 11.6668C2.9648 11.5381 3.42408 11.3902 3.87667 11.2235C5.995 10.4293 7.0875 9.3585 7.89 7.2185C8.05786 6.7635 8.20578 6.30139 8.33333 5.8335C8.46089 6.30139 8.60881 6.7635 8.77667 7.2185C9.57917 9.35766 10.6725 10.4293 12.79 11.2235C13.2067 11.3791 13.6656 11.5268 14.1667 11.6668C13.7019 11.7956 13.2426 11.9435 12.79 12.1102C10.6717 12.9043 9.57833 13.9752 8.77667 16.1152C8.60881 16.5702 8.46089 17.0323 8.33333 17.5002C8.20578 17.0323 8.05786 16.5702 7.89 16.1152C7.0875 13.9752 5.99417 12.9043 3.87667 12.1102C3.42408 11.9435 2.9648 11.7956 2.5 11.6668Z"
                stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1387_6776">
                <rect width="20" height="20" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Chevron Down Icon
const ChevronDownIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"
        className={className}>
        <g clipPath="url(#clip0_1408_2593)">
            <path d="M5 7.5L10 12.5L15 7.5" stroke="#262626" strokeWidth="1.5" strokeLinecap="round"
                strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1408_2593">
                <rect width="20" height="20" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Three Dots Vertical Icon
const ThreeDotsIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className={className}>
        <circle cx="12" cy="5" r="1.5" fill="#BFBFBF" />
        <circle cx="12" cy="12" r="1.5" fill="#BFBFBF" />
        <circle cx="12" cy="19" r="1.5" fill="#BFBFBF" />
    </svg>
);

// Plus Icon Component
const PlusIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// Create Agent Icon
const CreateAgentIcon: React.FC = () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M10 4V16M4 10H16" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// Add Files Icon
const AddFilesIcon: React.FC = () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path
            d="M11.67 2.5H5.83C5.39 2.5 4.97 2.67 4.66 2.98C4.35 3.29 4.17 3.72 4.17 4.17V15.83C4.17 16.28 4.35 16.71 4.66 17.02C4.97 17.33 5.39 17.5 5.83 17.5H14.17C14.61 17.5 15.03 17.33 15.34 17.02C15.65 16.71 15.83 16.28 15.83 15.83V6.67L11.67 2.5Z"
            stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M11.67 2.5V6.67H15.83" stroke="#595959" strokeWidth="1.5" strokeLinecap="round"
            strokeLinejoin="round" />
        <path d="M10 10V14.17" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7.92 12.08H12.08" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// Web Search Icon
const WebSearchIcon: React.FC<{ active?: boolean }> = ({ active }) => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <circle cx="10" cy="10" r="7.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
        <path d="M2.5 10H17.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
        <path
            d="M10 2.5C11.93 4.63 13.04 7.25 13.17 10C13.04 12.75 11.93 15.37 10 17.5C8.07 15.37 6.96 12.75 6.83 10C6.96 7.25 8.07 4.63 10 2.5Z"
            stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
    </svg>
);

// Code Integrator Icon
const CodeIntegratorIcon: React.FC<{ active?: boolean }> = ({ active }) => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <rect x="2.5" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5" />
        <rect x="14.17" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5" />
        <rect x="8.33" y="3.33" width="3.33" height="13.33" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5" />
    </svg>
);

// Integrations Grid Icon
const IntegrationsGridIcon: React.FC = () => (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <rect x="3" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="3" y="13" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M16 13V19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M13 16H19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

// Microphone Icon for input
const MicrophoneIcon: React.FC = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path d="M12 2C10.9 2 10 2.9 10 4V12C10 13.1 10.9 14 12 14C13.1 14 14 13.1 14 12V4C14 2.9 13.1 2 12 2Z"
            stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M17 10V12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12V10" stroke="#595959" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 17V21" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 21H16" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
// Après les autres définitions de composants (après MicrophoneIcon, SendIcon)
// et AVANT export default function ChatInterface

type Integration = 'teams' | 'github' | 'slack' | 'outlook' | 'sharepoint';




// Send Icon
const SendIcon: React.FC = () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 15.25V4.75" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
        <path d="M5.75 9L10 4.75L14.25 9" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export default function ChatInterface({
    agentId: initialAgentId,
    onSendFromDashboard,
    initialPrompt,
    conversationId,
    onConversationCreated,
    workspaceId,
    workspaceName = "", // valeur par défaut
    workspaceNameFromParent,                   // ← nouveau prop
    onConversationDeleted,
    headerSlot,              // ← nouveau callback
    initialWebSearch = false,
    initialCodeIntegrator = false,
    initialFile = null,
    initialModelId,
    hideHeader = false,
    onPromptHandled,
    initialWorkspaceFiles = false,
    initialGithubMcp = false,
    initialOutlookMcp = false,
    initialTeamsMcp = false,
    initialSharePointMcp = false,
    initialGithubRepoUrl = ""
}: ChatInterfaceProps & { onPromptHandled?: () => void }) {

    const { userId, isAuthenticated, token: kcToken } = useKeycloakUser();
    const { branding } = useBranding();
    const { hasFeature } = usePlatformAccess();
    const canCreateAgent = hasFeature("agent_creation");
    const brandedChatIconUrl = branding.icon_url || null;
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = getChatTranslations(currentLanguage);

    const INTEGRATION_CONFIG: Record<Integration, { label: string; url: string; content: JSX.Element }> = {
        github: {
            label: (t as any).githubLabel,
            url: "https://github.com",
            content: (
                <img
                    src={githubIcon}
                    alt="GitHub"
                    width={32}
                    height={32}
                    style={{ display: 'block' }}
                />
            )
        },
        outlook: {
            label: (t as any).outlookLabel,
            url: "https://outlook.live.com",
            content: (
                <img
                    src={outlookIcon}
                    alt="Microsoft Outlook"
                    width={32}
                    height={32}
                    style={{ display: 'block' }}
                />
            )
        },
        slack: {
            label: (t as any).slackLabel,
            url: "https://slack.com",
            content: (
                <img
                    src={slackIcon}
                    alt="Slack"
                    width={32}
                    height={32}
                    style={{ display: 'block' }}
                />
            )
        },
        sharepoint: {
            label: (t as any).sharepointLabel,
            url: "https://sharepoint.com",
            content: (
                <img
                    src={sharepointIcon}
                    alt="Microsoft SharePoint"
                    width={32}
                    height={32}
                    style={{ display: 'block' }}
                />
            )
        },
        teams: {
            label: (t as any).teamsLabel,
            url: "https://teams.microsoft.com",
            content: (
                <img
                    src={teamsIcon}
                    alt="Microsoft Teams"
                    width={32}
                    height={32}
                    style={{ display: 'block' }}
                />
            )
        },
    };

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

    const [agents, setAgents] = useState<Agent[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string | null>(
        initialAgentId ? String(initialAgentId) : null
    );
    const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
    const [hasUserSelectedLLM, setHasUserSelectedLLM] = useState(false);

    const [llms, setLlms] = useState<LLM[]>([]);
    const [selectedLLM, setSelectedLLM] = useState<string | null>(initialModelId || "Qwen/Qwen3-30B-A3B-Instruct-2507");

    const [messages, setMessages] = useState<Message[]>([]);

    // Realtime Voice Chat hook
    const {
        isVoiceActive,
        userTranscript,
        aiTranscript,
        isAiSpeaking,
        startVoice,
        stopVoice,
    } = useRealtimeVoice({
        onVoiceMessage: (role, text) => {
            setMessages((prev) => [...prev, { from: role, text }]);
        },
        onConversationCreated: (convId) => {
            if (onConversationCreated) {
                onConversationCreated(convId);
            }
        }
    });
    const [isVoiceOverlayOpen, setIsVoiceOverlayOpen] = useState(false);

    const [input, setInput] = useState("");
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; hasSelection: boolean } | null>(null);
    const navigate = useNavigate();
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isAssistantTyping, setIsAssistantTyping] = useState(false);
    const [isStreaming, setIsStreaming] = useState(false);
    const [isLoadingMessages, setIsLoadingMessages] = useState(!!conversationId);

    // Live activity tracking
    interface TrackedStep {
        id: string;
        name: string;
        label: string;
        status: "running" | "done" | "error";
        duration_ms?: number;
        detail?: string;
        sources?: { url: string; title: string }[];
    }
    const [activitySteps, setActivitySteps] = useState<TrackedStep[]>([]);
    const [showActivity, setShowActivity] = useState(true);

    // Report generation state
    const [isGeneratingReport, setIsGeneratingReport] = useState(false);

    // Quota indicator refresh trigger
    const [quotaRefresh, setQuotaRefresh] = useState(0);
    const [quotaExceeded, setQuotaExceeded] = useState(false);
    const handleQuotaChange = useCallback((pct: number) => setQuotaExceeded(pct >= 100), []);

    // Smart Tool Suggestion state
    const [pendingSuggestions, setPendingSuggestions] = useState<ToolSuggestion[]>([]);
    const [pendingSuggestionMessage, setPendingSuggestionMessage] = useState<string>("");
    const [pendingSuggestionFile, setPendingSuggestionFile] = useState<File | null>(null);

    // GitHub integration modal state
    const [isGitHubModalOpen, setIsGitHubModalOpen] = useState(false);
    const [gitHubActiveTab, setGitHubActiveTab] = useState<'analyze' | 'pr' | 'mcp'>('analyze');
    const [gitHubPrTitle, setGitHubPrTitle] = useState("");
    const [gitHubPrHead, setGitHubPrHead] = useState("");
    const [gitHubPrBase, setGitHubPrBase] = useState("main");
    const [gitHubPrBody, setGitHubPrBody] = useState("");
    const [isGitHubActionLoading, setIsGitHubActionLoading] = useState(false);

    // SharePoint folder analysis modal state
    const [isSharePointModalOpen, setIsSharePointModalOpen] = useState(false);
    const [sharePointFolderUrl, setSharePointFolderUrl] = useState("");
    const [isAnalyzingSharePoint, setIsAnalyzingSharePoint] = useState(false);
    const [sharePointActiveTab, setSharePointActiveTab] = useState<'analyze' | 'mcp'>('analyze');

    // Teams message modal state
    const [isTeamsModalOpen, setIsTeamsModalOpen] = useState(false);
    const [teamsTeamId, setTeamsTeamId] = useState("");
    const [teamsChannelId, setTeamsChannelId] = useState("");
    const [teamsMessage, setTeamsMessage] = useState("");
    const [teamsSubject, setTeamsSubject] = useState("");
    const [teamsActiveTab, setTeamsActiveTab] = useState<'message' | 'mcp'>('message');
    const [isSendingToTeams, setIsSendingToTeams] = useState(false);

    // Outlook email compose modal state
    const [isOutlookModalOpen, setIsOutlookModalOpen] = useState(false);
    const [outlookTo, setOutlookTo] = useState("");
    const [outlookCc, setOutlookCc] = useState("");
    const [outlookSubject, setOutlookSubject] = useState("");
    const [outlookBody, setOutlookBody] = useState("");
    const [outlookActiveTab, setOutlookActiveTab] = useState<'email' | 'mcp'>('email');
    const [isSendingOutlook, setIsSendingOutlook] = useState(false);

    // Slack message modal state
    const [isSlackModalOpen, setIsSlackModalOpen] = useState(false);
    const [slackChannel, setSlackChannel] = useState("");
    const [slackMessage, setSlackMessage] = useState("");
    const [isSendingToSlack, setIsSendingToSlack] = useState(false);

    const [activeConversationId, setActiveConversationId] = useState<string | null>(
        conversationId || null
    );
    // Skip reload for conversations just created by handleSend (tracks conv ID, not a boolean)
    const skipNextLoadRef = useRef<string | null>(null);
    // Keep a ref to always have the latest onConversationCreated callback (avoids stale closures)
    const onConversationCreatedRef = useRef(onConversationCreated);
    useEffect(() => { onConversationCreatedRef.current = onConversationCreated; });
    // Nom d’espace affiché : priorité au nom réel passé par le parent
    const displayedWorkspaceName = workspaceNameFromParent || workspaceName || t.workspaceFallback;

    // NEW: local workspace id that can be auto-created from backend
    const [effectiveWorkspaceId, setEffectiveWorkspaceId] = useState<string | null>(
        workspaceId || null
    );

    // Sync effectiveWorkspaceId with workspaceId prop when it changes
    useEffect(() => {
        if (workspaceId) {
            setEffectiveWorkspaceId(workspaceId);
        }
    }, [workspaceId]);

    // File upload states - Updated for workspace upload
    const [selectedFile, setSelectedFile] = useState<File | null>(initialFile);
    const [isUploading, setIsUploading] = useState(false);

    // Profile image for the current user (used in user message bubbles)
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [userProfile, setUserProfile] = useState<{
        firstName?: string;
        lastName?: string;
    }>({});

    const getInitialsFromName = () => {
        if (!userProfile.firstName && !userProfile.lastName) return 'U';
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase() || 'U';
    };
    const initials = useMemo(() => getInitialsFromName(), [userProfile.firstName, userProfile.lastName]);

    // Dynamic time-based greeting
    const dynamicGreeting = useMemo(
        () => getTimeBasedGreeting(currentLanguage, userProfile.firstName),
        [currentLanguage, userProfile.firstName]
    );
    const [streamedGreetingSubtitle, setStreamedGreetingSubtitle] = useState("");

    useEffect(() => {
        if (messages.length > 0) {
            setStreamedGreetingSubtitle("");
            return;
        }

        setStreamedGreetingSubtitle("");
        let index = 0;
        const subtitle = dynamicGreeting.subtitle;
        const interval = window.setInterval(() => {
            index += 1;
            setStreamedGreetingSubtitle(subtitle.slice(0, index));
            if (index >= subtitle.length) {
                window.clearInterval(interval);
            }
        }, 34);

        return () => window.clearInterval(interval);
    }, [dynamicGreeting.subtitle, messages.length]);

    const fetchUserProfile = useCallback(async () => {
        if (!isAuthenticated || !userId) return;
        try {
            const data = await getUser(userId);
            setUserProfile({
                firstName: data.first_name,
                lastName: data.last_name,
            });
            setProfileImage((data as any).profile_image_url || null);
        } catch (err) {
            console.error("ChatInterface: failed to fetch user profile", err);
        }
    }, [userId, isAuthenticated]);

    useEffect(() => {
        fetchUserProfile();
    }, [fetchUserProfile]);

    // Try to dynamically import file-icons component for nicer icons

    const renderFileIcon = (file?: File | null) => {
        if (!file) {
            return <span style={{ fontSize: 20 }}>📎</span>;
        }

        return (
            <FileIcon
                type={mapToUntitledType(file)}
                size={28}
            />
        );
    };


    // Plus menu and options states
    const [showPlusMenu, setShowPlusMenu] = useState(false);
    const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
    const [workspaceSearch, setWorkspaceSearch] = useState("");
    const [workspaceOptions, setWorkspaceOptions] = useState<WorkspaceOption[]>([]);
    const [isLoadingWorkspaceOptions, setIsLoadingWorkspaceOptions] = useState(false);
    const [showIntegrationsMenu, setShowIntegrationsMenu] = useState(false);
    const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(initialWebSearch);
    const [codeIntegratorEnabled, setCodeIntegratorEnabled] = useState<boolean>(initialCodeIntegrator);
    const [enableWorkspaceFiles, setEnableWorkspaceFiles] = useState<boolean>(
        initialWorkspaceFiles || Boolean(workspaceId)
    );
    const [enableGithubMcp, setEnableGithubMcp] = useState<boolean>(initialGithubMcp);
    const [enableOutlookMcp, setEnableOutlookMcp] = useState<boolean>(initialOutlookMcp);
    const [enableTeamsMcp, setEnableTeamsMcp] = useState<boolean>(initialTeamsMcp);
    const [enableSharePointMcp, setEnableSharePointMcp] = useState<boolean>(initialSharePointMcp);
    const [gitHubRepoUrl, setGitHubRepoUrl] = useState<string>(initialGithubRepoUrl || "");
    const [isFocusMode, setIsFocusMode] = useState(false);

    const selectedWorkspaceOption = useMemo(
        () => workspaceOptions.find((workspace) => String(workspace.id) === String(effectiveWorkspaceId)),
        [workspaceOptions, effectiveWorkspaceId]
    );

    const selectedWorkspaceName = selectedWorkspaceOption?.name || displayedWorkspaceName;

    useEffect(() => {
        if (!isFocusMode) return;
        const handleEscapeFocus = (event: globalThis.KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsFocusMode(false);
            }
        };
        window.addEventListener("keydown", handleEscapeFocus);
        return () => window.removeEventListener("keydown", handleEscapeFocus);
    }, [isFocusMode]);

    useEffect(() => {
        document.documentElement.classList.toggle("chat-focus-active", isFocusMode);
        return () => {
            document.documentElement.classList.remove("chat-focus-active");
        };
    }, [isFocusMode]);

    const filteredWorkspaceOptions = useMemo(() => {
        const query = workspaceSearch.trim().toLowerCase();
        if (!query) return workspaceOptions;
        return workspaceOptions.filter((workspace) => {
            const name = workspace.name?.toLowerCase() || "";
            const description = workspace.description?.toLowerCase() || "";
            return name.includes(query) || description.includes(query);
        });
    }, [workspaceOptions, workspaceSearch]);

    useEffect(() => {
        if (!userId) return;

        let cancelled = false;
        setIsLoadingWorkspaceOptions(true);

        listWorkspaces(userId)
            .then((data) => {
                if (cancelled) return;
                const options: WorkspaceOption[] = Array.isArray(data?.workspaces) ? data.workspaces : [];
                setWorkspaceOptions(options);

                if (!effectiveWorkspaceId) {
                    const defaultWorkspace = options.find((workspace) => workspace.default || workspace.is_default) || options[0];
                    if (defaultWorkspace?.id) {
                        setEffectiveWorkspaceId(String(defaultWorkspace.id));
                        setEnableWorkspaceFiles(true);
                    }
                }
            })
            .catch((err) => {
                console.error("ChatInterface: failed to load workspaces", err);
            })
            .finally(() => {
                if (!cancelled) setIsLoadingWorkspaceOptions(false);
            });

        return () => {
            cancelled = true;
        };
    }, [userId, effectiveWorkspaceId]);

    const handleSelectWorkspace = (workspace: WorkspaceOption) => {
        setEffectiveWorkspaceId(String(workspace.id));
        setEnableWorkspaceFiles(true);
        setShowWorkspaceMenu(false);
        setWorkspaceSearch("");
        toast.success(`Workspace sélectionné : ${workspace.name}`);
    };

    const handleStartVoice = useCallback(() => {
        const agentId = selectedAgent ? String(selectedAgent) : "1";
        if (userId) {
            startVoice(
                agentId,
                userId,
                effectiveWorkspaceId || undefined,
                conversationId || null,
                {
                    enable_web_search: webSearchEnabled,
                    enable_code_interpreter: codeIntegratorEnabled,
                    enable_workspace_files: enableWorkspaceFiles,
                }
            );
        }
    }, [selectedAgent, userId, effectiveWorkspaceId, conversationId, webSearchEnabled, codeIntegratorEnabled, enableWorkspaceFiles, startVoice]);

    // Header dropdown states
    const [showLLMDropdown, setShowLLMDropdown] = useState(false);
    const [showHeaderMenu, setShowHeaderMenu] = useState(false);
    const [showAssetsPanel, setShowAssetsPanel] = useState(false);
    const [agentLocked, setAgentLocked] = useState(false);
    const [conversationAgentMap, setConversationAgentMap] = useState<Record<string, string>>({});
    const [conversationTitle, setConversationTitle] = useState(t.conversationSubjectDefault);
    const titleAnimationRef = useRef<number | null>(null);
    // Stream the conversation title char-by-char into the header for a "live"
    // feel as soon as the backend headers expose it.
    const streamConversationTitle = useCallback((target: string) => {
        const clean = (target || "").trim();
        if (!clean) return;
        if (titleAnimationRef.current !== null) {
            window.clearInterval(titleAnimationRef.current);
            titleAnimationRef.current = null;
        }
        let i = 0;
        setConversationTitle("");
        titleAnimationRef.current = window.setInterval(() => {
            i += 1;
            setConversationTitle(clean.slice(0, i));
            if (i >= clean.length && titleAnimationRef.current !== null) {
                window.clearInterval(titleAnimationRef.current);
                titleAnimationRef.current = null;
            }
        }, 22);
    }, []);
    useEffect(() => () => {
        if (titleAnimationRef.current !== null) window.clearInterval(titleAnimationRef.current);
    }, []);

    // Sharing / forking state
    const [isReadOnly, setIsReadOnly] = useState(false);
    const [isShared, setIsShared] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [isForking, setIsForking] = useState(false);

    const lastPromptRef = useRef<string>("");

    // === Message comments (collaborative review) ===
    const [messageComments, setMessageComments] = useState<MessageCommentRow[]>([]);
    // === In-conversation search (Ctrl/Cmd+F) ===
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [currentMatchIdx, setCurrentMatchIdx] = useState(0);
    const searchInputRef = useRef<HTMLInputElement | null>(null);

    const searchMatches = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [] as number[];
        return messages
            .map((m, idx) => ({ idx, hit: (m.text || "").toLowerCase().includes(q) }))
            .filter(x => x.hit)
            .map(x => x.idx);
    }, [messages, searchQuery]);

    // Keep currentMatchIdx in range when matches change
    useEffect(() => {
        if (searchMatches.length === 0) {
            setCurrentMatchIdx(0);
            return;
        }
        if (currentMatchIdx >= searchMatches.length) {
            setCurrentMatchIdx(0);
        }
    }, [searchMatches, currentMatchIdx]);

    // Scroll current match into view
    useEffect(() => {
        if (!searchOpen || searchMatches.length === 0) return;
        const idx = searchMatches[currentMatchIdx];
        if (idx == null) return;
        const el = document.querySelector(`[data-msg-idx="${idx}"]`);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }, [searchOpen, searchMatches, currentMatchIdx]);

    const openSearch = useCallback(() => {
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
    }, []);
    const closeSearch = useCallback(() => {
        setSearchOpen(false);
        setSearchQuery("");
        setCurrentMatchIdx(0);
    }, []);
    const nextMatch = useCallback(() => {
        if (searchMatches.length === 0) return;
        setCurrentMatchIdx(i => (i + 1) % searchMatches.length);
    }, [searchMatches]);
    const prevMatch = useCallback(() => {
        if (searchMatches.length === 0) return;
        setCurrentMatchIdx(i => (i - 1 + searchMatches.length) % searchMatches.length);
    }, [searchMatches]);

    // Render plain text with case-insensitive <mark> highlights for the active search query
    const renderHighlighted = useCallback((text: string): React.ReactNode => {
        const q = searchQuery.trim();
        if (!searchOpen || !q) return text;
        const lower = text.toLowerCase();
        const needle = q.toLowerCase();
        const parts: React.ReactNode[] = [];
        let cursor = 0;
        let key = 0;
        while (cursor < text.length) {
            const found = lower.indexOf(needle, cursor);
            if (found === -1) {
                parts.push(text.slice(cursor));
                break;
            }
            if (found > cursor) parts.push(text.slice(cursor, found));
            parts.push(<mark key={key++} className="search-hit">{text.slice(found, found + needle.length)}</mark>);
            cursor = found + needle.length;
        }
        return <>{parts}</>;
    }, [searchOpen, searchQuery]);

    // Global Ctrl/Cmd+F shortcut when this component is mounted
    useEffect(() => {
        const handler = (e: globalThis.KeyboardEvent) => {
            const isFind = (e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F');
            if (!isFind) return;
            // Only intercept if the chat surface is visible — i.e. not inside a modal/textarea-only screen.
            const chatRoot = document.querySelector('.chat-interface-modern');
            if (!chatRoot) return;
            e.preventDefault();
            openSearch();
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [openSearch]);

    // Edit user message inline + re-prompt
    const [editingIdx, setEditingIdx] = useState<number | null>(null);
    const [editingDraft, setEditingDraft] = useState("");
    const startEditMessage = useCallback((idx: number, currentText: string) => {
        setEditingIdx(idx);
        setEditingDraft(currentText);
    }, []);
    // Reset edit state when switching conversation
    useEffect(() => {
        setEditingIdx(null);
        setEditingDraft("");
    }, [activeConversationId]);
    const cancelEditMessage = useCallback(() => {
        setEditingIdx(null);
        setEditingDraft("");
    }, []);
    const submitEditMessage = useCallback(async () => {
        if (editingIdx === null) return;
        const trimmed = editingDraft.trim();
        if (!trimmed) return;
        const idx = editingIdx;
        // 1. Truncate backend history first (so the re-send appends to a clean tail)
        if (activeConversationId && userId) {
            try {
                await truncateConversationMessages(activeConversationId, idx, userId);
            } catch (err: any) {
                console.error("[edit] truncate failed", err);
                setError(err?.message || "Impossible de modifier ce message.");
                return;
            }
        }
        // 2. Optimistically remove the edited message and everything after
        setMessages(prev => prev.slice(0, idx));
        // 3. Clear local comments attached to truncated indexes
        setMessageComments(prev => prev.filter(c => c.message_index < idx));
        // 4. Exit edit mode, re-send with the new text
        setEditingIdx(null);
        setEditingDraft("");
        handleSend(trimmed, true /* skipSuggestions: don't re-prompt for tool suggestions */);
    }, [editingIdx, editingDraft, activeConversationId, userId]);

    // Stream abort controller — lets the user stop generation mid-flight
    const streamAbortRef = useRef<AbortController | null>(null);
    const handleStopGeneration = useCallback(() => {
        const ctrl = streamAbortRef.current;
        if (ctrl && !ctrl.signal.aborted) {
            ctrl.abort();
        }
    }, []);

    // External trigger to open the comments composer for a given message index
    const [commentOpenTrigger, setCommentOpenTrigger] = useState<{ idx: number; n: number } | null>(null);
    const triggerCommentForIdx = useCallback((idx: number) => {
        setCommentOpenTrigger(prev => ({ idx, n: (prev?.idx === idx ? prev.n : 0) + 1 }));
    }, []);
    const refreshComments = useCallback(async () => {
        if (!activeConversationId || !userId) {
            setMessageComments([]);
            return;
        }
        try {
            const rows = await listMessageComments(activeConversationId, userId);
            setMessageComments(rows);
        } catch (err) {
            console.warn("[comments] failed to load", err);
            setMessageComments([]);
        }
    }, [activeConversationId, userId]);
    useEffect(() => {
        refreshComments();
    }, [refreshComments]);

    // === Autosave brouillon de l'input par conversation (localStorage) ===
    const draftKey = `mindstate:draft:${activeConversationId || "new"}`;
    const draftHydratedRef = useRef<string | null>(null);

    useEffect(() => {
        if (draftHydratedRef.current === draftKey) return;
        draftHydratedRef.current = draftKey;
        if (initialPrompt) return; // initialPrompt flow takes priority
        try {
            const saved = localStorage.getItem(draftKey) || "";
            setInput(saved);
        } catch { /* storage disabled/quota — silently ignore */ }
    }, [draftKey, initialPrompt]);

    useEffect(() => {
        const handle = window.setTimeout(() => {
            try {
                if (input && input.trim()) {
                    localStorage.setItem(draftKey, input);
                } else {
                    localStorage.removeItem(draftKey);
                }
            } catch { /* ignore */ }
        }, 300);
        return () => window.clearTimeout(handle);
    }, [input, draftKey]);

    // Cleanup draft when a conversation is deleted
    const clearDraftForConversation = useCallback((convId: string | null) => {
        try {
            localStorage.removeItem(`mindstate:draft:${convId || "new"}`);
        } catch { /* ignore */ }
    }, []);

    const handleDeleteConversation = async () => {
        if (!activeConversationId || !userId) return;

        try {
            await deleteConversation(activeConversationId, userId);

            // Reset local
            clearDraftForConversation(activeConversationId);
            setActiveConversationId(null);
            setMessages([]);
            setSelectedAgent(null);

            // Informer le parent pour qu’il rafraîchisse sa liste
            onConversationDeleted?.();

            setShowHeaderMenu(false);
        } catch (err: any) {
            console.error("Erreur suppression conversation:", err);
            setError(err?.message || t.deleteConversationError);
        }
    };

    // Handle GitHub code analysis
    const handleAnalyzeGitHub = async () => {
        if (!gitHubRepoUrl.trim()) {
            toast.error("Please enter a valid GitHub repository URL");
            return;
        }

        setIsGitHubActionLoading(true);
        try {
            // Enable web search for GitHub analysis
            setWebSearchEnabled(true);

            // Add a message to the chat about the GitHub analysis request
            const analysisMessage = `Please analyze the code from this GitHub repository: ${gitHubRepoUrl}`;

            // Close the modal
            setIsGitHubModalOpen(false);
            setGitHubRepoUrl("");

            await handleSend(analysisMessage);
            toast.success("GitHub repository analysis request sent.");
        } catch (err) {
            console.error("Error handling GitHub analysis:", err);
            toast.error("Failed to process GitHub repository");
        } finally {
            setIsGitHubActionLoading(false);
        }
    };

    // Handle GitHub PR creation
    const handleCreateGitHubPR = async () => {
        if (!gitHubRepoUrl.trim() || !gitHubPrTitle.trim() || !gitHubPrHead.trim()) {
            toast.error("Please fill in all required fields (Repo URL, Title, and Head Branch)");
            return;
        }

        setIsGitHubActionLoading(true);
        try {
            const prompt = `Please create a Pull Request for the following repository:\n\n` +
                `Repository: ${gitHubRepoUrl.trim()}\n` +
                `Title: ${gitHubPrTitle.trim()}\n` +
                `Base Branch: ${gitHubPrBase.trim()}\n` +
                `Head Branch: ${gitHubPrHead.trim()}\n\n` +
                `Body:\n${gitHubPrBody.trim() || "No description provided."}\n\n` +
                `Confirm and create the PR.`;

            // Close the modal
            setIsGitHubModalOpen(false);
            setGitHubRepoUrl("");
            setGitHubPrTitle("");
            setGitHubPrHead("");
            setGitHubPrBase("main");
            setGitHubPrBody("");

            await handleSend(prompt);
            toast.success("Pull Request creation request sent to agent.");
        } catch (err) {
            console.error("Error creating PR request:", err);
            toast.error("Failed to process PR request");
        } finally {
            setIsGitHubActionLoading(false);
        }
    };

    // Handle SharePoint folder analysis
    const handleAnalyzeSharePoint = async () => {
        if (!sharePointFolderUrl.trim()) {
            toast.error("Please enter a valid SharePoint folder URL");
            return;
        }

        setIsAnalyzingSharePoint(true);
        try {
            // Enable web search for SharePoint analysis
            setWebSearchEnabled(true);

            // Add a message to the chat about the SharePoint analysis request
            const analysisMessage = `Please analyze the public folder from this SharePoint location: ${sharePointFolderUrl}`;
            setInput(analysisMessage);

            // Close the modal
            setIsSharePointModalOpen(false);
            setSharePointFolderUrl("");

            toast.success("SharePoint folder URL loaded. Ready to analyze!");
        } catch (err) {
            console.error("Error handling SharePoint analysis:", err);
            toast.error("Failed to process SharePoint folder");
        } finally {
            setIsAnalyzingSharePoint(false);
        }
    };


    // keep in sync with prop if parent passes something later
    useEffect(() => {
        setEffectiveWorkspaceId(workspaceId || null);
    }, [workspaceId]);

    // @mention functionality
    const [showAgentDropdown, setShowAgentDropdown] = useState(false);
    const [mentionSearch, setMentionSearch] = useState("");
    const [dropdownTab, setDropdownTab] = useState<"agents" | "teams" | "contacts">("agents");
    const [contacts, setContacts] = useState<EmailContact[]>([]);
    const [showAddContact, setShowAddContact] = useState(false);
    const [newContactName, setNewContactName] = useState("");
    const [newContactEmail, setNewContactEmail] = useState("");
    const [mentionStartIndex, setMentionStartIndex] = useState(-1);

    // Animated placeholder — rotates through evocative prompts when the
    // composer is empty so a fresh conversation feels alive instead of
    // staring at a blank box. Suggestions are localized to the active
    // language; adding a new translation only needs a new entry below.
    const ANIMATED_PLACEHOLDER_SUGGESTIONS: Record<string, string[]> = {
        Français: [
            "Posez votre question…",
            "Que souhaitez-vous explorer aujourd'hui ?",
            "Mentionnez un agent avec @ pour démarrer…",
            "Une idée, un défi, un projet ?",
            "Demandez-moi n'importe quoi.",
            "Décrivez votre besoin en une phrase…",
            "Que puis-je faire pour vous ?",
            "Lancez une mission à votre agent…",
        ],
        English: [
            "Ask anything…",
            "What would you like to explore today?",
            "Mention an agent with @ to get started…",
            "An idea, a challenge, a project?",
            "Describe your need in one sentence…",
            "How can I help you?",
            "Brief your agent with a mission…",
            "Type to begin — your assistants are ready.",
        ],
        Español: [
            "Pregunta lo que quieras…",
            "¿Qué te gustaría explorar hoy?",
            "Menciona un agente con @ para empezar…",
            "¿Una idea, un reto, un proyecto?",
            "Describe tu necesidad en una frase…",
            "¿En qué puedo ayudarte?",
            "Asigna una misión a tu agente…",
        ],
        Deutsch: [
            "Frag, was du willst…",
            "Was möchtest du heute erkunden?",
            "Erwähne einen Agenten mit @, um zu starten…",
            "Eine Idee, eine Herausforderung, ein Projekt?",
            "Beschreibe dein Anliegen in einem Satz…",
            "Wie kann ich dir helfen?",
            "Beauftrage deinen Agenten…",
        ],
    };
    const [placeholderIdx, setPlaceholderIdx] = useState(0);

    useEffect(() => {
        // Pause the rotation while the user is typing or while there's any
        // pending content — the placeholder is invisible anyway and we don't
        // want to burn timers needlessly.
        if (input && input.length > 0) return;
        const id = setInterval(() => {
            setPlaceholderIdx(i => i + 1);
        }, 3500);
        return () => clearInterval(id);
    }, [input]);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const mirrorRef = useRef<HTMLDivElement>(null);
    const plusMenuRef = useRef<HTMLDivElement>(null);
    const workspaceMenuRef = useRef<HTMLDivElement>(null);
    const integrationsMenuRef = useRef<HTMLDivElement>(null);
    const llmDropdownRef = useRef<HTMLDivElement>(null);
    const headerMenuRef = useRef<HTMLDivElement>(null);

    /** Normalize agent API formats */
    const normalizeAgents = (data: any): Agent[] => {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.agents)) return data.agents;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    };

    // Close dropdowns when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (plusMenuRef.current && !plusMenuRef.current.contains(event.target as Node)) {
                setShowPlusMenu(false);
            }
            if (workspaceMenuRef.current && !workspaceMenuRef.current.contains(event.target as Node)) {
                setShowWorkspaceMenu(false);
            }
            if (integrationsMenuRef.current && !integrationsMenuRef.current.contains(event.target as Node)) {
                setShowIntegrationsMenu(false);
            }
            if (llmDropdownRef.current && !llmDropdownRef.current.contains(event.target as Node)) {
                setShowLLMDropdown(false);
            }
            if (headerMenuRef.current && !headerMenuRef.current.contains(event.target as Node)) {
                setShowHeaderMenu(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);


    /* ----------------------- Load conversation messages ----------------------- */
    useEffect(() => {
        const load = async () => {
            // Priority to activeConversationId (local state) over prop
            const targetId = activeConversationId || conversationId;

            if (!targetId || !userId) {
                setMessages([]);
                setEnableWorkspaceFiles(initialWorkspaceFiles || Boolean(effectiveWorkspaceId || workspaceId));
                setEnableGithubMcp(initialGithubMcp);
                setEnableOutlookMcp(initialOutlookMcp);
                setEnableTeamsMcp(initialTeamsMcp);
                setEnableSharePointMcp(initialSharePointMcp);
                setGitHubRepoUrl(initialGithubRepoUrl || "");
                setAgentLocked(false);
                setSelectedAgent(null);
                setIsLoadingMessages(false);
                return;
            }

            if (isSending) return; // Don't interrupt optimistic updates

            // Skip reload for a conversation we just created (messages are already in state)
            if (skipNextLoadRef.current && skipNextLoadRef.current === targetId) {
                setIsLoadingMessages(false);
                return; // Keep blocking — don't clear the ref until a different conversation is loaded
            }
            // Loading a different conversation → clear the skip
            if (skipNextLoadRef.current && skipNextLoadRef.current !== targetId) {
                skipNextLoadRef.current = null;
            }

            setIsLoadingMessages(true);
            try {
                const data = await getConversationMessages(targetId, userId);
                setConversationTitle(data.title || t.conversationSubjectDefault);
                const mapped = (data.messages || []).map((m: any) => {
                    const message: Message = {
                        from: m.role === 'human' ? 'user' : 'assistant',
                        text: m.content,
                        // Include file metadata if present
                        ...(m.file && {
                            file: {
                                id: m.file.openai_file_id || m.file.id,
                                filename: m.file.filename,
                                content_type: m.file.content_type,
                                size: m.file.size,
                            }
                        })
                    };
                    return message;
                });

                setMessages(mapped);

                // Read-only / sharing flags
                setIsReadOnly(data.read_only === true);
                setIsShared(data.is_shared === true);

                // Restore conversation settings
                if (data.workspace_id) {
                    setEffectiveWorkspaceId(String(data.workspace_id));
                }
                if (data.enable_workspace_files !== undefined) {
                    setEnableWorkspaceFiles(data.enable_workspace_files || Boolean(data.workspace_id || effectiveWorkspaceId || workspaceId));
                }
                if (data.enable_github_mcp !== undefined) setEnableGithubMcp(data.enable_github_mcp);
                if (data.enable_outlook_mcp !== undefined) setEnableOutlookMcp(data.enable_outlook_mcp);
                if (data.enable_teams_mcp !== undefined) setEnableTeamsMcp(data.enable_teams_mcp);
                if (data.enable_sharepoint_mcp !== undefined) setEnableSharePointMcp(data.enable_sharepoint_mcp);
                // Also handle empty strings/nulls for repo URL
                setGitHubRepoUrl(data.github_repo_url || "");

                if (data.agent_id) {
                    const agId = String(data.agent_id);
                    setConversationAgentMap(prev => ({ ...prev, [targetId]: agId }));
                    setSelectedAgent(agId);
                    setAgentLocked(true);
                }

                if (!activeConversationId && targetId) {
                    setActiveConversationId(targetId);
                }
            } catch (err) {
                console.error('[ChatInterface] Failed to load conversation messages:', err);
                setError(t.loadConversationError);
            } finally {
                setIsLoadingMessages(false);
            }
        };

        load();
    }, [conversationId, userId, activeConversationId]);

    useEffect(() => {
        if (!selectedAgent && !activeConversationId) {
            setAgentLocked(false);
            return;
        }
        const locked = activeConversationId ? conversationAgentMap[activeConversationId] : undefined;
        if (locked) {
            setSelectedAgent(locked);
            setAgentLocked(true);
        } else {
            if (selectedAgent) {
                setAgentLocked(true);
                setSelectedAgent(selectedAgent);
            } else {
                setAgentLocked(false);
                // optionally also clear selectedAgent when switching to a conversation that has none:
                setSelectedAgent(null);
            }
        }
    }, [activeConversationId, conversationAgentMap]);

    /* ---------------------------- Load Agents ---------------------------- */
    useEffect(() => {
        // CHANGED: use effectiveWorkspaceId, and don't hard-block if missing
        if (!isAuthenticated || !userId || !effectiveWorkspaceId) {
            setAgents([]);
            // Do NOT force selectedAgent to null here; keep any auto-created one
            return;
        }

        const fetchAgents = async () => {
            try {
                // Load custom agents (all workspaces) + merge with static agents
                const raw = await getAgentsByUser(userId);
                const dynamicAgents = normalizeAgents(raw);

                // Translate static agents with current language
                const staticAgents = STATIC_AGENTS_BASE.map(a =>
                    translateStaticAgent(a, t as any)
                );

                // Load user teams
                let teamItems: Agent[] = [];
                try {
                    const teamsData = await getTeamsByUser(userId);
                    const teams = teamsData.teams || teamsData || [];
                    teamItems = teams.map((t: any) => ({
                        id: `team-${t.id}`,
                        name: t.name,
                        isTeam: true,
                    }));
                } catch { /* teams loading is optional */ }

                // Load user contacts (address book)
                try {
                    const contactsData = await getContactsByUser(userId);
                    setContacts(contactsData.contacts || []);
                } catch { /* contacts loading is optional */ }

                // Ensure SAP demo agent exists so users can mention it with @sap
                const hasSapAgent = dynamicAgents.some((a: any) =>
                    typeof a.name === "string" && a.name.toLowerCase().includes("sap")
                );
                if (!hasSapAgent) {
                    try {
                        const sapAgent = await ensureSapDemoAgent(userId, effectiveWorkspaceId);
                        if (sapAgent?.id) {
                            dynamicAgents.push({ id: sapAgent.id, name: sapAgent.name });
                        }
                    } catch { /* SAP demo provisioning is optional */ }
                }

                // Merge: static agents first, then custom agents, then teams
                const allAgents: Agent[] = [
                    ...staticAgents.map(a => ({ id: a.id || "", name: a.name })),
                    ...dynamicAgents.map((a: any) => ({ id: String(a.id), name: a.name || `Agent ${a.id}` })),
                    ...teamItems,
                ];
                setAgents(allAgents);

                if (selectedAgent) {
                    const found = allAgents.find(a => String(a.id) === String(selectedAgent));
                    if (found && found.name) {
                        if (agentLocked) {
                            //setInput(`@${found.name} `);
                        }
                    }
                }
            } catch {
                setError(t.agentsLoadError);
                // Fallback to static agents only
                const staticAgents = STATIC_AGENTS_BASE.map(a =>
                    translateStaticAgent(a, t as any)
                );
                setAgents(staticAgents.map(a => ({ id: a.id || "", name: a.name })));
            }
        };

        fetchAgents();
    }, [initialAgentId, userId, isAuthenticated, effectiveWorkspaceId, selectedAgent]);

    /* ------------------------------------------------------------------
     * Auto-unlock "Default Agent" when opening an old conversation.
     * The backend auto-assigns the workspace Default Agent to every
     * conversation (even when the user never explicitly picked one),
     * which would lock the chip and prevent tagging other agents.
     * -> If the selected agent resolves to the Default Agent, we clear
     *    the selection so the user is free to choose another one.
     * ------------------------------------------------------------------ */
    useEffect(() => {
        if (!selectedAgent || agents.length === 0) return;
        const sel = agents.find(a => String(a.id) === String(selectedAgent));
        const name = (sel?.name || '').trim().toLowerCase();
        if (name === 'default agent') {
            setAgentLocked(false);
            setSelectedAgent(null);
            if (activeConversationId) {
                setConversationAgentMap(prev => {
                    const next = { ...prev };
                    delete next[activeConversationId];
                    return next;
                });
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedAgent, agents, activeConversationId]);

    /* ----------------------------- Load LLMs ----------------------------- */
    useEffect(() => {
        const loadLLMs = async () => {
            try {
                const data: LLMListResponse = await getLLMs();
                setLlms(data.llms || []);
            } catch {
            }
        };

        loadLLMs();
    }, []);

    /* ---------------------- Load default LLM ---------------------- */
    useEffect(() => {
        if (initialModelId || !userId) return; // Don't override if prop provided

        const load = async () => {
            try {
                const res = await getUserEffectiveDefault(userId);
                setSelectedLLM(res.model || "Qwen/Qwen3-30B-A3B-Instruct-2507");
            } catch {
                setSelectedLLM("Qwen/Qwen3-30B-A3B-Instruct-2507");
            }
        };

        load();
    }, [initialModelId]);

    /* -------------------- Save MCP Settings on Change -------------------- */
    useEffect(() => {
        // Only save if we have an active conversation and user ID
        if (!activeConversationId || !userId) {
            return;
        }

        // Debounce the save to avoid too many API calls
        const saveSettings = async () => {
            try {
                await updateConversationMcpSettings(
                    activeConversationId,
                    userId,
                    {
                        enable_github_mcp: enableGithubMcp,
                        enable_outlook_mcp: enableOutlookMcp,
                        enable_teams_mcp: enableTeamsMcp,
                        enable_sharepoint_mcp: enableSharePointMcp,
                        github_repo_url: gitHubRepoUrl || null,
                    }
                );
            } catch (err) {
                console.error('[ChatInterface] Failed to save MCP settings:', err);
            }
        };

        // Debounce the save call (wait 500ms after last change)
        const timer = setTimeout(saveSettings, 500);

        return () => clearTimeout(timer);
    }, [activeConversationId, userId, enableGithubMcp, enableOutlookMcp, enableTeamsMcp, enableSharePointMcp, gitHubRepoUrl]);

    const handleLLMChange = async (newLLM: string) => {
        setSelectedLLM(newLLM);
        setShowLLMDropdown(false);
        setHasUserSelectedLLM(true);
        try {
            await setDefaultLLM({
                scope: "global",
                scope_id: "global",
                model: newLLM,
            });
        } catch {
        }
    };

    /* ------------------------ Download PDF ------------------------ */
    const handleDownloadPDF = async () => {
        const original = document.querySelector(".chat-pdf-target");
        if (!original) return;

        const cloneContainer = document.getElementById("pdf-clone");
        if (!cloneContainer) return;

        // Temporarily force light mode on the entire document for html2canvas
        const htmlEl = document.documentElement;
        const savedTheme = htmlEl.getAttribute("data-theme");
        const savedBodyClass = document.body.className;
        htmlEl.setAttribute("data-theme", "light");
        document.body.classList.remove("dark");

        cloneContainer.innerHTML = "";
        const clone = original.cloneNode(true) as HTMLElement;

        // --- Detect orientation: landscape if conversation has tables or code blocks ---
        const hasTables = clone.querySelectorAll("table").length > 0;
        const hasCodeBlocks = clone.querySelectorAll("pre, .code-block-wrapper").length > 2;
        const orientation = (hasTables || hasCodeBlocks) ? "landscape" : "portrait";

        // Load Syne font for Intelligo! branding
        const fontLink = document.createElement('link');
        fontLink.href = "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&display=swap";
        fontLink.rel = "stylesheet";
        document.head.appendChild(fontLink);
        // Allow font to load
        await new Promise(resolve => setTimeout(resolve, 500));

        // Remove animations and reset styles for PDF
        clone.querySelectorAll("*").forEach((el) => {
            const element = el as HTMLElement;
            element.style.animation = "none";
            element.style.transform = "none";
            element.style.transition = "none";
        });

        // Remove streaming cursor if present
        clone.querySelectorAll(".streaming-cursor").forEach((el) => el.remove());

        // Force light mode on clone — override dark mode completely
        clone.setAttribute("data-theme", "light");
        clone.style.colorScheme = "light";

        // Strip all dark mode inherited colors from every element
        clone.querySelectorAll("*").forEach((el) => {
            const element = el as HTMLElement;
            const computed = window.getComputedStyle(element);
            const bg = computed.backgroundColor;
            const color = computed.color;

            // If background is dark (rgb values below threshold), force white/transparent
            if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
                const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
                if (match) {
                    const r = parseInt(match[1]);
                    const g = parseInt(match[2]);
                    const b = parseInt(match[3]);
                    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
                    // Dark backgrounds (except code blocks) → force white
                    if (brightness < 50 && !element.closest('pre') && !element.closest('.code-block-wrapper') && !element.closest('code')) {
                        element.style.backgroundColor = 'transparent';
                    }
                }
            }

            // If text color is very light (white-ish), force dark
            if (color) {
                const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
                if (match) {
                    const r = parseInt(match[1]);
                    const g = parseInt(match[2]);
                    const b = parseInt(match[3]);
                    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
                    if (brightness > 200 && !element.closest('pre') && !element.closest('.code-block-wrapper') && !element.closest('code')) {
                        element.style.color = '#1a1a1a';
                    }
                }
            }
        });

        // Style the container
        clone.style.maxHeight = "none";
        clone.style.overflow = "visible";
        clone.style.padding = "0";
        clone.style.boxSizing = "border-box";
        clone.style.background = "white";
        clone.style.color = "#1a1a1a";
        clone.style.fontFamily = "'DM Sans', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";

        // Fix message rows — protect from being cut, force light mode
        const messageRows = clone.querySelectorAll(".message-row-modern");
        messageRows.forEach((node, index) => {
            const el = node as HTMLElement;
            el.style.background = "transparent";
            el.style.backgroundColor = "transparent";
            // User messages are always short → avoid splitting
            const isUser = el.classList.contains("message-row-user-modern");
            if (isUser) {
                el.style.pageBreakInside = "avoid";
                el.style.breakInside = "avoid";
            } else {
                el.style.pageBreakInside = "auto";
                el.style.breakInside = "auto";
            }
            el.style.marginBottom = "6px";
            el.style.paddingBottom = "6px";
        });

        // Fix bubbles — reset layout
        clone.querySelectorAll(".message-bubble-modern").forEach((bubble) => {
            const el = bubble as HTMLElement;
            el.style.maxWidth = "100%";
            el.style.width = "auto";
            el.style.display = "block";
            el.style.boxShadow = "none";
            el.style.overflow = "visible";
            el.style.wordWrap = "break-word";
            el.style.whiteSpace = "normal";
            el.style.height = "auto";
            el.style.maxHeight = "none";
            el.style.borderRadius = "8px";
            el.style.padding = "10px 14px";
            // Allow page breaks inside long bubbles — paragraphs individually protected
            el.style.pageBreakInside = "auto";
            el.style.breakInside = "auto";
        });

        // User messages styling — no background frame, just text aligned right
        clone.querySelectorAll('.message-user-modern').forEach((el) => {
            const bubbleEl = el as HTMLElement;
            bubbleEl.style.background = 'transparent';
            bubbleEl.style.padding = '0';
            bubbleEl.style.border = 'none';
            bubbleEl.style.boxShadow = 'none';
            bubbleEl.style.pageBreakInside = 'avoid';
            bubbleEl.style.breakInside = 'avoid';
        });

        // Style the inner user bubble for PDF — no visible frame
        clone.querySelectorAll('.user-msg-row').forEach((el) => {
            const rowEl = el as HTMLElement;
            rowEl.style.display = 'flex';
            rowEl.style.justifyContent = 'flex-end';
        });

        clone.querySelectorAll('.user-msg-bubble').forEach((el) => {
            const bubbleEl = el as HTMLElement;
            bubbleEl.style.background = 'transparent';
            bubbleEl.style.color = '#374151';
            bubbleEl.style.borderRadius = '0';
            bubbleEl.style.padding = '4px 0';
            bubbleEl.style.fontSize = '13px';
            bubbleEl.style.fontWeight = '500';
            bubbleEl.style.lineHeight = '1.5';
            bubbleEl.style.maxWidth = '100%';
            bubbleEl.style.width = 'auto';
            bubbleEl.style.textAlign = 'right';
            bubbleEl.style.whiteSpace = 'normal';
            bubbleEl.style.pageBreakInside = 'avoid';
            bubbleEl.style.breakInside = 'avoid';
        });

        // Assistant messages styling — allow breaks for long responses
        clone.querySelectorAll('.message-assistant-modern').forEach((el) => {
            const bubbleEl = el as HTMLElement;
            bubbleEl.style.background = '#f8f9fa';
            bubbleEl.style.borderRadius = '12px 12px 12px 2px';
            bubbleEl.style.padding = '10px 16px';
            bubbleEl.style.border = '1px solid #e9ecef';
            // Long assistant messages: allow page breaks inside but keep paragraphs intact
            const childCount = bubbleEl.querySelectorAll('p, pre, ul, ol, table, h1, h2, h3, h4, h5, h6').length;
            if (childCount > 3) {
                bubbleEl.style.pageBreakInside = 'auto';
                bubbleEl.style.breakInside = 'auto';
            }
        });

        // Fix text content — force light mode colors
        clone.querySelectorAll(".message-text-modern").forEach((text) => {
            const el = text as HTMLElement;
            el.style.whiteSpace = "normal";
            el.style.wordWrap = "break-word";
            el.style.overflow = "visible";
            el.style.overflowWrap = "anywhere";
            el.style.wordBreak = "break-word";
            el.style.hyphens = "auto";
            el.style.pageBreakInside = "auto";
            el.style.breakInside = "auto";
            el.style.height = "auto";
            el.style.maxHeight = "none";
            el.style.fontSize = "13px";
            el.style.lineHeight = "1.6";
            el.style.color = "#1a1a1a";
            el.style.background = "transparent";
        });

        // Source pills
        clone.querySelectorAll('.message-assistant-modern .message-text-modern a[href^="http"]').forEach((link) => {
            const el = link as HTMLElement;
            el.style.display = "inline";
            el.style.position = "static";
            el.style.top = "auto";
            el.style.verticalAlign = "baseline";
            el.style.transform = "none";
            el.style.lineHeight = "1.6";
            el.style.padding = "2px 8px";
            el.style.background = "#F0ECFF";
            el.style.color = "var(--brand-primary, #C43A92)";
            el.style.fontSize = "11px";
            el.style.borderRadius = "999px";
            el.style.textDecoration = "none";
            el.style.whiteSpace = "nowrap";
        });

        // Remove ::before bullet
        const bulletStyleTag = document.createElement('style');
        bulletStyleTag.textContent = `
            #pdf-clone .message-assistant-modern .message-text-modern a[href^="http"]::before {
                display: none !important;
                content: none !important;
            }
            /* Force chart mounted state + hide action buttons in PDF */
            #pdf-clone .chart-container-modern {
                opacity: 1 !important;
                transform: none !important;
                color: #4B5563 !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
            }
            #pdf-clone .chart-card-actions .chart-action-btn {
                display: none !important;
            }
            /* Resolve currentColor on Recharts SVG (otherwise axes render invisible) */
            #pdf-clone .chart-container-modern .recharts-cartesian-grid line,
            #pdf-clone .chart-container-modern .recharts-cartesian-axis-line {
                stroke: #E5E7EB !important;
            }
            #pdf-clone .chart-container-modern .recharts-text {
                fill: #6B7280 !important;
            }
        `;
        document.head.appendChild(bulletStyleTag);

        // Freeze chart cards: remove any entry animation state; replace SVG by a rasterized snapshot
        // so html2canvas preserves the gradients, curves, and antialiasing perfectly.
        const chartEls = Array.from(clone.querySelectorAll<HTMLElement>(".chart-container-modern"));
        const liveCharts = Array.from(document.querySelectorAll<HTMLElement>(".chat-pdf-target .chart-container-modern"));

        await Promise.all(
            chartEls.map(async (chartEl, index) => {
                chartEl.style.opacity = "1";
                chartEl.style.transform = "none";
                chartEl.style.pageBreakInside = "avoid";
                chartEl.style.breakInside = "avoid";
                chartEl.style.background = "#ffffff";
                chartEl.style.border = "1px solid #E5E7EB";
                chartEl.style.borderRadius = "14px";
                chartEl.style.boxShadow = "none";

                // Hide action buttons
                chartEl.querySelectorAll<HTMLElement>(".chart-action-btn").forEach(b => {
                    b.style.display = "none";
                });

                // Rasterize the live (not cloned) chart SVG to PNG so html2canvas gets a clean bitmap
                const sourceEl = liveCharts[index];
                const svg = sourceEl?.querySelector("svg");
                if (!svg) return;
                try {
                    const xml = new XMLSerializer().serializeToString(svg);
                    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
                    const url = URL.createObjectURL(svgBlob);
                    const img: HTMLImageElement = await new Promise((resolve, reject) => {
                        const i = new Image();
                        i.onload = () => resolve(i);
                        i.onerror = reject;
                        i.src = url;
                    });
                    const bbox = svg.getBoundingClientRect();
                    const scale = 2;
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.max(1, Math.round(bbox.width * scale));
                    canvas.height = Math.max(1, Math.round(bbox.height * scale));
                    const ctx = canvas.getContext("2d");
                    if (ctx) {
                        ctx.fillStyle = "#ffffff";
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    }
                    URL.revokeObjectURL(url);
                    const dataUrl = canvas.toDataURL("image/png");

                    // Replace cloned SVG chart body with PNG
                    const clonedSvgWrapper = chartEl.querySelector<HTMLElement>(".chart-card-body");
                    if (clonedSvgWrapper) {
                        clonedSvgWrapper.innerHTML = "";
                        const pngImg = document.createElement("img");
                        pngImg.src = dataUrl;
                        pngImg.style.width = "100%";
                        pngImg.style.height = "auto";
                        pngImg.style.display = "block";
                        clonedSvgWrapper.appendChild(pngImg);
                    }
                } catch (e) {
                    console.warn("Chart rasterize failed:", e);
                }
            })
        );

        // Fix code blocks for PDF (oklch → safe colors)
        clone.querySelectorAll(".code-block-wrapper, pre, code").forEach((el) => {
            const element = el as HTMLElement;
            const computedStyle = window.getComputedStyle(element);
            const bgColor = computedStyle.backgroundColor;
            const textColor = computedStyle.color;
            if (bgColor.includes('oklch') || bgColor === 'transparent') {
                element.style.backgroundColor = '#1e1e1e';
            }
            if (textColor.includes('oklch')) {
                element.style.color = '#d4d4d4';
            }
        });

        clone.querySelectorAll("pre, .code-block-wrapper").forEach((el) => {
            const element = el as HTMLElement;
            element.style.backgroundColor = '#1e1e1e';
            element.style.color = '#d4d4d4';
            element.style.border = '1px solid #3e3e42';
            element.style.borderRadius = '6px';
        });

        clone.querySelectorAll("pre").forEach((pre) => {
            const el = pre as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.overflow = "visible";
            el.style.maxWidth = "100%";
            el.style.fontSize = "10px";
            el.style.padding = "10px 12px";
            el.style.pageBreakInside = "auto";
            el.style.margin = "6px 0";
        });

        clone.querySelectorAll("code").forEach((code) => {
            const el = code as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.fontSize = "10px";
        });

        // Fix tables
        clone.querySelectorAll("table").forEach((table) => {
            const el = table as HTMLElement;
            el.style.width = "100%";
            el.style.fontSize = "10px";
            el.style.pageBreakInside = "auto";
            el.style.borderCollapse = "collapse";
            el.style.margin = "8px 0";
        });

        clone.querySelectorAll("th").forEach((cell) => {
            const el = cell as HTMLElement;
            el.style.padding = "6px 10px";
            el.style.fontSize = "10px";
            el.style.background = "#f3f4f6";
            el.style.fontWeight = "600";
            el.style.borderBottom = "2px solid #e5e7eb";
            el.style.textAlign = "left";
        });

        clone.querySelectorAll("td").forEach((cell) => {
            const el = cell as HTMLElement;
            el.style.padding = "6px 10px";
            el.style.fontSize = "10px";
            el.style.borderBottom = "1px solid #f3f4f6";
        });

        // Prevent paragraph-level elements from being cut in half
        clone.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote").forEach((el) => {
            const element = el as HTMLElement;
            element.style.pageBreakInside = "avoid";
            element.style.breakInside = "avoid";
        });

        // --- HEADER: intelligo by MindState AI ---
        const header = document.createElement("div");
        header.setAttribute("aria-hidden", "true");
        header.style.display = "flex";
        header.style.alignItems = "center";
        header.style.justifyContent = "space-between";
        header.style.marginBottom = "20px";
        header.style.paddingBottom = "14px";
        header.style.borderBottom = "2px solid var(--brand-primary, #C43A92)";
        header.style.pageBreakInside = "avoid";
        header.style.breakInside = "avoid";
        header.style.width = "100%";

        // Brand name — "Intelligo!" with Syne font (matching original logo)
        const brandContainer = document.createElement("div");
        brandContainer.style.display = "flex";
        brandContainer.style.alignItems = "baseline";
        brandContainer.style.gap = "10px";

        const brandName = document.createElement("span");
        brandName.textContent = "Intelligo!";
        brandName.style.fontFamily = "'Syne', sans-serif";
        brandName.style.fontSize = "26px";
        brandName.style.fontWeight = "800";
        brandName.style.color = "var(--brand-primary, #C43A92)";
        brandName.style.letterSpacing = "-0.5px";

        const brandSub = document.createElement("span");
        brandSub.textContent = "by MindState AI";
        brandSub.style.fontFamily = "'DM Sans', sans-serif";
        brandSub.style.fontSize = "12px";
        brandSub.style.fontWeight = "400";
        brandSub.style.color = "#9ca3af";

        brandContainer.appendChild(brandName);
        brandContainer.appendChild(brandSub);

        // Date
        const dateEl = document.createElement("span");
        const now = new Date();
        dateEl.textContent = now.toLocaleDateString("fr-FR", {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
        dateEl.style.fontSize = "11px";
        dateEl.style.color = "#9ca3af";

        header.appendChild(brandContainer);
        header.appendChild(dateEl);

        clone.prepend(header);

        // --- FOOTER: copyright (will appear at end of content) ---
        const footer = document.createElement("div");
        footer.setAttribute("aria-hidden", "true");
        footer.style.marginTop = "24px";
        footer.style.paddingTop = "12px";
        footer.style.borderTop = "1px solid #e5e7eb";
        footer.style.textAlign = "center";
        footer.style.pageBreakInside = "avoid";
        footer.style.breakInside = "avoid";

        const footerText = document.createElement("span");
        footerText.textContent = "© " + now.getFullYear() + " MindState AI — Intelligo! The Agentic AI Platform";
        footerText.style.fontSize = "10px";
        footerText.style.color = "#9ca3af";

        footer.appendChild(footerText);
        clone.appendChild(footer);

        // Force light mode on clone container so CSS vars resolve to light values
        cloneContainer.setAttribute("data-theme", "light");
        cloneContainer.style.background = "white";
        cloneContainer.style.color = "#1a1a1a";

        // Append clone to hidden container
        cloneContainer.appendChild(clone);

        const pdfWindowWidth = orientation === "landscape"
            ? Math.max(1200, clone.scrollWidth + 40)
            : Math.max(800, clone.scrollWidth + 40);

        const opt: any = {
            margin: [15, 12, 20, 12], // top, right, bottom, left — extra bottom for page numbers
            filename: `intelligo-conversation-${activeConversationId || "chat"}.pdf`,
            image: {
                type: "jpeg" as const,
                quality: 0.98,
            },
            html2canvas: {
                scale: 2,
                useCORS: true,
                logging: false,
                letterRendering: true,
                allowTaint: false,
                backgroundColor: "#ffffff",
                windowWidth: pdfWindowWidth,
            },
            jsPDF: {
                unit: "mm",
                format: "a4",
                orientation: orientation as "portrait" | "landscape",
            },
            pagebreak: {
                mode: ["css", "legacy"],
                avoid: [
                    ".user-msg-bubble",
                    ".message-row-user-modern",
                    ".code-block-wrapper",
                    "table", "tr",
                    "img", "svg",
                    ".chart-container-modern",
                    ".table-wrapper-modern",
                    "p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
                ],
            },
        };

        try {
            // Generate PDF with page numbering
            const worker = html2pdf().set(opt).from(clone);
            await worker.toPdf().get('pdf').then((pdf: any) => {
                const totalPages = pdf.internal.getNumberOfPages();
                const pageWidth = pdf.internal.pageSize.getWidth();

                for (let i = 1; i <= totalPages; i++) {
                    pdf.setPage(i);
                    pdf.setFontSize(9);
                    pdf.setTextColor(156, 163, 175); // #9ca3af

                    // Page number centered at bottom
                    const pageNumText = `${i} / ${totalPages}`;
                    pdf.text(
                        pageNumText,
                        pageWidth / 2,
                        pdf.internal.pageSize.getHeight() - 8,
                        { align: "center" }
                    );

                    // Brand on bottom-left
                    pdf.setFontSize(8);
                    pdf.text(
                        "Intelligo! by MindState AI",
                        12,
                        pdf.internal.pageSize.getHeight() - 8
                    );
                }
            }).save();
        } catch (error) {
            console.error("Error generating PDF:", error);
            setError(t.pdfError);
        } finally {
            cloneContainer.innerHTML = "";
            bulletStyleTag.remove();
            fontLink.remove();

            // Restore original theme
            if (savedTheme) {
                htmlEl.setAttribute("data-theme", savedTheme);
            } else {
                htmlEl.removeAttribute("data-theme");
            }
            document.body.className = savedBodyClass;
        }
    };

    /* ------------------------ Export conversation as Markdown ------------ */
    const handleExportMarkdown = useCallback(() => {
        if (messages.length === 0) return;
        const safeTitle = (conversationTitle || 'conversation')
            .replace(/[\\/:"*?<>|]/g, '')
            .trim()
            .slice(0, 80) || 'conversation';
        const dateStr = new Date().toISOString().slice(0, 10);

        const lines: string[] = [];
        lines.push(`# ${conversationTitle || 'Conversation'}`);
        lines.push('');
        lines.push(`> Exportée le ${new Date().toLocaleString('fr-FR')} depuis MindState AI`);
        if (activeConversationId) {
            lines.push(`> ID: \`${activeConversationId}\``);
        }
        lines.push('');
        lines.push('---');
        lines.push('');

        messages.forEach((msg, idx) => {
            const who = msg.from === 'user' ? '🧑 Utilisateur' : '🤖 Assistant';
            lines.push(`## ${who}`);
            if (msg.file?.filename) {
                lines.push(`*Fichier joint : ${msg.file.filename}*`);
                lines.push('');
            }
            // For assistant messages we already have markdown; for user, plain text — wrap as-is
            lines.push(msg.text || '_(message vide)_');
            // Attach comments for this message, if any
            const commentsForMsg = messageComments.filter(c => c.message_index === idx);
            if (commentsForMsg.length > 0) {
                lines.push('');
                lines.push('**Commentaires :**');
                commentsForMsg.forEach(c => {
                    const author = c.author_name || c.user_id.slice(0, 8);
                    const when = c.created_at ? new Date(c.created_at).toLocaleString('fr-FR') : '';
                    lines.push(`- *${author}${when ? ' — ' + when : ''}* : ${c.body}`);
                });
            }
            lines.push('');
            lines.push('---');
            lines.push('');
        });

        const md = lines.join('\n');
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeTitle}-${dateStr}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setShowHeaderMenu(false);
    }, [messages, conversationTitle, activeConversationId, messageComments]);

    /* ------------------------ Generate Discussion Report (PDF) ----------- */
    const handleGenerateReport = async () => {
        if (!activeConversationId || !userId) return;
        setIsGeneratingReport(true);
        setShowHeaderMenu(false);
        try {
            const pdfBlob = await generateConversationReport(activeConversationId, userId);

            // Download the PDF
            const url = URL.createObjectURL(pdfBlob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `rapport-discussion-${activeConversationId.slice(0, 8)}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (err) {
            console.error("Report generation error:", err);
            toast.error(t.reportError);
        } finally {
            setIsGeneratingReport(false);
        }
    };


    /* ------------------------ Smart auto-scroll (ChatGPT-style) ----------- */
    const messagesContainerRef = useRef<HTMLDivElement | null>(null);
    const userHasScrolledUp = useRef(false);

    // Detect if user scrolled away from bottom
    useEffect(() => {
        const container = messagesContainerRef.current;
        if (!container) return;

        const handleScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = container;
            // Consider "at bottom" if within 80px of the bottom
            const atBottom = scrollHeight - scrollTop - clientHeight < 80;
            userHasScrolledUp.current = !atBottom;
        };

        container.addEventListener('scroll', handleScroll, { passive: true });
        return () => container.removeEventListener('scroll', handleScroll);
    }, []);

    // Auto-scroll only when user hasn't scrolled up
    useEffect(() => {
        if (!userHasScrolledUp.current) {
            const container = messagesContainerRef.current;
            if (container) {
                container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
            } else {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
            }
        }
    }, [messages]);

    /* (duplicate initialPrompt effect removed — handled by the guarded effect below) */

    /* ------------------------ File Upload ------------------------ */
    const handleFileUploadClick = () => {
        if (!selectedFile && !isUploading) {
            fileInputRef.current?.click();
        }
        setShowPlusMenu(false);
    };


    const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        setSelectedFile(file);
        setError(null);
        console.log("Fichier sélectionné:", file.name);
        e.target.value = "";
    };

    const removeFile = () => {
        setSelectedFile(null);
    };

    // Drag & drop file anywhere in the chat surface
    const [isDragOver, setIsDragOver] = useState(false);
    const dragDepthRef = useRef(0);

    const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
        if (isReadOnly || isSending) return;
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDragOver(true);
    };
    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        if (isReadOnly || isSending) return;
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    };
    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDragOver(false);
    };
    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        if (isReadOnly || isSending) return;
        e.preventDefault();
        dragDepthRef.current = 0;
        setIsDragOver(false);
        const file = e.dataTransfer?.files?.[0];
        if (!file) return;
        setSelectedFile(file);
        setError(null);
    };

    // Paste image / file directly into the textarea (Ctrl/Cmd+V)
    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        if (isReadOnly || isSending) return;
        const items = e.clipboardData?.items;
        if (!items || items.length === 0) return;
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file') {
                const file = item.getAsFile();
                if (!file) continue;
                // Screenshots arrive as "image.png" with no real name — give them a timestamp
                const isAnonymousImage = file.type.startsWith('image/') && (!file.name || file.name === 'image.png');
                const named = isAnonymousImage
                    ? new File([file], `pasted-${Date.now()}.${(file.type.split('/')[1] || 'png')}`, { type: file.type })
                    : file;
                e.preventDefault();
                setSelectedFile(named);
                setError(null);
                return;
            }
        }
    };


    /* ------------------------ @Mention Functionality ------------------------ */
    const getAgentNameById = (id?: string | null) => {
        if (!id) return null;
        const ag = agents.find(a => String(a.id) === String(id));
        return ag?.name || `Agent ${id}`;
    };

    // helper to escape a string for RegExp
    const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // call this to remove the visual selection and remove the mention from textarea
    const removeSelectedAgent = () => {
        // NB: we no longer early-return on agentLocked — the user must be able
        // to switch the active agent or team mid-conversation by removing the
        // current chip and tagging a new one.
        if (!selectedAgent) return;
        const name = getAgentNameById(selectedAgent);
        if (name) {
            const pattern = new RegExp(`@${escapeRegExp(name)}\\s?`, 'g');
            setInput(prev => prev.replace(pattern, ''));
        }
        setSelectedAgent(null);
        setShowAgentDropdown(false);
        inputRef.current?.focus();
    };
    // selectAgent: inserts the literal "@AgentName " into the textarea at the
    // position the user typed "@". The previous chip-only mode hid the tag in
    // a pinned chip above the input — now the tag lives in the input itself
    // so the user can also tag several agents (just type "@" again to add
    // another one). The "selectedAgent" state is kept in sync purely as a
    // convenience pointer to the most-recently-picked agent; the source of
    // truth for what's actually tagged is the input text itself, parsed at
    // send time (see parseTaggedAgentIds).
    const selectAgent = (agent: Agent) => {
        const rawName = agent.name || `Agent ${agent.id}`;
        // Normalize: remove any leading @ in the agent name (defensive)
        const agentName = rawName.replace(/^@+/, '').trim();

        // Replace the "@search..." the user typed with "@AgentName ".
        // If we don't know the start index (e.g. selected from a UI list
        // without typing @), append at the end with a leading space.
        setInput(prev => {
            const insertion = `@${agentName} `;
            if (mentionStartIndex >= 0) {
                const before = prev.slice(0, mentionStartIndex);
                const after = prev.slice(mentionStartIndex + (mentionSearch.length + 1));
                return (before + insertion + after).replace(/[ \t]{2,}/g, ' ');
            }
            const sep = prev && !prev.endsWith(' ') ? ' ' : '';
            return prev + sep + insertion;
        });

        setSelectedAgent(String(agent.id));
        setShowAgentDropdown(false);
        setMentionSearch('');
        setMentionStartIndex(-1);
        // Place caret right after the inserted mention so the user can keep typing.
        window.requestAnimationFrame(() => {
            const ta = inputRef.current;
            if (!ta) return;
            ta.focus();
        });
    };

    const getLockedAgentMention = () => {
        if (!selectedAgent) return null;
        const name = getAgentNameById(selectedAgent);
        return name ? "" : null; // `@${name}`
    };

    // Custom right-click context menu actions on the chat textarea.
    const handleContextMenuAction = useCallback(async (action: ChatContextMenuAction) => {
        const ta = inputRef.current;
        if (!ta) return;
        const start = ta.selectionStart ?? 0;
        const end = ta.selectionEnd ?? 0;
        const value = ta.value;

        const insertAtCursor = (text: string) => {
            const next = value.slice(0, start) + text + value.slice(end);
            setInput(next);
            const pos = start + text.length;
            window.requestAnimationFrame(() => {
                ta.focus();
                ta.setSelectionRange(pos, pos);
            });
        };

        switch (action) {
            case "cut": {
                if (start === end) return;
                try { await navigator.clipboard.writeText(value.slice(start, end)); } catch {}
                setInput(value.slice(0, start) + value.slice(end));
                window.requestAnimationFrame(() => {
                    ta.focus();
                    ta.setSelectionRange(start, start);
                });
                break;
            }
            case "copy": {
                if (start === end) return;
                try { await navigator.clipboard.writeText(value.slice(start, end)); } catch {}
                break;
            }
            case "paste": {
                try {
                    const txt = await navigator.clipboard.readText();
                    if (txt) insertAtCursor(txt);
                } catch {}
                break;
            }
            case "mention-agent": {
                // Insert "@" at cursor — the existing input handler picks it up
                // and opens the mention dropdown.
                const needsSpace = start > 0 && !/\s/.test(value[start - 1] || "");
                insertAtCursor(needsSpace ? " @" : "@");
                break;
            }
            case "create-agent": {
                if (canCreateAgent) {
                    navigate("/agents?create=1");
                } else {
                    toast.error("Vous n'avez pas l'accès à la création d'agents.");
                }
                break;
            }
        }
    }, [navigate, canCreateAgent]);

    const handleInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        const cursorPos = e.target.selectionStart || 0;

        // If agent is locked, protect the locked mention at the start
        if (agentLocked && selectedAgent) {
            const lockedMention = getLockedAgentMention(); // e.g. "@AgentName"
            const prev = input; // previous state

            if (lockedMention) {
                // 1) If user removed or changed the beginning, restore previous or enforce mention
                if (!value.startsWith(lockedMention)) {
                    const restore = prev && prev.startsWith(lockedMention) ? prev : `${lockedMention} `;
                    setInput(restore);

                    // restore caret to after the mention
                    window.requestAnimationFrame(() => {
                        const pos = restore.length;
                        inputRef.current?.setSelectionRange(pos, pos);
                    });
                    return;
                }
                // 2) Prevent editing inside the mention itself
                const mentionEnd = 0; //lockedMention.length;
                // if caret is inside mention and attempt to edit (cursor at or before mentionEnd)
                if (cursorPos <= mentionEnd) {
                    // ensure beginning equals the locked mention
                    if (value.slice(0, mentionEnd) !== lockedMention) {
                        const restore = prev && prev.startsWith(lockedMention) ? prev : `${lockedMention} `;
                        setInput(restore);
                        window.requestAnimationFrame(() => {
                            inputRef.current?.setSelectionRange(mentionEnd + 1, mentionEnd + 1);
                        });
                        return;
                    }
                }
            }
        }

        // Normal update
        setInput(value);
        const textBeforeCursor = value.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf("@");


        // Always allow the @-dropdown to open, even when an agent is already
        // locked into the conversation — the user can switch to a different
        // agent or team without starting a new conversation.
        if (lastAtIndex !== -1) {
            const afterAt = textBeforeCursor.slice(lastAtIndex + 1);

            // Only show dropdown if there's no space after @
            if (!afterAt.includes(" ")) {
                setMentionSearch(afterAt.toLowerCase());
                setMentionStartIndex(lastAtIndex);
                setShowAgentDropdown(true);
            } else {
                setShowAgentDropdown(false);
            }
        } else {
            setShowAgentDropdown(false);
        }
    };

    const filteredAgents = agents.filter((agent) => {
        const matchesSearch = (agent.name || `Agent ${agent.id}`).toLowerCase().includes(mentionSearch);
        if (dropdownTab === "contacts") return false; // contacts handled separately
        if (dropdownTab === "teams") return matchesSearch && agent.isTeam;
        return matchesSearch && !agent.isTeam;
    });

    const filteredContacts = contacts.filter((c) => {
        if (dropdownTab !== "contacts") return false;
        const search = mentionSearch.toLowerCase();
        return (
            (c.name || "").toLowerCase().includes(search) ||
            c.email.toLowerCase().includes(search) ||
            (c.company || "").toLowerCase().includes(search)
        );
    });

    const handleAddContact = async () => {
        if (!newContactEmail.trim() || !userId) return;
        try {
            await createContact({
                userId,
                name: newContactName.trim() || undefined,
                email: newContactEmail.trim(),
            });
            // Reload contacts
            const contactsData = await getContactsByUser(userId);
            setContacts(contactsData.contacts || []);
            setNewContactName("");
            setNewContactEmail("");
            setShowAddContact(false);
        } catch {
            // silently fail
        }
    };

    const handleDeleteContact = async (contactId: number, e: React.MouseEvent) => {
        e.stopPropagation();
        try {
            await deleteContact(contactId);
            setContacts(prev => prev.filter(c => c.id !== contactId));
        } catch { /* silent */ }
    };

    const selectContact = (contact: EmailContact) => {
        // Insert the contact's email into the input for the chatbot to use
        setInput(prev => {
            if (mentionStartIndex >= 0) {
                const before = prev.slice(0, mentionStartIndex);
                const after = prev.slice(mentionStartIndex + (mentionSearch.length + 1));
                return `${before}${contact.email} ${after}`.replace(/\s{2,}/g, ' ').trimStart();
            }
            return `${prev.trimEnd()} ${contact.email} `.trimStart();
        });
        setShowAgentDropdown(false);
        setMentionSearch("");
        inputRef.current?.focus();
    };

    /* ----------------------------- Send Message ----------------------------- */
    const handleSend = async (promptOverride?: string, skipSuggestions?: boolean, toolOverrides?: { webSearch?: boolean; codeInterpreter?: boolean }) => {
        const textToSend = promptOverride ?? input;
        console.log("🔴 handleSend called");
        console.log("🔴 promptOverride:", promptOverride);
        console.log("🔴 input:", input);
        console.log("🔴 textToSend:", textToSend);
        if (!textToSend.trim() && !selectedFile) return;

        // Sending a new message means the user wants to see it: force-follow
        // the bottom even if they had scrolled up to read earlier content.
        userHasScrolledUp.current = false;

        if (!activeConversationId) {
            window.dispatchEvent(new CustomEvent("mindstate:close-conversation-sidebar"));
        }

        if (promptOverride && promptOverride === lastPromptRef.current) {
            console.log("⚪ Ignoring duplicate initialPrompt send:", promptOverride);
            return;
        }
        if (!userId) {
            setError("Utilisateur non authentifié.");
            return;
        }
        if (!selectedLLM) {
            setError("Modèle LLM non chargé.");
            return;
        }
        if (quotaExceeded) {
            setError("Quota mensuel dépassé. Contactez votre administrateur pour augmenter votre limite.");
            return;
        }

        // Parse @mentions out of the input text. The source of truth for
        // tagging is now the textarea itself: every "@AgentName" matched
        // against the agents list becomes a tag. This natively supports
        // multi-agent ("@A1 plan, @A2 code, @A3 review") and team mentions.
        // Order is preserved so the first mention drives the path agent_id;
        // any extras are forwarded as `extra_agent_ids` to the backend.
        const taggedIds: string[] = (() => {
            const out: string[] = [];
            for (const a of agents) {
                const name = (a.name || "").trim();
                if (!name) continue;
                const re = new RegExp(`@${escapeRegExp(name)}(?![\\w-])`, "g");
                if (re.test(textToSend)) out.push(String(a.id));
            }
            // Fallback: if user picked an agent from the dropdown but the
            // mention parsing didn't catch it (e.g. unicode quirks), still
            // honor the explicit selection.
            if (selectedAgent && !out.includes(String(selectedAgent))) {
                out.unshift(String(selectedAgent));
            }
            return out;
        })();

        // Detect team mention: any tagged id looking like "team-123".
        let teamIdToSend: number | null = null;
        let primaryTagId: string | null = null;
        const extraAgentIds: number[] = [];
        for (const id of taggedIds) {
            if (id.startsWith("team-")) {
                if (teamIdToSend == null) {
                    const parsed = parseInt(id.slice(5), 10);
                    if (!Number.isNaN(parsed)) teamIdToSend = parsed;
                }
                continue;
            }
            const numeric = parseInt(id, 10);
            if (Number.isNaN(numeric)) continue; // skip static-* placeholder ids
            if (primaryTagId == null) primaryTagId = String(numeric);
            else extraAgentIds.push(numeric);
        }

        let agentIdToUse: string;
        if (teamIdToSend != null) {
            agentIdToUse = "1"; // placeholder — backend uses team's root agent
        } else {
            agentIdToUse = primaryTagId ?? "0";
        }

        // NEW: workspace can be null/empty → backend auto-creates workspace
        const workspaceIdToUse = effectiveWorkspaceId ?? null;

        // Create message with file attachment if present (optimistic UI)
        const userMessage: Message = { from: "user", text: textToSend };
        if (selectedFile) {
            userMessage.file = {
                id: "", // Will be set by backend
                filename: selectedFile.name,
                content_type: selectedFile.type,
                size: selectedFile.size,
            };
        }

        // Optimistically add the user's message
        setMessages((prev) => [...prev, userMessage]);
        if (selectedAgent) {
            // keep the mention in the input after send so the chip stays visible
            const name = getAgentNameById(selectedAgent) || '';
            setInput(""); //name ? `@${name} ` :
        } else {
            setInput("");
        }

        // Store file data for the API call before clearing UI state
        const fileToSend = selectedFile; // raw File or null

        // Clear file selection UI state
        setSelectedFile(null);

        setIsSending(true);
        setIsAssistantTyping(true);
        // don't mark streaming true yet — show typing indicator first
        setIsStreaming(false);
        // Reset activity tracking
        const initialStep: ActivityStep = {
            id: 'intent-' + Date.now(),
            event: 'start',
            name: 'intent_analysis',
            label: currentLanguage === 'Français' 
                ? `Analyse de votre demande : "${textToSend.length > 40 ? textToSend.substring(0, 40) + '...' : textToSend}"`
                : `Analyzing your request: "${textToSend.length > 40 ? textToSend.substring(0, 40) + '...' : textToSend}"`,
            status: 'running' as any
        };
        setActivitySteps([initialStep]);
        setShowActivity(true);
        console.log("Activity steps initialized:", [initialStep]);
        // Clear any previous tool suggestions
        setPendingSuggestions([]);
        setPendingSuggestionMessage("");
        setPendingSuggestionFile(null);
        setError(null);

        // Reset textarea height after sending
        if (inputRef.current) {
            inputRef.current.style.height = 'auto';
        }

        // Heuristic: only retry on transient network failures, never on app/auth errors
        const isTransientNetworkError = (e: any): boolean => {
            if (!e) return false;
            if (e.name === 'AbortError') return false; // user-initiated stop
            if (e.name === 'TypeError') return true; // typical for fetch network failure
            const msg = String(e?.message || e || '').toLowerCase();
            return /failed to fetch|networkerror|load failed|stream|econn|timeout|terminated|network request/.test(msg);
        };

        // Fresh abort controller for this stream — exposed to the Stop button
        const abortController = new AbortController();
        streamAbortRef.current = abortController;

        try {
            let streamedText = "";
            let receivedAnyChunk = false;
            let parentNotifiedConvId: string | null = null; // dedupe onConversationCreated calls
            const assistantMessageId = createMessageId();
            const requestStartedAt = performance.now();
            let firstTokenAt: number | null = null;

            // Get current language code
            const currentLanguage = getSelectedLanguage();
            const languageCode = getLanguageCode(currentLanguage);

            // Use toolOverrides if provided (from Accept suggestion), otherwise use current state
            const effectiveWebSearch = toolOverrides?.webSearch ?? webSearchEnabled;
            const effectiveCodeInterpreter = toolOverrides?.codeInterpreter ?? codeIntegratorEnabled;

            const MAX_STREAM_ATTEMPTS = 3;
            let res: any = null;
            let attempt = 0;
            // eslint-disable-next-line no-constant-condition
            while (true) {
                try {
                    res = await sendMessage(
                        agentIdToUse,
                        userId,
                        textToSend,
                        selectedLLM,
                        activeConversationId,
                        workspaceIdToUse,
                        fileToSend,
                        effectiveWebSearch,
                        effectiveCodeInterpreter,
                        enableWorkspaceFiles,
                        enableGithubMcp,
                        enableOutlookMcp,
                        enableTeamsMcp,
                        enableSharePointMcp,
                        gitHubRepoUrl,
                        null,  // No file info needed
                        true,  // streaming enabled
                (chunk) => {
                    // Update message progressively as chunks arrive
                    streamedText += chunk;
                    if (!receivedAnyChunk) {
                        firstTokenAt = performance.now();
                        // Mark intent analysis as done when first chunk arrives
                        setActivitySteps(prev => {
                            const hasIntent = prev.some(s => s.name === 'intent_analysis');
                            if (hasIntent) {
                                return prev.map(s => 
                                    s.name === 'intent_analysis' ? { ...s, status: 'done' as any, event: 'end', duration_ms: 500 } : s
                                );
                            }
                            return prev;
                        });
                        // first chunk: mark streaming and append a new assistant message
                        receivedAnyChunk = true;
                        setIsStreaming(true);
                        setMessages((prev) => [...prev, {
                            id: assistantMessageId,
                            from: 'assistant',
                            text: streamedText,
                            metrics: {
                                firstBlockMs: firstTokenAt ? firstTokenAt - requestStartedAt : undefined,
                                firstTokenMs: firstTokenAt ? firstTokenAt - requestStartedAt : undefined,
                            },
                        }]);
                    } else {
                        setMessages((prev) => {
                            const updated = [...prev];
                            // update last assistant message
                            if (updated.length > 0 && updated[updated.length - 1].from === 'assistant') {
                                updated[updated.length - 1] = { ...updated[updated.length - 1], id: updated[updated.length - 1].id || assistantMessageId, text: streamedText };
                            } else {
                                updated.push({ id: assistantMessageId, from: 'assistant', text: streamedText });
                            }
                            return updated;
                        });
                    }
                },
                languageCode,  // Pass language code to backend
                // Live activity step callback
                (step) => {
                    setActivitySteps(prev => {
                        if (step.event === "start") {
                            return [...prev, {
                                id: step.id, name: step.name, label: step.label,
                                status: "running" as const, detail: step.detail,
                            }];
                        }
                        // event === "end" — update existing step with sources
                        return prev.map(s => s.id === step.id
                            ? { ...s, status: "done" as const, label: step.label,
                                duration_ms: step.duration_ms, sources: step.sources }
                            : s
                        );
                    });
                },
                skipSuggestions ?? false,  // Skip tool suggestions if re-sending
                // Smart Tool Suggestion callback
                (suggestion) => {
                    setPendingSuggestions(prev => [...prev, suggestion]);
                    setPendingSuggestionMessage(textToSend);
                    setPendingSuggestionFile(fileToSend);
                },
                teamIdToSend,  // Pass tagged team id so backend can load team context
                extraAgentIds,  // Additional @-tagged agents (multi-tag)
                (metadata: StreamDoneMetadata) => {
                    const finishedAt = performance.now();
                    const firstDelta = firstTokenAt ? firstTokenAt - requestStartedAt : undefined;
                    setMessages((prev) => {
                        const updated = [...prev];
                        const index = updated.findIndex((message) => message.id === assistantMessageId);
                        const targetIndex = index >= 0 ? index : updated.length - 1;
                        if (targetIndex >= 0 && updated[targetIndex]?.from === "assistant") {
                            updated[targetIndex] = {
                                ...updated[targetIndex],
                                id: updated[targetIndex].id || assistantMessageId,
                                metrics: {
                                    ...updated[targetIndex].metrics,
                                    firstBlockMs: updated[targetIndex].metrics?.firstBlockMs ?? firstDelta,
                                    firstTokenMs: updated[targetIndex].metrics?.firstTokenMs ?? firstDelta,
                                    totalMs: finishedAt - requestStartedAt,
                                    inputTokens: metadata.usage?.input_tokens,
                                    outputTokens: metadata.usage?.output_tokens,
                                    totalTokens: metadata.usage?.total_tokens,
                                },
                            };
                        }
                        return updated;
                    });
                },
                // Team orchestration events — reduce into the assistant message
                // so TeamRunPanel can render the live trace above the reply.
                (event: TeamEvent) => {
                    if (event.type === "team_chat_start") {
                        // Make sure the assistant bubble exists immediately
                        // so the panel can attach to it before any tokens arrive.
                        setMessages((prev) => {
                            if (prev.some((m) => m.id === assistantMessageId)) return prev;
                            return [...prev, { id: assistantMessageId, from: "assistant", text: "" }];
                        });
                        return;
                    }
                    setMessages((prev) => {
                        const idx = prev.findIndex((m) => m.id === assistantMessageId);
                        const targetIdx = idx >= 0 ? idx : prev.length - 1;
                        if (targetIdx < 0 || prev[targetIdx]?.from !== "assistant") return prev;
                        const current = prev[targetIdx].teamRun ?? null;
                        const next = reduceTeamEvent(current, event);
                        if (next === current) return prev;
                        const updated = [...prev];
                        updated[targetIdx] = { ...updated[targetIdx], teamRun: next ?? undefined };
                        return updated;
                    });
                },
                        // onConversationMeta: stream the title into the header
                        // as soon as the backend exposes it via response headers.
                        (meta: { id: string; title: string }) => {
                            if (meta.title) {
                                streamConversationTitle(meta.title);
                            }
                            if (!activeConversationId && meta.id && parentNotifiedConvId !== meta.id) {
                                // Tell the parent sidebar early so the new
                                // conversation appears with its title right away.
                                onConversationCreatedRef.current?.(meta.id, meta.title);
                                parentNotifiedConvId = meta.id;
                                skipNextLoadRef.current = meta.id;
                                setActiveConversationId(meta.id);
                            }
                        },
                        abortController.signal,
                    );
                    break; // success — exit retry loop
                } catch (streamErr: any) {
                    attempt += 1;
                    // User cancelled — exit cleanly, no retry, no error toast
                    if (streamErr?.name === 'AbortError' || abortController.signal.aborted) {
                        throw streamErr;
                    }
                    // Only retry transient network failures, and only if no chunks have been received yet
                    if (!isTransientNetworkError(streamErr) || receivedAnyChunk || attempt >= MAX_STREAM_ATTEMPTS) {
                        throw streamErr;
                    }
                    const backoffMs = 400 * Math.pow(2, attempt - 1); // 400, 800
                    console.warn(`[chat] stream attempt ${attempt} failed (${streamErr?.message || streamErr}) — retrying in ${backoffMs}ms`);
                    setActivitySteps(prev => prev.map(s =>
                        s.name === 'intent_analysis' && s.status === 'running'
                            ? { ...s, label: `${s.label} — reconnexion (${attempt}/${MAX_STREAM_ATTEMPTS - 1})` }
                            : s
                    ));
                    await new Promise(r => setTimeout(r, backoffMs));
                    // Reset partial state for the next attempt
                    streamedText = "";
                }
            }

            // If tool suggestions were returned, don't process as a normal response
            if (res?.has_suggestions) {
                // Suggestions are already in state via onToolSuggestion callback
                // Don't add any assistant message — wait for user decision
                if (!activeConversationId && res.conversation_id && parentNotifiedConvId !== res.conversation_id) {
                    skipNextLoadRef.current = res.conversation_id;
                    setActiveConversationId(res.conversation_id);
                    onConversationCreatedRef.current?.(res.conversation_id, res.conversation_title || res.title);
                    parentNotifiedConvId = res.conversation_id;
                }
                return;
            }

            // If the streaming produced no chunks, try to use any final content from the response
            const finalFromResponse = (res && (res.content || res.text || res.message)) || "";
            const finalText = streamedText.trim() || String(finalFromResponse || "").trim();

            setMessages((prev) => {
                const updated = [...prev];
                if (receivedAnyChunk) {
                    // streaming occurred: update last assistant message or remove if empty
                    if (finalText) {
                        if (updated.length > 0 && updated[updated.length - 1].from === 'assistant') {
                            updated[updated.length - 1] = { ...updated[updated.length - 1], id: updated[updated.length - 1].id || assistantMessageId, text: finalText };
                        } else {
                            updated.push({ id: assistantMessageId, from: 'assistant', text: finalText });
                        }
                        return updated;
                    }

                    // no final text: remove last empty assistant message
                    if (updated.length > 0 && updated[updated.length - 1].from === 'assistant' && !updated[updated.length - 1].text) {
                        updated.pop();
                    }
                    return updated;
                }

                // no streaming happened: if finalText exists append assistant message
                if (finalText) {
                    return [...prev, {
                        id: assistantMessageId,
                        from: 'assistant',
                        text: finalText,
                        metrics: {
                            totalMs: performance.now() - requestStartedAt,
                        },
                    }];
                }

                return prev;
            });

            if (res.agent_id) {
                const agentIdStr = String(res.agent_id);
                setSelectedAgent(agentIdStr);
                setAgentLocked(true);

                const convId = res.conversation_id || activeConversationId;
                if (convId) {
                    setConversationAgentMap(prev => ({ ...prev, [String(convId)]: agentIdStr }));
                }
            }

            if (!effectiveWorkspaceId && res.workspace_id) {
                setEffectiveWorkspaceId(String(res.workspace_id));
            }

            if (!activeConversationId && res.conversation_id && parentNotifiedConvId !== res.conversation_id) {
                skipNextLoadRef.current = res.conversation_id;
                setActiveConversationId(res.conversation_id);
                onConversationCreatedRef.current?.(res.conversation_id, res.conversation_title || res.title);
                parentNotifiedConvId = res.conversation_id;
            }

            if (onSendFromDashboard && promptOverride) {
                onSendFromDashboard(agentIdToUse, textToSend);
            }
        } catch (err: any) {
            const userCancelled = err?.name === 'AbortError' || abortController.signal.aborted;
            // On cancel: keep whatever was already streamed, just append a small marker
            setMessages((prev) => {
                const trimmed = [...prev];
                const last = trimmed[trimmed.length - 1];
                if (last && last.from === 'assistant' && !last.text) {
                    // Empty placeholder: remove it (no point keeping a blank bubble)
                    trimmed.pop();
                } else if (userCancelled && last && last.from === 'assistant' && last.text) {
                    // Mark the partial reply so the user sees it was interrupted
                    trimmed[trimmed.length - 1] = { ...last, text: last.text + "\n\n_(génération interrompue)_" };
                }
                return trimmed;
            });
            if (!userCancelled) {
                setError(err?.message || t.sendMessageError);
            }
        } finally {
            streamAbortRef.current = null;
            setIsSending(false);
            setIsAssistantTyping(false);
            setIsStreaming(false);
            // Refresh quota indicator after each message exchange
            setQuotaRefresh(prev => prev + 1);
        }
    };

    // ── Smart Tool Suggestion handlers ──────────────────────────────
    const handleAcceptSuggestion = (tool: string) => {
        // Enable the suggested tool in UI state (for future messages)
        if (tool === "web_search") {
            setWebSearchEnabled(true);
        } else if (tool === "code_interpreter") {
            setCodeIntegratorEnabled(true);
        }

        const msgToResend = pendingSuggestionMessage;
        const fileToResend = pendingSuggestionFile;

        // Build tool overrides — pass explicitly to avoid React state timing issues
        const toolOverrides: { webSearch?: boolean; codeInterpreter?: boolean } = {};
        if (tool === "web_search") toolOverrides.webSearch = true;
        if (tool === "code_interpreter") toolOverrides.codeInterpreter = true;

        // Clear suggestions
        setPendingSuggestions([]);
        setPendingSuggestionMessage("");
        setPendingSuggestionFile(null);

        // Remove the user message that was added optimistically (we'll re-add via handleSend)
        setMessages(prev => {
            const updated = [...prev];
            if (updated.length > 0 && updated[updated.length - 1].from === "user") {
                updated.pop();
            }
            return updated;
        });

        // Re-send with the tool enabled via explicit overrides + skip_suggestions=true
        setTimeout(() => {
            if (fileToResend) {
                setSelectedFile(fileToResend);
            }
            handleSend(msgToResend, true, toolOverrides);
        }, 100);
    };

    const handleRefuseSuggestion = () => {
        const msgToResend = pendingSuggestionMessage;
        const fileToResend = pendingSuggestionFile;

        // Clear suggestions
        setPendingSuggestions([]);
        setPendingSuggestionMessage("");
        setPendingSuggestionFile(null);

        // Remove the user message that was added optimistically (we'll re-add via handleSend)
        setMessages(prev => {
            const updated = [...prev];
            if (updated.length > 0 && updated[updated.length - 1].from === "user") {
                updated.pop();
            }
            return updated;
        });

        // Re-send without tool but skip suggestions this time
        setTimeout(() => {
            if (fileToResend) {
                setSelectedFile(fileToResend);
            }
            handleSend(msgToResend, true);
        }, 100);
    };

    const handleAssistantFeedback = async (messageIndex: number, feedback: "like" | "dislike") => {
        const targetMessage = messages[messageIndex];
        if (!targetMessage || targetMessage.from !== "assistant") return;

        const nextFeedback = targetMessage.feedback === feedback ? null : feedback;
        setMessages(prev => prev.map((message, index) => {
            if (index !== messageIndex || message.from !== "assistant") return message;
            return {
                ...message,
                feedback: nextFeedback,
            };
        }));

        try {
            const convId = activeConversationId || conversationId;
            if (!convId || !userId) {
                toast.success(nextFeedback ? "Merci, retour noté." : "Retour retiré.");
                return;
            }

            if (!nextFeedback) {
                await deleteConversationFeedback(convId, userId, messageIndex);
                toast.success("Retour retiré.");
                return;
            }

            const previousUserMessage = [...messages]
                .slice(0, messageIndex)
                .reverse()
                .find(message => message.from === "user" && message.text.trim());

            await saveConversationFeedback(convId, {
                user_id: userId,
                feedback: nextFeedback,
                message_index: messageIndex,
                user_prompt: previousUserMessage?.text,
                assistant_response: targetMessage.text,
            });

            toast.success(nextFeedback === "like" ? "Merci, retour enregistré." : "Merci, retour transmis au superadmin.");
        } catch (err: any) {
            setMessages(prev => prev.map((message, index) => {
                if (index !== messageIndex || message.from !== "assistant") return message;
                return { ...message, feedback: targetMessage.feedback ?? null };
            }));
            toast.error(err?.response?.data?.detail || "Impossible d'enregistrer le retour.");
        }
    };

    const handleCopyAssistantResponse = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success("Réponse copiée.");
        } catch {
            toast.error("Impossible de copier la réponse.");
        }
    };

    const handleRegenerateAssistantResponse = (messageIndex: number) => {
        const previousUserMessage = [...messages]
            .slice(0, messageIndex)
            .reverse()
            .find(message => message.from === "user" && message.text.trim());

        if (!previousUserMessage) {
            toast.error("Impossible de retrouver la demande à régénérer.");
            return;
        }

        const regenerationPrompt = `${previousUserMessage.text}\n\nRéponds autrement, avec une formulation plus utile, plus claire et mieux adaptée à ma demande.`;
        handleSend(regenerationPrompt, true);
    };

    const getToolSuggestionIcon = (tool: string) => {
        if (tool === "web_search") return <Search size={18} />;
        if (tool === "code_interpreter") return <Code size={18} />;
        return <Zap size={18} />;
    };

    const getToolSuggestionLabel = (tool: string) => {
        if (tool === "web_search") return "Recherche Web";
        if (tool === "code_interpreter") return "Code Interpreter";
        return tool;
    };


    const hasSentInitialRef = useRef(false);

    useEffect(() => {
        console.log("🟡 ChatInterface useEffect triggered");
        console.log("🟡 initialPrompt:", initialPrompt);
        console.log("🟡 lastPromptRef.current:", lastPromptRef.current);
        console.log("🟡 hasSentInitialRef.current:", hasSentInitialRef.current);
        console.log("🟡 userId:", userId);
        console.log("🟡 selectedLLM:", selectedLLM);

        if (
            initialPrompt &&
            initialPrompt !== lastPromptRef.current &&
            !hasSentInitialRef.current &&
            userId &&
            selectedLLM
        ) {
            console.log("🟡 ChatInterface - WILL SEND MESSAGE");
            // NOTE: Do NOT set refs synchronously here.
            // React StrictMode double-fires effects (mount → cleanup → remount).
            // If we set refs now and the cleanup clears the timer, the remount
            // will see the refs already set and skip — the message is never sent.
            // Instead, set refs inside the callback so they only commit once the
            // message is actually dispatched.

            const timer = setTimeout(() => {
                // Guard again: StrictMode may schedule this twice
                if (hasSentInitialRef.current) return;
                hasSentInitialRef.current = true;

                console.log("🟡 ChatInterface - SENDING MESSAGE NOW");
                handleSend(initialPrompt).then(() => {
                    // Only mark as sent after successful send
                    lastPromptRef.current = initialPrompt;
                    onPromptHandled?.();
                }).catch((err) => {
                    console.error("Failed to send initial prompt:", err);
                    // Reset on failure so user can retry
                    hasSentInitialRef.current = false;
                });
            }, 100);

            return () => clearTimeout(timer);
        }

        if (!initialPrompt && lastPromptRef.current) {
            console.log("🟡 ChatInterface - RESETTING refs");
            hasSentInitialRef.current = false;
            lastPromptRef.current = "";
        }
    }, [initialPrompt, userId, selectedLLM]);

    /* ------------------------ Send Outlook Email ------------------------ */
    const handleSendOutlookEmail = async () => {
        if (!outlookTo.trim() || !outlookSubject.trim() || !outlookBody.trim()) return;
        setIsSendingOutlook(true);
        const ccPart = outlookCc.trim() ? `\nCC: ${outlookCc.trim()}` : '';
        const prompt = `Please send the following email via Microsoft Outlook:\n\nTo: ${outlookTo.trim()}${ccPart}\nSubject: ${outlookSubject.trim()}\n\nBody:\n${outlookBody.trim()}\n\nConfirm and send it.`;
        setIsOutlookModalOpen(false);
        setOutlookTo("");
        setOutlookCc("");
        setOutlookSubject("");
        setOutlookBody("");
        setIsSendingOutlook(false);
        await handleSend(prompt);
    };

    /* ------------------------ Send to Teams ------------------------ */
    const handleSendToTeams = async () => {
        if (!teamsTeamId.trim() || !teamsChannelId.trim() || !teamsMessage.trim()) return;
        setIsSendingToTeams(true);
        const prompt = `Please post the following message to the Microsoft Teams channel:\n\nTeam ID: ${teamsTeamId.trim()}\nChannel ID: ${teamsChannelId.trim()}${teamsSubject.trim() ? `\nSubject: ${teamsSubject.trim()}` : ''}\n\nMessage:\n${teamsMessage.trim()}\n\nConfirm and send it.`;
        setIsTeamsModalOpen(false);
        setTeamsTeamId("");
        setTeamsChannelId("");
        setTeamsMessage("");
        setTeamsSubject("");
        setIsSendingToTeams(false);
        await handleSend(prompt);
    };

    /* ------------------------ Send to Slack ------------------------ */
    const handleSendToSlack = async () => {
        if (!slackChannel.trim() || !slackMessage.trim()) return;
        setIsSendingToSlack(true);
        const prompt = `Please post the following message to the Slack channel:\n\nChannel: ${slackChannel.trim()}\n\nMessage:\n${slackMessage.trim()}\n\nConfirm and send it.`;
        setIsSlackModalOpen(false);
        setSlackChannel("");
        setSlackMessage("");
        setIsSendingToSlack(false);
        await handleSend(prompt);
    };

    const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        // Submit on Enter (without Shift)
        if (e.key === "Enter" && !e.shiftKey && !isSending && !showAgentDropdown) {
            e.preventDefault();
            handleSend();
        }

        if (e.key === "Escape" && showAgentDropdown) {
            setShowAgentDropdown(false);
        }
    };

    // Auto-resize textarea
    const handleTextareaInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
        const target = e.target as HTMLTextAreaElement;
        target.style.height = 'auto';
        const maxHeight = Math.min(window.innerHeight * 0.4, 300); // 40vh or 300px max
        target.style.height = Math.min(target.scrollHeight, maxHeight) + 'px';
        // Keep the highlight overlay sized in sync with the textarea so its
        // background tags remain anchored on top of the right line.
        if (mirrorRef.current) {
            mirrorRef.current.style.height = target.style.height;
            mirrorRef.current.scrollTop = target.scrollTop;
        }
    };

    // Render the textarea content with @AgentName mentions wrapped in a
    // styled <span>. Used by the mirror overlay below the textarea so the
    // tag is visually highlighted while the user types in plain text.
    const renderHighlightedInput = (text: string): React.ReactNode[] => {
        if (!text) return [];
        // Build one regex that matches any known agent/team name preceded by '@'.
        // Sort by descending length so "@Master AI" wins over "@Master".
        const names = (agents || [])
            .map(a => (a.name || "").trim())
            .filter(Boolean)
            .sort((a, b) => b.length - a.length);
        if (!names.length) {
            // No agents loaded yet — render plain text (preserve newlines).
            return [text];
        }
        const pattern = new RegExp(
            `@(?:${names.map(escapeRegExp).join("|")})(?![\\w-])`,
            "g"
        );
        const out: React.ReactNode[] = [];
        let lastIndex = 0;
        let match: RegExpExecArray | null;
        let key = 0;
        while ((match = pattern.exec(text)) !== null) {
            if (match.index > lastIndex) {
                out.push(text.slice(lastIndex, match.index));
            }
            out.push(
                <span key={`mention-${key++}`} className="chat-mention-pill">
                    {match[0]}
                </span>
            );
            lastIndex = match.index + match[0].length;
        }
        if (lastIndex < text.length) {
            out.push(text.slice(lastIndex));
        }
        return out;
    };

    // Override display names for rebranded models
    const MODEL_DISPLAY_NAMES: Record<string, string> = {
        "moonshot": "MindState Reasoner",
        "kimi": "MindState Reasoner",
    };

    const getModelDisplayName = (llm: LLM): string => {
        const key = `${llm.provider || llm.id || ""}`.toLowerCase();
        for (const [match, label] of Object.entries(MODEL_DISPLAY_NAMES)) {
            if (key.includes(match)) return label;
        }
        return llm.name || llm.id;
    };

    // Get selected LLM name for display
    const getSelectedLLMName = () => {
        if (!selectedLLM) return null;
        const llm = llms.find(l => l.id === selectedLLM);
        if (!llm) return selectedLLM;
        return getModelDisplayName(llm);
    };

    const selectedAgentDisplayName = selectedAgent
        ? agents.find((agent) => String(agent.id) === String(selectedAgent))?.name || null
        : null;
    const conversationMetaItems = [
        messages.length > 0 ? `${messages.length} message${messages.length > 1 ? "s" : ""}` : null,
        selectedAgentDisplayName,
        getSelectedLLMName(),
    ].filter(Boolean);

    const toggleFocusMode = () => {
        setIsFocusMode((prev) => {
            const next = !prev;
            if (next) {
                setShowAssetsPanel(false);
                window.dispatchEvent(new CustomEvent("mindstate:close-conversation-sidebar"));
            }
            return next;
        });
        setShowHeaderMenu(false);
    };

    // Get conversation subject (first user message or default)
    const getConversationSubject = () => {
        const firstUserMessage = messages.find(m => m.from === "user");
        if (firstUserMessage) {
            const text = firstUserMessage.text;
            return text.length > 30 ? text.substring(0, 30) + "..." : text;
        }
        return "Sujet de la conversation";
    };

    /* ----------------------------------- UI ----------------------------------- */
    return (
        <div
            className={`chat-interface-modern${isDragOver ? ' is-drag-over' : ''}${isFocusMode ? ' is-focus-mode' : ''}`}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {isDragOver && (
                <div className="chat-dropzone-overlay" aria-hidden="true">
                    <div className="chat-dropzone-card">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        <div className="chat-dropzone-title">Déposer le fichier ici</div>
                        <div className="chat-dropzone-subtitle">Il sera attaché à votre prochain message</div>
                    </div>
                </div>
            )}
            <div className="chat-main-modern">
                <div className="chat-container-modern">
                    {/* New Header Design */}
                    {/* New Header Design */}
                    {typeof headerSlot === 'boolean' && headerSlot === true ? (
                        null // Hide header if headerSlot is true (meaning "use external header/no header")
                    ) : React.isValidElement(headerSlot) ? (
                        headerSlot // Render custom header component
                    ) : !hideHeader ? (
                        <div className="chat-header-new">
                            <div className="header-left">
                                {/* LLM Selector moved to header */}
                                <div className="header-llm-selector" ref={llmDropdownRef}>
                                    <button
                                        className={`llm-selector-btn ${showLLMDropdown ? 'active' : ''}`}
                                        onClick={() => setShowLLMDropdown(!showLLMDropdown)}
                                        type="button"
                                    >
                                        {selectedLLM && (() => {
                                            const llm = llms.find(l => l.id === selectedLLM);
                                            if (llm) {
                                                const icon = getModelIcon(llm, brandedChatIconUrl);
                                                return <span className="llm-selector-icon" style={{ color: icon.color }}>{icon.node}</span>;
                                            }
                                            return null;
                                        })()}
                                        <span className="llm-selected-name">{getSelectedLLMName() || t.modelButtonLabel}</span>
                                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                    </button>
                                    {showLLMDropdown && (
                                        <div className="llm-dropdown">
                                            {llms.length > 0 ? (
                                                llms.map((llm) => {
                                                    const icon = getModelIcon(llm, brandedChatIconUrl);
                                                    return (
                                                        <div
                                                            key={llm.id}
                                                            className={`llm-dropdown-item ${llm.id === selectedLLM ? 'selected' : ''}`}
                                                            onClick={() => handleLLMChange(llm.id)}
                                                        >
                                                            <span className="model-provider-icon" style={{ color: icon.color }}>{icon.node}</span>
                                                            <span style={{ flex: 1 }}>{getModelDisplayName(llm)}</span>
                                                            {llm.id === selectedLLM && (
                                                                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                                    <g clipPath="url(#clip0_995_15312)">
                                                                        <path d="M4.16602 10.0007L8.33268 14.1673L16.666 5.83398" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                    </g>
                                                                    <defs>
                                                                        <clipPath id="clip0_995_15312">
                                                                            <rect width="20" height="20" fill="white" />
                                                                        </clipPath>
                                                                    </defs>
                                                                </svg>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                            ) : (
                                                <div className="llm-dropdown-item disabled">{t.noModelsAvailable}</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="header-center">
                                <div className="header-conversation-stack">
                                    <span className="header-conversation-subject">{conversationTitle}</span>
                                    {conversationMetaItems.length > 0 && (
                                        <div className="header-conversation-meta">
                                            {conversationMetaItems.slice(0, 3).map((item) => (
                                                <span key={String(item)}>{item}</span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="header-right" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                    type="button"
                                    className={`header-focus-btn ${isFocusMode ? "active" : ""}`}
                                    onClick={toggleFocusMode}
                                    title={isFocusMode ? "Quitter le mode focus" : "Mode focus"}
                                    aria-pressed={isFocusMode}
                                >
                                    {isFocusMode ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                                            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                                            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                                            <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                                        </svg>
                                    ) : (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                                            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                                            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                                            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                                        </svg>
                                    )}
                                    <span>{isFocusMode ? "Focus" : "Focus"}</span>
                                </button>
                                {/* Share button (owner only) + Read-Only badge (viewer) */}
                                {activeConversationId && (
                                    isReadOnly ? (
                                        <div style={{
                                            display: 'flex', alignItems: 'center', gap: 6,
                                            padding: '4px 10px', borderRadius: 20,
                                            background: '#FFF7ED', border: '1px solid #FED7AA',
                                            color: '#C2410C', fontSize: 12, fontWeight: 600,
                                        }}>
                                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                            </svg>
                                            Read-Only
                                        </div>
                                    ) : (
                                        <button
                                            className={`header-share-btn ${isShared ? 'is-shared' : ''}`}
                                            onClick={() => setIsShareModalOpen(true)}
                                            title={isShared ? "Manage sharing" : "Share conversation"}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 6,
                                                padding: '5px 12px', borderRadius: 20, cursor: 'pointer',
                                                border: isShared ? '1px solid var(--brand-primary, #C43A92)' : '1px solid #D9D9D9',
                                                background: isShared ? '#F5F3FF' : '#FAFAFA',
                                                color: isShared ? 'var(--brand-primary, #C43A92)' : '#595959',
                                                fontSize: 12, fontWeight: 600,
                                            }}
                                        >
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                                                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                                                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                                            </svg>
                                            {isShared ? 'Shared' : 'Share'}
                                        </button>
                                    )
                                )}

                                {/* Menu trois points */}
                                <div className="header-menu" ref={headerMenuRef}>
                                    <button
                                        className="header-menu-btn"
                                        onClick={() => setShowHeaderMenu(!showHeaderMenu)}
                                    >
                                        <ThreeDotsIcon />
                                    </button>
                                    {showHeaderMenu && (
                                        <div className="header-menu-dropdown">
                                            <div
                                                className="header-menu-item"
                                                onClick={() => {
                                                    setShowAssetsPanel(true);
                                                    setShowHeaderMenu(false);
                                                }}
                                            >
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                                    <polyline points="14 2 14 8 20 8"/>
                                                    <line x1="9" y1="13" x2="15" y2="13"/>
                                                    <line x1="9" y1="17" x2="15" y2="17"/>
                                                </svg>
                                                <span style={{ color: 'var(--brand-primary, #C43A92)', fontWeight: 600 }}>Fichiers générés</span>
                                            </div>
                                            <div
                                                className="header-menu-item"
                                                onClick={handleExportMarkdown}
                                            >
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                    <polyline points="14 2 14 8 20 8" />
                                                    <line x1="8" y1="13" x2="16" y2="13" />
                                                    <line x1="8" y1="17" x2="13" y2="17" />
                                                </svg>
                                                <span>Exporter en Markdown</span>
                                            </div>
                                            <div
                                                className="header-menu-item"
                                                onClick={() => {
                                                    handleDownloadPDF();
                                                    setShowHeaderMenu(false);
                                                }}
                                            >
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                                    <polyline points="7 10 12 15 17 10"></polyline>
                                                    <line x1="12" y1="15" x2="12" y2="3"></line>
                                                </svg>
                                                <span>{t.downloadLabel}</span>
                                            </div>
                                            <div
                                                className={`header-menu-item${isGeneratingReport ? ' disabled' : ''}`}
                                                onClick={!isGeneratingReport ? handleGenerateReport : undefined}
                                                style={isGeneratingReport ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
                                            >
                                                {isGeneratingReport ? (
                                                    <Loader2 size={20} className="spinning" style={{ color: '#6366f1' }} />
                                                ) : (
                                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                                        <polyline points="14 2 14 8 20 8"></polyline>
                                                        <line x1="16" y1="13" x2="8" y2="13"></line>
                                                        <line x1="16" y1="17" x2="8" y2="17"></line>
                                                        <polyline points="10 9 9 9 8 9"></polyline>
                                                    </svg>
                                                )}
                                                <span style={{ color: isGeneratingReport ? '#6366f1' : undefined }}>
                                                    {isGeneratingReport ? t.generatingReportLabel : t.generateReportLabel}
                                                </span>
                                            </div>
                                            <div
                                                className="header-menu-item delete"
                                                onClick={handleDeleteConversation}
                                            >
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="3 6 5 6 21 6"></polyline>
                                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                                    <line x1="10" y1="11" x2="10" y2="17"></line>
                                                    <line x1="14" y1="11" x2="14" y2="17"></line>
                                                </svg>
                                                <span>{t.deleteLabel}</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {/* Share Modal */}
                    {isShareModalOpen && activeConversationId && createPortal(
                        <div
                            style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.4)', padding: '16px', boxSizing: 'border-box', overflowY: 'auto' }}
                            onClick={() => setIsShareModalOpen(false)}
                        >
                            <div
                                style={{ width: 'min(420px, 100%)', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', padding: '24px', background: '#fff', borderRadius: 16, border: '1px solid #D9D9D9', boxShadow: '0 8px 32px rgba(0,0,0,0.12)' }}
                                onClick={e => e.stopPropagation()}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                                    <span style={{ fontSize: 18, fontWeight: 700, color: '#262626' }}>Share Conversation</span>
                                    <button onClick={() => setIsShareModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                                        <IconX stroke={1.5} style={{ color: '#A3A3A3' }} />
                                    </button>
                                </div>
                                <p style={{ fontSize: 13, color: '#737373', marginBottom: 20 }}>
                                    {isShared
                                        ? 'Anyone on the platform with this link can view and fork this conversation.'
                                        : 'Enable sharing so others can view and fork this conversation.'}
                                </p>
                                {isShared && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: 10, marginBottom: 20 }}>
                                        <span style={{ flex: 1, fontSize: 12, color: '#5B21B6', wordBreak: 'break-all' }}>
                                            {window.location.origin}/chat/{activeConversationId}
                                        </span>
                                        <button
                                            onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/chat/${activeConversationId}`); }}
                                            style={{ background: 'var(--brand-primary, #C43A92)', color: '#fff', border: 'none', borderRadius: 8, padding: '5px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                        >
                                            Copy Link
                                        </button>
                                    </div>
                                )}
                                <div style={{ display: 'flex', gap: 10 }}>
                                    <button
                                        onClick={async () => {
                                            if (!userId) return;
                                            const next = !isShared;
                                            await shareConversation(activeConversationId, userId, next);
                                            setIsShared(next);
                                        }}
                                        style={{
                                            flex: 1, padding: '10px', borderRadius: 10, border: 'none', cursor: 'pointer',
                                            background: isShared ? '#FEE2E2' : 'var(--brand-primary, #C43A92)',
                                            color: isShared ? '#DC2626' : '#fff',
                                            fontWeight: 600, fontSize: 14,
                                        }}
                                    >
                                        {isShared ? 'Disable Sharing' : 'Enable Sharing'}
                                    </button>
                                    <button
                                        onClick={() => setIsShareModalOpen(false)}
                                        style={{ flex: 1, padding: '10px', borderRadius: 10, border: '1px solid #D9D9D9', background: '#FAFAFA', cursor: 'pointer', fontWeight: 600, fontSize: 14, color: '#595959' }}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        </div>,
                        document.body
                    )}

                    {/* Messages Area */}
                    <div className="messages-wrapper-modern">
                        {searchOpen && (
                            <div className="chat-search-bar" role="search">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <circle cx="11" cy="11" r="7" />
                                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                </svg>
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    placeholder="Rechercher dans la conversation"
                                    value={searchQuery}
                                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentMatchIdx(0); }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            if (e.shiftKey) prevMatch(); else nextMatch();
                                        } else if (e.key === 'Escape') {
                                            e.preventDefault();
                                            closeSearch();
                                        } else if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            nextMatch();
                                        } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            prevMatch();
                                        }
                                    }}
                                    className="chat-search-input"
                                    aria-label="Rechercher dans la conversation"
                                />
                                <span className="chat-search-counter">
                                    {searchQuery.trim()
                                        ? (searchMatches.length > 0
                                            ? `${currentMatchIdx + 1}/${searchMatches.length}`
                                            : '0')
                                        : ''}
                                </span>
                                <button
                                    type="button"
                                    className="chat-search-nav"
                                    onClick={prevMatch}
                                    disabled={searchMatches.length === 0}
                                    title="Résultat précédent (Shift+Enter)"
                                    aria-label="Résultat précédent"
                                >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15" /></svg>
                                </button>
                                <button
                                    type="button"
                                    className="chat-search-nav"
                                    onClick={nextMatch}
                                    disabled={searchMatches.length === 0}
                                    title="Résultat suivant (Enter)"
                                    aria-label="Résultat suivant"
                                >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                                </button>
                                <button
                                    type="button"
                                    className="chat-search-close"
                                    onClick={closeSearch}
                                    title="Fermer (Esc)"
                                    aria-label="Fermer la recherche"
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        )}
                        <div ref={messagesContainerRef} className="messages-container-modern chat-pdf-target">
                            {isLoadingMessages ? (
                                <div className="loading-messages-container">
                                    <div className="loading-spinner-modern"></div>
                                    <p>{t.loadingConversation}</p>
                                </div>
                            ) : messages.length === 0 ? (
                                <div className="empty-state-modern">
                                    <div className="empty-icon-new">
                                        <div className="gradient-background-blur-new"></div>
                                        {brandedChatIconUrl && (
                                            <img
                                                src={brandedChatIconUrl}
                                                alt={branding.display_name || "Client"}
                                                className="empty-client-icon"
                                            />
                                        )}
                                        <svg style={{ display: brandedChatIconUrl ? "none" : "block" }} width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <g filter="url(#filter0_i_995_15198)">
                                                <rect width="64" height="64" rx="32" fill="url(#paint0_linear_995_15198)" />
                                                <path d="M47.4664 27.3796C47.003 25.6139 46.2225 23.9951 45.0761 22.5408C42.4572 19.0181 38.9144 16.9057 34.4845 16.2036C32.7924 15.9333 31.082 15.9421 29.3685 16.1712C26.0453 16.6149 23.219 17.9957 20.8165 20.2198C18.1854 22.6524 16.5695 25.608 16.1152 29.0836C15.9018 30.7113 15.8622 32.3888 17.1091 33.7668C18.0787 35.2122 19.5818 35.7117 21.2373 35.7499C24.0544 35.8145 26.8746 35.7734 29.6948 35.7734C30.8137 35.7734 31.7893 35.4091 32.6796 34.7422C33.6247 34.0341 34.2253 33.0411 35.0546 32.239C35.8016 31.5163 36.5272 30.8728 37.6309 30.6319C39.7468 30.1677 41.5913 30.6496 43.2194 31.9393C44.3017 32.7972 44.6341 34.04 44.1615 35.1711C43.756 36.1494 43.0426 36.8986 42.1035 37.4333C40.9175 38.1091 39.5913 38.206 38.262 38.2119C34.3808 38.2266 30.4996 38.2178 26.6185 38.2207C25.7038 38.2207 25.1215 38.632 24.9904 39.4223C24.8745 40.1098 24.9965 40.7621 25.5727 41.2556C26.152 41.7492 26.7465 42.2281 27.338 42.7099C29.3045 44.3023 31.2679 45.8976 33.2436 47.4812C33.4753 47.6663 33.7467 47.8279 34.0271 47.9307C34.6705 48.1687 35.3503 47.7662 35.5607 47.1433C35.8199 46.3736 35.5363 45.8124 34.9723 45.313C33.5515 44.0585 32.1277 42.8069 30.71 41.5494C30.6033 41.4554 30.399 41.4114 30.457 41.1704C30.7801 41.1704 31.1033 41.1704 31.4295 41.1704C34.1247 41.1704 36.8229 41.1734 39.5181 41.1763C43.2743 41.1763 46.1646 38.87 47.2713 35.6706C48.2134 32.9471 48.2012 30.1677 47.4695 27.3884L47.4664 27.3796ZM42.9297 25.0557C42.884 25.038 42.8261 25.0263 42.7651 25.0204C42.8261 25.0263 42.881 25.038 42.9297 25.0557ZM44.3353 28.7957C43.1096 28.164 41.8566 27.647 40.4541 27.5911C37.7711 27.1269 35.3595 27.6235 33.3229 29.4509C32.5515 30.0414 31.9966 30.8288 31.3228 31.5075C30.6033 32.2331 29.7679 32.5857 28.7191 32.5739C26.7404 32.5504 24.7648 32.5592 22.7861 32.5739C22.1092 32.5798 21.4507 32.4887 20.7982 32.3301C20.7464 32.3242 20.6976 32.3213 20.6458 32.3154C20.6031 32.2155 20.533 32.145 20.4141 32.1391L20.2068 32.0187C20.1549 32.051 20.1122 32.0657 20.0818 32.0686C20.1153 32.0657 20.1549 32.051 20.2068 32.0187C20.1549 31.9158 20.0726 31.8659 19.9568 31.8571C19.9171 31.8071 19.8775 31.7572 19.8409 31.7072C19.1061 30.6613 19.2281 29.5508 19.5696 28.4226C21.036 23.6102 24.3501 20.6399 29.3929 19.5205C33.1704 18.6832 36.5577 19.688 39.6126 21.8827C40.7468 22.6994 41.7133 23.6778 42.5547 24.7707L42.6493 24.8911C42.6858 24.9352 42.7224 24.9763 42.759 25.0145C42.8017 25.1967 42.884 25.3495 43.0852 25.4112L43.07 25.4347C43.4602 26.3278 43.9938 27.1651 44.259 28.1112C44.317 28.3139 44.4237 28.5078 44.3322 28.7898L44.3353 28.7957Z" fill="white" />
                                            </g>
                                            <defs>
                                                <filter id="filter0_i_995_15198" x="0" y="0" width="72" height="64" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                                                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                                    <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                                                    <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                                                    <feOffset dx="8" />
                                                    <feGaussianBlur stdDeviation="4" />
                                                    <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                                                    <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0" />
                                                    <feBlend mode="normal" in2="shape" result="effect1_innerShadow_995_15198" />
                                                </filter>
                                                <linearGradient id="paint0_linear_995_15198" x1="31.6091" y1="2.45782" x2="32.4131" y2="64.1208" gradientUnits="userSpaceOnUse">
                                                    <stop stopColor="#F68B46" />
                                                    <stop offset="0.47" stopColor="#EE5A87" />
                                                    <stop offset="1" stopColor="#C24F9D" />
                                                </linearGradient>
                                            </defs>
                                        </svg>
                                    </div>
                                    <h3 className="empty-title-modern">{dynamicGreeting.title}</h3>
                                    <p
                                        className={`empty-subtitle-modern empty-subtitle-stream ${streamedGreetingSubtitle.length < dynamicGreeting.subtitle.length ? "is-streaming" : ""}`}
                                        aria-label={dynamicGreeting.subtitle}
                                    >
                                        {streamedGreetingSubtitle || "\u00A0"}
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {messages.map((msg, idx) => {
                                        const isSearchMatch = searchOpen && searchMatches.includes(idx);
                                        const isCurrentMatch = isSearchMatch && searchMatches[currentMatchIdx] === idx;
                                        return (
                                        <div
                                            key={idx}
                                            data-msg-idx={idx}
                                            className={`message-row-modern ${msg.from === "user"
                                                ? "message-row-user-modern"
                                                : "message-row-assistant-modern"
                                                }${isSearchMatch ? ' search-match' : ''}${isCurrentMatch ? ' search-match-current' : ''}`}
                                        >
                                            {msg.from === "assistant" && (
                                                <div className="assistant-avatar-slot" style={{ marginRight: '6px', flexShrink: 0, marginTop: '0px' }}>
                                                    {brandedChatIconUrl && (
                                                        <img
                                                            src={brandedChatIconUrl}
                                                            alt={branding.display_name || "Assistant"}
                                                            className={`assistant-client-avatar ${idx === messages.length - 1 && (isStreaming || isAssistantTyping) ? "assistant-avatar-thinking" : ""}`}
                                                        />
                                                    )}
                                                    <svg 
                                                        style={{ display: brandedChatIconUrl ? "none" : "block" }}
                                                        width="28" 
                                                        height="28" 
                                                        viewBox="0 0 64 64" 
                                                        fill="none" 
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        className={idx === messages.length - 1 && (isStreaming || isAssistantTyping) ? "assistant-avatar-thinking" : ""}
                                                    >
                                                        <g filter="url(#filter0_i_995_15198)">
                                                            <rect width="64" height="64" rx="32" fill="url(#paint0_linear_995_15198)" />
                                                            <path d="M47.4664 27.3796C47.003 25.6139 46.2225 23.9951 45.0761 22.5408C42.4572 19.0181 38.9144 16.9057 34.4845 16.2036C32.7924 15.9333 31.082 15.9421 29.3685 16.1712C26.0453 16.6149 23.219 17.9957 20.8165 20.2198C18.1854 22.6524 16.5695 25.608 16.1152 29.0836C15.9018 30.7113 15.8622 32.3888 17.1091 33.7668C18.0787 35.2122 19.5818 35.7117 21.2373 35.7499C24.0544 35.8145 26.8746 35.7734 29.6948 35.7734C30.8137 35.7734 31.7893 35.4091 32.6796 34.7422C33.6247 34.0341 34.2253 33.0411 35.0546 32.239C35.8016 31.5163 36.5272 30.8728 37.6309 30.6319C39.7468 30.1677 41.5913 30.6496 43.2194 31.9393C44.3017 32.7972 44.6341 34.04 44.1615 35.1711C43.756 36.1494 43.0426 36.8986 42.1035 37.4333C40.9175 38.1091 39.5913 38.206 38.262 38.2119C34.3808 38.2266 30.4996 38.2178 26.6185 38.2207C25.7038 38.2207 25.1215 38.632 24.9904 39.4223C24.8745 40.1098 24.9965 40.7621 25.5727 41.2556C26.152 41.7492 26.7465 42.2281 27.338 42.7099C29.3045 44.3023 31.2679 45.8976 33.2436 47.4812C33.4753 47.6663 33.7467 47.8279 34.0271 47.9307C34.6705 48.1687 35.3503 47.7662 35.5607 47.1433C35.8199 46.3736 35.5363 45.8124 34.9723 45.313C33.5515 44.0585 32.1277 42.8069 30.71 41.5494C30.6033 41.4554 30.399 41.4114 30.457 41.1704C30.7801 41.1704 31.1033 41.1704 31.4295 41.1704C34.1247 41.1704 36.8229 41.1734 39.5181 41.1763C43.2743 41.1763 46.1646 38.87 47.2713 35.6706C48.2134 32.9471 48.2012 30.1677 47.4695 27.3884L47.4664 27.3796ZM42.9297 25.0557C42.884 25.038 42.8261 25.0263 42.7651 25.0204C42.8261 25.0263 42.881 25.038 42.9297 25.0557ZM44.3353 28.7957C43.1096 28.164 41.8566 27.647 40.4541 27.5911C37.7711 27.1269 35.3595 27.6235 33.3229 29.4509C32.5515 30.0414 31.9966 30.8288 31.3228 31.5075C30.6033 32.2331 29.7679 32.5857 28.7191 32.5739C26.7404 32.5504 24.7648 32.5592 22.7861 32.5739C22.1092 32.5798 21.4507 32.4887 20.7982 32.3301C20.7464 32.3242 20.6976 32.3213 20.6458 32.3154C20.6031 32.2155 20.533 32.145 20.4141 32.1391L20.2068 32.0187C20.1549 32.051 20.1122 32.0657 20.0818 32.0686C20.1153 32.0657 20.1549 32.051 20.2068 32.0187C20.1549 31.9158 20.0726 31.8659 19.9568 31.8571C19.9171 31.8071 19.8775 31.7572 19.8409 31.7072C19.1061 30.6613 19.2281 29.5508 19.5696 28.4226C21.036 23.6102 24.3501 20.6399 29.3929 19.5205C33.1704 18.6832 36.5577 19.688 39.6126 21.8827C40.7468 22.6994 41.7133 23.6778 42.5547 24.7707L42.6493 24.8911C42.6858 24.9352 42.7224 24.9763 42.759 25.0145C42.8017 25.1967 42.884 25.3495 43.0852 25.4112L43.07 25.4347C43.4602 26.3278 43.9938 27.1651 44.259 28.1112C44.317 28.3139 44.4237 28.5078 44.3322 28.7898L44.3353 28.7957Z" fill="white" />
                                                        </g>
                                                        <defs>
                                                            <filter id="filter0_i_995_15198" x="0" y="0" width="72" height="64" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                                                                <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                                                <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                                                                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                                                                <feOffset dx="8" />
                                                                <feGaussianBlur stdDeviation="4" />
                                                                <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                                                                <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0" />
                                                                <feBlend mode="normal" in2="shape" result="effect1_innerShadow_995_15198" />
                                                            </filter>
                                                            <linearGradient id="paint0_linear_995_15198" x1="31.6091" y1="2.45782" x2="32.4131" y2="64.1208" gradientUnits="userSpaceOnUse">
                                                                <stop stopColor="#F68B46" />
                                                                <stop offset="0.47" stopColor="#EE5A87" />
                                                                <stop offset="1" stopColor="#C24F9D" />
                                                            </linearGradient>
                                                        </defs>
                                                    </svg>
                                                </div>
                                            )}
                                            <div
                                                className={`message-bubble-modern ${msg.from === "user"
                                                    ? "message-user-modern"
                                                    : "message-assistant-modern"
                                                    }`}
                                                style={msg.file ? {
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: msg.from === "user" ? 'flex-end' : 'flex-start',
                                                    gap: '12px'
                                                } : undefined}
                                            >
                                                {/* File attachment display */}
                                                {msg.file && (
                                                    <div className="message-file-attachment">
                                                        <FileAttachmentCard
                                                            file={msg.file}
                                                            workspaceId={effectiveWorkspaceId}
                                                            isUserMessage={msg.from === "user"}
                                                        />
                                                    </div>
                                                )}

                                                {/* Multi-agent team run trace — only on assistant turns
                                                    driven by a tagged team with >1 distinct member. */}
                                                {msg.from === "assistant" && msg.teamRun && (
                                                    <TeamRunPanel
                                                        run={msg.teamRun}
                                                        defaultExpanded={msg.teamRun.overallStatus === "running"}
                                                    />
                                                )}

                                                <div className="message-text-modern"
                                                    style={msg.file ? { width: '100%' } : undefined}>
                                                    {msg.from === "assistant" ? (
                                                        (() => {
                                                            const isLastMsg = idx === messages.length - 1;
                                                            const showCursor = isLastMsg && isStreaming;
                                                            const chartInfos = detectChartData(msg.text);

                                                            if (chartInfos && chartInfos.length > 0) {
                                                                return (
                                                                    <>
                                                                        {renderTextWithInterleavedCharts(msg.text, chartInfos)}
                                                                        {showCursor && <span className="streaming-cursor" />}
                                                                    </>
                                                                );
                                                            }

                                                            // ── Email draft card detection ──
                                                            const emailMatch = msg.text.match(
                                                                /(?:^|\n).*?(?:To|À|Destinataire)\s*:\s*(.+?)[\n].*?(?:Subject|Objet|Sujet)\s*:\s*"?(.+?)"?\s*[\n](?:.*?(?:Body|Corps|Contenu|Message)\s*:\s*\n?)?([\s\S]+?)(?:\n\n(?:Do you|Voulez-vous|Souhaitez-vous|Shall I|Want me)|$)/i
                                                            );
                                                            if (emailMatch && !showCursor) {
                                                                const emailTo = emailMatch[1].trim();
                                                                const emailSubject = emailMatch[2].trim();
                                                                const emailBody = emailMatch[3].trim();
                                                                // Extract text before the email block
                                                                const beforeEmail = msg.text.substring(0, msg.text.indexOf(emailMatch[0])).trim();
                                                                // Extract text after the email block (confirmation question)
                                                                const afterIdx = msg.text.indexOf(emailMatch[0]) + emailMatch[0].length;
                                                                const afterEmail = msg.text.substring(afterIdx).trim();

                                                                return (
                                                                    <>
                                                                        {beforeEmail && <ReactMarkdown remarkPlugins={[remarkGfm]}>{beforeEmail}</ReactMarkdown>}
                                                                        <div className="email-card-modern">
                                                                            <div className="email-card-header">
                                                                                <div className="email-card-icon">
                                                                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                                        <rect x="2" y="4" width="20" height="16" rx="2"/>
                                                                                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                                                                                    </svg>
                                                                                </div>
                                                                                <div className="email-card-title">Brouillon d'email</div>
                                                                            </div>
                                                                            <div className="email-card-fields">
                                                                                <div className="email-card-field">
                                                                                    <span className="email-card-label">À</span>
                                                                                    <span className="email-card-value">{emailTo}</span>
                                                                                </div>
                                                                                <div className="email-card-field">
                                                                                    <span className="email-card-label">Objet</span>
                                                                                    <span className="email-card-value email-card-subject">{emailSubject}</span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="email-card-divider" />
                                                                            <div className="email-card-body">
                                                                                <ReactMarkdown remarkPlugins={[remarkGfm]}>{emailBody}</ReactMarkdown>
                                                                            </div>
                                                                        </div>
                                                                        {afterEmail && <ReactMarkdown remarkPlugins={[remarkGfm]}>{afterEmail}</ReactMarkdown>}
                                                                    </>
                                                                );
                                                            }

                                                            // ── Email sent confirmation badge ──
                                                            const emailSentMatch = msg.text.match(
                                                                /(?:email|e-mail|mail|courriel).*?(?:envoyé|sent|delivered|transmis).*?(?:à|to)\s+(\S+@\S+)/i
                                                            );
                                                            if (emailSentMatch && !showCursor) {
                                                                const sentTo = emailSentMatch[1].replace(/[.,!]*$/, '');
                                                                return (
                                                                    <>
                                                                        <div className="email-sent-badge">
                                                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                                <path d="M22 2 11 13"/>
                                                                                <path d="m22 2-7 20-4-9-9-4z"/>
                                                                            </svg>
                                                                            <span>Email envoyé à <strong>{sentTo}</strong></span>
                                                                        </div>
                                                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                                                                    </>
                                                                );
                                                            }

                                                            // Track paragraph index so cursor appears inside the last <p>
                                                            const paragraphCountRef = { current: 0 };
                                                            // Count paragraphs in the markdown text for cursor placement
                                                            const totalParagraphs = (msg.text.match(/\n\n|^.+$/gm) || []).length || 1;

                                                            return (
                                                                <ReactMarkdown
                                                                    remarkPlugins={[remarkGfm]}
                                                                    components={{
                                                                        p: ({ children, ...props }: any) => {
                                                                            paragraphCountRef.current++;
                                                                            const isLast = paragraphCountRef.current >= totalParagraphs;
                                                                            return (
                                                                                <p {...props}>
                                                                                    {children}
                                                                                    {showCursor && isLast && <span className="streaming-cursor" />}
                                                                                </p>
                                                                            );
                                                                        },
                                                                        table: ({ node, ...props }) => (
                                                                            <ChatDataTable>
                                                                                <table {...props} />
                                                                            </ChatDataTable>
                                                                        ),
                                                                        code: ({
                                                                            node,
                                                                            className,
                                                                            children,
                                                                            ...props
                                                                        }: any) => {
                                                                            const match = /language-(\w+)/.exec(className || '');
                                                                            return match ? (
                                                                                <CodeBlock
                                                                                    className={className}>{children}</CodeBlock>
                                                                            ) : (
                                                                                <code
                                                                                    className={className} {...props}>{children}</code>
                                                                            );
                                                                        },
                                                                        a: ({ href, children, ...props }: any) => {
                                                                            // Detect document download links (absolute or relative)
                                                                            if (href && href.includes('/documents/download/')) {
                                                                                const filename = decodeURIComponent(href.split('/').pop()?.split('?')[0] || 'document');
                                                                                const isDocx = filename.endsWith('.docx');
                                                                                const isPptx = filename.endsWith('.pptx');
                                                                                const isXlsx = filename.endsWith('.xlsx');
                                                                                const isCsv = filename.endsWith('.csv');
                                                                                const isPdf = filename.endsWith('.pdf');
                                                                                // If href is a relative /ai/... path, prepend the API base so the
                                                                                // SPA on intelligo.mindstate.tech actually hits ai.mindstate.tech
                                                                                const aiBase = (import.meta.env.VITE_AI_URL || '').replace(/\/$/, '');
                                                                                const resolvedHref = /^https?:\/\//i.test(href)
                                                                                    ? href
                                                                                    : aiBase
                                                                                        ? `${aiBase}${href.startsWith('/ai/') ? href.slice(3) : href}`
                                                                                        : href;
                                                                                const handleDocDownload = async (e: React.MouseEvent) => {
                                                                                    e.preventDefault();
                                                                                    try {
                                                                                        const token = kcToken;
                                                                                        const res = await fetch(resolvedHref, {
                                                                                            headers: token ? { Authorization: `Bearer ${token}` } : {},
                                                                                        });
                                                                                        if (!res.ok) throw new Error(`Download failed (${res.status})`);
                                                                                        const blob = await res.blob();
                                                                                        const url = URL.createObjectURL(blob);
                                                                                        const a = document.createElement('a');
                                                                                        a.href = url;
                                                                                        a.download = filename;
                                                                                        document.body.appendChild(a);
                                                                                        a.click();
                                                                                        document.body.removeChild(a);
                                                                                        setTimeout(() => URL.revokeObjectURL(url), 5000);
                                                                                    } catch (err) {
                                                                                        console.error('Document download error:', err);
                                                                                        toast.error('Erreur lors du téléchargement. Veuillez réessayer.');
                                                                                    }
                                                                                };
                                                                                const btnGradient = isDocx
                                                                                    ? 'linear-gradient(135deg, #2b5797, #3a7bd5)'
                                                                                    : isPptx
                                                                                        ? 'linear-gradient(135deg, #d04423, #e8682a)'
                                                                                        : isXlsx
                                                                                            ? 'linear-gradient(135deg, #1e6e3c, #2ecc71)'
                                                                                            : isCsv
                                                                                                ? 'linear-gradient(135deg, #4a4a4a, #6c757d)'
                                                                                                : 'linear-gradient(135deg, #c0392b, #e74c3c)';
                                                                                const btnIcon = isDocx
                                                                                    ? '/icons/word.svg'
                                                                                    : isPptx
                                                                                        ? '/icons/powerpoint.svg'
                                                                                        : (isXlsx || isCsv)
                                                                                            ? '/icons/excel.svg'
                                                                                            : '/icons/pdf.png';
                                                                                return (
                                                                                    <button
                                                                                        onClick={handleDocDownload}
                                                                                        className="doc-download-btn"
                                                                                        style={{
                                                                                            display: 'inline-flex',
                                                                                            alignItems: 'center',
                                                                                            gap: '10px',
                                                                                            padding: '12px 20px',
                                                                                            marginTop: '8px',
                                                                                            border: 'none',
                                                                                            borderRadius: '12px',
                                                                                            background: btnGradient,
                                                                                            color: '#fff',
                                                                                            textDecoration: 'none',
                                                                                            fontWeight: 600,
                                                                                            fontSize: '14px',
                                                                                            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                                                                            transition: 'transform 0.15s, box-shadow 0.15s',
                                                                                            cursor: 'pointer',
                                                                                        }}
                                                                                        onMouseEnter={(e) => {
                                                                                            (e.target as HTMLElement).style.transform = 'translateY(-1px)';
                                                                                            (e.target as HTMLElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
                                                                                        }}
                                                                                        onMouseLeave={(e) => {
                                                                                            (e.target as HTMLElement).style.transform = 'translateY(0)';
                                                                                            (e.target as HTMLElement).style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
                                                                                        }}
                                                                                    >
                                                                                        <img src={btnIcon} alt="" style={{ width: '24px', height: '24px' }} />
                                                                                        <span>{children}</span>
                                                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                                                                            <polyline points="7 10 12 15 17 10"/>
                                                                                            <line x1="12" y1="15" x2="12" y2="3"/>
                                                                                        </svg>
                                                                                    </button>
                                                                                );
                                                                            }
                                                                            return (
                                                                                <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>
                                                                            );
                                                                        },
                                                                        ul: ({ node, ...props }: any) => (
                                                                            <ul className="list-modern ul-modern" {...props} />
                                                                        ),
                                                                        ol: ({ node, ...props }: any) => (
                                                                            <ol className="list-modern ol-modern" {...props} />
                                                                        ),
                                                                        li: ({ node, children, ...props }: any) => (
                                                                            <li className="list-item-modern" {...props}>{children}</li>
                                                                        ),
                                                                        blockquote: ({ node, ...props }: any) => (
                                                                            <blockquote className="blockquote-modern" {...props} />
                                                                        ),
                                                                        h1: ({ node, children, ...props }: any) => (
                                                                            <h1 className="heading-modern h1-modern" {...props}>{children}</h1>
                                                                        ),
                                                                        h2: ({ node, children, ...props }: any) => (
                                                                            <h2 className="heading-modern h2-modern" {...props}>{children}</h2>
                                                                        ),
                                                                        h3: ({ node, children, ...props }: any) => (
                                                                            <h3 className="heading-modern h3-modern" {...props}>{children}</h3>
                                                                        ),
                                                                        hr: ({ node, ...props }: any) => (
                                                                            <hr className="hr-modern" {...props} />
                                                                        ),
                                                                        strong: ({ node, ...props }: any) => (
                                                                            <strong className="strong-modern" {...props} />
                                                                        ),
                                                                        img: ({ src, alt, ...props }: any) => {
                                                                            // VITE_AI_URL already ends with /ai (e.g. https://ai.mindstate.tech/ai),
                                                                            // and the tool returns src like /ai/images/xxx.png. Strip the
                                                                            // /ai suffix from the base so we don't get a doubled prefix.
                                                                            const rawBase = (apiClient.defaults.baseURL || '').replace(/\/$/, '');
                                                                            const aiHost = rawBase.endsWith('/ai') ? rawBase.slice(0, -3) : rawBase;
                                                                            const resolvedSrc =
                                                                                typeof src === 'string' && src.startsWith('/ai/')
                                                                                    ? `${aiHost}${src}`
                                                                                    : src;

                                                                            const handleImgDownload = async (e: React.MouseEvent) => {
                                                                                e.preventDefault();
                                                                                e.stopPropagation();
                                                                                try {
                                                                                    const res = await fetch(resolvedSrc);
                                                                                    if (!res.ok) throw new Error(`Download failed (${res.status})`);
                                                                                    const blob = await res.blob();
                                                                                    const blobUrl = URL.createObjectURL(blob);
                                                                                    const filename = (typeof src === 'string'
                                                                                        ? src.split('/').pop()
                                                                                        : null) || 'mindstate-image.png';
                                                                                    const a = document.createElement('a');
                                                                                    a.href = blobUrl;
                                                                                    a.download = filename;
                                                                                    document.body.appendChild(a);
                                                                                    a.click();
                                                                                    document.body.removeChild(a);
                                                                                    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
                                                                                } catch (err) {
                                                                                    console.error('Image download error:', err);
                                                                                }
                                                                            };

                                                                            return (
                                                                                <div
                                                                                    style={{
                                                                                        position: 'relative',
                                                                                        display: 'inline-block',
                                                                                        marginTop: 8,
                                                                                    }}
                                                                                    onMouseEnter={(e) => {
                                                                                        const overlay = (e.currentTarget.querySelector('[data-img-actions]') as HTMLElement | null);
                                                                                        if (overlay) overlay.style.opacity = '1';
                                                                                    }}
                                                                                    onMouseLeave={(e) => {
                                                                                        const overlay = (e.currentTarget.querySelector('[data-img-actions]') as HTMLElement | null);
                                                                                        if (overlay) overlay.style.opacity = '0';
                                                                                    }}
                                                                                >
                                                                                    <img
                                                                                        {...props}
                                                                                        src={resolvedSrc}
                                                                                        alt={alt || 'Image générée'}
                                                                                        loading="lazy"
                                                                                        style={{
                                                                                            maxWidth: '100%',
                                                                                            width: 'auto',
                                                                                            maxHeight: 520,
                                                                                            borderRadius: 14,
                                                                                            border: '1px solid #e5e7eb',
                                                                                            boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
                                                                                            display: 'block',
                                                                                        }}
                                                                                    />
                                                                                    <div
                                                                                        data-img-actions
                                                                                        style={{
                                                                                            position: 'absolute',
                                                                                            top: 12,
                                                                                            right: 12,
                                                                                            display: 'flex',
                                                                                            gap: 6,
                                                                                            background: 'rgba(0, 0, 0, 0.55)',
                                                                                            backdropFilter: 'blur(10px)',
                                                                                            WebkitBackdropFilter: 'blur(10px)',
                                                                                            borderRadius: 10,
                                                                                            padding: 6,
                                                                                            opacity: 0,
                                                                                            transition: 'opacity 0.18s ease',
                                                                                        }}
                                                                                    >
                                                                                        <a
                                                                                            href={resolvedSrc}
                                                                                            target="_blank"
                                                                                            rel="noopener noreferrer"
                                                                                            title="Visualiser"
                                                                                            aria-label="Visualiser l'image"
                                                                                            style={{
                                                                                                display: 'inline-flex',
                                                                                                alignItems: 'center',
                                                                                                justifyContent: 'center',
                                                                                                width: 32,
                                                                                                height: 32,
                                                                                                borderRadius: 7,
                                                                                                color: '#fff',
                                                                                                textDecoration: 'none',
                                                                                                cursor: 'pointer',
                                                                                                transition: 'background 0.15s',
                                                                                            }}
                                                                                            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.18)'; }}
                                                                                            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                                                                                        >
                                                                                            <Eye size={17} />
                                                                                        </a>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={handleImgDownload}
                                                                                            title="Télécharger"
                                                                                            aria-label="Télécharger l'image"
                                                                                            style={{
                                                                                                display: 'inline-flex',
                                                                                                alignItems: 'center',
                                                                                                justifyContent: 'center',
                                                                                                width: 32,
                                                                                                height: 32,
                                                                                                borderRadius: 7,
                                                                                                color: '#fff',
                                                                                                background: 'transparent',
                                                                                                border: 'none',
                                                                                                cursor: 'pointer',
                                                                                                transition: 'background 0.15s',
                                                                                            }}
                                                                                            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.18)'; }}
                                                                                            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                                                                                        >
                                                                                            <Download size={17} />
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            );
                                                                        },
                                                                    }}
                                                                >
                                                                    {normalizeNewlines(msg.text)}
                                                                </ReactMarkdown>
                                                            );
                                                        })()
                                                    ) : (
                                                        <div className="user-msg-row">
                                                            {editingIdx === idx ? (
                                                                <div className="user-msg-edit">
                                                                    <textarea
                                                                        className="user-msg-edit-textarea"
                                                                        value={editingDraft}
                                                                        onChange={(e) => setEditingDraft(e.target.value)}
                                                                        autoFocus
                                                                        rows={Math.min(8, Math.max(2, editingDraft.split('\n').length))}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                                                                e.preventDefault();
                                                                                submitEditMessage();
                                                                            } else if (e.key === 'Escape') {
                                                                                e.preventDefault();
                                                                                cancelEditMessage();
                                                                            }
                                                                        }}
                                                                    />
                                                                    <div className="user-msg-edit-actions">
                                                                        <button
                                                                            type="button"
                                                                            className="user-msg-edit-cancel"
                                                                            onClick={cancelEditMessage}
                                                                            disabled={isSending}
                                                                        >Annuler</button>
                                                                        <button
                                                                            type="button"
                                                                            className="user-msg-edit-submit"
                                                                            onClick={submitEditMessage}
                                                                            disabled={!editingDraft.trim() || isSending}
                                                                        >Renvoyer</button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <div className="user-msg-bubble">
                                                                        {renderHighlighted(msg.text)}
                                                                    </div>
                                                                    {!isReadOnly && !isSending && !isStreaming && activeConversationId && (
                                                                        <button
                                                                            type="button"
                                                                            className="user-msg-edit-btn"
                                                                            onClick={() => startEditMessage(idx, msg.text)}
                                                                            title="Modifier ce message"
                                                                            aria-label="Modifier ce message"
                                                                        >
                                                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                                                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                                                            </svg>
                                                                        </button>
                                                                    )}
                                                                </>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                                {msg.from === "assistant" && msg.text.trim() && (
                                                    <AssistantResponseActions
                                                        message={msg}
                                                        onFeedback={(feedback) => handleAssistantFeedback(idx, feedback)}
                                                        onCopy={() => handleCopyAssistantResponse(msg.text)}
                                                        onRegenerate={() => handleRegenerateAssistantResponse(idx)}
                                                        onComment={activeConversationId && userId && !isReadOnly
                                                            ? () => triggerCommentForIdx(idx)
                                                            : undefined}
                                                        commentCount={messageComments.filter(c => c.message_index === idx).length}
                                                    />
                                                )}
                                                {activeConversationId && userId && (
                                                    <MessageCommentsThread
                                                        conversationId={activeConversationId}
                                                        messageIndex={idx}
                                                        comments={messageComments}
                                                        currentUserId={userId}
                                                        currentUserName={[userProfile.firstName, userProfile.lastName].filter(Boolean).join(' ') || null}
                                                        readOnly={isReadOnly}
                                                        onChange={refreshComments}
                                                        openSignal={commentOpenTrigger?.idx === idx ? commentOpenTrigger.n : 0}
                                                        hideInlineTrigger={msg.from === "assistant"}
                                                    />
                                                )}
                                            </div>
                                        </div>
                                        );
                                    })}

                                    {/* Smart Tool Suggestion Card */}
                                    {pendingSuggestions.length > 0 && (
                                        <div className="message-row-modern message-row-assistant-modern">
                                            <div style={{ marginRight: '10px', flexShrink: 0, marginTop: '2px' }}>
                                                <svg width="28" height="28" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g filter="url(#filter0_i_995_15198)">
                                                        <rect width="64" height="64" rx="32" fill="url(#paint0_linear_995_15198)" />
                                                        <path d="M47.4664 27.3796C47.003 25.6139 46.2225 23.9951 45.0761 22.5408C42.4572 19.0181 38.9144 16.9057 34.4845 16.2036C32.7924 15.9333 31.082 15.9421 29.3685 16.1712C26.0453 16.6149 23.219 17.9957 20.8165 20.2198C18.1854 22.6524 16.5695 25.608 16.1152 29.0836C15.9018 30.7113 15.8622 32.3888 17.1091 33.7668C18.0787 35.2122 19.5818 35.7117 21.2373 35.7499C24.0544 35.8145 26.8746 35.7734 29.6948 35.7734C30.8137 35.7734 31.7893 35.4091 32.6796 34.7422C33.6247 34.0341 34.2253 33.0411 35.0546 32.239C35.8016 31.5163 36.5272 30.8728 37.6309 30.6319C39.7468 30.1677 41.5913 30.6496 43.2194 31.9393C44.3017 32.7972 44.6341 34.04 44.1615 35.1711C43.756 36.1494 43.0426 36.8986 42.1035 37.4333C40.9175 38.1091 39.5913 38.206 38.262 38.2119C34.3808 38.2266 30.4996 38.2178 26.6185 38.2207C25.7038 38.2207 25.1215 38.632 24.9904 39.4223C24.8745 40.1098 24.9965 40.7621 25.5727 41.2556C26.152 41.7492 26.7465 42.2281 27.338 42.7099C29.3045 44.3023 31.2679 45.8976 33.2436 47.4812C33.4753 47.6663 33.7467 47.8279 34.0271 47.9307C34.6705 48.1687 35.3503 47.7662 35.5607 47.1433C35.8199 46.3736 35.5363 45.8124 34.9723 45.313C33.5515 44.0585 32.1277 42.8069 30.71 41.5494C30.6033 41.4554 30.399 41.4114 30.457 41.1704C30.7801 41.1704 31.1033 41.1704 31.4295 41.1704C34.1247 41.1704 36.8229 41.1734 39.5181 41.1763C43.2743 41.1763 46.1646 38.87 47.2713 35.6706C48.2134 32.9471 48.2012 30.1677 47.4695 27.3884L47.4664 27.3796ZM42.9297 25.0557C42.884 25.038 42.8261 25.0263 42.7651 25.0204C42.8261 25.0263 42.881 25.038 42.9297 25.0557ZM44.3353 28.7957C43.1096 28.164 41.8566 27.647 40.4541 27.5911C37.7711 27.1269 35.3595 27.6235 33.3229 29.4509C32.5515 30.0414 31.9966 30.8288 31.3228 31.5075C30.6033 32.2331 29.7679 32.5857 28.7191 32.5739C26.7404 32.5504 24.7648 32.5592 22.7861 32.5739C22.1092 32.5798 21.4507 32.4887 20.7982 32.3301C20.7464 32.3242 20.6976 32.3213 20.6458 32.3154C20.6031 32.2155 20.533 32.145 20.4141 32.1391L20.2068 32.0187C20.1549 32.051 20.1122 32.0657 20.0818 32.0686C20.1153 32.0657 20.1549 32.051 20.2068 32.0187C20.1549 31.9158 20.0726 31.8659 19.9568 31.8571C19.9171 31.8071 19.8775 31.7572 19.8409 31.7072C19.1061 30.6613 19.2281 29.5508 19.5696 28.4226C21.036 23.6102 24.3501 20.6399 29.3929 19.5205C33.1704 18.6832 36.5577 19.688 39.6126 21.8827C40.7468 22.6994 41.7133 23.6778 42.5547 24.7707L42.6493 24.8911C42.6858 24.9352 42.7224 24.9763 42.759 25.0145C42.8017 25.1967 42.884 25.3495 43.0852 25.4112L43.07 25.4347C43.4602 26.3278 43.9938 27.1651 44.259 28.1112C44.317 28.3139 44.4237 28.5078 44.3322 28.7898L44.3353 28.7957Z" fill="white" />
                                                    </g>
                                                    <defs>
                                                        <filter id="filter0_i_995_15198" x="0" y="0" width="72" height="64" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                                                            <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                                            <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                                                            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                                                            <feOffset dx="8" />
                                                            <feGaussianBlur stdDeviation="4" />
                                                            <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                                                            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0" />
                                                            <feBlend mode="normal" in2="shape" result="effect1_innerShadow_995_15198" />
                                                        </filter>
                                                        <linearGradient id="paint0_linear_995_15198" x1="31.6091" y1="2.45782" x2="32.4131" y2="64.1208" gradientUnits="userSpaceOnUse">
                                                            <stop stopColor="#F68B46" />
                                                            <stop offset="0.47" stopColor="#EE5A87" />
                                                            <stop offset="1" stopColor="#C24F9D" />
                                                        </linearGradient>
                                                    </defs>
                                                </svg>
                                            </div>
                                            <div className="tool-suggestion-card">
                                                <div className="tool-suggestion-header">
                                                    <div className="tool-suggestion-zap">
                                                        <Zap size={15} />
                                                    </div>
                                                    <div className="tool-suggestion-heading">
                                                        <span className="tool-suggestion-title">Outil recommandé</span>
                                                        <span className="tool-suggestion-subtitle">Activez-le pour une réponse plus fiable.</span>
                                                    </div>
                                                </div>
                                                {pendingSuggestions.map((suggestion, idx) => (
                                                    <div key={idx} className="tool-suggestion-item">
                                                        <div className="tool-suggestion-icon">
                                                            {getToolSuggestionIcon(suggestion.tool)}
                                                        </div>
                                                        <div className="tool-suggestion-content">
                                                            <div className="tool-suggestion-tool-name">
                                                                {getToolSuggestionLabel(suggestion.tool)}
                                                            </div>
                                                            <div className="tool-suggestion-reason">
                                                                {suggestion.reason}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                                <div className="tool-suggestion-actions">
                                                    <button
                                                        className="tool-suggestion-btn tool-suggestion-accept"
                                                        onClick={() => handleAcceptSuggestion(pendingSuggestions[0]?.tool)}
                                                    >
                                                        <Check size={14} />
                                                        Activer
                                                    </button>
                                                    <button
                                                        className="tool-suggestion-btn tool-suggestion-refuse"
                                                        onClick={handleRefuseSuggestion}
                                                    >
                                                        <X size={14} />
                                                        Continuer sans
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Live Activity Timeline — hidden when a team run is
                                        already rendering its own panel on the last assistant message. */}
                                    {(isStreaming || isAssistantTyping) && activitySteps.length > 0 && !(
                                        messages.length > 0
                                        && messages[messages.length - 1].from === "assistant"
                                        && messages[messages.length - 1].teamRun
                                    ) && (
                                        <div className="message-row-modern message-row-assistant-modern" style={{ marginBottom: '4px' }}>
                                            <div style={{ width: '28px', marginRight: '10px', flexShrink: 0 }} />
                                            <ThinkingSteps steps={activitySteps} isVisible={true} />
                                        </div>
                                    )}

                                    {isAssistantTyping && !isStreaming && (
                                        <div className="message-row-modern message-row-assistant-modern">
                                            <div style={{ marginRight: '10px', flexShrink: 0, marginTop: '2px' }}>
                                                {brandedChatIconUrl && (
                                                    <img
                                                        src={brandedChatIconUrl}
                                                        alt={branding.display_name || "Assistant"}
                                                        className="assistant-client-avatar assistant-avatar-thinking"
                                                    />
                                                )}
                                                <svg 
                                                    style={{ display: brandedChatIconUrl ? "none" : "block" }}
                                                    width="28" 
                                                    height="28" 
                                                    viewBox="0 0 64 64" 
                                                    fill="none" 
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    className="assistant-avatar-thinking"
                                                >
                                                    <g filter="url(#filter0_i_995_15198)">
                                                        <rect width="64" height="64" rx="32" fill="url(#paint0_linear_995_15198)" />
                                                        <path d="M47.4664 27.3796C47.003 25.6139 46.2225 23.9951 45.0761 22.5408C42.4572 19.0181 38.9144 16.9057 34.4845 16.2036C32.7924 15.9333 31.082 15.9421 29.3685 16.1712C26.0453 16.6149 23.219 17.9957 20.8165 20.2198C18.1854 22.6524 16.5695 25.608 16.1152 29.0836C15.9018 30.7113 15.8622 32.3888 17.1091 33.7668C18.0787 35.2122 19.5818 35.7117 21.2373 35.7499C24.0544 35.8145 26.8746 35.7734 29.6948 35.7734C30.8137 35.7734 31.7893 35.4091 32.6796 34.7422C33.6247 34.0341 34.2253 33.0411 35.0546 32.239C35.8016 31.5163 36.5272 30.8728 37.6309 30.6319C39.7468 30.1677 41.5913 30.6496 43.2194 31.9393C44.3017 32.7972 44.6341 34.04 44.1615 35.1711C43.756 36.1494 43.0426 36.8986 42.1035 37.4333C40.9175 38.1091 39.5913 38.206 38.262 38.2119C34.3808 38.2266 30.4996 38.2178 26.6185 38.2207C25.7038 38.2207 25.1215 38.632 24.9904 39.4223C24.8745 40.1098 24.9965 40.7621 25.5727 41.2556C26.152 41.7492 26.7465 42.2281 27.338 42.7099C29.3045 44.3023 31.2679 45.8976 33.2436 47.4812C33.4753 47.6663 33.7467 47.8279 34.0271 47.9307C34.6705 48.1687 35.3503 47.7662 35.5607 47.1433C35.8199 46.3736 35.5363 45.8124 34.9723 45.313C33.5515 44.0585 32.1277 42.8069 30.71 41.5494C30.6033 41.4554 30.399 41.4114 30.457 41.1704C30.7801 41.1704 31.1033 41.1704 31.4295 41.1704C34.1247 41.1704 36.8229 41.1734 39.5181 41.1763C43.2743 41.1763 46.1646 38.87 47.2713 35.6706C48.2134 32.9471 48.2012 30.1677 47.4695 27.3884L47.4664 27.3796ZM42.9297 25.0557C42.884 25.038 42.8261 25.0263 42.7651 25.0204C42.8261 25.0263 42.881 25.038 42.9297 25.0557ZM44.3353 28.7957C43.1096 28.164 41.8566 27.647 40.4541 27.5911C37.7711 27.1269 35.3595 27.6235 33.3229 29.4509C32.5515 30.0414 31.9966 30.8288 31.3228 31.5075C30.6033 32.2331 29.7679 32.5857 28.7191 32.5739C26.7404 32.5504 24.7648 32.5592 22.7861 32.5739C22.1092 32.5798 21.4507 32.4887 20.7982 32.3301C20.7464 32.3242 20.6976 32.3213 20.6458 32.3154C20.6031 32.2155 20.533 32.145 20.4141 32.1391L20.2068 32.0187C20.1549 32.051 20.1122 32.0657 20.0818 32.0686C20.1153 32.0657 20.1549 32.051 20.2068 32.0187C20.1549 31.9158 20.0726 31.8659 19.9568 31.8571C19.9171 31.8071 19.8775 31.7572 19.8409 31.7072C19.1061 30.6613 19.2281 29.5508 19.5696 28.4226C21.036 23.6102 24.3501 20.6399 29.3929 19.5205C33.1704 18.6832 36.5577 19.688 39.6126 21.8827C40.7468 22.6994 41.7133 23.6778 42.5547 24.7707L42.6493 24.8911C42.6858 24.9352 42.7224 24.9763 42.759 25.0145C42.8017 25.1967 42.884 25.3495 43.0852 25.4112L43.07 25.4347C43.4602 26.3278 43.9938 27.1651 44.259 28.1112C44.317 28.3139 44.4237 28.5078 44.3322 28.7898L44.3353 28.7957Z" fill="white" />
                                                    </g>
                                                    <defs>
                                                        <filter id="filter0_i_995_15198" x="0" y="0" width="72" height="64" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                                                            <feFlood floodOpacity="0" result="BackgroundImageFix" />
                                                            <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                                                            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                                                            <feOffset dx="8" />
                                                            <feGaussianBlur stdDeviation="4" />
                                                            <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                                                            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0" />
                                                            <feBlend mode="normal" in2="shape" result="effect1_innerShadow_995_15198" />
                                                        </filter>
                                                        <linearGradient id="paint0_linear_995_15198" x1="31.6091" y1="2.45782" x2="32.4131" y2="64.1208" gradientUnits="userSpaceOnUse">
                                                            <stop stopColor="#F68B46" />
                                                            <stop offset="0.47" stopColor="#EE5A87" />
                                                            <stop offset="1" stopColor="#C24F9D" />
                                                        </linearGradient>
                                                    </defs>
                                                </svg>
                                            </div>
                                            <div className="message-bubble-modern message-assistant-modern">
                                                <div className="typing-indicator-modern">
                                                    <span></span>
                                                    <span></span>
                                                    <span></span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div ref={messagesEndRef} />
                                </>
                            )}
                        </div>
                    </div>

                    {/* New Input Box — refactored (Option B) */}
                    <div className={`input-section-wrapper ${isStreaming ? 'input-streaming' : ''}`}>
                        <div className="input-box-new">
                            {error && (
                                <div className="error-banner-modern">
                                    <span className="error-icon-modern">⚠️</span>
                                    <span className="error-text-modern">{error}</span>
                                </div>
                            )}



                            {/* Voice Assistant Overlay (replaces inline transcript) */}

                            {/* Fork Banner — shown in read-only mode */}
                            {isReadOnly && activeConversationId && (
                                <div style={{
                                    margin: '0 0 12px 0', padding: '14px 18px',
                                    background: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)',
                                    border: '1px solid #C4B5FD', borderRadius: 14,
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                                }}>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 700, color: '#5B21B6' }}>👁 Read-Only Mode</div>
                                        <div style={{ fontSize: 12, color: 'var(--brand-primary, #C43A92)', marginTop: 2 }}>Fork this conversation to continue the chat in your own workspace.</div>
                                    </div>
                                    <button
                                        id="fork-conversation-btn"
                                        disabled={isForking}
                                        onClick={async () => {
                                            if (!userId || !activeConversationId) return;
                                            setIsForking(true);
                                            try {
                                                const result = await forkConversation(activeConversationId, userId, effectiveWorkspaceId || undefined);
                                                setIsForking(false);
                                                onConversationCreated?.(result.new_conversation_id);
                                            } catch (err) {
                                                console.error('Fork failed:', err);
                                                setIsForking(false);
                                            }
                                        }}
                                        style={{
                                            padding: '8px 16px', borderRadius: 10, border: 'none', cursor: isForking ? 'not-allowed' : 'pointer',
                                            background: isForking ? '#C4B5FD' : 'var(--brand-primary, #C43A92)', color: '#fff',
                                            fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0,
                                            opacity: isForking ? 0.7 : 1,
                                        }}
                                    >
                                        {isForking ? 'Forking...' : '⑂ Fork Conversation'}
                                    </button>
                                </div>
                            )}

                            {/* Textarea / Input area */}
                            <div className="input-textarea-wrapper">
                                {/* @Mention Dropdown */}
                                {showAgentDropdown && (agents.length > 0 || contacts.length > 0) && (
                                    <div className="agent-dropdown-modern">
                                        <div className="agent-dropdown-header">
                                            <span className="agent-dropdown-kicker">@ mention</span>
                                            <span className="agent-dropdown-query">{mentionSearch ? `@${mentionSearch}` : "Tapez pour filtrer"}</span>
                                        </div>
                                        <div className="agent-dropdown-tabs">
                                            <button
                                                className={`agent-dropdown-tab ${dropdownTab === "agents" ? "active" : ""}`}
                                                onClick={() => setDropdownTab("agents")}
                                            >
                                                <FaRobot size={13} />
                                                <span>Agents</span>
                                                <em>{agents.filter(a => !a.isTeam).length}</em>
                                            </button>
                                            <button
                                                className={`agent-dropdown-tab ${dropdownTab === "teams" ? "active" : ""}`}
                                                onClick={() => setDropdownTab("teams")}
                                            >
                                                <FaUsers size={13} />
                                                <span>Teams</span>
                                                <em>{agents.filter(a => a.isTeam).length}</em>
                                            </button>
                                            <button
                                                className={`agent-dropdown-tab ${dropdownTab === "contacts" ? "active" : ""}`}
                                                onClick={() => { setDropdownTab("contacts"); setShowAddContact(false); }}
                                            >
                                                <FaAddressBook size={13} />
                                                <span>Contacts</span>
                                                <em>{contacts.length}</em>
                                            </button>
                                        </div>

                                        {/* Agents & Teams tab content */}
                                        {dropdownTab !== "contacts" && (
                                            <>
                                                {filteredAgents.length > 0 ? (
                                                    filteredAgents.map((agent) => (
                                                        <div
                                                            key={String(agent.id)}
                                                            className={`agent-dropdown-item-modern ${agent.isTeam ? "agent-dropdown-team" : ""}`}
                                                            onClick={() => selectAgent(agent)}
                                                        >
                                                            <span className={`agent-avatar-modern ${agent.isTeam ? "agent-avatar-team" : ""}`}>
                                                                {agent.isTeam ? <FaUsers size={14} /> : (agent.name || `Agent ${agent.id}`)[0].toUpperCase()}
                                                            </span>
                                                            <span className="agent-mention-copy">
                                                                <span className="agent-name-modern">
                                                                    {agent.name || `Agent ${agent.id}`}
                                                                </span>
                                                                <span className="agent-hint-modern">
                                                                    {agent.isTeam ? "Équipe d'agents" : `@${agent.name || `Agent ${agent.id}`}`}
                                                                </span>
                                                            </span>
                                                            {agent.isTeam && <span className="agent-team-badge">Team</span>}
                                                        </div>
                                                    ))
                                                ) : (
                                                    <div className="agent-dropdown-empty">
                                                        {dropdownTab === "teams" ? "Aucune team" : "Aucun agent"}
                                                    </div>
                                                )}
                                            </>
                                        )}

                                        {/* Contacts tab content */}
                                        {dropdownTab === "contacts" && (
                                            <div className="contacts-tab-content">
                                                {filteredContacts.length > 0 ? (
                                                    filteredContacts.map((contact) => (
                                                        <div
                                                            key={contact.id}
                                                            className="agent-dropdown-item-modern contact-item"
                                                            onClick={() => selectContact(contact)}
                                                        >
                                                            <span className="agent-avatar-modern contact-avatar">
                                                                <FaEnvelope size={12} />
                                                            </span>
                                                            <div className="agent-mention-copy">
                                                                <span className="agent-name-modern">
                                                                    {contact.name || contact.email}
                                                                </span>
                                                                {contact.name && (
                                                                    <span className="agent-hint-modern">
                                                                        {contact.email}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {contact.label && (
                                                                <span className="agent-team-badge" style={{ background: '#E0E7FF', color: '#4338CA', fontSize: 10 }}>
                                                                    {contact.label}
                                                                </span>
                                                            )}
                                                            <button
                                                                className="contact-delete-btn"
                                                                onClick={(e) => handleDeleteContact(contact.id, e)}
                                                                title="Supprimer"
                                                            >
                                                                <FaTrash size={10} />
                                                            </button>
                                                        </div>
                                                    ))
                                                ) : (
                                                    <div className="agent-dropdown-empty">
                                                        Aucun contact
                                                    </div>
                                                )}

                                                {/* Add contact form */}
                                                {showAddContact ? (
                                                    <div className="add-contact-form">
                                                        <input
                                                            type="text"
                                                            placeholder="Nom (optionnel)"
                                                            value={newContactName}
                                                            onChange={(e) => setNewContactName(e.target.value)}
                                                            className="add-contact-input"
                                                            onClick={(e) => e.stopPropagation()}
                                                        />
                                                        <input
                                                            type="email"
                                                            placeholder="Email *"
                                                            value={newContactEmail}
                                                            onChange={(e) => setNewContactEmail(e.target.value)}
                                                            className="add-contact-input"
                                                            onClick={(e) => e.stopPropagation()}
                                                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddContact(); } }}
                                                        />
                                                        <div style={{ display: 'flex', gap: 6 }}>
                                                            <button className="add-contact-save-btn" onClick={(e) => { e.stopPropagation(); handleAddContact(); }}>
                                                                <FaCheck size={10} /> Ajouter
                                                            </button>
                                                            <button className="add-contact-cancel-btn" onClick={(e) => { e.stopPropagation(); setShowAddContact(false); }}>
                                                                <FaTimes size={10} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <button
                                                        className="add-contact-btn"
                                                        onClick={(e) => { e.stopPropagation(); setShowAddContact(true); }}
                                                    >
                                                        <FaPlus size={10} /> Nouveau contact
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* The selected agent is rendered inline in the
                                    textarea as "@AgentName". A mirror <div>
                                    sitting behind the textarea highlights every
                                    @mention as a colored pill while the textarea
                                    itself keeps the caret/selection but renders
                                    its own text transparent (see CSS). */}
                                <div className="chat-input-mirror-wrap">
                                    <div
                                        ref={mirrorRef}
                                        className="message-input-new chat-input-mirror"
                                        aria-hidden="true"
                                    >
                                        {renderHighlightedInput(input)}
                                        {/* Trailing zero-width char so the mirror keeps
                                            the same trailing-space layout as the textarea. */}
                                        {"​"}
                                    </div>
                                    {/* Rotating animated placeholder — only when empty
                                        and not in a read-only conversation. Each
                                        suggestion fades+slides in/out via CSS keyed by
                                        placeholderIdx so React remounts the node. */}
                                    {!isReadOnly && (!input || input.length === 0) && (() => {
                                        const list = ANIMATED_PLACEHOLDER_SUGGESTIONS[currentLanguage] || ANIMATED_PLACEHOLDER_SUGGESTIONS.Français;
                                        const text = list[placeholderIdx % list.length];
                                        return (
                                            <div
                                                key={placeholderIdx}
                                                className="chat-input-animated-placeholder"
                                                aria-hidden="true"
                                            >
                                                {text}
                                            </div>
                                        );
                                    })()}
                                    <textarea
                                        ref={inputRef}
                                        placeholder={
                                            isReadOnly
                                                ? 'This conversation is read-only. Fork it to continue.'
                                                : ''  /* animated overlay above renders the placeholder */
                                        }
                                        value={input}
                                        onChange={handleInputChange}
                                        onKeyDown={handleInputKeyDown}
                                        onInput={handleTextareaInput}
                                        onPaste={handlePaste}
                                        onScroll={(e) => {
                                            if (mirrorRef.current) {
                                                mirrorRef.current.scrollTop = (e.currentTarget as HTMLTextAreaElement).scrollTop;
                                            }
                                        }}
                                        onContextMenu={(e) => {
                                            // Custom right-click menu (cut/copy/paste/mention/create)
                                            e.preventDefault();
                                            const ta = e.currentTarget;
                                            const hasSelection = ta.selectionStart !== ta.selectionEnd;
                                            setContextMenu({ x: e.clientX, y: e.clientY, hasSelection });
                                        }}
                                        className="message-input-new chat-input-with-mirror"
                                        disabled={isSending || isReadOnly}
                                        rows={1}
                                    />
                                </div>
                                {contextMenu && (
                                    <ChatContextMenu
                                        x={contextMenu.x}
                                        y={contextMenu.y}
                                        hasSelection={contextMenu.hasSelection}
                                        onClose={() => setContextMenu(null)}
                                        onAction={handleContextMenuAction}
                                    />
                                )}
                            </div>

                            {/* Bottom Controls */}
                            <div className="input-bottom-controls">
                                <div className="input-left-controls">
                                    {/* Plus Button with Menu */}
                                    <div className="plus-menu-wrapper" ref={plusMenuRef}>
                                        <div className="chat-button-group">
                                            <button
                                                className={`plus-btn ${showPlusMenu ? 'active' : ''}`}
                                                onClick={() => {
                                                    setShowPlusMenu(!showPlusMenu);
                                                    setShowIntegrationsMenu(false);
                                                }}
                                                type="button"
                                            >
                                                <PlusIcon />
                                            </button>
                                            {/*<span className="chat-button-label">{t.addButtonLabel}</span>*/}
                                        </div>

                                        {showPlusMenu && (
                                            <div className="plus-menu-dropdown">
                                                {canCreateAgent && (
                                                    <div
                                                        className="plus-menu-item"
                                                        onClick={() => {
                                                            setIsAgentModalOpen(true);
                                                            setShowPlusMenu(false);
                                                        }}
                                                    >
                                                        <CreateAgentIcon />
                                                        <span>{t.addAgentMenu}</span>
                                                    </div>
                                                )}
                                                <div className="plus-menu-item" onClick={handleFileUploadClick}>
                                                    <AddFilesIcon />
                                                    <span>{t.addFilesMenu}</span>
                                                </div>
                                                <div
                                                    className={`plus-menu-item ${webSearchEnabled ? 'active' : ''}`}
                                                    onClick={() => {
                                                        setWebSearchEnabled(!webSearchEnabled);
                                                    }}
                                                >
                                                    <WebSearchIcon active={webSearchEnabled} />
                                                    <span>{t.webSearchMenu}</span>
                                                </div>
                                                <div
                                                    className={`plus-menu-item ${codeIntegratorEnabled ? 'active' : ''}`}
                                                    onClick={() => setCodeIntegratorEnabled(!codeIntegratorEnabled)}
                                                >
                                                    <CodeIntegratorIcon active={codeIntegratorEnabled} />
                                                    <span>{t.codeInterpreterMenu}</span>
                                                </div>
                                                <div
                                                    className={`plus-menu-item ${enableWorkspaceFiles ? 'active' : ''}`}
                                                    onClick={() => setEnableWorkspaceFiles(!enableWorkspaceFiles)}
                                                >
                                                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                                                        <path
                                                            d="M2.5 5.83301V14.1663C2.5 14.6087 2.67559 15.0329 2.98816 15.3455C3.30072 15.6581 3.72464 15.8337 4.16667 15.8337H15.8333C16.2754 15.8337 16.6993 15.6581 17.0118 15.3455C17.3244 15.0329 17.5 14.6087 17.5 14.1663V5.83301C17.5 5.39098 17.3244 4.96706 17.0118 4.65449C16.6993 4.34193 16.2754 4.16634 15.8333 4.16634H4.16667C3.72464 4.16634 3.30072 4.34193 2.98816 4.65449C2.67559 4.96706 2.5 5.39098 2.5 5.83301Z"
                                                            stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#595959"}
                                                            strokeWidth="1.5"
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                        />
                                                        <path
                                                            d="M13.3337 8.33301H6.66699"
                                                            stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#595959"}
                                                            strokeWidth="1.5"
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                        />
                                                        <path
                                                            d="M13.3337 11.667H6.66699"
                                                            stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#595959"}
                                                            strokeWidth="1.5"
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                        />
                                                    </svg>
                                                    <span>{t.workspaceFilesMenu}</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Workspace Context Picker */}
                                    <div className="workspace-picker-wrapper" ref={workspaceMenuRef}>
                                        <button
                                            type="button"
                                            className={`workspace-picker-btn ${showWorkspaceMenu ? "active" : ""}`}
                                            onClick={() => {
                                                setShowWorkspaceMenu(!showWorkspaceMenu);
                                                setShowPlusMenu(false);
                                                setShowIntegrationsMenu(false);
                                            }}
                                            title="Choisir le workspace de cette conversation"
                                            aria-label="Choisir le workspace de cette conversation"
                                        >
                                            <WorkspaceFolderIcon size={20} />
                                        </button>

                                        {showWorkspaceMenu && (
                                            <div className="workspace-picker-dropdown">
                                                <div className="workspace-picker-search">
                                                    <Search size={17} />
                                                    <input
                                                        value={workspaceSearch}
                                                        onChange={(event) => setWorkspaceSearch(event.target.value)}
                                                        placeholder="Rechercher un workspace..."
                                                        autoFocus
                                                    />
                                                </div>

                                                <div className="workspace-picker-list">
                                                    {isLoadingWorkspaceOptions ? (
                                                        <div className="workspace-picker-empty">
                                                            <Loader2 size={18} className="workspace-picker-spinner" />
                                                            <span>Chargement des workspaces...</span>
                                                        </div>
                                                    ) : filteredWorkspaceOptions.length === 0 ? (
                                                        <div className="workspace-picker-empty">
                                                            Aucun workspace trouvé
                                                        </div>
                                                    ) : (
                                                        filteredWorkspaceOptions.map((workspace) => {
                                                            const isSelected = String(workspace.id) === String(effectiveWorkspaceId);
                                                            const isDefault = workspace.default || workspace.is_default;
                                                            return (
                                                                <button
                                                                    key={workspace.id}
                                                                    type="button"
                                                                    className={`workspace-picker-item ${isSelected ? "active" : ""}`}
                                                                    onClick={() => handleSelectWorkspace(workspace)}
                                                                >
                                                                    <span className="workspace-picker-item-icon">
                                                                        <WorkspaceFolderIcon size={17} />
                                                                    </span>
                                                                    <span className="workspace-picker-item-text">
                                                                        <span className="workspace-picker-item-name">
                                                                            {workspace.name}
                                                                            {isDefault && <em>Défaut</em>}
                                                                        </span>
                                                                        {workspace.description && (
                                                                            <span className="workspace-picker-item-description">
                                                                                {workspace.description}
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                    {isSelected && <Check size={17} className="workspace-picker-check" />}
                                                                </button>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* App Integrations Button */}
                                    <div className="integrations-menu-wrapper" ref={integrationsMenuRef}>
                                        <div className="chat-button-group">
                                            <button
                                                className={`integrations-btn ${showIntegrationsMenu ? 'active' : ''}`}
                                                onClick={() => {
                                                    setShowIntegrationsMenu(!showIntegrationsMenu);
                                                    setShowPlusMenu(false);
                                                }}
                                                type="button"
                                            >
                                                <IntegrationsGridIcon />
                                            </button>
                                            {/*<span className="chat-button-label">{t.integrationsButtonLabel}</span>*/}
                                        </div>

                                        {showIntegrationsMenu && (
                                            <div className="integrations-menu-dropdown">
                                                {(Object.keys(INTEGRATION_CONFIG) as Integration[]).map((key) => {
                                                    const conf = INTEGRATION_CONFIG[key];
                                                    return (
                                                        <div
                                                            key={key}
                                                            className="plus-menu-item"
                                                            onClick={() => {
                                                                if (key === 'github') {
                                                                    setIsGitHubModalOpen(true);
                                                                } else if (key === 'sharepoint') {
                                                                    setIsSharePointModalOpen(true);
                                                                } else if (key === 'teams') {
                                                                    setIsTeamsModalOpen(true);
                                                                } else if (key === 'outlook') {
                                                                    setIsOutlookModalOpen(true);
                                                                } else if (key === 'slack') {
                                                                    setIsSlackModalOpen(true);
                                                                } else {
                                                                    window.open(conf.url, "_blank", "noopener,noreferrer");
                                                                }
                                                                setShowIntegrationsMenu(false);
                                                            }}
                                                        >
                                                            <div style={{ width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                {React.cloneElement(conf.content as React.ReactElement<any>, { width: 20, height: 20 })}
                                                            </div>
                                                            <span>{conf.label}</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    {/* Active Tool Chips */}
                                    {webSearchEnabled && (
                                        <div className="active-tool-chip" onClick={() => setWebSearchEnabled(false)}>
                                            <WebSearchIcon active />
                                            <span>{t.webSearchMenu}</span>
                                            <button type="button" className="active-tool-remove"><FaTimes size={10} /></button>
                                        </div>
                                    )}
                                    {codeIntegratorEnabled && (
                                        <div className="active-tool-chip" onClick={() => setCodeIntegratorEnabled(false)}>
                                            <CodeIntegratorIcon active />
                                            <span>{t.codeInterpreterMenu}</span>
                                            <button type="button" className="active-tool-remove"><FaTimes size={10} /></button>
                                        </div>
                                    )}
                                    {enableWorkspaceFiles && (
                                        <div className="active-tool-chip" onClick={() => setEnableWorkspaceFiles(false)}>
                                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                                                <path d="M2.5 5.83301V14.1663C2.5 14.6087 2.67559 15.0329 2.98816 15.3455C3.30072 15.6581 3.72464 15.8337 4.16667 15.8337H15.8333C16.2754 15.8337 16.6993 15.6581 17.0118 15.3455C17.3244 15.0329 17.5 14.6087 17.5 14.1663V5.83301C17.5 5.39098 17.3244 4.96706 17.0118 4.65449C16.6993 4.34193 16.2754 4.16634 15.8333 4.16634H4.16667C3.72464 4.16634 3.30072 4.34193 2.98816 4.65449C2.67559 4.96706 2.5 5.39098 2.5 5.83301Z" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M13.3337 8.33301H6.66699" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M13.3337 11.667H6.66699" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                            </svg>
                                            <span>{selectedWorkspaceName || t.workspaceFilesMenu}</span>
                                            <button type="button" className="active-tool-remove"><FaTimes size={10} /></button>
                                        </div>
                                    )}
                                </div>

                                {/* Right Controls: Quota + Voice + Send */}
                                <div className="input-right-controls">
                                    {userId && (
                                        <QuotaIndicator userId={userId} refreshTrigger={quotaRefresh} onQuotaChange={handleQuotaChange} />
                                    )}
                                    <button
                                        className={`microphone-btn-new ${isVoiceActive ? 'recording' : ''}`}
                                        onClick={() => setIsVoiceOverlayOpen(true)}
                                        disabled={isSending}
                                        type="button"
                                        title={isVoiceActive ? 'Ouvrir l\'assistant vocal' : 'Démarrer l\'assistant vocal'}
                                    >
                                        {isVoiceActive ? <FaStop /> : <MicrophoneIcon />}
                                    </button>
                                    {(isStreaming || isAssistantTyping) ? (
                                        <button
                                            type="button"
                                            onClick={handleStopGeneration}
                                            className="send-btn-new send-btn-stop"
                                            title="Arrêter la génération"
                                            aria-label="Arrêter la génération"
                                        >
                                            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                                                <rect x="2" y="2" width="10" height="10" rx="2" fill="currentColor" />
                                            </svg>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => handleSend()}
                                            disabled={(!input.trim() && !selectedFile) || isSending || quotaExceeded}
                                            className={`send-btn-new${quotaExceeded ? ' quota-blocked' : ''}`}
                                            title={quotaExceeded ? 'Quota mensuel dépassé' : 'Envoyer'}
                                        >
                                            {isSending ? <div className="spinner-new"></div> : <SendIcon />}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* File preview displayed under the input controls */}
                            {(selectedFile || isUploading) && (
                                <div
                                    style={{
                                        paddingLeft: 12,
                                        paddingRight: 12,
                                        paddingTop: 8,
                                        paddingBottom: 8,
                                        background: "white",
                                        borderRadius: 12,
                                        outline: "1px #F0F0F0 solid",
                                        outlineOffset: "-1px",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 12,
                                        marginTop: 12,
                                    }}
                                >
                                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                        <div
                                            style={{
                                                width: 36,
                                                height: 36,
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                flexShrink: 0,
                                            }}
                                        >
                                            {renderFileIcon(selectedFile)}
                                        </div>

                                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                            <div
                                                style={{
                                                    width: 220,
                                                    color: "#454545",
                                                    fontSize: 14,
                                                    fontFamily:
                                                        'Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial',
                                                    fontWeight: 500,
                                                    wordWrap: "break-word",
                                                }}
                                            >
                                                {selectedFile?.name}
                                            </div>

                                            <div
                                                style={{
                                                    color: "#8C8C8C",
                                                    fontSize: 12,
                                                    fontFamily: "Inter, sans-serif",
                                                    fontWeight: 500,
                                                }}
                                            >
                                                {selectedFile
                                                    ? formatFileSize(selectedFile.size)
                                                    : isUploading
                                                        ? t.uploadingLabel
                                                        : ""}
                                            </div>
                                        </div>
                                    </div>

                                    {selectedFile && !isUploading && (
                                        <button
                                            type="button"
                                            onClick={removeFile}
                                            style={{
                                                marginLeft: "auto",
                                                padding: 4,
                                                background: "transparent",
                                                border: "none",
                                                cursor: "pointer",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                color: "#8C8C8C",
                                                transition: "color 0.2s",
                                            }}
                                            onMouseEnter={(e) => (e.currentTarget.style.color = "#454545")}
                                            onMouseLeave={(e) => (e.currentTarget.style.color = "#8C8C8C")}
                                            title={t.removeFileTitle}
                                        >
                                            <FaTimes size={16} />
                                        </button>
                                    )}
                                </div>
                            )}

                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileChange}
                                style={{ display: "none" }}
                                accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.csv"
                            />
                        </div>
                    </div>

                </div>
            </div>

            {/* Invisible cloned content for PDF */}
            <div
                id="pdf-clone"
                style={{
                    position: "absolute",
                    left: "-99999px",
                    top: 0,
                    width: "1200px",
                }}
            ></div>
            {/* Modal de création d'agent */}
            <AgentModal
                isOpen={isAgentModalOpen}
                onClose={() => setIsAgentModalOpen(false)}
                workspaceId={effectiveWorkspaceId || ""}
                workspaceName={displayedWorkspaceName}
                userId={userId || ""}
                language={currentLanguage}
                onAgentCreated={(newAgent) => {
                    // Optionnel : sélectionner automatiquement le nouvel agent créé
                    setSelectedAgent(String(newAgent.id));
                    toast.success(t.agentCreatedSuccessToast);
                }}
            />

            {/* GitHub Integration Modal */}
            {isGitHubModalOpen && createPortal(
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                    padding: '16px',
                    boxSizing: 'border-box',
                    overflowY: 'auto',
                }}
                    onClick={() => setIsGitHubModalOpen(false)}
                >
                    <div style={{
                        backgroundColor: 'white',
                        borderRadius: '16px',
                        padding: '0',
                        maxWidth: '560px',
                        width: '90%',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        maxHeight: 'calc(100dvh - 32px)',
                        overflowX: 'hidden',
                        overflowY: 'auto',
                    }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '24px 24px 16px',
                            borderBottom: '1px solid #F3F4F6',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <img src={githubIcon} alt="GitHub" width={28} height={28} />
                                <h2 style={{
                                    margin: 0,
                                    fontSize: '20px',
                                    fontWeight: '600',
                                    color: '#111827',
                                }}>
                                    GitHub Actions
                                </h2>
                            </div>
                            <button
                                onClick={() => setIsGitHubModalOpen(false)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    fontSize: '24px',
                                    cursor: 'pointer',
                                    color: '#9CA3AF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <IconX size={24} />
                            </button>
                        </div>

                        {/* Tabs */}
                        <div style={{ display: 'flex', borderBottom: '1px solid #F3F4F6', padding: '0 16px' }}>
                            <button
                                onClick={() => setGitHubActiveTab('analyze')}
                                style={{
                                    padding: '12px 16px',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: gitHubActiveTab === 'analyze' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
                                    borderBottom: gitHubActiveTab === 'analyze' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
                                    background: 'none',
                                    borderTop: 'none',
                                    borderLeft: 'none',
                                    borderRight: 'none',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                }}
                            >
                                Analyze Repository
                            </button>
                            <button
                                onClick={() => setGitHubActiveTab('pr')}
                                style={{
                                    padding: '12px 16px',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: gitHubActiveTab === 'pr' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
                                    borderBottom: gitHubActiveTab === 'pr' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
                                    background: 'none',
                                    borderTop: 'none',
                                    borderLeft: 'none',
                                    borderRight: 'none',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                }}
                            >
                                Create Pull Request
                            </button>
                            <button
                                onClick={() => setGitHubActiveTab('mcp')}
                                style={{
                                    padding: '12px 16px',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: (gitHubActiveTab as any) === 'mcp' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
                                    borderBottom: (gitHubActiveTab as any) === 'mcp' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
                                    background: 'none',
                                    borderTop: 'none',
                                    borderLeft: 'none',
                                    borderRight: 'none',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                }}
                            >
                                {(t as any).githubMCPMenu || "Advanced Tools (MCP)"}
                            </button>
                        </div>

                        <div style={{ padding: '24px', maxHeight: '70vh', overflowY: 'auto' }}>
                            <div style={{ marginBottom: '20px' }}>
                                <label style={{
                                    display: 'block',
                                    marginBottom: '8px',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: '#374151',
                                }}>
                                    Repository URL <span style={{ color: '#EF4444' }}>*</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="https://github.com/username/repository"
                                    value={gitHubRepoUrl}
                                    onChange={(e) => setGitHubRepoUrl(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '12px 16px',
                                        border: '1px solid #D1D5DB',
                                        borderRadius: '8px',
                                        fontSize: '14px',
                                        fontFamily: 'inherit',
                                        boxSizing: 'border-box',
                                    }}
                                />
                            </div>

                            {gitHubActiveTab === 'analyze' ? (
                                <div>
                                    <div style={{
                                        padding: '16px',
                                        backgroundColor: '#F9FAFB',
                                        borderRadius: '12px',
                                        marginBottom: '24px',
                                        border: '1px solid #E5E7EB',
                                    }}>
                                        <p style={{
                                            margin: 0,
                                            fontSize: '13px',
                                            color: '#6B7280',
                                            lineHeight: '1.6',
                                        }}>
                                            The agent will explore the repository structure, read key files, and provide a comprehensive analysis of the codebase.
                                        </p>
                                    </div>

                                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={() => setIsGitHubModalOpen(false)}
                                            disabled={isGitHubActionLoading}
                                            style={{
                                                padding: '10px 20px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                backgroundColor: 'white',
                                                color: '#374151',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleAnalyzeGitHub}
                                            disabled={isGitHubActionLoading || !gitHubRepoUrl.trim()}
                                            style={{
                                                padding: '10px 20px',
                                                border: 'none',
                                                borderRadius: '8px',
                                                backgroundColor: !gitHubRepoUrl.trim() ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                                                color: 'white',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: !gitHubRepoUrl.trim() || isGitHubActionLoading ? 'not-allowed' : 'pointer',
                                                transition: 'background-color 0.2s',
                                            }}
                                        >
                                            {isGitHubActionLoading ? 'Processing...' : 'Analyze Code'}
                                        </button>
                                    </div>
                                </div>
                            ) : (gitHubActiveTab as any) === 'mcp' ? (
                                <div>
                                    <div style={{
                                        padding: '16px',
                                        backgroundColor: '#F3E8FF',
                                        borderRadius: '12px',
                                        marginBottom: '24px',
                                        border: '1px solid #E9D5FF',
                                    }}>
                                        <p style={{
                                            margin: 0,
                                            fontSize: '13px',
                                            color: '#7E22CE',
                                            lineHeight: '1.6',
                                            fontWeight: '500',
                                        }}>
                                            {enableGithubMcp
                                                ? "Advanced GitHub tools are currently ENABLED for this conversation."
                                                : "Enable advanced tools to let the agent directly interact with your GitHub repositories using the Model Context Protocol (MCP)."}
                                        </p>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        padding: '16px',
                                        backgroundColor: '#F9FAFB',
                                        borderRadius: '12px',
                                        border: '1px solid #E5E7EB',
                                        marginBottom: '24px',
                                        cursor: 'pointer'
                                    }}
                                        onClick={() => setEnableGithubMcp(!enableGithubMcp)}
                                    >
                                        <div style={{
                                            width: '40px',
                                            height: '20px',
                                            backgroundColor: enableGithubMcp ? 'var(--brand-primary, #C43A92)' : '#D1D5DB',
                                            borderRadius: '20px',
                                            position: 'relative',
                                            transition: 'background-color 0.2s',
                                        }}>
                                            <div style={{
                                                width: '16px',
                                                height: '16px',
                                                backgroundColor: 'white',
                                                borderRadius: '50%',
                                                position: 'absolute',
                                                top: '2px',
                                                left: enableGithubMcp ? '22px' : '2px',
                                                transition: 'left 0.2s',
                                                boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                                            }} />
                                        </div>
                                        <span style={{ fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                            Enable GitHub MCP Server
                                        </span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={() => setIsGitHubModalOpen(false)}
                                            style={{
                                                padding: '10px 20px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                backgroundColor: 'white',
                                                color: '#374151',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Close
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                            PR Title <span style={{ color: '#EF4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Introduce new feature X"
                                            value={gitHubPrTitle}
                                            onChange={(e) => setGitHubPrTitle(e.target.value)}
                                            style={{ width: '100%', padding: '12px 16px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px' }}
                                        />
                                    </div>

                                    <div style={{ display: 'flex', gap: '16px' }}>
                                        <div style={{ flex: 1 }}>
                                            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                                Base Branch <span style={{ color: '#EF4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="main"
                                                value={gitHubPrBase}
                                                onChange={(e) => setGitHubPrBase(e.target.value)}
                                                style={{ width: '100%', padding: '12px 16px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px' }}
                                            />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                                Head Branch (Source) <span style={{ color: '#EF4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="feature-branch"
                                                value={gitHubPrHead}
                                                onChange={(e) => setGitHubPrHead(e.target.value)}
                                                style={{ width: '100%', padding: '12px 16px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px' }}
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                            Description
                                        </label>
                                        <textarea
                                            placeholder="What does this PR change?"
                                            value={gitHubPrBody}
                                            onChange={(e) => setGitHubPrBody(e.target.value)}
                                            rows={4}
                                            style={{ width: '100%', padding: '12px 16px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', resize: 'vertical' }}
                                        />
                                    </div>

                                    <div style={{
                                        padding: '12px 16px',
                                        backgroundColor: '#EFF6FF',
                                        borderRadius: '10px',
                                        border: '1px solid #DBEAFE',
                                        fontSize: '12px',
                                        color: '#3B82F6',
                                    }}>
                                        ℹ️ The agent will check branch existence and draft the PR. Final confirmation will happen in the chat.
                                    </div>

                                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '8px' }}>
                                        <button
                                            onClick={() => setIsGitHubModalOpen(false)}
                                            disabled={isGitHubActionLoading}
                                            style={{
                                                padding: '10px 20px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                backgroundColor: 'white',
                                                color: '#374151',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleCreateGitHubPR}
                                            disabled={isGitHubActionLoading || !gitHubRepoUrl.trim() || !gitHubPrTitle.trim() || !gitHubPrHead.trim()}
                                            style={{
                                                padding: '10px 20px',
                                                border: 'none',
                                                borderRadius: '8px',
                                                backgroundColor: (!gitHubRepoUrl.trim() || !gitHubPrTitle.trim() || !gitHubPrHead.trim()) ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                                                color: 'white',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: (!gitHubRepoUrl.trim() || !gitHubPrTitle.trim() || !gitHubPrHead.trim() || isGitHubActionLoading) ? 'not-allowed' : 'pointer',
                                                transition: 'background-color 0.2s',
                                            }}
                                        >
                                            {isGitHubActionLoading ? 'Preparing...' : 'Create PR'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* SharePoint Folder Analysis Modal */}
            {isSharePointModalOpen && createPortal(
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                    padding: '16px',
                    boxSizing: 'border-box',
                    overflowY: 'auto',
                }}
                    onClick={() => {
                        setIsSharePointModalOpen(false);
                        setSharePointFolderUrl("");
                    }}
                >
                    <div style={{
                        backgroundColor: 'white',
                        borderRadius: '12px',
                        padding: '24px',
                        width: '90%',
                        maxWidth: '500px',
                        maxHeight: 'calc(100dvh - 32px)',
                        overflowY: 'auto',
                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                    }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '20px',
                        }}>
                            <h2 style={{
                                margin: 0,
                                fontSize: '20px',
                                fontWeight: '600',
                                color: '#111827',
                            }}>
                                Analyze SharePoint Folder
                            </h2>
                            <button
                                onClick={() => {
                                    setIsSharePointModalOpen(false);
                                    setSharePointFolderUrl("");
                                    setSharePointActiveTab('analyze');
                                }}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    fontSize: '24px',
                                    cursor: 'pointer',
                                    color: '#6B7280',
                                    padding: '0',
                                    lineHeight: '1',
                                }}
                            >
                                ×
                            </button>
                        </div>

                        {/* Tabs */}
                        <div style={{ display: 'flex', borderBottom: '1px solid #F3F4F6', padding: '0 0 16px 0', marginBottom: '20px', gap: '24px' }}>
                            <button
                                onClick={() => setSharePointActiveTab('analyze')}
                                style={{
                                    padding: '0',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: sharePointActiveTab === 'analyze' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
                                    borderBottom: sharePointActiveTab === 'analyze' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    paddingBottom: '12px',
                                }}
                            >
                                Analyze Folder
                            </button>
                            <button
                                onClick={() => setSharePointActiveTab('mcp')}
                                style={{
                                    padding: '0',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    color: sharePointActiveTab === 'mcp' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
                                    borderBottom: sharePointActiveTab === 'mcp' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    paddingBottom: '12px',
                                }}
                            >
                                {(t as any).sharePointMCPMenu || "Advanced Tools (MCP)"}
                            </button>
                        </div>

                        {/* Analyze Tab Content */}
                        {sharePointActiveTab === 'analyze' && (
                            <div style={{ marginTop: '20px' }}>
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '16px',
                                }}>
                                    <div>
                                        <label style={{
                                            display: 'block',
                                            marginBottom: '8px',
                                            fontSize: '14px',
                                            fontWeight: '500',
                                            color: '#374151',
                                        }}>
                                            SharePoint Folder URL
                                        </label>
                                        <input
                                            type="text"
                                            value={sharePointFolderUrl}
                                            onChange={(e) => setSharePointFolderUrl(e.target.value)}
                                            placeholder="https://yourcompany.sharepoint.com/sites/yoursite/Shared Documents/folder"
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !isAnalyzingSharePoint) {
                                                    handleAnalyzeSharePoint();
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '10px 12px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                fontSize: '14px',
                                                outline: 'none',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                    </div>

                                    <div style={{
                                        padding: '12px',
                                        backgroundColor: '#F3F4F6',
                                        borderRadius: '8px',
                                        marginBottom: '20px',
                                    }}>
                                        <p style={{
                                            margin: 0,
                                            fontSize: '13px',
                                            color: '#6B7280',
                                            lineHeight: '1.5',
                                        }}>
                                            Enter a SharePoint folder URL to analyze the public documents, structure, and content within the folder.
                                        </p>
                                    </div>

                                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={() => {
                                                setIsSharePointModalOpen(false);
                                                setSharePointFolderUrl("");
                                            }}
                                            disabled={isAnalyzingSharePoint}
                                            style={{
                                                padding: '10px 20px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                backgroundColor: '#F9FAFB',
                                                color: '#374151',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: isAnalyzingSharePoint ? 'not-allowed' : 'pointer',
                                                opacity: isAnalyzingSharePoint ? 0.5 : 1,
                                            }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleAnalyzeSharePoint}
                                            disabled={isAnalyzingSharePoint || !sharePointFolderUrl.trim()}
                                            style={{
                                                padding: '10px 20px',
                                                border: 'none',
                                                borderRadius: '8px',
                                                backgroundColor: !sharePointFolderUrl.trim() ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                                                color: 'white',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: !sharePointFolderUrl.trim() || isAnalyzingSharePoint ? 'not-allowed' : 'pointer',
                                                opacity: isAnalyzingSharePoint ? 0.7 : 1,
                                            }}
                                        >
                                            {isAnalyzingSharePoint ? 'Analyzing...' : 'Analyze Folder'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* MCP Tab Content */}
                        {sharePointActiveTab === 'mcp' && (
                            <div style={{ marginTop: '20px' }}>
                                <div style={{
                                    padding: '16px',
                                    backgroundColor: '#F3EDFF',
                                    borderRadius: '12px',
                                    marginBottom: '24px',
                                    border: '1px solid #E9D5FF',
                                }}>
                                    <p style={{
                                        margin: 0,
                                        fontSize: '13px',
                                        color: 'var(--brand-primary, #C43A92)',
                                        lineHeight: '1.6',
                                        fontWeight: '500',
                                    }}>
                                        {enableSharePointMcp
                                            ? "Advanced SharePoint tools are currently ENABLED for this conversation."
                                            : "Enable advanced tools to let the agent directly interact with your SharePoint sites and documents using the Model Context Protocol (MCP)."}
                                    </p>
                                </div>

                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '12px',
                                    padding: '16px',
                                    backgroundColor: '#F9FAFB',
                                    borderRadius: '12px',
                                    border: '1px solid #E5E7EB',
                                    marginBottom: '24px',
                                    cursor: 'pointer'
                                }}
                                    onClick={() => setEnableSharePointMcp(!enableSharePointMcp)}
                                >
                                    <div style={{
                                        width: '40px',
                                        height: '20px',
                                        backgroundColor: enableSharePointMcp ? 'var(--brand-primary, #C43A92)' : '#D1D5DB',
                                        borderRadius: '20px',
                                        position: 'relative',
                                        transition: 'background-color 0.2s',
                                    }}>
                                        <div style={{
                                            width: '16px',
                                            height: '16px',
                                            backgroundColor: 'white',
                                            borderRadius: '50%',
                                            position: 'absolute',
                                            top: '2px',
                                            left: enableSharePointMcp ? '22px' : '2px',
                                            transition: 'left 0.2s',
                                            boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                                        }} />
                                    </div>
                                    <span style={{ fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                        Enable SharePoint MCP Server
                                    </span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                    <button
                                        onClick={() => {
                                            setIsSharePointModalOpen(false);
                                            setSharePointActiveTab('analyze');
                                        }}
                                        style={{
                                            padding: '10px 20px',
                                            border: '1px solid #D1D5DB',
                                            borderRadius: '8px',
                                            backgroundColor: 'white',
                                            color: '#374151',
                                            fontSize: '14px',
                                            fontWeight: '500',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            {/* Outlook Email Compose Modal */}
            {isOutlookModalOpen && createPortal(
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 9999,
                    padding: '16px',
                    boxSizing: 'border-box',
                    overflowY: 'auto',
                }}>
                    <div style={{
                        backgroundColor: 'white',
                        borderRadius: '12px',
                        padding: '28px',
                        width: 'min(560px, 100%)',
                        maxWidth: '560px',
                        maxHeight: 'calc(100dvh - 32px)',
                        overflowY: 'auto',
                        boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                        margin: '0',
                    }}>
                        {/* Header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <img src={outlookIcon} alt="Outlook" width={28} height={28} />
                                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                                    Outlook Integration
                                </h2>
                            </div>
                            <button
                                onClick={() => {
                                    setIsOutlookModalOpen(false);
                                    setOutlookTo('');
                                    setOutlookCc('');
                                    setOutlookSubject('');
                                    setOutlookBody('');
                                }}
                                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6B7280', padding: '0', lineHeight: '1' }}
                            >
                                ×
                            </button>
                        </div>

                        {/* Tabs */}
                        <div style={{ display: 'flex', borderBottom: '1px solid #E5E7EB', marginBottom: '20px' }}>
                            <button
                                onClick={() => setOutlookActiveTab('email')}
                                style={{
                                    padding: '10px 16px',
                                    backgroundColor: 'transparent',
                                    border: 'none',
                                    borderBottom: outlookActiveTab === 'email' ? '2px solid #0078D4' : 'none',
                                    color: outlookActiveTab === 'email' ? '#0078D4' : '#6B7280',
                                    fontWeight: outlookActiveTab === 'email' ? '600' : '500',
                                    fontSize: '14px',
                                    cursor: 'pointer',
                                }}
                            >
                                Compose Email
                            </button>
                            <button
                                onClick={() => setOutlookActiveTab('mcp')}
                                style={{
                                    padding: '10px 16px',
                                    backgroundColor: 'transparent',
                                    border: 'none',
                                    borderBottom: outlookActiveTab === 'mcp' ? '2px solid #0078D4' : 'none',
                                    color: outlookActiveTab === 'mcp' ? '#0078D4' : '#6B7280',
                                    fontWeight: outlookActiveTab === 'mcp' ? '600' : '500',
                                    fontSize: '14px',
                                    cursor: 'pointer',
                                }}
                            >
                                {(t as any).outlookMCPMenu || "Advanced Tools (MCP)"}
                            </button>
                        </div>

                        {outlookActiveTab === 'email' ? (
                            <>

                                {/* To */}
                                <div style={{ marginBottom: '14px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                        To <span style={{ color: '#EF4444' }}>*</span>
                                    </label>
                                    <input
                                        type="email"
                                        value={outlookTo}
                                        onChange={(e) => setOutlookTo(e.target.value)}
                                        placeholder="recipient@example.com"
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>

                                {/* CC */}
                                <div style={{ marginBottom: '14px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                        CC <span style={{ color: '#9CA3AF', fontWeight: '400' }}>(optional)</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={outlookCc}
                                        onChange={(e) => setOutlookCc(e.target.value)}
                                        placeholder="cc@example.com, another@example.com"
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>

                                {/* Subject */}
                                <div style={{ marginBottom: '14px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                        Subject <span style={{ color: '#EF4444' }}>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={outlookSubject}
                                        onChange={(e) => setOutlookSubject(e.target.value)}
                                        placeholder="Email subject..."
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>

                                {/* Body */}
                                <div style={{ marginBottom: '20px' }}>
                                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                        Body <span style={{ color: '#EF4444' }}>*</span>
                                    </label>
                                    <textarea
                                        value={outlookBody}
                                        onChange={(e) => setOutlookBody(e.target.value)}
                                        placeholder="Write your email body here... Markdown is supported."
                                        rows={6}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                                    />
                                </div>

                                {/* Info box */}
                                <div style={{ padding: '10px 14px', backgroundColor: '#FFF7ED', borderRadius: '8px', marginBottom: '20px', border: '1px solid #FED7AA' }}>
                                    <p style={{ margin: 0, fontSize: '12px', color: '#C2410C', lineHeight: '1.5' }}>
                                        📧 The AI will draft and confirm the email before sending. You can review it in the chat before it is dispatched.
                                    </p>
                                </div>

                                {/* Actions */}
                                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                    <button
                                        onClick={() => {
                                            setIsOutlookModalOpen(false);
                                            setOutlookTo('');
                                            setOutlookCc('');
                                            setOutlookSubject('');
                                            setOutlookBody('');
                                        }}
                                        disabled={isSendingOutlook}
                                        style={{ padding: '10px 20px', border: '1px solid #D1D5DB', borderRadius: '8px', backgroundColor: '#F9FAFB', color: '#374151', fontSize: '14px', fontWeight: '500', cursor: isSendingOutlook ? 'not-allowed' : 'pointer', opacity: isSendingOutlook ? 0.5 : 1 }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleSendOutlookEmail}
                                        disabled={isSendingOutlook || !outlookTo.trim() || !outlookSubject.trim() || !outlookBody.trim()}
                                        style={{
                                            padding: '10px 20px',
                                            border: 'none',
                                            borderRadius: '8px',
                                            backgroundColor: (!outlookTo.trim() || !outlookSubject.trim() || !outlookBody.trim()) ? '#D1D5DB' : '#0078D4',
                                            color: 'white',
                                            fontSize: '14px',
                                            fontWeight: '500',
                                            cursor: (!outlookTo.trim() || !outlookSubject.trim() || !outlookBody.trim() || isSendingOutlook) ? 'not-allowed' : 'pointer',
                                            opacity: isSendingOutlook ? 0.7 : 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                        }}
                                    >
                                        {isSendingOutlook ? 'Preparing...' : '✉️ Send Email'}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div>
                                <div style={{
                                    padding: '16px',
                                    backgroundColor: '#E0F2FE',
                                    borderRadius: '12px',
                                    marginBottom: '24px',
                                    border: '1px solid #BAE6FD',
                                }}>
                                    <p style={{
                                        margin: 0,
                                        fontSize: '13px',
                                        color: '#0369A1',
                                        lineHeight: '1.6',
                                        fontWeight: '500',
                                    }}>
                                        {enableOutlookMcp
                                            ? "Advanced Outlook tools are currently ENABLED for this conversation."
                                            : "Enable advanced tools to let the agent directly interact with your Outlook account (mail, calendar, contacts) using the Model Context Protocol (MCP)."}
                                    </p>
                                </div>

                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '12px',
                                    padding: '16px',
                                    backgroundColor: '#F9FAFB',
                                    borderRadius: '12px',
                                    border: '1px solid #E5E7EB',
                                    marginBottom: '24px',
                                    cursor: 'pointer'
                                }}
                                    onClick={() => setEnableOutlookMcp(!enableOutlookMcp)}
                                >
                                    <div style={{
                                        width: '40px',
                                        height: '20px',
                                        backgroundColor: enableOutlookMcp ? '#0078D4' : '#D1D5DB',
                                        borderRadius: '20px',
                                        position: 'relative',
                                        transition: 'background-color 0.2s',
                                    }}>
                                        <div style={{
                                            width: '16px',
                                            height: '16px',
                                            backgroundColor: 'white',
                                            borderRadius: '50%',
                                            position: 'absolute',
                                            top: '2px',
                                            left: enableOutlookMcp ? '22px' : '2px',
                                            transition: 'left 0.2s',
                                            boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                                        }} />
                                    </div>
                                    <span style={{ fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                        Enable Outlook MCP Server
                                    </span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                    <button
                                        onClick={() => setIsOutlookModalOpen(false)}
                                        style={{
                                            padding: '10px 20px',
                                            border: '1px solid #D1D5DB',
                                            borderRadius: '8px',
                                            backgroundColor: 'white',
                                            color: '#374151',
                                            fontSize: '14px',
                                            fontWeight: '500',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            {/* Teams Message Modal */}
            {
                isTeamsModalOpen && createPortal(
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '16px',
                        boxSizing: 'border-box',
                        overflowY: 'auto',
                    }}>
                        <div style={{
                            backgroundColor: 'white',
                            borderRadius: '12px',
                            padding: '28px',
                            width: 'min(520px, 100%)',
                            maxWidth: '520px',
                            maxHeight: 'calc(100dvh - 32px)',
                            overflowY: 'auto',
                            boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                            margin: '0',
                        }}>
                            {/* Header */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <img src={teamsIcon} alt="Teams" width={28} height={28} />
                                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                                        Post to Microsoft Teams
                                    </h2>
                                </div>
                                <button
                                    onClick={() => {
                                        setIsTeamsModalOpen(false);
                                        setTeamsTeamId('');
                                        setTeamsChannelId('');
                                        setTeamsMessage('');
                                        setTeamsSubject('');
                                        setTeamsActiveTab('message');
                                    }}
                                    style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6B7280', padding: '0', lineHeight: '1' }}
                                >
                                    ×
                                </button>
                            </div>

                            {/* Tabs */}
                            <div style={{ display: 'flex', borderBottom: '1px solid #F3F4F6', padding: '0 0 16px 0', marginBottom: '20px', gap: '24px' }}>
                                <button
                                    onClick={() => setTeamsActiveTab('message')}
                                    style={{
                                        padding: '0',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        color: teamsActiveTab === 'message' ? '#0078D4' : '#6B7280',
                                        borderBottom: teamsActiveTab === 'message' ? '2px solid #0078D4' : '2px solid transparent',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        paddingBottom: '12px',
                                    }}
                                >
                                    Send Message
                                </button>
                                <button
                                    onClick={() => setTeamsActiveTab('mcp')}
                                    style={{
                                        padding: '0',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        color: teamsActiveTab === 'mcp' ? '#0078D4' : '#6B7280',
                                        borderBottom: teamsActiveTab === 'mcp' ? '2px solid #0078D4' : '2px solid transparent',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        paddingBottom: '12px',
                                    }}
                                >
                                    {(t as any).teamsMCPMenu || "Advanced Tools (MCP)"}
                                </button>
                            </div>

                            {/* Message Tab Content */}
                            {teamsActiveTab === 'message' && (
                                <div style={{ marginTop: '20px' }}>
                                    {/* Team ID */}
                                    <div style={{ marginBottom: '14px' }}>
                                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                            Team ID <span style={{ color: '#EF4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={teamsTeamId}
                                            onChange={(e) => setTeamsTeamId(e.target.value)}
                                            placeholder="e.g. 19:abc123..."
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>

                                    {/* Channel ID */}
                                    <div style={{ marginBottom: '14px' }}>
                                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                            Channel ID <span style={{ color: '#EF4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={teamsChannelId}
                                            onChange={(e) => setTeamsChannelId(e.target.value)}
                                            placeholder="e.g. 19:xyz789..."
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>

                                    {/* Subject (optional) */}
                                    <div style={{ marginBottom: '14px' }}>
                                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                            Subject <span style={{ color: '#9CA3AF', fontWeight: '400' }}>(optional)</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={teamsSubject}
                                            onChange={(e) => setTeamsSubject(e.target.value)}
                                            placeholder="Message subject..."
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>

                                    {/* Message */}
                                    <div style={{ marginBottom: '20px' }}>
                                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                                            Message <span style={{ color: '#EF4444' }}>*</span>
                                        </label>
                                        <textarea
                                            value={teamsMessage}
                                            onChange={(e) => setTeamsMessage(e.target.value)}
                                            placeholder="Type your message here... Markdown is supported."
                                            rows={5}
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                                        />
                                    </div>

                                    {/* Info box */}
                                    <div style={{ padding: '10px 14px', backgroundColor: '#EFF6FF', borderRadius: '8px', marginBottom: '20px', border: '1px solid #BFDBFE' }}>
                                        <p style={{ margin: 0, fontSize: '12px', color: '#1D4ED8', lineHeight: '1.5' }}>
                                            💡 Find your Team ID and Channel ID in Teams → right-click a channel → <strong>Get link to channel</strong>.
                                        </p>
                                    </div>

                                    {/* Actions */}
                                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={() => {
                                                setIsTeamsModalOpen(false);
                                                setTeamsTeamId('');
                                                setTeamsChannelId('');
                                                setTeamsMessage('');
                                                setTeamsSubject('');
                                                setTeamsActiveTab('message');
                                            }}
                                            disabled={isSendingToTeams}
                                            style={{ padding: '10px 20px', border: '1px solid #D1D5DB', borderRadius: '8px', backgroundColor: '#F9FAFB', color: '#374151', fontSize: '14px', fontWeight: '500', cursor: isSendingToTeams ? 'not-allowed' : 'pointer', opacity: isSendingToTeams ? 0.5 : 1 }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleSendToTeams}
                                            disabled={isSendingToTeams || !teamsTeamId.trim() || !teamsChannelId.trim() || !teamsMessage.trim()}
                                            style={{
                                                padding: '10px 20px',
                                                border: 'none',
                                                borderRadius: '8px',
                                                backgroundColor: (!teamsTeamId.trim() || !teamsChannelId.trim() || !teamsMessage.trim()) ? '#D1D5DB' : '#5558C8',
                                                color: 'white',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: (!teamsTeamId.trim() || !teamsChannelId.trim() || !teamsMessage.trim() || isSendingToTeams) ? 'not-allowed' : 'pointer',
                                                opacity: isSendingToTeams ? 0.7 : 1,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                            }}
                                        >
                                            {isSendingToTeams ? 'Sending...' : '📨 Post to Teams'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* MCP Tab Content */}
                            {(teamsActiveTab as any) === 'mcp' && (
                                <div style={{ marginTop: '20px' }}>
                                    <div style={{
                                        padding: '16px',
                                        backgroundColor: '#E7F3FF',
                                        borderRadius: '12px',
                                        marginBottom: '24px',
                                        border: '1px solid #B3E0FF',
                                    }}>
                                        <p style={{
                                            margin: 0,
                                            fontSize: '13px',
                                            color: '#0078D4',
                                            lineHeight: '1.6',
                                            fontWeight: '500',
                                        }}>
                                            {enableTeamsMcp
                                                ? "Advanced Teams tools are currently ENABLED for this conversation."
                                                : "Enable advanced tools to let the agent directly interact with your Microsoft Teams account using the Model Context Protocol (MCP)."}
                                        </p>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        padding: '16px',
                                        backgroundColor: '#F9FAFB',
                                        borderRadius: '12px',
                                        border: '1px solid #E5E7EB',
                                        marginBottom: '24px',
                                        cursor: 'pointer'
                                    }}
                                        onClick={() => setEnableTeamsMcp(!enableTeamsMcp)}
                                    >
                                        <div style={{
                                            width: '40px',
                                            height: '20px',
                                            backgroundColor: enableTeamsMcp ? '#0078D4' : '#D1D5DB',
                                            borderRadius: '20px',
                                            position: 'relative',
                                            transition: 'background-color 0.2s',
                                        }}>
                                            <div style={{
                                                width: '16px',
                                                height: '16px',
                                                backgroundColor: 'white',
                                                borderRadius: '50%',
                                                position: 'absolute',
                                                top: '2px',
                                                left: enableTeamsMcp ? '22px' : '2px',
                                                transition: 'left 0.2s',
                                                boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                                            }} />
                                        </div>
                                        <span style={{ fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                                            Enable Teams MCP Server
                                        </span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={() => {
                                                setIsTeamsModalOpen(false);
                                                setTeamsActiveTab('message');
                                            }}
                                            style={{
                                                padding: '10px 20px',
                                                border: '1px solid #D1D5DB',
                                                borderRadius: '8px',
                                                backgroundColor: 'white',
                                                color: '#374151',
                                                fontSize: '14px',
                                                fontWeight: '500',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Close
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>,
                    document.body
                )
            }

            {/* Slack Message Modal */}
            {
                isSlackModalOpen && createPortal(
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '16px',
                        boxSizing: 'border-box',
                        overflowY: 'auto',
                    }}>
                        <div style={{
                            backgroundColor: 'white',
                            borderRadius: '12px',
                            width: '100%',
                            maxWidth: '500px',
                            maxHeight: 'calc(100dvh - 32px)',
                            overflowY: 'auto',
                            padding: '24px',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                                <h2 style={{
                                    fontSize: '20px',
                                    fontWeight: '600',
                                    color: '#1F2937',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px'
                                }}>
                                    <img src={slackIcon} width={24} height={24} alt="Slack" />
                                    Post to Slack
                                </h2>
                                <button
                                    onClick={() => {
                                        setIsSlackModalOpen(false);
                                        setSlackChannel("");
                                        setSlackMessage("");
                                    }}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9CA3AF' }}
                                >
                                    <IconX size={24} />
                                </button>
                            </div>

                            <div style={{ marginBottom: '16px' }}>
                                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '6px' }}>
                                    Channel ID or Name <span style={{ color: '#EF4444' }}>*</span>
                                </label>
                                <input
                                    type="text"
                                    value={slackChannel}
                                    onChange={(e) => setSlackChannel(e.target.value)}
                                    placeholder="#general or C01234ABCDE"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px' }}
                                />
                                <p style={{ fontSize: '12px', color: '#6B7280', marginTop: '4px' }}>
                                    Tip: Right-click a channel in Slack → Copy link to find the ID.
                                </p>
                            </div>

                            <div style={{ marginBottom: '20px' }}>
                                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '6px' }}>
                                    Message <span style={{ color: '#EF4444' }}>*</span>
                                </label>
                                <textarea
                                    value={slackMessage}
                                    onChange={(e) => setSlackMessage(e.target.value)}
                                    placeholder="What would you like to post?"
                                    rows={5}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '14px', resize: 'none' }}
                                />
                            </div>

                            <div style={{
                                backgroundColor: '#FEF3C7',
                                border: '1px solid #FCD34D',
                                borderRadius: '8px',
                                padding: '12px',
                                marginBottom: '20px',
                                fontSize: '13px',
                                color: '#92400E'
                            }}>
                                <strong>Note:</strong> The agent will draft the message and ask for your final confirmation before actually posting it.
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                <button
                                    onClick={() => {
                                        setIsSlackModalOpen(false);
                                        setSlackChannel("");
                                        setSlackMessage("");
                                    }}
                                    disabled={isSendingToSlack}
                                    style={{ padding: '10px 20px', border: '1px solid #D1D5DB', borderRadius: '8px', backgroundColor: '#F9FAFB', color: '#374151', fontSize: '14px', fontWeight: '500', cursor: isSendingToSlack ? 'not-allowed' : 'pointer', opacity: isSendingToSlack ? 0.5 : 1 }}
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSendToSlack}
                                    disabled={isSendingToSlack || !slackChannel.trim() || !slackMessage.trim()}
                                    style={{
                                        padding: '10px 20px',
                                        border: 'none',
                                        borderRadius: '8px',
                                        backgroundColor: (!slackChannel.trim() || !slackMessage.trim()) ? '#D1D5DB' : '#4A154B',
                                        color: 'white',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        cursor: (!slackChannel.trim() || !slackMessage.trim() || isSendingToSlack) ? 'not-allowed' : 'pointer',
                                        opacity: isSendingToSlack ? 0.7 : 1,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                    }}
                                >
                                    {isSendingToSlack ? 'Sending...' : '📨 Post to Slack'}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )
            }
            {/* ── Voice Assistant Overlay ────────────────────────────── */}
            <VoiceAssistantOverlay
                isOpen={isVoiceOverlayOpen}
                isVoiceActive={isVoiceActive}
                userTranscript={userTranscript}
                aiTranscript={aiTranscript}
                isAiSpeaking={isAiSpeaking}
                onStart={handleStartVoice}
                onStop={stopVoice}
                onClose={() => {
                    stopVoice();
                    setIsVoiceOverlayOpen(false);
                }}
            />

            {/* ── Generated assets drawer (per conversation) ────────── */}
            {activeConversationId && userId && !isFocusMode && (
                <ConversationAssetsPanel
                    open={showAssetsPanel}
                    onClose={() => setShowAssetsPanel(false)}
                    conversationId={activeConversationId}
                    userId={userId}
                />
            )}
        </div >
    );
}
