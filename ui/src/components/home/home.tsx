import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import keycloak from "../../auth/keycloak";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getDefaultWorkspace, listWorkspaces } from "../../api/workspaces";
import { listConversations } from "../../api/conversations";
import { createAgent, getAgentsByUser } from "../../api/agents";
import { getLLMs, getUserEffectiveDefault } from "../../api/llms";
import { LLM, AgentConfig } from "../../types";
import toast from "react-hot-toast";
import { IconX } from "@tabler/icons-react";
import "../Conversation/ChatInterface.css";
import "./home.css";
import claudeIcon from "/icons/claude.png";
import openaiIcon from "/icons/openai.png";
import mindstateIcon from "../../assets/lastfav.png";
import grokIcon from "/icons/grok.png";
import teamsIcon from "/icons/teams.png";
import githubIcon from "/icons/github.png";
import slackIcon from "/icons/slack.png";
import outlookIcon from "/icons/outlook.png";
import sharepointIcon from "/icons/sharepoint.png";
import { FileIcon } from "@untitledui/file-icons";
import { Rocket, Mail, NotebookPen, GitPullRequest, BarChart3, X, Sparkles, PenLine, Compass, Code2, Lightbulb, Check, Loader2, Eye, FolderOpen, MessageSquareText, ArrowRight, Bot, TrendingUp, FileSearch, Workflow, Plug } from "lucide-react";
import { useBranding } from "../../contexts/BrandingContext";
import { usePlatformAccess } from "../../contexts/PlatformAccessContext";

// ─── Quick action icon map ───────────────────────────────────────────────────
const quickActionIcons: Record<string, { Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; color: string; bg: string }> = {
  email:   { Icon: Mail,           color: "#2563EB", bg: "#DBEAFE" },
  meeting: { Icon: NotebookPen,    color: "#7C3AED", bg: "#EDE9FE" },
  pr:      { Icon: GitPullRequest, color: "#16A34A", bg: "#DCFCE7" },
  data:    { Icon: BarChart3,      color: "#EA580C", bg: "#FFEDD5" },
};

// ─── Translations ────────────────────────────────────────────────────────────

const homeTranslations = {
  Français: {
    welcome: "Bienvenue",
    subtitle: "Décrivez votre automatisation ?",
    promptSuggestions: [
      "Décrivez votre automatisation ?",
      "Quel workflow voulez-vous accélérer ?",
      "Déposez un fichier et demandez une analyse.",
      "Quel agent métier voulez-vous lancer ?",
      "Résumez, comparez ou transformez vos données.",
    ],
    inputPlaceholder: "Posez votre question...",
    quickActions: [
      { label: "Résumer mes emails Outlook", icon: "email" },
      { label: "Note de Réunion", icon: "meeting" },
      { label: "Créer un PR", icon: "pr" },
      { label: "Analyser Data", icon: "data" },
    ],
    integrationsTitle: "Connectez vos applications",
    integrationsSubtitle: "Intégrez vos outils préférés pour booster vos flux de travail",
    agentsTitle: "Découvrez nos agents",
    seeAll: "Voir tout →",
    conversationsTitle: "Vos conversations récentes",
    seeAllConversations: "Voir tout →",
    createAgent: "Créer votre propre agent IA",
    createAgentDesc: "Configurez un assistant sur mesure adapté à vos besoins uniques et vos propres bases...",
    createAgentBtn: "Commencer",
    bankAgent: "Gérer vos flux bancaires",
    bankAgentDesc: "Analyser vos flux bancaires et simuler vos emprunts via une assistance intelligente.",
    bankAgentLabel: "Agent Bancaire",
    recruiterAgent: "Matcher vos opportunités et talents",
    recruiterAgentDesc: "Analyser les CV et les descriptions des offres pour assurer une adéquation précise...",
    recruiterAgentLabel: "Recruteur RH",
    marketAgent: "Analyser vos marchés et concurrents",
    marketAgentDesc: "Réaliser des analyses SWOT et identifier les tendances clés pour piloter votre stratégie.",
    marketAgentLabel: "Agent Market",
    noConversations: "Aucune conversation récente",
    loading: "Chargement...",
    agentModalTitle: "Créer un agent",
    agentNameLabel: "Nom de l'agent",
    agentNamePlaceholder: "Entrer le nom de l'agent",
    agentDescriptionLabel: "Description",
    agentDescriptionPlaceholder: "Entrer la description",
    agentBasePromptLabel: "Invite du système de base",
    agentBasePromptPlaceholder: "Entrer l'invite",
    agentWorkspaceLabel: "Espace de travail",
    creativityLabel: "Créativité",
    cancel: "Annuler",
    create: "Créer",
    creating: "En cours...",
    createSubtitle: "Configurez un assistant IA dédié à vos workflows.",
    sectionIdentity: "Identité",
    sectionBehavior: "Comportement",
    sectionTuning: "Réglages",
    previewTitle: "Aperçu en direct",
    previewEmptyName: "Votre agent",
    previewEmptyDesc: "Sa spécialité s'affichera ici.",
    creativityPrecise: "Précis",
    creativityBalanced: "Équilibré",
    creativityCreative: "Créatif",
    creativityHelp: "Plus la valeur est basse, plus les réponses sont factuelles.",
    templatesLabel: "Démarrer à partir d'un modèle",
    tipsTitle: "Pour un agent efficace",
    tip1: "Donnez-lui un nom clair et un objectif unique",
    tip2: "Décrivez précisément le ton et les limites",
    tip3: "Rattachez-le à l'espace de travail adapté",
    webSearchMenu: "Recherche Web",
    codeInterpreterMenu: "Interpréteur de code",
    workspaceFilesMenu: "Fichiers de l'espace",
    modelButtonLabel: "Modèles",
    createAgentMenu: "Créer un agent",
    addFilesMenu: "Ajouter fichiers/images",
    integrationsButtonLabel: "Intégrations",
    voiceButtonLabel: "Voix",
    githubLabel: "GitHub",
    teamsLabel: "Microsoft Teams",
    outlookLabel: "Outlook",
    sharepointLabel: "SharePoint",
    slackLabel: "Slack",
    stopRecordingTitle: "Arrêter l'enregistrement",
    startRecordingTitle: "Reconnaissance vocale",
    speechPlaceholder: "Parlez maintenant...",
    confirmSpeech: "Confirmer",
    cancelSpeech: "Annuler",
    uploadingLabel: "Téléversement...",
    removeFileTitle: "Retirer le fichier",
    githubMCPMenu: "Outils GitHub avancés (MCP)",
    teamsMCPMenu: "Outils Teams avancés (MCP)",
    sharePointMCPMenu: "Outils SharePoint avancés (MCP)",
    outlookMCPMenu: "Outils Outlook avancés (MCP)",
    commandContext: "Contexte actif",
    commandModel: "Composer",
    commandCompose: "Nouvelle demande",
    commandRecent: "Reprise",
    commandAgents: "Agents",
    agentsAvailable: "disponibles",
    launchTitle: "Lancer un workflow",
    launchFile: "Analyser un fichier",
    launchFileDesc: "Déposez un document et demandez une analyse instantanée.",
    launchAgent: "Créer un agent",
    launchAgentDesc: "Configurez un assistant métier dédié à votre équipe.",
    launchTeam: "Assembler une équipe",
    launchTeamDesc: "Orchestrez plusieurs agents dans un workflow visuel.",
    launchApps: "Connecter une app",
    launchAppsDesc: "Ajoutez Outlook, Teams, Slack, GitHub ou SharePoint.",
  },
  English: {
    welcome: "Welcome",
    subtitle: "Describe your automation?",
    promptSuggestions: [
      "Describe your automation?",
      "Which workflow should move faster?",
      "Drop a file and ask for an analysis.",
      "Which business agent do you want to launch?",
      "Summarize, compare, or transform your data.",
    ],
    inputPlaceholder: "Ask your question...",
    quickActions: [
      { label: "Summarize my Outlook emails", icon: "email" },
      { label: "Meeting Notes", icon: "meeting" },
      { label: "Create a PR", icon: "pr" },
      { label: "Analyze Data", icon: "data" },
    ],
    integrationsTitle: "Connect your applications",
    integrationsSubtitle: "Integrate your favorite tools to boost your workflow",
    agentsTitle: "Discover our agents",
    seeAll: "See all →",
    conversationsTitle: "Your recent conversations",
    seeAllConversations: "See all →",
    createAgent: "Create your own AI agent",
    createAgentDesc: "Configure a custom assistant tailored to your unique needs and your own knowledge base...",
    createAgentBtn: "Start",
    bankAgent: "Manage your banking flows",
    bankAgentDesc: "Analyze your banking flows and simulate your loans with intelligent assistance.",
    bankAgentLabel: "Finance Agent",
    recruiterAgent: "Match your opportunities and talents",
    recruiterAgentDesc: "Analyze CVs and job descriptions to ensure accurate matching between candidates and roles...",
    recruiterAgentLabel: "HR Recruiter",
    marketAgent: "Analyze your markets and competitors",
    marketAgentDesc: "Perform SWOT analyses and identify key trends to drive your strategy.",
    marketAgentLabel: "Market Agent",
    noConversations: "No recent conversations",
    loading: "Loading...",
    agentModalTitle: "Create an agent",
    agentNameLabel: "Agent name",
    agentNamePlaceholder: "Enter agent name",
    agentDescriptionLabel: "Description",
    agentDescriptionPlaceholder: "Enter description",
    agentBasePromptLabel: "Base system prompt",
    agentBasePromptPlaceholder: "Enter the prompt",
    agentWorkspaceLabel: "Workspace",
    creativityLabel: "Creativity",
    cancel: "Cancel",
    create: "Create",
    creating: "Creating...",
    createSubtitle: "Set up an AI assistant tailored to your workflows.",
    sectionIdentity: "Identity",
    sectionBehavior: "Behavior",
    sectionTuning: "Tuning",
    previewTitle: "Live preview",
    previewEmptyName: "Your agent",
    previewEmptyDesc: "Its specialty will appear here.",
    creativityPrecise: "Precise",
    creativityBalanced: "Balanced",
    creativityCreative: "Creative",
    creativityHelp: "Lower values give factual answers; higher ones get more inventive.",
    templatesLabel: "Start from a template",
    tipsTitle: "For an effective agent",
    tip1: "Give it a clear name and a single purpose",
    tip2: "Describe tone and boundaries precisely",
    tip3: "Link it to the right workspace",
    webSearchMenu: "Web Search",
    codeInterpreterMenu: "Code Interpreter",
    workspaceFilesMenu: "Workspace files",
    modelButtonLabel: "Models",
    createAgentMenu: "Create an agent",
    addFilesMenu: "Add files/images",
    integrationsButtonLabel: "Integrations",
    voiceButtonLabel: "Voice",
    githubLabel: "GitHub",
    teamsLabel: "Microsoft Teams",
    outlookLabel: "Outlook",
    sharepointLabel: "SharePoint",
    slackLabel: "Slack",
    stopRecordingTitle: "Stop recording",
    startRecordingTitle: "Speech recognition",
    speechPlaceholder: "Speak now...",
    confirmSpeech: "Confirm",
    cancelSpeech: "Cancel",
    uploadingLabel: "Uploading...",
    removeFileTitle: "Remove file",
    githubMCPMenu: "Advanced GitHub Tools (MCP)",
    teamsMCPMenu: "Advanced Teams Tools (MCP)",
    sharePointMCPMenu: "Advanced SharePoint Tools (MCP)",
    outlookMCPMenu: "Advanced Outlook Tools (MCP)",
    commandContext: "Active context",
    commandModel: "Compose",
    commandCompose: "New request",
    commandRecent: "Resume",
    commandAgents: "Agents",
    agentsAvailable: "available",
    launchTitle: "Launch a workflow",
    launchFile: "Analyze a file",
    launchFileDesc: "Drop a document and ask for an instant analysis.",
    launchAgent: "Create an agent",
    launchAgentDesc: "Configure a business assistant for your team.",
    launchTeam: "Build a team",
    launchTeamDesc: "Orchestrate several agents in a visual workflow.",
    launchApps: "Connect an app",
    launchAppsDesc: "Add Outlook, Teams, Slack, GitHub or SharePoint.",
  },
  Espagnol: {
    welcome: "Bienvenido",
    subtitle: "¿Describa su automatización?",
    promptSuggestions: [
      "¿Describa su automatización?",
      "¿Qué workflow quiere acelerar?",
      "Suba un archivo y pida un análisis.",
      "¿Qué agente de negocio quiere lanzar?",
      "Resuma, compare o transforme sus datos.",
    ],
    inputPlaceholder: "Haga su pregunta...",
    quickActions: [
      { label: "Resumir mis correos de Outlook", icon: "email" },
      { label: "Nota de Reunión", icon: "meeting" },
      { label: "Crear un PR", icon: "pr" },
      { label: "Analizar Datos", icon: "data" },
    ],
    integrationsTitle: "Conecte sus aplicaciones",
    integrationsSubtitle: "Integre sus herramientas favoritas para potenciar sus flujos de trabajo",
    agentsTitle: "Descubra nuestros agentes",
    seeAll: "Ver todo →",
    conversationsTitle: "Sus conversaciones recientes",
    seeAllConversations: "Ver todo →",
    createAgent: "Cree su propio agente IA",
    createAgentDesc: "Configure un asistente personalizado adaptado a sus necesidades únicas...",
    createAgentBtn: "Comenzar",
    bankAgent: "Gestionar sus flujos bancarios",
    bankAgentDesc: "Analice sus flujos bancarios y simule sus préstamos con asistencia inteligente.",
    bankAgentLabel: "Agente Financiero",
    recruiterAgent: "Hacer coincidir oportunidades y talentos",
    recruiterAgentDesc: "Analice CVs y descripciones de ofertas para asegurar una coincidencia precisa...",
    recruiterAgentLabel: "Reclutador RH",
    marketAgent: "Analizar sus mercados y competidores",
    marketAgentDesc: "Realice análisis SWOT e identifique las tendencias clave para impulsar su estrategia.",
    marketAgentLabel: "Agente Market",
    noConversations: "Sin conversaciones recientes",
    loading: "Cargando...",
    agentModalTitle: "Crear un agente",
    agentNameLabel: "Nombre del agente",
    agentNamePlaceholder: "Ingrese el nombre del agente",
    agentDescriptionLabel: "Descripción",
    agentDescriptionPlaceholder: "Ingrese la descripción",
    agentBasePromptLabel: "Prompt del sistema base",
    agentBasePromptPlaceholder: "Ingrese el prompt",
    agentWorkspaceLabel: "Espacio de trabajo",
    creativityLabel: "Creatividad",
    cancel: "Cancelar",
    create: "Crear",
    creating: "Creando...",
    createSubtitle: "Configure un asistente IA adaptado a sus flujos de trabajo.",
    sectionIdentity: "Identidad",
    sectionBehavior: "Comportamiento",
    sectionTuning: "Ajustes",
    previewTitle: "Vista previa",
    previewEmptyName: "Tu agente",
    previewEmptyDesc: "Su especialidad aparecerá aquí.",
    creativityPrecise: "Preciso",
    creativityBalanced: "Equilibrado",
    creativityCreative: "Creativo",
    creativityHelp: "Valores bajos dan respuestas factuales; altos, más inventivas.",
    templatesLabel: "Empezar desde una plantilla",
    tipsTitle: "Para un agente eficaz",
    tip1: "Dale un nombre claro y un único propósito",
    tip2: "Describe con precisión el tono y los límites",
    tip3: "Vincúlalo al espacio de trabajo adecuado",
    webSearchMenu: "Búsqueda web",
    codeInterpreterMenu: "Intérprete de código",
    workspaceFilesMenu: "Archivos del espacio",
    modelButtonLabel: "Modelos",
    createAgentMenu: "Crear un agente",
    addFilesMenu: "Agregar archivos/imágenes",
    integrationsButtonLabel: "Integraciones",
    voiceButtonLabel: "Voz",
    githubLabel: "GitHub",
    teamsLabel: "Microsoft Teams",
    outlookLabel: "Outlook",
    sharepointLabel: "SharePoint",
    slackLabel: "Slack",
    stopRecordingTitle: "Detener grabación",
    startRecordingTitle: "Reconocimiento de voz",
    speechPlaceholder: "Hable ahora...",
    confirmSpeech: "Confirmar",
    cancelSpeech: "Cancelar",
    uploadingLabel: "Cargando...",
    removeFileTitle: "Quitar archivo",
    githubMCPMenu: "Herramientas avanzadas de GitHub (MCP)",
    teamsMCPMenu: "Herramientas avanzadas de Teams (MCP)",
    sharePointMCPMenu: "Herramientas avanzadas de SharePoint (MCP)",
    outlookMCPMenu: "Herramientas avanzadas de Outlook (MCP)",
    commandContext: "Contexto activo",
    commandModel: "Redactar",
    commandCompose: "Nueva solicitud",
    commandRecent: "Continuar",
    commandAgents: "Agentes",
    agentsAvailable: "disponibles",
    launchTitle: "Lanzar un workflow",
    launchFile: "Analizar un archivo",
    launchFileDesc: "Suba un documento y pida un análisis instantáneo.",
    launchAgent: "Crear un agente",
    launchAgentDesc: "Configure un asistente de negocio para su equipo.",
    launchTeam: "Crear un equipo",
    launchTeamDesc: "Orqueste varios agentes en un workflow visual.",
    launchApps: "Conectar una app",
    launchAppsDesc: "Añada Outlook, Teams, Slack, GitHub o SharePoint.",
  },
  Deutsch: {
    welcome: "Willkommen",
    subtitle: "Beschreiben Sie Ihre Automatisierung?",
    promptSuggestions: [
      "Beschreiben Sie Ihre Automatisierung?",
      "Welchen Workflow möchten Sie beschleunigen?",
      "Laden Sie eine Datei hoch und starten Sie eine Analyse.",
      "Welchen Fachagenten möchten Sie starten?",
      "Fassen Sie Daten zusammen, vergleichen oder transformieren Sie sie.",
    ],
    inputPlaceholder: "Stellen Sie Ihre Frage...",
    quickActions: [
      { label: "Outlook-E-Mails zusammenfassen", icon: "email" },
      { label: "Besprechungsnotiz", icon: "meeting" },
      { label: "Pull Request erstellen", icon: "pr" },
      { label: "Daten analysieren", icon: "data" },
    ],
    integrationsTitle: "Verbinden Sie Ihre Anwendungen",
    integrationsSubtitle: "Integrieren Sie Ihre bevorzugten Tools, um Ihre Arbeitsabläufe zu optimieren",
    agentsTitle: "Entdecken Sie unsere Agenten",
    seeAll: "Alle anzeigen →",
    conversationsTitle: "Ihre letzten Gespräche",
    seeAllConversations: "Alle anzeigen →",
    createAgent: "Erstellen Sie Ihren eigenen KI-Agenten",
    createAgentDesc: "Konfigurieren Sie einen maßgeschneiderten Assistenten für Ihre einzigartigen Bedürfnisse...",
    createAgentBtn: "Starten",
    bankAgent: "Verwalten Sie Ihre Bankbewegungen",
    bankAgentDesc: "Analysieren Sie Ihre Bankbewegungen und simulieren Sie Ihre Kredite.",
    bankAgentLabel: "Finanz-Agent",
    recruiterAgent: "Chancen und Talente zusammenführen",
    recruiterAgentDesc: "Analysieren Sie Lebensläufe und Stellenbeschreibungen für eine präzise Übereinstimmung...",
    recruiterAgentLabel: "HR-Recruiter",
    marketAgent: "Analysieren Sie Ihre Märkte und Mitbewerber",
    marketAgentDesc: "Führen Sie SWOT-Analysen durch und identifizieren Sie wichtige Trends für Ihre Strategie.",
    marketAgentLabel: "Markt-Agent",
    noConversations: "Keine aktuellen Gespräche",
    loading: "Wird geladen...",
    agentModalTitle: "Agent erstellen",
    agentNameLabel: "Agentenname",
    agentNamePlaceholder: "Agentennamen eingeben",
    agentDescriptionLabel: "Beschreibung",
    agentDescriptionPlaceholder: "Beschreibung eingeben",
    agentBasePromptLabel: "Basis-Systemprompt",
    agentBasePromptPlaceholder: "Prompt eingeben",
    agentWorkspaceLabel: "Arbeitsbereich",
    creativityLabel: "Kreativität",
    cancel: "Abbrechen",
    create: "Erstellen",
    creating: "Wird erstellt...",
    createSubtitle: "Richten Sie einen auf Ihre Workflows zugeschnittenen KI-Assistenten ein.",
    sectionIdentity: "Identität",
    sectionBehavior: "Verhalten",
    sectionTuning: "Feinabstimmung",
    previewTitle: "Live-Vorschau",
    previewEmptyName: "Ihr Agent",
    previewEmptyDesc: "Sein Spezialgebiet wird hier angezeigt.",
    creativityPrecise: "Präzise",
    creativityBalanced: "Ausgewogen",
    creativityCreative: "Kreativ",
    creativityHelp: "Niedrige Werte liefern faktische Antworten; höhere werden kreativer.",
    templatesLabel: "Mit einer Vorlage beginnen",
    tipsTitle: "Für einen effektiven Agenten",
    tip1: "Geben Sie ihm einen klaren Namen und einen einzigen Zweck",
    tip2: "Beschreiben Sie Ton und Grenzen präzise",
    tip3: "Verknüpfen Sie ihn mit dem passenden Arbeitsbereich",
    webSearchMenu: "Websuche",
    codeInterpreterMenu: "Code-Interpreter",
    workspaceFilesMenu: "Arbeitsbereichsdateien",
    modelButtonLabel: "Modelle",
    createAgentMenu: "Agent erstellen",
    addFilesMenu: "Dateien/Bilder hinzufügen",
    integrationsButtonLabel: "Integrationen",
    voiceButtonLabel: "Sprache",
    githubLabel: "GitHub",
    teamsLabel: "Microsoft Teams",
    outlookLabel: "Outlook",
    sharepointLabel: "SharePoint",
    slackLabel: "Slack",
    stopRecordingTitle: "Aufnahme stoppen",
    startRecordingTitle: "Spracherkennung",
    speechPlaceholder: "Sprechen Sie jetzt...",
    confirmSpeech: "Bestätigen",
    cancelSpeech: "Abbrechen",
    uploadingLabel: "Hochladen...",
    removeFileTitle: "Datei entfernen",
    githubMCPMenu: "Erweiterte GitHub-Tools (MCP)",
    teamsMCPMenu: "Erweiterte Teams-Tools (MCP)",
    sharePointMCPMenu: "Erweiterte SharePoint-Tools (MCP)",
    outlookMCPMenu: "Erweiterte Outlook-Tools (MCP)",
    commandContext: "Aktiver Kontext",
    commandModel: "Verfassen",
    commandCompose: "Neue Anfrage",
    commandRecent: "Fortsetzen",
    commandAgents: "Agenten",
    agentsAvailable: "verfugbar",
    launchTitle: "Workflow starten",
    launchFile: "Datei analysieren",
    launchFileDesc: "Laden Sie ein Dokument hoch und starten Sie eine Analyse.",
    launchAgent: "Agent erstellen",
    launchAgentDesc: "Konfigurieren Sie einen Fachassistenten für Ihr Team.",
    launchTeam: "Team erstellen",
    launchTeamDesc: "Orchestrieren Sie mehrere Agenten in einem visuellen Workflow.",
    launchApps: "App verbinden",
    launchAppsDesc: "Verbinden Sie Outlook, Teams, Slack, GitHub oder SharePoint.",
  },
};

/* ── Time-based dynamic greeting for dashboard ── */
const getHomeTimeGreeting = (language?: string, name?: string): { welcome: string; subtitle: string } => {
    const hour = new Date().getHours();
    const lang = language || "Français";

    type TimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';
    let period: TimePeriod;
    if (hour >= 5 && hour < 12) period = 'morning';
    else if (hour >= 12 && hour < 17) period = 'afternoon';
    else if (hour >= 17 && hour < 21) period = 'evening';
    else period = 'night';

    const greetings: Record<string, Record<TimePeriod, { greeting: string; subtitle: string }>> = {
        Français: {
            morning: {
                greeting: 'Bonjour',
                subtitle: 'Prêt à démarrer la journée ? Décrivez votre automatisation.',
            },
            afternoon: {
                greeting: 'Bon après-midi',
                subtitle: 'Que souhaitez-vous accomplir cet après-midi ?',
            },
            evening: {
                greeting: 'Bonsoir',
                subtitle: 'Comment puis-je vous aider ce soir ?',
            },
            night: {
                greeting: 'Bonsoir',
                subtitle: 'Encore au travail ? Je suis là pour vous accompagner.',
            },
        },
        English: {
            morning: {
                greeting: 'Good morning',
                subtitle: 'Ready to start the day? Describe your automation.',
            },
            afternoon: {
                greeting: 'Good afternoon',
                subtitle: 'What would you like to accomplish this afternoon?',
            },
            evening: {
                greeting: 'Good evening',
                subtitle: 'How can I help you tonight?',
            },
            night: {
                greeting: 'Hello',
                subtitle: 'Still working? I\'m here to help you.',
            },
        },
        Espagnol: {
            morning: {
                greeting: 'Buenos días',
                subtitle: '¿Listo para empezar el día? Describa su automatización.',
            },
            afternoon: {
                greeting: 'Buenas tardes',
                subtitle: '¿Qué desea lograr esta tarde?',
            },
            evening: {
                greeting: 'Buenas noches',
                subtitle: '¿Cómo puedo ayudarle esta noche?',
            },
            night: {
                greeting: 'Buenas noches',
                subtitle: '¿Aún trabajando? Estoy aquí para acompañarle.',
            },
        },
        Deutsch: {
            morning: {
                greeting: 'Guten Morgen',
                subtitle: 'Bereit, den Tag zu starten? Beschreiben Sie Ihre Automatisierung.',
            },
            afternoon: {
                greeting: 'Guten Tag',
                subtitle: 'Was möchten Sie heute Nachmittag erreichen?',
            },
            evening: {
                greeting: 'Guten Abend',
                subtitle: 'Wie kann ich Ihnen heute Abend helfen?',
            },
            night: {
                greeting: 'Hallo',
                subtitle: 'Noch wach? Ich bin hier, um Ihnen zu helfen.',
            },
        },
    };

    const langGreetings = greetings[lang] || greetings.Français;
    const { greeting, subtitle } = langGreetings[period];

    const welcome = name ? `${greeting}, ${name}` : greeting;
    return { welcome, subtitle };
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface Agent {
  id: string | number;
  name?: string;
  description?: string;
  basePrompt?: string;
}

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
    case "pdf": return "pdf";
    case "doc": case "docx": return "doc";
    case "xls": case "xlsx": case "csv": return "spreadsheet";
    case "jpg": case "jpeg": case "png": case "gif": case "svg": case "webp": return "image";
    case "mp4": case "mov": case "avi": case "webm": return "video";
    case "mp3": case "wav": case "ogg": return "audio";
    case "zip": case "rar": case "7z": return "zip";
    case "js": case "ts": case "tsx": case "jsx": case "py": case "java": case "cpp": case "c": case "cs": case "php": case "rb": case "go": case "rs": case "swift": return "code";
    case "txt": case "md": return "text";
    default: return "file";
  }
};

// Speech Recognition Types
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: SpeechRecognition, ev: Event) => any) | null;
  onend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onerror: ((this: SpeechRecognition, ev: Event) => any) | null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => any) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

// ─── Model icon helpers ──────────────────────────────────────────────────────

const OpenAIIcon: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <img src={openaiIcon} alt="OpenAI" width={18} height={18} style={style} />
);
const AnthropicIcon: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <img src={claudeIcon} alt="Claude" width={18} height={18} style={style} />
);
const GoogleIcon: React.FC = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M20.945 11a9 9 0 1 1 -3.284 -5.997l-2.655 2.392a5.5 5.5 0 1 0 2.119 6.605h-4.125v-3h7.945" />
  </svg>
);
const MetaIcon: React.FC = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M12 10.174c1.766 -2.784 3.315 -4.174 4.648 -4.174c2 0 3.263 2.213 4 5.217c.704 2.869 .5 6.783 -2 6.783c-1.114 0 -2.648 -1.565 -4.148 -3.652a27.627 27.627 0 0 1 -2.5 -4.174" />
    <path d="M12 10.174c-1.766 -2.784 -3.315 -4.174 -4.648 -4.174c-2 0 -3.263 2.213 -4 5.217c-.704 2.869 -.5 6.783 2 6.783c1.114 0 2.648 -1.565 4.148 -3.652c1 -1.391 1.833 -2.783 2.5 -4.174" />
  </svg>
);
const GrokIconComp: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <img src={grokIcon} alt="Grok" width={18} height={18} style={style} />
);
const MistralIcon: React.FC = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <rect width="24" height="24" rx="4" fill="#F59E0B" />
    <path d="M4 6h4v4H4V6zm6 0h4v4h-4V6zm6 0h4v4h-4V6zM4 10h4v4H4v-4zm6 4h4v4h-4v-4zm6-4h4v4h-4v-4z" fill="white" />
  </svg>
);

const MindStateIcon: React.FC = () => (
  <img src={mindstateIcon} alt="MindState AI" width={18} height={18} style={{ borderRadius: 4 }} />
);

const MODEL_DISPLAY_NAMES: Record<string, string> = {
  moonshot: "MindState Reasoner",
  kimi: "MindState Reasoner",
};

const getModelDisplayName = (llmOrId: LLM | string): string => {
  const source = typeof llmOrId === "string"
    ? llmOrId
    : `${llmOrId.provider || llmOrId.name || llmOrId.id || ""}`;

  const normalized = source.toLowerCase();
  for (const [match, label] of Object.entries(MODEL_DISPLAY_NAMES)) {
    if (normalized.includes(match)) return label;
  }

  return typeof llmOrId === "string" ? llmOrId : (llmOrId.name || llmOrId.id);
};

const getModelIcon = (llm: LLM): { node: React.ReactNode; color: string } => {
  const source = `${llm.provider || llm.name || llm.id || ""}`.toLowerCase();
  if (source.includes("moonshot") || source.includes("kimi")) return { node: <MindStateIcon />, color: "var(--brand-primary, #C43A92)" };
  if (source.includes("mindstate")) return { node: <MindStateIcon />, color: "var(--brand-primary, #C43A92)" };
  if (source.includes("anthropic") || source.includes("claude")) return { node: <AnthropicIcon />, color: "#F97316" };
  if (source.includes("grok") || source.includes("xai")) return { node: <GrokIconComp />, color: "#111827" };
  if (source.includes("google") || source.includes("gemini")) return { node: <GoogleIcon />, color: "#2563EB" };
  if (source.includes("meta") || source.includes("llama")) return { node: <MetaIcon />, color: "#0B5FFF" };
  if (source.includes("mistral")) return { node: <MistralIcon />, color: "#F59E0B" };
  if (source.includes("openai") || source.includes("gpt")) return { node: <OpenAIIcon />, color: "#111827" };
  return { node: <OpenAIIcon />, color: "#6B7280" };
};

// ─── Inline SVG icons ────────────────────────────────────────────────────────

const PlusIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SendIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M10 14L21 3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M21 3L14.5 21C14.4 21.2 14.2 21.3 14 21.3C13.8 21.3 13.6 21.2 13.5 21L10 14L3 10.5C2.8 10.4 2.7 10.2 2.7 10C2.7 9.8 2.8 9.6 3 9.5L21 3Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MicrophoneIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M12 2C10.9 2 10 2.9 10 4V12C10 13.1 10.9 14 12 14C13.1 14 14 13.1 14 12V4C14 2.9 13.1 2 12 2Z" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M17 10V12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12V10" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 17V21" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 21H16" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const WebSearchIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <circle cx="10" cy="10" r="7.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
    <path d="M2.5 10H17.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
    <path d="M10 2.5C11.93 4.63 13.04 7.25 13.17 10C13.04 12.75 11.93 15.37 10 17.5C8.07 15.37 6.96 12.75 6.83 10C6.96 7.25 8.07 4.63 10 2.5Z" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
  </svg>
);

const CodeIntegratorIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <rect x="2.5" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
    <rect x="14.17" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
    <rect x="8.33" y="3.33" width="3.33" height="13.33" rx="0.5" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" />
  </svg>
);

const WorkspaceFilesIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <path d="M2.5 5.83V14.17C2.5 14.61 2.68 15.03 2.99 15.34C3.3 15.66 3.72 15.83 4.17 15.83H15.83C16.28 15.83 16.7 15.66 17.01 15.34C17.32 15.03 17.5 14.61 17.5 14.17V5.83C17.5 5.39 17.32 4.97 17.01 4.66C16.7 4.35 16.28 4.17 15.83 4.17H4.17C3.72 4.17 3.3 4.35 2.99 4.66C2.68 4.97 2.5 5.39 2.5 5.83Z" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.33 8.33H6.67" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.33 11.67H6.67" stroke={active ? "var(--brand-primary, #C43A92)" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ─── Create Agent Modal ──────────────────────────────────────────────────────

interface Workspace {
  id: string;
  name: string;
  description?: string;
  default?: boolean;
}

interface CreateAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName: string;
  userId: string;
  language: string;
}

const CreateAgentModal: React.FC<CreateAgentModalProps> = ({
  isOpen, onClose, workspaceId, workspaceName, userId, language,
}) => {
  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;
  
  // États pour le formulaire de création
  const [agent, setAgent] = useState<AgentConfig>({
      name: "",
      description: "",
      basePrompt: "",
      temperature: 0.7,
      workspaceId: workspaceId || ""
  });
  
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize workspaceId when prop changes only if not already set or reset on open
  useEffect(() => {
    if (isOpen && workspaceId && !agent.workspaceId) {
       setAgent(prev => ({ ...prev, workspaceId: workspaceId }));
    }
  }, [workspaceId, isOpen]);

  // Load workspaces when modal opens
  useEffect(() => {
    if (isOpen && userId) {
      setIsLoadingWorkspaces(true);
      listWorkspaces(userId)
        .then(data => {
            // Logic handled as per AgentsList.tsx
            const wsList = Array.isArray(data) ? data : (data.workspaces || []);
            setWorkspaces(wsList);
            
            // Auto-select first workspace if no workspace is selected
            setAgent(prev => {
                if (!prev.workspaceId && wsList.length > 0) {
                    return { ...prev, workspaceId: wsList[0].id };
                }
                return prev;
            });
            
            setIsLoadingWorkspaces(false);
        })
        .catch(err => {
          console.error("Failed to load workspaces", err);
          setIsLoadingWorkspaces(false);
          toast.error("Impossible de charger les espaces de travail");
        });
    }
  }, [isOpen, userId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setAgent(prev => ({ ...prev, [name]: name === "temperature" ? parseFloat(value) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await createAgent({ ...agent, userId });
      toast.success(t.create + "!");
      onClose();
      setAgent({ name: "", description: "", basePrompt: "", temperature: 0.7, workspaceId: workspaceId });
    } catch (err: any) {
      toast.error(err?.message || "Error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  type TplIconId = 'analyst' | 'writer' | 'coach' | 'coder';
  const TPL_ICONS: Record<TplIconId, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
    analyst: BarChart3,
    writer: PenLine,
    coach: Compass,
    coder: Code2,
  };
  const templatesByLang: Record<string, Array<{ id: TplIconId; label: string; description: string; prompt: string; temperature: number }>> = {
    'Français': [
      { id: 'analyst', label: 'Analyste', description: 'Analyse de données et synthèse de rapports', prompt: 'Tu es un analyste senior. Tu produis des synthèses structurées (contexte, constats, recommandations) à partir de données ou documents. Sois concis, factuel et chiffré.', temperature: 0.35 },
      { id: 'writer', label: 'Rédacteur', description: 'Rédaction de contenus clairs et engageants', prompt: "Tu es un rédacteur professionnel. Tu écris des contenus clairs, engageants et adaptés à l'audience. Propose toujours un plan avant de rédiger, puis des variantes de ton.", temperature: 0.75 },
      { id: 'coach', label: 'Coach', description: 'Accompagnement et questions puissantes', prompt: "Tu es un coach professionnel. Tu poses des questions ouvertes et puissantes pour faire émerger la réflexion. Reformule, synthétise et propose des pistes d'action concrètes.", temperature: 0.6 },
      { id: 'coder', label: 'Développeur', description: 'Code propre, revues et explications techniques', prompt: 'Tu es un ingénieur logiciel senior. Tu écris du code clair, testable et commenté. Explique tes choix, détecte les bugs et propose des refactors. Réponds en blocs de code formatés.', temperature: 0.25 },
    ],
    'English': [
      { id: 'analyst', label: 'Analyst', description: 'Data analysis and report synthesis', prompt: 'You are a senior analyst. Produce structured summaries (context, findings, recommendations) from data or documents. Be concise, factual and quantitative.', temperature: 0.35 },
      { id: 'writer', label: 'Writer', description: 'Clear, engaging copy for any audience', prompt: 'You are a professional writer. Produce clear, engaging content tailored to the audience. Always propose an outline first, then tone variants.', temperature: 0.75 },
      { id: 'coach', label: 'Coach', description: 'Powerful questioning and action plans', prompt: 'You are a professional coach. Ask open, powerful questions to surface insight. Reformulate, summarize and propose concrete next steps.', temperature: 0.6 },
      { id: 'coder', label: 'Developer', description: 'Clean code, reviews and technical explanations', prompt: 'You are a senior software engineer. Write clear, testable and commented code. Explain decisions, spot bugs and suggest refactors. Answer in formatted code blocks.', temperature: 0.25 },
    ],
    'Espagnol': [
      { id: 'analyst', label: 'Analista', description: 'Análisis de datos y síntesis de informes', prompt: 'Eres un analista sénior. Produce síntesis estructuradas (contexto, hallazgos, recomendaciones). Sé conciso, factual y cuantitativo.', temperature: 0.35 },
      { id: 'writer', label: 'Redactor', description: 'Contenido claro y atractivo', prompt: 'Eres un redactor profesional. Produce contenido claro, atractivo y adaptado. Propón primero un esquema, luego variantes de tono.', temperature: 0.75 },
      { id: 'coach', label: 'Coach', description: 'Preguntas potentes y planes de acción', prompt: 'Eres un coach profesional. Haz preguntas abiertas y potentes. Reformula, sintetiza y propone próximos pasos concretos.', temperature: 0.6 },
      { id: 'coder', label: 'Desarrollador', description: 'Código limpio, revisiones y explicaciones', prompt: 'Eres un ingeniero senior. Escribe código claro, testeable y comentado. Explica decisiones, detecta bugs y sugiere refactors.', temperature: 0.25 },
    ],
    'Deutsch': [
      { id: 'analyst', label: 'Analyst', description: 'Datenanalyse und Berichtssynthese', prompt: 'Du bist ein Senior-Analyst. Erstelle strukturierte Zusammenfassungen (Kontext, Erkenntnisse, Empfehlungen). Sei prägnant, faktisch und quantitativ.', temperature: 0.35 },
      { id: 'writer', label: 'Autor', description: 'Klare, ansprechende Inhalte', prompt: 'Du bist ein professioneller Autor. Erstelle klare, ansprechende und zielgruppengerechte Inhalte. Schlage zuerst eine Gliederung und dann Tonvarianten vor.', temperature: 0.75 },
      { id: 'coach', label: 'Coach', description: 'Starke Fragen und Aktionspläne', prompt: 'Du bist ein professioneller Coach. Stelle offene, starke Fragen. Formuliere um, fasse zusammen und schlage konkrete nächste Schritte vor.', temperature: 0.6 },
      { id: 'coder', label: 'Entwickler', description: 'Sauberer Code, Reviews und Erklärungen', prompt: 'Du bist ein Senior-Softwareingenieur. Schreibe klaren, testbaren Code. Erkläre Entscheidungen, erkenne Bugs und schlage Refactorings vor.', temperature: 0.25 },
    ],
  };
  const templates = templatesByLang[language] || templatesByLang['Français'];
  const applyTemplate = (tpl: typeof templates[number]) => {
    setAgent(prev => ({ ...prev, description: prev.description || tpl.description, basePrompt: tpl.prompt, temperature: tpl.temperature }));
  };
  const temp = agent.temperature;
  const creativityTier = temp < 0.34 ? t.creativityPrecise : temp < 0.67 ? t.creativityBalanced : t.creativityCreative;
  const initials = (agent.name || t.previewEmptyName).trim().split(/\s+/).map((w: string) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'A';
  const selectedWs = workspaces.find(w => w.id === agent.workspaceId);
  const isReady = Boolean(agent.name && agent.basePrompt && agent.workspaceId);

  return createPortal(
    <div
      className="ms-home-overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ms-home-modal" role="dialog" aria-modal="true">
        {/* Thin brand accent bar */}
        <div className="ms-home-accent" aria-hidden="true" />

        {/* HEADER — ChatInterface grid */}
        <div className="ms-home-header">
          <div className="ms-home-header-left">
            <div className="ms-home-brand">
              <span className="ms-home-brand-dot" />
              <span>MindState AI</span>
            </div>
          </div>
          <div className="ms-home-header-center">
            <h2 className="ms-home-header-title">{t.agentModalTitle}</h2>
          </div>
          <div className="ms-home-header-right">
            <button type="button" className="ms-home-close" onClick={onClose} aria-label={t.cancel}>
              <X size={18} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* SUBHEADER */}
        <div className="ms-home-subheader">
          <p className="ms-home-subtitle">{t.createSubtitle}</p>
        </div>

        {/* BODY */}
        <div className="ms-home-body">
          {/* FORM */}
          <form onSubmit={handleSubmit} className="ms-home-form">
            {/* Templates */}
            <div>
              <div className="ms-home-templates-head">
                <span className="ms-home-section-chip"><Sparkles size={13} strokeWidth={2.2} /></span>
                <span className="ms-home-section-label">{t.templatesLabel}</span>
              </div>
              <div className="ms-home-templates">
                {templates.map(tpl => {
                  const Icon = TPL_ICONS[tpl.id];
                  return (
                    <button key={tpl.id} type="button" onClick={() => applyTemplate(tpl)} className="ms-home-template">
                      <span className="ms-home-template-icon"><Icon size={18} strokeWidth={1.8} /></span>
                      <span className="ms-home-template-label">{tpl.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 1 — Identity */}
            <div className="ms-home-section">
              <div className="ms-home-section-head">
                <span className="ms-home-step">1</span>
                <span className="ms-home-section-title">{t.sectionIdentity}</span>
              </div>
              <div className="ms-home-field">
                <div className="ms-home-field-head">
                  <label className="ms-home-label">{t.agentNameLabel}</label>
                  <span className="ms-home-counter">{agent.name.length}/60</span>
                </div>
                <input required type="text" name="name" maxLength={60} value={agent.name} onChange={handleChange} placeholder={t.agentNamePlaceholder} className="ms-home-input" />
              </div>
              <div className="ms-home-field">
                <div className="ms-home-field-head">
                  <label className="ms-home-label">{t.agentDescriptionLabel}</label>
                  <span className="ms-home-counter">{(agent.description || '').length}/140</span>
                </div>
                <textarea name="description" maxLength={140} value={agent.description} onChange={handleChange} placeholder={t.agentDescriptionPlaceholder} rows={2} className="ms-home-input ms-home-textarea" />
              </div>
            </div>

            {/* Section 2 — Behavior */}
            <div className="ms-home-section">
              <div className="ms-home-section-head">
                <span className="ms-home-step">2</span>
                <span className="ms-home-section-title">{t.sectionBehavior}</span>
              </div>
              <textarea required name="basePrompt" value={agent.basePrompt} onChange={handleChange} placeholder={t.agentBasePromptPlaceholder} rows={5} className="ms-home-input ms-home-textarea-lg" />
            </div>

            {/* Section 3 — Tuning */}
            <div className="ms-home-section">
              <div className="ms-home-section-head">
                <span className="ms-home-step">3</span>
                <span className="ms-home-section-title">{t.sectionTuning}</span>
              </div>
              <div className="ms-home-field">
                <label className="ms-home-label">{t.agentWorkspaceLabel}</label>
                <select required name="workspaceId" value={agent.workspaceId} onChange={handleChange} disabled={isLoadingWorkspaces || workspaces.length === 0} className="ms-home-input ms-home-select">
                  {isLoadingWorkspaces && <option value="">Chargement...</option>}
                  {!isLoadingWorkspaces && workspaces.length === 0 && <option value="">Aucun espace disponible</option>}
                  {!isLoadingWorkspaces && workspaces.length > 0 && workspaces.map(ws => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
                </select>
              </div>
              <div className="ms-home-field">
                <div className="ms-home-field-head">
                  <label className="ms-home-label">{t.creativityLabel}</label>
                  <span className="ms-home-temp-pill">
                    <span className="ms-home-temp-tier">{creativityTier}</span>
                    <span className="ms-home-temp-value">{temp.toFixed(2)}</span>
                  </span>
                </div>
                <input type="range" min="0" max="1" step="0.01" name="temperature" value={agent.temperature} onChange={handleChange} className="ms-home-slider"
                  style={{ background: `linear-gradient(90deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%) 0/${temp * 100}% 100% no-repeat, #F0F0F0` }} />
                <div className="ms-home-slider-marks">
                  <span>{t.creativityPrecise}</span><span>{t.creativityBalanced}</span><span>{t.creativityCreative}</span>
                </div>
                <p className="ms-home-help">{t.creativityHelp}</p>
              </div>
            </div>

            {/* Actions */}
            <div className="ms-home-actions">
              <button type="button" onClick={onClose} className="ms-home-btn-cancel">{t.cancel}</button>
              <button type="submit" disabled={isSubmitting} className="ms-home-btn-submit">
                {isSubmitting ? (
                  <><Loader2 size={15} className="ms-home-spin" />{t.creating}</>
                ) : (
                  <><Check size={15} strokeWidth={2.4} />{t.create}</>
                )}
              </button>
            </div>
          </form>

          {/* ASIDE */}
          <aside className="ms-home-aside">
            <div className="ms-home-preview-head">
              <Eye size={13} strokeWidth={2} />
              <span>{t.previewTitle}</span>
            </div>
            <div className="ms-home-preview-card">
              <div className="ms-home-preview-avatar">{initials}</div>
              <div className="ms-home-preview-name">{agent.name.trim() || <span className="ms-home-muted">{t.previewEmptyName}</span>}</div>
              <div className="ms-home-preview-desc">{agent.description?.trim() || <span className="ms-home-muted">{t.previewEmptyDesc}</span>}</div>
              <div className="ms-home-preview-meta">
                <div className="ms-home-meta-row">
                  <span className="ms-home-meta-label">{t.creativityLabel}</span>
                  <span className="ms-home-meta-value">{creativityTier} · {temp.toFixed(2)}</span>
                </div>
                <div className="ms-home-meta-row">
                  <span className="ms-home-meta-label">{t.agentWorkspaceLabel}</span>
                  <span className="ms-home-meta-value">{selectedWs?.name || '—'}</span>
                </div>
              </div>
            </div>
            <div className="ms-home-tips">
              <div className="ms-home-tips-title">
                <Lightbulb size={13} strokeWidth={2} />
                <span>{t.tipsTitle}</span>
              </div>
              <ul className="ms-home-tips-list">
                <li>{t.tip1}</li>
                <li>{t.tip2}</li>
                <li>{t.tip3}</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <style>{`
        .ms-home-overlay {
          position: fixed; inset: 0; z-index: 9999;
          display: flex; align-items: flex-start; justify-content: center;
          padding: 3.5rem 1rem 2.5rem;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
          overflow-y: auto;
          animation: ms-home-fade 180ms ease-out;
          font-family: 'Inter', sans-serif;
        }
        @keyframes ms-home-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes ms-home-pop {
          from { transform: translateY(8px) scale(.99); opacity: 0; }
          to { transform: translateY(0) scale(1); opacity: 1; }
        }
        .ms-home-modal {
          width: 100%; max-width: 980px;
          background: #ffffff; border-radius: 16px; overflow: hidden;
          box-shadow: 0 20px 45px rgba(15, 23, 42, 0.12), 0 8px 24px rgba(15, 23, 42, 0.06);
          border: 1px solid rgba(229, 229, 229, 0.85);
          animation: ms-home-pop 220ms cubic-bezier(.2,.8,.2,1);
        }
        .ms-home-accent {
          height: 3px;
          background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        }
        /* HEADER */
        .ms-home-header {
          display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
          padding: 14px 24px; border-bottom: 0.5px solid #D9D9D9; background: #fff;
        }
        .ms-home-header-left { justify-self: start; }
        .ms-home-header-center { justify-self: center; }
        .ms-home-header-right { justify-self: end; }
        .ms-home-brand {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 5px 12px 5px 10px; border-radius: 999px;
          background: #FAFAFA; border: 1px solid rgba(229, 229, 229, 0.85);
          font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: #595959;
        }
        .ms-home-brand-dot {
          width: 7px; height: 7px; border-radius: 999px;
          background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E), var(--brand-primary, #C43A92));
          box-shadow: 0 0 0 3px rgba(196, 58, 146, 0.08);
          animation: ms-home-pulse 2s ease-in-out infinite;
        }
        @keyframes ms-home-pulse {
          0%, 100% { box-shadow: 0 0 0 3px rgba(196, 58, 146, 0.08); }
          50%      { box-shadow: 0 0 0 6px rgba(196, 58, 146, 0.02); }
        }
        .ms-home-header-title {
          margin: 0; color: #262626; font-size: 16px; font-weight: 600; line-height: 1.3;
          font-family: 'Inter', sans-serif;
        }
        .ms-home-close {
          width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;
          border-radius: 8px; background: transparent; border: 1px solid transparent;
          color: #595959; cursor: pointer;
          transition: background .15s ease, color .15s ease, border-color .15s ease;
        }
        .ms-home-close:hover { background: #F5F5F5; color: #262626; border-color: rgba(229, 229, 229, 0.85); }

        /* SUBHEADER */
        .ms-home-subheader {
          padding: 14px 24px 18px; background: #FAFAFA; border-bottom: 0.5px solid #D9D9D9;
        }
        .ms-home-subtitle {
          margin: 0; font-size: 13.5px; line-height: 1.5; color: #595959; max-width: 640px;
        }

        /* BODY */
        .ms-home-body {
          display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.85fr);
          background: #FAFAFA;
        }
        .ms-home-form {
          padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 20px;
          background: #FAFAFA;
        }
        .ms-home-aside {
          padding: 22px 22px 24px; background: #fff; border-left: 0.5px solid #D9D9D9;
          display: flex; flex-direction: column; gap: 16px;
        }

        /* Templates */
        .ms-home-templates-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
        .ms-home-section-chip {
          width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center;
          border-radius: 7px; background: #fff; border: 1px solid rgba(229, 229, 229, 0.85); color: var(--brand-primary, #C43A92);
        }
        .ms-home-section-label {
          font-size: 11px; font-weight: 600; color: #8C8C8C;
          text-transform: uppercase; letter-spacing: 0.08em;
        }
        .ms-home-templates {
          display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
        }
        .ms-home-template {
          display: flex; flex-direction: column; align-items: center; gap: 8px;
          padding: 12px 8px; border-radius: 10px; border: 1px solid #E5E5E5;
          background: #fff; cursor: pointer; font-family: 'Inter', sans-serif; color: #595959;
          transition: border-color .15s ease, box-shadow .15s ease;
        }
        .ms-home-template:hover {
          border-color: var(--brand-primary, #C43A92);
          box-shadow: 0 0 0 3px rgba(196, 58, 146, 0.1);
          color: #262626;
        }
        .ms-home-template-icon {
          width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;
          border-radius: 8px; background: #FFF0F5; color: var(--brand-primary, #C43A92);
        }
        .ms-home-template:hover .ms-home-template-icon {
          background: #FFE8F0; color: var(--brand-primary, #C43A92);
        }
        .ms-home-template-label {
          font-size: 12.5px; font-weight: 600; color: #262626;
        }

        /* Sections */
        .ms-home-section {
          display: flex; flex-direction: column; gap: 12px;
          padding: 16px; background: #fff;
          border: 1px solid rgba(229, 229, 229, 0.85); border-radius: 12px;
        }
        .ms-home-section-head { display: flex; align-items: center; gap: 10px; }
        .ms-home-step {
          width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center;
          border-radius: 999px; background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E), var(--brand-primary, #C43A92));
          color: #fff; font-size: 11px; font-weight: 700;
        }
        .ms-home-section-title { font-size: 14px; font-weight: 600; color: #262626; }

        /* Fields */
        .ms-home-field { display: flex; flex-direction: column; gap: 6px; }
        .ms-home-field-head { display: flex; align-items: center; justify-content: space-between; }
        .ms-home-label { font-size: 12.5px; font-weight: 500; color: #595959; }
        .ms-home-counter { font-size: 11px; font-weight: 500; color: #8C8C8C; font-variant-numeric: tabular-nums; }
        .ms-home-input {
          width: 100%; padding: 10px 12px; border: 1px solid #E5E5E5; border-radius: 10px;
          font-family: 'Inter', sans-serif; font-size: 14px; color: #262626; background: #fff;
          transition: border-color .15s ease, box-shadow .15s ease;
          box-sizing: border-box; line-height: 1.45; outline: none;
        }
        .ms-home-input::placeholder { color: #8C8C8C; }
        .ms-home-input:focus {
          border-color: var(--brand-primary, #C43A92); box-shadow: 0 0 0 4px rgba(196, 58, 146, 0.12);
        }
        .ms-home-textarea { resize: vertical; min-height: 64px; max-height: 160px; }
        .ms-home-textarea-lg { resize: vertical; min-height: 110px; max-height: 220px; }
        .ms-home-select {
          cursor: pointer; appearance: none; -webkit-appearance: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
          background-repeat: no-repeat; background-position: right 12px center; background-size: 16px;
          padding-right: 38px;
        }

        /* Temp pill */
        .ms-home-temp-pill {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 3px 4px 3px 10px; background: #FAFAFA;
          border: 1px solid #E5E5E5; border-radius: 999px;
          font-size: 11.5px; font-weight: 600;
        }
        .ms-home-temp-tier { color: var(--brand-primary, #C43A92); }
        .ms-home-temp-value {
          padding: 2px 8px; background: #fff; border: 1px solid #E5E5E5;
          border-radius: 999px; color: #262626; font-variant-numeric: tabular-nums;
        }

        /* Slider */
        .ms-home-slider {
          -webkit-appearance: none; appearance: none;
          width: 100%; height: 6px; border-radius: 999px;
          outline: none; cursor: pointer; margin-top: 4px;
        }
        .ms-home-slider::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 20px; height: 20px; border-radius: 50%;
          background: #fff; border: 2px solid var(--brand-primary, #C43A92); cursor: pointer;
          box-shadow: 0 3px 8px rgba(196, 58, 146, 0.35);
        }
        .ms-home-slider::-moz-range-thumb {
          width: 20px; height: 20px; border-radius: 50%;
          background: #fff; border: 2px solid var(--brand-primary, #C43A92); cursor: pointer;
          box-shadow: 0 3px 8px rgba(196, 58, 146, 0.35);
        }
        .ms-home-slider-marks {
          display: flex; justify-content: space-between; margin-top: 6px;
          font-size: 10.5px; font-weight: 500; color: #8C8C8C;
          text-transform: uppercase; letter-spacing: 0.5px;
        }
        .ms-home-help { margin: 4px 0 0; font-size: 12px; color: #8C8C8C; line-height: 1.45; }

        /* Actions */
        .ms-home-actions { display: flex; gap: 10px; margin-top: 4px; }
        .ms-home-btn-cancel, .ms-home-btn-submit {
          flex: 1; padding: 11px 18px; border-radius: 10px;
          font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 600;
          cursor: pointer; border: none;
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          transition: all .18s ease;
        }
        .ms-home-btn-cancel { background: #fff; color: #595959; border: 1px solid #E5E5E5; }
        .ms-home-btn-cancel:hover { background: #FAFAFA; color: #262626; border-color: #D9D9D9; }
        .ms-home-btn-submit {
          background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
          color: #fff; box-shadow: 0 6px 16px -6px rgba(196, 58, 146, 0.4);
        }
        .ms-home-btn-submit:hover:not(:disabled) {
          transform: translateY(-1px); box-shadow: 0 10px 22px -8px rgba(196, 58, 146, 0.55);
        }
        .ms-home-btn-submit:disabled { opacity: 0.7; cursor: not-allowed; transform: none; }
        .ms-home-spin { animation: ms-home-spin .7s linear infinite; }
        @keyframes ms-home-spin { to { transform: rotate(360deg); } }

        /* Preview */
        .ms-home-preview-head {
          display: flex; align-items: center; gap: 8px;
          font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em;
          color: #8C8C8C;
        }
        .ms-home-preview-card {
          padding: 18px 16px; background: #FAFAFA; border-radius: 12px;
          border: 1px solid #E5E5E5;
          display: flex; flex-direction: column; gap: 10px;
        }
        .ms-home-preview-avatar {
          width: 44px; height: 44px; border-radius: 12px;
          background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
          color: #fff; display: inline-flex; align-items: center; justify-content: center;
          font-size: 15px; font-weight: 700; letter-spacing: 0.3px;
        }
        .ms-home-preview-name {
          font-size: 15px; font-weight: 600; color: #262626;
          line-height: 1.3; word-break: break-word;
        }
        .ms-home-preview-desc {
          font-size: 13px; color: #595959; line-height: 1.5; min-height: 38px; word-break: break-word;
        }
        .ms-home-muted { color: #8C8C8C; font-weight: 400; font-style: italic; }
        .ms-home-preview-meta {
          margin-top: 4px; padding-top: 12px; border-top: 1px solid #E5E5E5;
          display: flex; flex-direction: column; gap: 6px;
        }
        .ms-home-meta-row {
          display: flex; align-items: center; justify-content: space-between; font-size: 12px;
        }
        .ms-home-meta-label { color: #8C8C8C; text-transform: capitalize; }
        .ms-home-meta-value { color: #262626; font-weight: 600; }

        /* Tips */
        .ms-home-tips {
          padding: 14px 16px; background: #FAFAFA; border-radius: 12px; border: 1px solid #E5E5E5;
        }
        .ms-home-tips-title {
          display: flex; align-items: center; gap: 8px;
          font-size: 11px; font-weight: 700; color: var(--brand-primary, #C43A92);
          text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px;
        }
        .ms-home-tips-list {
          margin: 0; padding-left: 18px; font-size: 12.5px; color: #595959; line-height: 1.6;
        }
        .ms-home-tips-list li + li { margin-top: 3px; }
        .ms-home-tips-list li::marker { color: var(--brand-primary, #C43A92); }

        /* Responsive */
        @media (max-width: 860px) {
          .ms-home-body { grid-template-columns: 1fr; }
          .ms-home-aside { border-left: none; border-top: 0.5px solid #D9D9D9; }
          .ms-home-templates { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 560px) {
          .ms-home-overlay { padding: 1rem 0.6rem 1.5rem; }
          .ms-home-header { padding: 12px 16px; grid-template-columns: auto 1fr auto; }
          .ms-home-header-left .ms-home-brand { display: none; }
          .ms-home-header-title { font-size: 15px; }
          .ms-home-subheader { padding: 12px 16px 14px; }
          .ms-home-form { padding: 18px 16px 20px; }
          .ms-home-aside { padding: 18px 16px; }
          .ms-home-actions { flex-direction: column-reverse; }
        }
      `}</style>
    </div>,
    document.body
  );

};

// ─── Relative time helper ────────────────────────────────────────────────────

function relativeTime(dateStr: string, lang: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMs / 3600000);
  const diffD = Math.floor(diffMs / 86400000);

  if (lang === "English") {
    if (diffMin < 1) return "just now";
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffH < 24) return `${diffH}h ago`;
    if (diffD === 1) return "yesterday";
    return `${diffD} days ago`;
  } else if (lang === "Espagnol") {
    if (diffMin < 1) return "ahora mismo";
    if (diffMin < 60) return `hace ${diffMin} min`;
    if (diffH < 24) return `hace ${diffH}h`;
    if (diffD === 1) return "ayer";
    return `hace ${diffD} días`;
  } else if (lang === "Deutsch") {
    if (diffMin < 1) return "gerade eben";
    if (diffMin < 60) return `vor ${diffMin} min`;
    if (diffH < 24) return `vor ${diffH}h`;
    if (diffD === 1) return "gestern";
    return `vor ${diffD} Tagen`;
  } else {
    if (diffMin < 1) return "à l'instant";
    if (diffMin < 60) return `il y a ${diffMin} min`;
    if (diffH < 24) return `il y a ${diffH}h`;
    if (diffD === 1) return "hier";
    return `il y a ${diffD} jours`;
  }
}

// ─── New Icon Components ─────────────────────────────────────────────────────

const CreateAgentIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <path d="M10 4V16M4 10H16" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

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

const IntegrationsGridIcon: React.FC = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
    <rect x="3" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <rect x="13" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <rect x="3" y="13" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M16 13V19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M13 16H19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// ─── Integration Config ──────────────────────────────────────────────────────

type Integration = 'teams' | 'github' | 'slack' | 'outlook' | 'sharepoint';

const INTEGRATION_CONFIG: Record<Integration, { label: string; url: string; content: React.ReactNode }> = {
  github: {
    label: "GitHub",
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
    label: "Outlook",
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
    label: "Slack",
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
    label: "SharePoint",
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
    label: "Teams",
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

// ─── Integrations Modal ──────────────────────────────────────────────────────

interface IntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectIntegration: (integration: Integration) => void;
  language: string;
}

const IntegrationsModal: React.FC<IntegrationsModalProps> = ({ isOpen, onClose, onSelectIntegration, language }) => {
  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;
  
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
        className="home-modal-content"
        style={{
          width: 500,
          maxHeight: "80vh",
          overflowY: "auto",
          padding: "24px",
          background: "var(--app-surface, #fff)",
          boxShadow: "0px 0px 20px rgba(0,0,0,0.1)",
          borderRadius: 16,
          border: "1px solid var(--app-border, #D9D9D9)",
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <span style={{ color: "var(--app-text, #262626)", fontSize: 20, fontWeight: 600 }}>Select Integration</span>
          <button style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }} onClick={onClose}>
            <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16 }}>
          {(Object.keys(INTEGRATION_CONFIG) as Integration[]).map(key => {
            const integration = INTEGRATION_CONFIG[key];
            return (
              <div
                key={key}
                onClick={() => {
                  onSelectIntegration(key);
                  onClose();
                }}
                style={{
                  padding: "20px",
                  border: "1px solid var(--app-border, #E8E8E8)",
                  borderRadius: 12,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 12,
                  transition: "all 0.2s",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = "var(--brand-primary, #C43A92)";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(122,30,203,0.15)";
                  e.currentTarget.style.transform = "translateY(-2px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = "var(--app-border, #E8E8E8)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.transform = "none";
                }}
              >
                {integration.content}
                <span style={{ fontSize: 14, fontWeight: 600, color: "var(--app-text, #262626)" }}>{integration.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};

// ─── GitHub Modal ────────────────────────────────────────────────────────────

// ─── GitHub Modal ─────────────────────────────────────────────────────────────

interface GitHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableMcp: boolean;
  setEnableMcp: (enable: boolean) => void;
  repoUrl: string;
  setRepoUrl: (url: string) => void;
  language: string;
  onStartConversation: (prompt: string, options?: { enableGithubMcp?: boolean }) => void;
}

const GitHubModal: React.FC<GitHubModalProps> = ({ 
  isOpen, 
  onClose, 
  enableMcp, 
  setEnableMcp, 
  repoUrl, 
  setRepoUrl, 
  language,
  onStartConversation
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'analyze' | 'pr' | 'mcp'>('analyze');
  const [prTitle, setPrTitle] = useState("");
  const [prHead, setPrHead] = useState("");
  const [prBase, setPrBase] = useState("main");
  const [prBody, setPrBody] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;

  const handleAnalyze = () => {
    if (!repoUrl.trim()) return;
    setIsLoading(true);
    const prompt = `Please analyze the code from this GitHub repository: ${repoUrl}`;
    onStartConversation(prompt, { enableGithubMcp: true });
    setEnableMcp(true);
    setIsLoading(false);
    onClose();
  };

  const handleCreatePR = () => {
    if (!repoUrl.trim() || !prTitle.trim() || !prHead.trim()) return;
    setIsLoading(true);
    const prompt = `Please create a Pull Request for the following repository:\n\n` +
      `Repository: ${repoUrl.trim()}\n` +
      `Title: ${prTitle.trim()}\n` +
      `Base Branch: ${prBase.trim()}\n` +
      `Head Branch: ${prHead.trim()}\n\n` +
      `Body:\n${prBody.trim() || "No description provided."}\n\n` +
      `Please use the available GitHub tools to create this PR.`;

    onStartConversation(prompt, { enableGithubMcp: true });
    setEnableMcp(true);
    setIsLoading(false);
    onClose();
  };

  return createPortal(
    <div
      style={{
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
      }}
      onClick={onClose}
    >
      <div
        className="home-modal-content"
        style={{
          backgroundColor: 'var(--app-surface, white)',
          borderRadius: '16px',
          padding: '0',
          maxWidth: '560px',
          width: '90%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden'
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
              color: 'var(--app-text, #111827)',
            }}>
              GitHub Actions
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: 'var(--app-text-muted, #9CA3AF)',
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
            onClick={() => setActiveTab('analyze')}
            style={{
              padding: '12px 16px',
              fontSize: '14px',
              fontWeight: '500',
              color: activeTab === 'analyze' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              borderBottom: activeTab === 'analyze' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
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
            onClick={() => setActiveTab('pr')}
            style={{
              padding: '12px 16px',
              fontSize: '14px',
              fontWeight: '500',
              color: activeTab === 'pr' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              borderBottom: activeTab === 'pr' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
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
            onClick={() => setActiveTab('mcp')}
            style={{
              padding: '12px 16px',
              fontSize: '14px',
              fontWeight: '500',
              color: activeTab === 'mcp' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              borderBottom: activeTab === 'mcp' ? '2px solid var(--brand-primary, #C43A92)' : '2px solid transparent',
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
              color: 'var(--app-text, #374151)',
            }}>
              Repository URL <span style={{ color: '#EF4444' }}>*</span>
            </label>
            <input
              type="text"
              placeholder="https://github.com/username/repository"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 16px',
                border: '1px solid var(--app-border, #D1D5DB)',
                borderRadius: '8px',
                fontSize: '14px',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {activeTab === 'analyze' ? (
            <div>
              <div style={{
                padding: '16px',
                backgroundColor: 'var(--app-hover, #F9FAFB)',
                borderRadius: '12px',
                marginBottom: '24px',
                border: '1px solid #E5E7EB',
              }}>
                <p style={{
                  margin: 0,
                  fontSize: '13px',
                  color: 'var(--app-text-secondary, #6B7280)',
                  lineHeight: '1.6',
                }}>
                  The agent will explore the repository structure, read key files, and provide a comprehensive analysis of the codebase.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  onClick={onClose}
                  disabled={isLoading}
                  style={{
                    padding: '10px 20px',
                    border: '1px solid var(--app-border, #D1D5DB)',
                    borderRadius: '8px',
                    backgroundColor: 'var(--app-surface, white)',
                    color: 'var(--app-text, #374151)',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleAnalyze}
                  disabled={isLoading || !repoUrl.trim()}
                  style={{
                    padding: '10px 20px',
                    border: 'none',
                    borderRadius: '8px',
                    backgroundColor: !repoUrl.trim() ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                    color: 'white',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: !repoUrl.trim() || isLoading ? 'not-allowed' : 'pointer',
                    transition: 'background-color 0.2s',
                  }}
                >
                  {isLoading ? 'Processing...' : 'Analyze Code'}
                </button>
              </div>
            </div>
          ) : activeTab === 'mcp' ? (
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
                  {enableMcp
                    ? "Advanced GitHub tools are currently ENABLED for this conversation."
                    : "Enable advanced tools to let the agent directly interact with your GitHub repositories using the Model Context Protocol (MCP)."}
                </p>
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '16px',
                backgroundColor: 'var(--app-hover, #F9FAFB)',
                borderRadius: '12px',
                border: '1px solid #E5E7EB',
                marginBottom: '24px',
                cursor: 'pointer'
              }}
                onClick={() => setEnableMcp(!enableMcp)}
              >
                <div style={{
                  width: '40px',
                  height: '20px',
                  backgroundColor: enableMcp ? 'var(--brand-primary, #C43A92)' : '#D1D5DB',
                  borderRadius: '20px',
                  position: 'relative',
                  transition: 'background-color 0.2s',
                }}>
                  <div style={{
                    width: '16px',
                    height: '16px',
                    backgroundColor: 'var(--app-surface, white)',
                    borderRadius: '50%',
                    position: 'absolute',
                    top: '2px',
                    left: enableMcp ? '22px' : '2px',
                    transition: 'left 0.2s',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                  }} />
                </div>
                <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                  Enable GitHub MCP Server
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  onClick={onClose}
                  style={{
                    padding: '10px 20px',
                    border: '1px solid var(--app-border, #D1D5DB)',
                    borderRadius: '8px',
                    backgroundColor: 'var(--app-surface, white)',
                    color: 'var(--app-text, #374151)',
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
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                  PR Title <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Introduce new feature X"
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  style={{ width: '100%', padding: '12px 16px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '16px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                    Base Branch <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="main"
                    value={prBase}
                    onChange={(e) => setPrBase(e.target.value)}
                    style={{ width: '100%', padding: '12px 16px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                    Head Branch (Source) <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="feature-branch"
                    value={prHead}
                    onChange={(e) => setPrHead(e.target.value)}
                    style={{ width: '100%', padding: '12px 16px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                  Description
                </label>
                <textarea
                  placeholder="What does this PR change?"
                  value={prBody}
                  onChange={(e) => setPrBody(e.target.value)}
                  rows={4}
                  style={{ width: '100%', padding: '12px 16px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', resize: 'vertical' }}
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
                  onClick={onClose}
                  disabled={isLoading}
                  style={{
                    padding: '10px 20px',
                    border: '1px solid var(--app-border, #D1D5DB)',
                    borderRadius: '8px',
                    backgroundColor: 'var(--app-surface, white)',
                    color: 'var(--app-text, #374151)',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreatePR}
                  disabled={isLoading || !repoUrl.trim() || !prTitle.trim() || !prHead.trim()}
                  style={{
                    padding: '10px 20px',
                    border: 'none',
                    borderRadius: '8px',
                    backgroundColor: (!repoUrl.trim() || !prTitle.trim() || !prHead.trim()) ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                    color: 'white',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: (!repoUrl.trim() || !prTitle.trim() || !prHead.trim() || isLoading) ? 'not-allowed' : 'pointer',
                    transition: 'background-color 0.2s',
                  }}
                >
                  {isLoading ? 'Preparing...' : 'Create PR'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};


// ─── Teams Modal ─────────────────────────────────────────────────────────────

interface TeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableMcp: boolean;
  setEnableMcp: (enable: boolean) => void;
  language: string;
  onStartConversation: (prompt: string, options?: { enableTeamsMcp?: boolean }) => void;
}

const TeamsModal: React.FC<TeamsModalProps> = ({ 
  isOpen, 
  onClose, 
  enableMcp, 
  setEnableMcp, 
  language,
  onStartConversation
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'message' | 'mcp'>('message');
  const [teamId, setTeamId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;

  const handleSend = () => {
    if (!teamId.trim() || !channelId.trim() || !message.trim()) return;
    setIsSending(true);

    const prompt = `Please send the following message to Microsoft Teams:\n\n` +
      `Team ID: ${teamId.trim()}\n` +
      `Channel ID: ${channelId.trim()}\n` +
      `Subject: ${subject.trim() || "(No subject)"}\n\n` +
      `Message Body:\n${message.trim()}\n\n` +
      `Please use the available Microsoft Teams tools to send this message.`;

    onStartConversation(prompt, { enableTeamsMcp: true });
    setEnableMcp(true);
    setIsSending(false);
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        className="home-modal-content"
        style={{
          backgroundColor: 'var(--app-surface, white)',
          borderRadius: '12px',
          padding: '28px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
          margin: '0 16px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img src={teamsIcon} alt="Teams" width={28} height={28} />
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--app-text, #111827)' }}>
              Post to Microsoft Teams
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--app-text-secondary, #6B7280)', padding: '0', lineHeight: '1' }}
          >
            <IconX size={24} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #F3F4F6', padding: '0 0 16px 0', marginBottom: '20px', gap: '24px' }}>
          <button
            onClick={() => setActiveTab('message')}
            style={{
              padding: '0',
              fontSize: '14px',
              fontWeight: '500',
              color: activeTab === 'message' ? '#0078D4' : '#6B7280',
              borderBottom: activeTab === 'message' ? '2px solid #0078D4' : '2px solid transparent',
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
            onClick={() => setActiveTab('mcp')}
            style={{
              padding: '0',
              fontSize: '14px',
              fontWeight: '500',
              color: activeTab === 'mcp' ? '#0078D4' : '#6B7280',
              borderBottom: activeTab === 'mcp' ? '2px solid #0078D4' : '2px solid transparent',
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
        {activeTab === 'message' && (
          <div style={{ marginTop: '20px' }}>
            {/* Team ID */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Team ID <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                placeholder="e.g. 19:abc123..."
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Channel ID */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Channel ID <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="e.g. 19:xyz789..."
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Subject (optional) */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Subject <span style={{ color: 'var(--app-text-muted, #9CA3AF)', fontWeight: '400' }}>(optional)</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Message subject..."
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Message */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Message <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message here... Markdown is supported."
                rows={5}
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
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
                onClick={onClose}
                disabled={isSending}
                style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-hover, #F9FAFB)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: isSending ? 'not-allowed' : 'pointer', opacity: isSending ? 0.5 : 1 }}
              >
                Cancel
              </button>
              <button
                onClick={handleSend}
                disabled={isSending || !teamId.trim() || !channelId.trim() || !message.trim()}
                style={{
                  padding: '10px 20px',
                  border: 'none',
                  borderRadius: '8px',
                  backgroundColor: (!teamId.trim() || !channelId.trim() || !message.trim()) ? '#D1D5DB' : '#5558C8',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: (!teamId.trim() || !channelId.trim() || !message.trim() || isSending) ? 'not-allowed' : 'pointer',
                  opacity: isSending ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {isSending ? 'Sending...' : '📨 Post to Teams'}
              </button>
            </div>
          </div>
        )}

        {/* MCP Tab Content */}
        {activeTab === 'mcp' && (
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
                {enableMcp
                  ? "Advanced Teams tools are currently ENABLED for this conversation."
                  : "Enable advanced tools to let the agent directly interact with your Microsoft Teams account using the Model Context Protocol (MCP)."}
              </p>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '16px',
              backgroundColor: 'var(--app-hover, #F9FAFB)',
              borderRadius: '12px',
              border: '1px solid #E5E7EB',
              marginBottom: '24px',
              cursor: 'pointer'
            }}
              onClick={() => setEnableMcp(!enableMcp)}
            >
              <div style={{
                width: '40px',
                height: '20px',
                backgroundColor: enableMcp ? '#0078D4' : '#D1D5DB',
                borderRadius: '20px',
                position: 'relative',
                transition: 'background-color 0.2s',
              }}>
                <div style={{
                  width: '16px',
                  height: '16px',
                  backgroundColor: 'var(--app-surface, white)',
                  borderRadius: '50%',
                  position: 'absolute',
                  top: '2px',
                  left: enableMcp ? '22px' : '2px',
                  transition: 'left 0.2s',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                }} />
              </div>
              <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Enable Teams MCP Server
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                style={{
                  padding: '10px 20px',
                  border: '1px solid var(--app-border, #D1D5DB)',
                  borderRadius: '8px',
                  backgroundColor: 'var(--app-surface, white)',
                  color: 'var(--app-text, #374151)',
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
  );
};


// ─── Outlook Modal ───────────────────────────────────────────────────────────

interface OutlookModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableMcp: boolean;
  setEnableMcp: (enable: boolean) => void;
  language: string;
  onStartConversation: (prompt: string, options?: { enableOutlookMcp?: boolean }) => void;
}

const OutlookModal: React.FC<OutlookModalProps> = ({ isOpen, onClose, enableMcp, setEnableMcp, language, onStartConversation }) => {
  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;
  const [activeTab, setActiveTab] = useState<'email' | 'mcp'>('email');
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isSending, setIsSending] = useState(false);

  if (!isOpen) return null;

  const handleSendEmail = () => {
    setIsSending(true);
    // Construct prompt
    const prompt = `Send an email using Outlook:
- To: ${to}
- CC: ${cc}
- Subject: ${subject}
- Body:
${body}

Please draft this email and ask for my confirmation before sending.`;

    onStartConversation(prompt, { enableOutlookMcp: true });
    setEnableMcp(true);
    setIsSending(false);
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        className="home-modal-content"
        style={{
          backgroundColor: 'var(--app-surface, white)',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '560px',
          width: '90%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src={outlookIcon} alt="Outlook" width={28} height={28} />
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--app-text, #111827)' }}>Outlook Integration</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--app-text-muted, #9CA3AF)', padding: 0 }}>
            <IconX size={24} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #E5E7EB', marginBottom: '20px' }}>
          <button
            onClick={() => setActiveTab('email')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'email' ? '2px solid #0078D4' : 'none',
              color: activeTab === 'email' ? '#0078D4' : '#6B7280',
              fontWeight: activeTab === 'email' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Compose Email
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'mcp' ? '2px solid #0078D4' : 'none',
              color: activeTab === 'mcp' ? '#0078D4' : '#6B7280',
              fontWeight: activeTab === 'mcp' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            {(t as any).outlookMCPMenu || "Advanced Tools (MCP)"}
          </button>
        </div>

        {activeTab === 'email' ? (
          <>
            {/* To */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                To <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="email"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="recipient@example.com"
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* CC */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                CC <span style={{ color: 'var(--app-text-muted, #9CA3AF)', fontWeight: '400' }}>(optional)</span>
              </label>
              <input
                type="text"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="cc@example.com"
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Subject */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Subject <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject..."
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Body */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Body <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your email body here... Markdown is supported."
                rows={6}
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
              />
            </div>

            <div style={{ padding: '10px 14px', backgroundColor: '#FFF7ED', borderRadius: '8px', marginBottom: '20px', border: '1px solid #FED7AA' }}>
              <p style={{ margin: 0, fontSize: '12px', color: '#C2410C', lineHeight: '1.5' }}>
                📧 The AI will draft and confirm the email before sending. You can review it in the chat before it is dispatched.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                disabled={isSending}
                style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-hover, #F9FAFB)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: isSending ? 'not-allowed' : 'pointer', opacity: isSending ? 0.5 : 1 }}
              >
                Cancel
              </button>
              <button
                onClick={handleSendEmail}
                disabled={isSending || !to.trim() || !subject.trim() || !body.trim()}
                style={{
                  padding: '10px 20px',
                  border: 'none',
                  borderRadius: '8px',
                  backgroundColor: (!to.trim() || !subject.trim() || !body.trim()) ? '#D1D5DB' : '#0078D4',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: (!to.trim() || !subject.trim() || !body.trim() || isSending) ? 'not-allowed' : 'pointer',
                  opacity: isSending ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {isSending ? 'Preparing...' : '✉️ Send Email'}
              </button>
            </div>
          </>
        ) : (
          <div>
            <div style={{ padding: '16px', backgroundColor: '#E0F2FE', borderRadius: '12px', marginBottom: '24px', border: '1px solid #BAE6FD' }}>
              <p style={{ margin: 0, fontSize: '13px', color: '#0369A1', lineHeight: '1.6', fontWeight: '500' }}>
                {enableMcp ? "Advanced Outlook tools are currently ENABLED for this conversation." : "Enable advanced tools to let the agent directly interact with your Outlook account (mail, calendar, contacts) using the Model Context Protocol (MCP)."}
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '16px',
                backgroundColor: 'var(--app-hover, #F9FAFB)',
                borderRadius: '12px',
                border: '1px solid #E5E7EB',
                marginBottom: '24px',
                cursor: 'pointer',
              }}
              onClick={() => setEnableMcp(!enableMcp)}
            >
              <div style={{ width: '40px', height: '20px', backgroundColor: enableMcp ? '#0078D4' : '#D1D5DB', borderRadius: '20px', position: 'relative', transition: 'background-color 0.2s' }}>
                <div style={{ width: '16px', height: '16px', backgroundColor: 'var(--app-surface, white)', borderRadius: '50%', position: 'absolute', top: '2px', left: enableMcp ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} />
              </div>
              <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>Enable Outlook MCP Server</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-surface, white)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

// ─── SharePoint Modal ────────────────────────────────────────────────────────

interface SharePointModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableMcp: boolean;
  setEnableMcp: (enable: boolean) => void;
  language: string;
  onStartConversation: (prompt: string, options?: { enableSharePointMcp?: boolean }) => void;
}

const SharePointModal: React.FC<SharePointModalProps> = ({ isOpen, onClose, enableMcp, setEnableMcp, language, onStartConversation }) => {
  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;
  const [activeTab, setActiveTab] = useState<'analyze' | 'mcp'>('analyze');
  const [folderUrl, setFolderUrl] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  if (!isOpen) return null;

  const handleAnalyze = () => {
    setIsAnalyzing(true);
    const prompt = `Please analyze the SharePoint folder at this URL: ${folderUrl}
    
List the files and provide a summary of the contents.`;

    onStartConversation(prompt, { enableSharePointMcp: true });
    setEnableMcp(true);
    setIsAnalyzing(false);
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        className="home-modal-content"
        style={{
          backgroundColor: 'var(--app-surface, white)',
          borderRadius: '16px',
          padding: '24px',
          maxWidth: '560px',
          width: '90%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src={sharepointIcon} alt="SharePoint" width={28} height={28} />
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--app-text, #111827)' }}>SharePoint Integration</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--app-text-muted, #9CA3AF)', padding: 0 }}>
            <IconX size={24} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #E5E7EB', marginBottom: '20px' }}>
          <button
            onClick={() => setActiveTab('analyze')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'analyze' ? '2px solid var(--brand-primary, #C43A92)' : 'none',
              color: activeTab === 'analyze' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              fontWeight: activeTab === 'analyze' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Analyze Folder
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'mcp' ? '2px solid var(--brand-primary, #C43A92)' : 'none',
              color: activeTab === 'mcp' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              fontWeight: activeTab === 'mcp' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            {(t as any).sharePointMCPMenu || "Advanced Tools (MCP)"}
          </button>
        </div>

        {activeTab === 'analyze' ? (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                SharePoint Folder URL
              </label>
              <input
                type="text"
                value={folderUrl}
                onChange={(e) => setFolderUrl(e.target.value)}
                placeholder="https://yourcompany.sharepoint.com/sites/yoursite/Shared Documents/folder"
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ padding: '12px', backgroundColor: 'var(--app-hover, #F3F4F6)', borderRadius: '8px', marginBottom: '20px' }}>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--app-text-secondary, #6B7280)', lineHeight: '1.5' }}>
                Enter a SharePoint folder URL to analyze the public documents, structure, and content within the folder.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                disabled={isAnalyzing}
                style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-surface, white)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleAnalyze}
                disabled={isAnalyzing || !folderUrl.trim()}
                style={{
                  padding: '10px 20px',
                  border: 'none',
                  borderRadius: '8px',
                  backgroundColor: !folderUrl.trim() ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: !folderUrl.trim() || isAnalyzing ? 'not-allowed' : 'pointer',
                  opacity: isAnalyzing ? 0.7 : 1,
                }}
              >
                {isAnalyzing ? 'Analyzing...' : 'Analyze Folder'}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ padding: '16px', backgroundColor: '#F3EDFF', borderRadius: '12px', marginBottom: '24px', border: '1px solid #E9D5FF' }}>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--brand-primary, #C43A92)', lineHeight: '1.6', fontWeight: '500' }}>
                {enableMcp ? "SharePoint MCP tools are enabled." : "Enable to access and analyze SharePoint files."}
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '16px',
                backgroundColor: 'var(--app-hover, #F9FAFB)',
                borderRadius: '12px',
                border: '1px solid #E5E7EB',
                marginBottom: '24px',
                cursor: 'pointer',
              }}
              onClick={() => setEnableMcp(!enableMcp)}
            >
              <div style={{ width: '40px', height: '20px', backgroundColor: enableMcp ? 'var(--brand-primary, #C43A92)' : '#D1D5DB', borderRadius: '20px', position: 'relative', transition: 'background-color 0.2s' }}>
                <div style={{ width: '16px', height: '16px', backgroundColor: 'var(--app-surface, white)', borderRadius: '50%', position: 'absolute', top: '2px', left: enableMcp ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} />
              </div>
              <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>Enable SharePoint MCP Server</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-surface, white)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

// ─── Slack Modal ─────────────────────────────────────────────────────────────

// ─── Slack Modal ─────────────────────────────────────────────────────────────

interface SlackModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableMcp: boolean;
  setEnableMcp: (enable: boolean) => void;
  language: string;
  onStartConversation: (prompt: string, options?: { enableSlackMcp?: boolean }) => void;
}

const SlackModal: React.FC<SlackModalProps> = ({ isOpen, onClose, enableMcp, setEnableMcp, language, onStartConversation }) => {
  const t = homeTranslations[language as keyof typeof homeTranslations] || homeTranslations.Français;
  const [activeTab, setActiveTab] = useState<'message' | 'mcp'>('message');
  const [channel, setChannel] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  if (!isOpen) return null;

  const handleSendMessage = () => {
    setIsSending(true);
    const prompt = `Please send the following message to the Slack channel #${channel}:

${message}`;

    onStartConversation(prompt, { enableSlackMcp: true });
    setEnableMcp(true);
    setIsSending(false);
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        className="home-modal-content"
        style={{
          backgroundColor: 'var(--app-surface, white)',
          borderRadius: '16px',
          padding: '24px',
          maxWidth: '560px',
          width: '90%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src={slackIcon} alt="Slack" width={28} height={28} />
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--app-text, #111827)' }}>Slack Integration</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--app-text-muted, #9CA3AF)', padding: 0 }}>
            <IconX size={24} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #E5E7EB', marginBottom: '20px' }}>
          <button
            onClick={() => setActiveTab('message')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'message' ? '2px solid var(--brand-primary, #C43A92)' : 'none',
              color: activeTab === 'message' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              fontWeight: activeTab === 'message' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Send Message
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            style={{
              padding: '10px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'mcp' ? '2px solid var(--brand-primary, #C43A92)' : 'none',
              color: activeTab === 'mcp' ? 'var(--brand-primary, #C43A92)' : '#6B7280',
              fontWeight: activeTab === 'mcp' ? '600' : '500',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            {(t as any).slackMCPMenu || "Advanced Tools (MCP)"}
          </button>
        </div>

        {activeTab === 'message' ? (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Channel Name
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--app-text-muted, #9CA3AF)', fontSize: '14px' }}>#</span>
                <input
                  type="text"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="general"
                  style={{ width: '100%', padding: '10px 12px 10px 28px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>
                Message
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message here..."
                rows={4}
                style={{ width: '100%', padding: '12px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', fontSize: '14px', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                disabled={isSending}
                style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-surface, white)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleSendMessage}
                disabled={isSending || !channel.trim() || !message.trim()}
                style={{
                  padding: '10px 20px',
                  border: 'none',
                  borderRadius: '8px',
                  backgroundColor: (!channel.trim() || !message.trim()) ? '#D1D5DB' : 'var(--brand-primary, #C43A92)',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: (!channel.trim() || !message.trim() || isSending) ? 'not-allowed' : 'pointer',
                  opacity: isSending ? 0.7 : 1,
                }}
              >
                {isSending ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ padding: '16px', backgroundColor: '#F3EDFF', borderRadius: '12px', marginBottom: '24px', border: '1px solid #E9D5FF' }}>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--brand-primary, #C43A92)', lineHeight: '1.6', fontWeight: '500' }}>
                {enableMcp ? "Slack MCP tools are enabled." : "Enable to access message history and channels."}
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '16px',
                backgroundColor: 'var(--app-hover, #F9FAFB)',
                borderRadius: '12px',
                border: '1px solid #E5E7EB',
                marginBottom: '24px',
                cursor: 'pointer',
              }}
              onClick={() => setEnableMcp(!enableMcp)}
            >
              <div style={{ width: '40px', height: '20px', backgroundColor: enableMcp ? 'var(--brand-primary, #C43A92)' : '#D1D5DB', borderRadius: '20px', position: 'relative', transition: 'background-color 0.2s' }}>
                <div style={{ width: '16px', height: '16px', backgroundColor: 'var(--app-surface, white)', borderRadius: '50%', position: 'absolute', top: '2px', left: enableMcp ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} />
              </div>
              <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text, #374151)' }}>Enable Slack MCP Server</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ padding: '10px 20px', border: '1px solid var(--app-border, #D1D5DB)', borderRadius: '8px', backgroundColor: 'var(--app-surface, white)', color: 'var(--app-text, #374151)', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

// ─── Main Dashboard ──────────────────────────────────────────────────────────

interface Workspace { id: string; name: string; }
interface Conversation { id: string; title: string; created_at: string; updated_at?: string; }

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { userId, isAuthenticated } = useKeycloakUser();
  const { branding } = useBranding();
  const { hasFeature } = usePlatformAccess();
  const canCreateAgent = hasFeature("agent_creation");

  // Language
  const [currentLanguage, setCurrentLanguage] = useState(() => localStorage.getItem("selectedLanguage") || "Français");
  useEffect(() => {
    const iv = setInterval(() => {
      const l = localStorage.getItem("selectedLanguage") || "Français";
      setCurrentLanguage(prev => (l !== prev ? l : prev));
    }, 500);
    return () => clearInterval(iv);
  }, []);
  const t = homeTranslations[currentLanguage as keyof typeof homeTranslations] || homeTranslations.Français;
  const promptSuggestions = t.promptSuggestions || [t.subtitle];
  const [promptSuggestionIndex, setPromptSuggestionIndex] = useState(0);
  const [typedPrompt, setTypedPrompt] = useState(promptSuggestions[0] || t.subtitle);
  const [isDeletingPrompt, setIsDeletingPrompt] = useState(false);

  useEffect(() => {
    setPromptSuggestionIndex(0);
    setTypedPrompt(promptSuggestions[0] || t.subtitle);
    setIsDeletingPrompt(false);
  }, [currentLanguage, promptSuggestions, t.subtitle]);

  useEffect(() => {
    if (promptSuggestions.length < 2) return;
    const currentPrompt = promptSuggestions[promptSuggestionIndex] || t.subtitle;
    const nextPrompt = promptSuggestions[(promptSuggestionIndex + 1) % promptSuggestions.length] || t.subtitle;
    const delay = isDeletingPrompt ? 32 : typedPrompt === currentPrompt ? 1700 : 48;

    const timeout = window.setTimeout(() => {
      if (!isDeletingPrompt) {
        if (typedPrompt.length < currentPrompt.length) {
          setTypedPrompt(currentPrompt.slice(0, typedPrompt.length + 1));
          return;
        }
        setIsDeletingPrompt(true);
        return;
      }

      if (typedPrompt.length > 0) {
        setTypedPrompt(typedPrompt.slice(0, -1));
        return;
      }

      setPromptSuggestionIndex(prev => (prev + 1) % promptSuggestions.length);
      setTypedPrompt(nextPrompt.slice(0, 1));
      setIsDeletingPrompt(false);
    }, delay);

    return () => window.clearTimeout(timeout);
  }, [isDeletingPrompt, promptSuggestionIndex, promptSuggestions, t.subtitle, typedPrompt]);

  // User first name
  const [firstName, setFirstName] = useState("");
  useEffect(() => {
    if (keycloak.tokenParsed) setFirstName(keycloak.tokenParsed.given_name || keycloak.tokenParsed.preferred_username || "");
  }, []);

  // Dynamic time-based greeting
  const homeGreeting = useMemo(
    () => getHomeTimeGreeting(currentLanguage, firstName),
    [currentLanguage, firstName]
  );
  const dashboardBrandLogo = branding.icon_url || branding.logo_url;

  // Default workspace
  const [defaultWorkspace, setDefaultWorkspace] = useState<Workspace | null>(null);
  useEffect(() => {
    if (!userId || !isAuthenticated) return;
    getDefaultWorkspace(userId).then(ws => { if (ws) setDefaultWorkspace(ws); }).catch(() => {});
  }, [userId, isAuthenticated]);

  // Conversations
  const [conversations, setConversations] = useState<Conversation[]>([]);
  useEffect(() => {
    if (!userId || !isAuthenticated) return;
    listConversations(userId, 4, defaultWorkspace?.id)
      .then((data: any) => setConversations(Array.isArray(data) ? data : (data?.conversations || [])))
      .catch(() => {});
  }, [userId, isAuthenticated, defaultWorkspace]);

  // LLMs
  const [llms, setLlms] = useState<LLM[]>([]);
  const [selectedLLM, setSelectedLLM] = useState<string | null>(null);
  const [showLLMDropdown, setShowLLMDropdown] = useState(false);
  const llmDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getLLMs().then((data: any) => setLlms(data.llms || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!userId || selectedLLM) return;
    getUserEffectiveDefault(userId).then((res: any) => setSelectedLLM(res.model || "Qwen/Qwen3-30B-A3B-Instruct-2507")).catch(() => setSelectedLLM("Qwen/Qwen3-30B-A3B-Instruct-2507"));
  }, [userId]);

  const getSelectedLLMName = () => {
    if (!selectedLLM) return t.modelButtonLabel;
    const llm = llms.find(l => l.id === selectedLLM);
    return llm ? getModelDisplayName(llm) : getModelDisplayName(selectedLLM);
  };

  // Close LLM dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (llmDropdownRef.current && !llmDropdownRef.current.contains(e.target as Node)) setShowLLMDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Input
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [codeIntegratorEnabled, setCodeIntegratorEnabled] = useState(false);
  const [enableWorkspaceFiles, setEnableWorkspaceFiles] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement>(null);

  // Agents for @mention
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [showAgentDropdown, setShowAgentDropdown] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const agentDropdownRef = useRef<HTMLDivElement>(null);

  // File upload
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Voice recording
  const [isRecording, setIsRecording] = useState(false);
  const [speechText, setSpeechText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Integrations modal states
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState(false);
  const [isTeamsModalOpen, setIsTeamsModalOpen] = useState(false);
  const [isOutlookModalOpen, setIsOutlookModalOpen] = useState(false);
  const [isSharePointModalOpen, setIsSharePointModalOpen] = useState(false);
  const [isSlackModalOpen, setIsSlackModalOpen] = useState(false);
  const [isIntegrationsModalOpen, setIsIntegrationsModalOpen] = useState(false);

  // Integration MCP flags
  const [enableGithubMcp, setEnableGithubMcp] = useState(false);
  const [enableOutlookMcp, setEnableOutlookMcp] = useState(false);
  const [enableTeamsMcp, setEnableTeamsMcp] = useState(false);
  const [enableSharePointMcp, setEnableSharePointMcp] = useState(false);

  // GitHub repo URL
  const [gitHubRepoUrl, setGitHubRepoUrl] = useState("");

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) setShowPlusMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!userId || !isAuthenticated || !defaultWorkspace?.id) return;
    getAgentsByUser(userId, defaultWorkspace.id)
      .then((data: any) => {
        setAgents(Array.isArray(data) ? data : (data?.agents || []));
      })
      .catch(() => {});
  }, [userId, isAuthenticated, defaultWorkspace]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (agentDropdownRef.current && !agentDropdownRef.current.contains(e.target as Node)) {
        setShowAgentDropdown(false);
        setMentionSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setShowPlusMenu(false);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  useEffect(() => {
    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognitionAPI();
      recognitionRef.current!.continuous = true;
      recognitionRef.current!.interimResults = true;
      recognitionRef.current!.lang = currentLanguage === "Français" ? "fr-FR" : currentLanguage === "English" ? "en-US" : currentLanguage === "Espagnol" ? "es-ES" : "de-DE";

      recognitionRef.current!.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";
        let final = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) final += transcript;
          else interim += transcript;
        }
        if (final) setSpeechText(prev => prev + " " + final);
        setInterimText(interim);
      };

      recognitionRef.current!.onerror = () => {
        setIsRecording(false);
        toast.error("Speech recognition error");
      };
    }
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, [currentLanguage]);

  const startRecording = () => {
    if (recognitionRef.current) {
      setSpeechText("");
      setInterimText("");
      setIsRecording(true);
      recognitionRef.current.start();
    } else {
      toast.error("Speech recognition not supported");
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
    setIsRecording(false);
  };

  const confirmSpeechText = () => {
    setInput(prev => prev + " " + speechText.trim());
    setSpeechText("");
    setInterimText("");
    setIsRecording(false);
  };

  const cancelSpeechText = () => {
    setSpeechText("");
    setInterimText("");
    setIsRecording(false);
  };

  const handleTextareaInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.target as HTMLTextAreaElement;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  const handleSend = useCallback(async () => {
    if (!input.trim()) return;
    
    let wsId = defaultWorkspace?.id;
    if (!wsId && userId) {
        try {
            const ws = await getDefaultWorkspace(userId);
            wsId = ws?.id;
        } catch (e) {
            console.error(e);
        }
    }

    navigate("/convers", {
      state: {
        prompt: input.trim(),
        modelId: selectedLLM,
        webSearch: webSearchEnabled,
        codeIntegrator: codeIntegratorEnabled,
        workspaceFiles: enableWorkspaceFiles,
        workspaceId: wsId,
        // Pass agent ID and file directly
        agentId: selectedAgent?.id,
        uploadedFile: selectedFile,
        enableGithubMcp,
        enableOutlookMcp,
        enableTeamsMcp,
        enableSharePointMcp,
        gitHubRepoUrl,
      },
    });

    // Clear state after send
    setInput("");
    setSelectedFile(null);
    setSelectedAgent(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [input, selectedLLM, webSearchEnabled, codeIntegratorEnabled, enableWorkspaceFiles, navigate, defaultWorkspace, userId, selectedAgent, selectedFile, enableGithubMcp, enableOutlookMcp, enableTeamsMcp, enableSharePointMcp, gitHubRepoUrl]);

  const onStartConversation = useCallback(async (prompt: string, options?: { enableGithubMcp?: boolean, enableOutlookMcp?: boolean, enableTeamsMcp?: boolean, enableSharePointMcp?: boolean, enableSlackMcp?: boolean }) => {
    let wsId = defaultWorkspace?.id;
    if (!wsId && userId) {
        try {
            const ws = await getDefaultWorkspace(userId);
            wsId = ws?.id;
        } catch (e) {
            console.error(e);
        }
    }

    navigate("/convers", {
      state: {
        prompt: prompt.trim(),
        modelId: selectedLLM,
        webSearch: webSearchEnabled,
        codeIntegrator: codeIntegratorEnabled,
        workspaceFiles: enableWorkspaceFiles,
        workspaceId: wsId,
        agentId: selectedAgent?.id,
        enableGithubMcp: options?.enableGithubMcp || enableGithubMcp,
        enableOutlookMcp: options?.enableOutlookMcp || enableOutlookMcp,
        enableTeamsMcp: options?.enableTeamsMcp || enableTeamsMcp,
        enableSharePointMcp: options?.enableSharePointMcp || enableSharePointMcp,
        enableSlackMcp: options?.enableSlackMcp || false,
        gitHubRepoUrl,
      },
    });

    // Clear state
    setSelectedFile(null);
    setSelectedAgent(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [selectedLLM, webSearchEnabled, codeIntegratorEnabled, enableWorkspaceFiles, navigate, defaultWorkspace, userId, selectedAgent, enableGithubMcp, enableOutlookMcp, enableTeamsMcp, enableSharePointMcp, gitHubRepoUrl]);


  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // ─── Card hover helpers ───────────────────────────────────────────────────
  const cardHover = {
    onMouseEnter: (e: React.MouseEvent<HTMLDivElement>) => { (e.currentTarget).style.boxShadow = "0 6px 20px rgba(0,0,0,0.10)"; (e.currentTarget).style.transform = "translateY(-2px)"; },
    onMouseLeave: (e: React.MouseEvent<HTMLDivElement>) => { (e.currentTarget).style.boxShadow = "none"; (e.currentTarget).style.transform = "none"; },
  };

  return (
    <div className="home-container home-dashboard" style={{ width: "100%", maxWidth: 1200, margin: "0 auto", fontFamily: "'Inter', sans-serif", boxSizing: "border-box" }}>
      <div className="home-ambient-field" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {/* ── Hero ── */}
      <div className="home-hero" style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 40, textAlign: "center" }}>
        <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
          {/* Gradient blur */}
          <div style={{
            position: "absolute", width: 60, height: 60, left: "50%", top: "50%",
            transform: "translate(-50%, -50%)",
            background: "linear-gradient(179.25deg, var(--brand-gradient-start, #F68B46), var(--brand-primary, #C43A92), var(--brand-accent, #EF4D7A))",
            filter: "blur(20px)", borderRadius: "50%", zIndex: 0, opacity: 0.55, pointerEvents: "none",
          }} />
          {/* Client brand icon */}
          <div style={{ position: "relative", zIndex: 1 }}>
            {dashboardBrandLogo ? (
              <img
                src={dashboardBrandLogo}
                alt="Client"
                style={{
                  maxWidth: 150,
                  maxHeight: 64,
                  width: "auto",
                  height: "auto",
                  objectFit: "contain",
                  filter: "drop-shadow(0 16px 28px color-mix(in srgb, var(--brand-primary, #C43A92) 18%, transparent))",
                }}
              />
            ) : (
            <svg width="40" height="40" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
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
            )}
          </div>
        </div>
        <h1 className="home-hero-title" style={{ fontSize: 28, fontWeight: 700, color: "var(--app-text, #262626)", margin: "0 0 8px" }}>
          {homeGreeting.welcome} ! 👋
        </h1>
        <p className="home-hero-subtitle" style={{ fontSize: 18, color: "var(--app-text-secondary, #595959)", margin: 0 }}>{homeGreeting.subtitle}</p>
        <div className="home-context-pills" aria-label="Contexte de travail">
          <button type="button" onClick={() => navigate(defaultWorkspace?.id ? `/workspaces/${defaultWorkspace.id}` : "/workspaces")} className="home-context-pill">
            <FolderOpen size={16} />
            <span>{defaultWorkspace?.name || "Espace par défaut"}</span>
          </button>
          <button type="button" onClick={() => inputRef.current?.focus()} className="home-context-pill">
            <Sparkles size={16} />
            <span>{getSelectedLLMName()}</span>
          </button>
        </div>
      </div>

      {/* ── Input box ── */}
      <div className="home-input-wrapper home-command-input" style={{ maxWidth: 820, margin: "0 auto 24px" }}>
        <div className="home-input-orbit" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="home-command-eyebrow">
          <span className="home-prompt-orbit" aria-hidden="true" />
          <span className="home-typewriter-text">{typedPrompt}</span>
        </div>
        <div className="input-box-new" style={{ borderRadius: 20 }}>
          {/* Selected agent chip above input */}
          {selectedAgent && (
            <div style={{ padding: "8px 12px", borderBottom: "1px solid #E5E5E5", display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 13, color: "var(--brand-primary, #C43A92)" }}>
                <span>@{selectedAgent.name}</span>
                <button
                  onClick={() => setSelectedAgent(null)}
                  style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", color: "var(--brand-primary, #C43A92)" }}
                  aria-label="Remove agent"
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M10.5 3.5L3.5 10.5M3.5 3.5L10.5 10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Selected file preview above input */}
          {selectedFile && (
            <div style={{ padding: "8px 12px", borderBottom: "1px solid #E5E5E5", display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", background: "var(--app-hover, #F5F5F5)", border: "1px solid var(--app-border, #D9D9D9)", borderRadius: 10, fontSize: 13, color: "var(--app-text, #262626)", flex: 1 }}>
                <FileIcon type={mapToUntitledType(selectedFile)} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedFile.name}</span>
                <span style={{ color: "#8C8C8C", fontSize: 11 }}>({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                <button
                  onClick={removeFile}
                  style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", color: "#8C8C8C" }}
                  aria-label={t.removeFileTitle}
                  title={t.removeFileTitle}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M10.5 3.5L3.5 10.5M3.5 3.5L10.5 10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          <div className="input-textarea-wrapper">
            <textarea
              ref={inputRef}
              placeholder={t.inputPlaceholder}
              value={input}
              onChange={e => {
                const val = e.target.value;
                setInput(val);
                // Check for @ mention
                const atIndex = val.lastIndexOf("@");
                if (atIndex !== -1 && atIndex === val.length - 1) {
                  setShowAgentDropdown(true);
                  setMentionSearch("");
                } else if (atIndex !== -1 && showAgentDropdown) {
                  setMentionSearch(val.slice(atIndex + 1));
                } else if (!val.includes("@")) {
                  setShowAgentDropdown(false);
                  setMentionSearch("");
                }
              }}
              onKeyDown={handleKeyDown}
              onInput={handleTextareaInput}
              className="message-input-new"
              rows={1}
            />
            {/* Agent dropdown for @mentions */}
            {showAgentDropdown && (
              <div
                ref={agentDropdownRef}
                style={{
                  position: "absolute",
                  bottom: "100%",
                  left: 12,
                  right: 12,
                  marginBottom: 4,
                  background: "var(--app-surface, #fff)",
                  border: "1px solid var(--app-border, #D9D9D9)",
                  borderRadius: 12,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  maxHeight: 200,
                  overflowY: "auto",
                  zIndex: 10,
                }}
              >
                {agents
                  .filter(a => mentionSearch ? a.name?.toLowerCase().includes(mentionSearch.toLowerCase()) : true)
                  .map(agent => (
                    <div
                      key={agent.id}
                      onClick={() => {
                        setSelectedAgent(agent);
                        setShowAgentDropdown(false);
                        setMentionSearch("");
                        // Remove the @mention text from input
                        const atIndex = input.lastIndexOf("@");
                        if (atIndex !== -1) {
                          setInput(input.slice(0, atIndex));
                        }
                      }}
                      style={{
                        padding: "10px 12px",
                        cursor: "pointer",
                        borderBottom: "1px solid var(--app-border, #F5F5F5)",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--app-hover, #F5F5F5)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                    >
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--brand-primary, #C43A92)" }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--app-text, #262626)" }}>{agent.name}</div>
                        {agent.description && (
                          <div style={{ fontSize: 11, color: "#8C8C8C", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {agent.description}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                {agents.filter(a => mentionSearch ? a.name?.toLowerCase().includes(mentionSearch.toLowerCase()) : true).length === 0 && (
                  <div style={{ padding: "12px", color: "#8C8C8C", fontSize: 13, textAlign: "center" }}>
                    No agents found
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="input-bottom-controls">
            <div className="input-left-controls">
              {/* Plus button with dropdown */}
              <div className="plus-menu-wrapper" ref={plusMenuRef}>
                <button className={`plus-btn${showPlusMenu ? " active" : ""}`} type="button" onClick={() => setShowPlusMenu(p => !p)}>
                  <PlusIcon />
                </button>
                {showPlusMenu && (
                  <div className="plus-menu-dropdown">
                    {canCreateAgent && (
                      <div className="plus-menu-item" onClick={() => { navigate("/agents?create=1"); setShowPlusMenu(false); }}>
                        <CreateAgentIcon /><span>{t.createAgentMenu}</span>
                      </div>
                    )}
                    <div className="plus-menu-item" onClick={() => { fileInputRef.current?.click(); setShowPlusMenu(false); }}>
                      <AddFilesIcon /><span>{t.addFilesMenu}</span>
                    </div>
                    <div className={`plus-menu-item${webSearchEnabled ? " active" : ""}`} onClick={() => { setWebSearchEnabled(p => !p); setShowPlusMenu(false); }}>
                      <WebSearchIcon active={webSearchEnabled} /><span>{t.webSearchMenu}</span>
                    </div>
                    <div className={`plus-menu-item${codeIntegratorEnabled ? " active" : ""}`} onClick={() => { setCodeIntegratorEnabled(p => !p); setShowPlusMenu(false); }}>
                      <CodeIntegratorIcon active={codeIntegratorEnabled} /><span>{t.codeInterpreterMenu}</span>
                    </div>
                    <div className={`plus-menu-item${enableWorkspaceFiles ? " active" : ""}`} onClick={() => { setEnableWorkspaceFiles(p => !p); setShowPlusMenu(false); }}>
                      <WorkspaceFilesIcon active={enableWorkspaceFiles} /><span>{t.workspaceFilesMenu}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileSelect}
                style={{ display: "none" }}
                accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.xls,.json,.xml"
              />

              {/* LLM selector */}
              <div ref={llmDropdownRef} style={{ position: "relative"}}>
                <button className={`llm-selector-btn${showLLMDropdown ? " active" : ""}`} type="button" onClick={() => setShowLLMDropdown(p => !p)}>
                  {selectedLLM && (() => {
                    const found = llms.find(l => l.id === selectedLLM);
                    if (found) {
                      const ico = getModelIcon(found);
                      return <span className="llm-selector-icon" style={{ color: ico.color }}>{ico.node}</span>;
                    }
                    return null;
                  })()}
                  <span className="llm-selected-name">{getSelectedLLMName()}</span>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M3 4.5L6 7.5L9 4.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {showLLMDropdown && (
                  <div className="llm-dropdown">
                    {llms.length > 0 ? llms.map(llm => {
                      const ico = getModelIcon(llm);
                      return (
                        <div key={llm.id} className={`llm-dropdown-item${llm.id === selectedLLM ? " selected" : ""}`} onClick={() => { setSelectedLLM(llm.id); setShowLLMDropdown(false); }}>
                          <span className="model-provider-icon" style={{ color: ico.color }}>{ico.node}</span>
                          <span style={{ flex: 1 }}>{getModelDisplayName(llm)}</span>
                          {llm.id === selectedLLM && (
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                              <path d="M4 10l4.5 4.5L16 7" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                      );
                    }) : (
                      <div style={{ padding: "8px 12px", color: "#8C8C8C", fontSize: 13 }}>{t.modelButtonLabel}</div>
                    )}
                  </div>
                )}
              </div>

              {/* Integrations button */}
              <button
                className="integrations-btn-new"
                type="button"
                onClick={() => setIsIntegrationsModalOpen(true)}
                aria-label={t.integrationsButtonLabel}
                title={t.integrationsButtonLabel}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 36,
                  height: 36,
                  border: "none",
                  background: "transparent",
                  borderRadius: 10,
                  cursor: "pointer",
                  color: "var(--app-text-secondary, #595959)",
                  transition: "all 0.2s",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = "var(--app-hover, #F5F5F5)";
                  e.currentTarget.style.color = "var(--brand-primary, #C43A92)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = "transparent";
                  e.currentTarget.style.color = "var(--app-text-secondary, #595959)";
                }}
              >
                <IntegrationsGridIcon />
              </button>

              {/* Active tool chips */}
              {webSearchEnabled && (
                <div className="active-tool-chip" onClick={() => setWebSearchEnabled(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "var(--brand-primary, #C43A92)", cursor: "pointer" }}>
                  <WebSearchIcon active /><span>{t.webSearchMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
              {codeIntegratorEnabled && (
                <div className="active-tool-chip" onClick={() => setCodeIntegratorEnabled(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "var(--brand-primary, #C43A92)", cursor: "pointer" }}>
                  <CodeIntegratorIcon active /><span>{t.codeInterpreterMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
              {enableWorkspaceFiles && (
                <div className="active-tool-chip" onClick={() => setEnableWorkspaceFiles(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "var(--brand-primary, #C43A92)", cursor: "pointer" }}>
                  <WorkspaceFilesIcon active /><span>{t.workspaceFilesMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
            </div>
            <div className="input-right-controls">
              {/* Microphone button with recording functionality */}
              <button
                className="microphone-btn-new"
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                aria-label={isRecording ? t.stopRecordingTitle : t.startRecordingTitle}
                title={isRecording ? t.stopRecordingTitle : t.startRecordingTitle}
                style={{
                  position: "relative",
                  background: isRecording ? "#F87171" : "transparent",
                  color: isRecording ? "#fff" : "#595959",
                }}
              >
                {isRecording && (
                  <div
                    style={{
                      position: "absolute",
                      inset: -4,
                      border: "2px solid #F87171",
                      borderRadius: 10,
                      animation: "pulse 1.5s ease-in-out infinite",
                    }}
                  />
                )}
                <MicrophoneIcon />
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={!input.trim() || isUploading}
                className="send-btn-new"
                aria-label="Send"
              >
                {isUploading ? <span style={{ fontSize: 11 }}>{t.uploadingLabel}</span> : <SendIcon />}
              </button>
            </div>
          </div>
        </div>

        {/* Speech recognition modal */}
        {(isRecording || speechText) && (
          <div
            style={{
              marginTop: 12,
              padding: "16px 20px",
              background: "var(--app-surface, #fff)",
              border: "1px solid var(--app-border, #D9D9D9)",
              borderRadius: 16,
              boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: "#F87171",
                  animation: isRecording ? "pulse 1.5s ease-in-out infinite" : "none",
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 500, color: "var(--app-text, #262626)" }}>
                {isRecording ? t.speechPlaceholder : "Speech recorded"}
              </span>
            </div>
            <div
              style={{
                padding: "12px 16px",
                background: "var(--app-hover, #F5F5F5)",
                borderRadius: 10,
                fontSize: 14,
                color: "var(--app-text, #262626)",
                minHeight: 60,
                marginBottom: 12,
              }}
            >
              {speechText || interimText || t.speechPlaceholder}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                onClick={cancelSpeechText}
                style={{
                  padding: "8px 16px",
                  background: "var(--app-surface, #fff)",
                  border: "1px solid var(--app-border, #D9D9D9)",
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: 500,
                  color: "var(--app-text-secondary, #595959)",
                  cursor: "pointer",
                }}
              >
                {t.cancelSpeech}
              </button>
              {speechText && (
                <button
                  onClick={confirmSpeechText}
                  style={{
                    padding: "8px 16px",
                    background: "var(--brand-primary, #C43A92)",
                    border: "none",
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 500,
                    color: "#fff",
                    cursor: "pointer",
                  }}
                >
                  {t.confirmSpeech}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Quick action chips ── */}
      <div className="home-quick-actions" style={{ display: "flex", gap: 10, flexWrap: "nowrap", justifyContent: "center", maxWidth: 760, margin: "0 auto 48px", overflow: "hidden" }}>
        {t.quickActions.map((qa, i) => {
          const iconDef = quickActionIcons[qa.icon] ?? quickActionIcons.email;
          const { Icon, color, bg } = iconDef;
          return (
            <button
              key={i}
              onClick={() => { setInput(qa.label); inputRef.current?.focus(); }}
              className="home-quick-action-btn"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 14px 8px 8px", background: "var(--app-surface, #FFFFFF)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 999, fontSize: 13, color: "var(--app-text, #262626)", cursor: "pointer", fontWeight: 500, transition: "all 0.15s ease", whiteSpace: "nowrap", boxShadow: "0 1px 2px rgba(0,0,0,0.04)" }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--brand-primary, #C43A92)"; e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 4px 10px rgba(196,58,146,0.12)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--app-border, #E8E8E8)"; e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "0 1px 2px rgba(0,0,0,0.04)"; }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, borderRadius: 8, background: bg, color }}>
                <Icon size={14} strokeWidth={2.25} />
              </span>
              <span>{qa.label}</span>
            </button>
          );
        })}
      </div>

      <section className="home-launch-section" aria-label={t.launchTitle}>
        <div className="home-section-header home-launch-header">
          <h2 className="home-section-title">{t.launchTitle}</h2>
        </div>
        <div className="home-launch-grid">
          <button type="button" className="home-launch-card" onClick={() => fileInputRef.current?.click()}>
            <span className="home-launch-icon launch-file"><FileSearch size={19} /></span>
            <strong>{t.launchFile}</strong>
            <small>{t.launchFileDesc}</small>
          </button>
          {canCreateAgent && (
            <button type="button" className="home-launch-card" onClick={() => navigate("/agents?create=1")}>
              <span className="home-launch-icon launch-agent"><Bot size={19} /></span>
              <strong>{t.launchAgent}</strong>
              <small>{t.launchAgentDesc}</small>
            </button>
          )}
          <button type="button" className="home-launch-card" onClick={() => navigate("/agent-teams")}>
            <span className="home-launch-icon launch-team"><Workflow size={19} /></span>
            <strong>{t.launchTeam}</strong>
            <small>{t.launchTeamDesc}</small>
          </button>
          <button type="button" className="home-launch-card" onClick={() => setIsIntegrationsModalOpen(true)}>
            <span className="home-launch-icon launch-app"><Plug size={19} /></span>
            <strong>{t.launchApps}</strong>
            <small>{t.launchAppsDesc}</small>
          </button>
        </div>
      </section>

      {/* ── Today ── */}
      <section className="home-workbench">
        <article className="home-workbench-card home-workbench-primary" onClick={() => navigate(defaultWorkspace?.id ? `/workspaces/${defaultWorkspace.id}` : "/workspaces")}>
          <div className="home-workbench-icon"><FolderOpen size={20} /></div>
          <div>
            <span className="home-workbench-kicker">Workspace actif</span>
            <h3>{defaultWorkspace?.name || "Espace par défaut"}</h3>
            <p>Contexte, fichiers, agents et conversations liés au travail en cours.</p>
          </div>
          <ArrowRight size={18} className="home-workbench-arrow" />
        </article>

        <article className="home-workbench-card">
          <div className="home-workbench-icon"><MessageSquareText size={20} /></div>
          <div>
            <span className="home-workbench-kicker">Reprendre</span>
            <h3>{conversations[0]?.title || t.noConversations}</h3>
            <p>{conversations[0] ? relativeTime(conversations[0].updated_at || conversations[0].created_at, currentLanguage) : "Démarrez une nouvelle discussion depuis l'entrée principale."}</p>
          </div>
          {conversations[0] && (
            <button type="button" onClick={() => navigate("/convers", { state: { conversationId: conversations[0].id } })}>
              Ouvrir
            </button>
          )}
        </article>

        <article className="home-workbench-card">
          <div className="home-workbench-icon"><Bot size={20} /></div>
          <div>
            <span className="home-workbench-kicker">Agents prêts</span>
            <h3>{agents.length > 0 ? `${agents.length} agent${agents.length > 1 ? "s" : ""} disponible${agents.length > 1 ? "s" : ""}` : "Catalogue agent"}</h3>
            <p>{agents.slice(0, 2).map(agent => agent.name).join(", ") || "Créez ou sélectionnez un agent adapté au workspace."}</p>
          </div>
          <button type="button" onClick={() => navigate("/agents")}>
            Voir
          </button>
        </article>
      </section>

      <div className="home-integrations" style={{ marginBottom: 48, textAlign: "center" }}>
        <h2 className="home-integrations-title" style={{ fontSize: 18, fontWeight: 600, color: "var(--app-text, #262626)", margin: "0 0 8px" }}>Outils connectés</h2>
        <p className="home-integrations-subtitle" style={{ fontSize: 14, color: "#8C8C8C", margin: "0 0 20px" }}>Accédez rapidement aux connecteurs utiles à vos workflows.</p>
        <div className="home-integrations-grid" style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
          {[
            { src: outlookIcon, alt: "Outlook" },
            { src: slackIcon, alt: "Slack" },
            { src: teamsIcon, alt: "Teams" },
            { src: sharepointIcon, alt: "SharePoint" },
            { src: githubIcon, alt: "GitHub" },
          ].map(({ src, alt }) => (
            <div
              key={alt}
              title={alt}
              className="home-integration-icon"
              style={{ width: 56, height: 56, borderRadius: 14, border: "1px solid var(--app-border, #F0F0F0)", background: "var(--app-surface, #fff)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", transition: "box-shadow 0.2s ease, transform 0.2s ease", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 4px 12px rgba(122,30,203,0.15)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.06)"; e.currentTarget.style.transform = "none"; }}
            >
              <img src={src} alt={alt} style={{ objectFit: "contain" }} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Agents ── */}
      <div className="home-agents" style={{ marginBottom: 48 }}>
        <div className="home-section-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 className="home-section-title" style={{ fontSize: 18, fontWeight: 600, color: "var(--app-text, #262626)", margin: 0 }}>{t.agentsTitle}</h2>
          <button onClick={() => navigate("/agents")} style={{ background: "none", border: "none", color: "var(--brand-primary, #C43A92)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{t.seeAll}</button>
        </div>
        <div className="home-agents-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          {/* Create Agent */}

          {canCreateAgent && (
            <div
              onClick={() => navigate("/agents?create=1")}
              className="home-agent-card"
              style={{
                height: 220,
                background: "var(--create-agent-bg, #F8F0FF)",
                border: "2px solid var(--create-agent-border, #E0C0FF)",
                borderRadius: 16,
                padding: 16,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                cursor: "pointer",
                transition: "all 0.2s ease",
                boxSizing: "border-box",
                position: "relative",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.boxShadow = "0 6px 20px rgba(122,30,203,0.18)";
                e.currentTarget.style.transform = "translateY(-2px)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.boxShadow = "none";
                e.currentTarget.style.transform = "none";
              }}
          >
            {/* Flèche en haut à droite qui apparaît au survol */}
            <div style={{
              position: "absolute",
              top: 12,
              right: 12,
              width: 32,
              height: 32,
              background: "rgba(255,255,255,0.2)",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: 0,
              transition: "opacity 0.3s ease",
            }} className="create-card-arrow">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary, #C43A92)" strokeWidth="2">
                <path d="M7 17L17 7M17 7H7M17 7V17" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>

            <div>
              {/* Icon Rocket de lucide-react avec fond violet comme dans AgentsList */}
              <div style={{
                width: 40,
                height: 40,
                background: "#822FD2",  // Même couleur violet que dans AgentsList
                borderRadius: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 10
              }}>
                <Rocket size={24} color="white" />
              </div>

              {/* Titre */}
              <div style={{
                fontWeight: 600,
                fontSize: 14,
                color: "var(--app-text, #1A1A1A)",
                marginBottom: 6,
                lineHeight: 1.3
              }}>
                {t.createAgent}
              </div>

              {/* Description */}
              <div style={{
                fontSize: 11,
                color: "var(--app-text-secondary, #595959)",
                lineHeight: 1.4,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden"
              } as React.CSSProperties}>
                {t.createAgentDesc}
              </div>
            </div>

            {/* Bouton "Créer" */}
            <button
                onClick={e => {
                  e.stopPropagation();
                  navigate("/agents?create=1");
                }}
                style={{
                  alignSelf: "flex-start",
                  padding: "6px 14px",
                  background: "var(--app-surface, white)",
                  border: "1px solid var(--app-border, #D9D9D9)",
                  borderRadius: 10,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#822FD2",  // Même couleur violet
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = "var(--app-hover, #F5F5F5)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = "var(--app-surface, white)";
                }}
            >
              {t.createAgentBtn} →
            </button>
            </div>
          )}

          {/* Style pour la flèche */}
          <style>{`
  .create-card-arrow {
    opacity: 0;
  }
  .agent-card-create:hover .create-card-arrow {
    opacity: 1;
  }
`}</style>

          {/* Bank Agent */}
          <div
            onClick={() => navigate("/bank-agent")}
            className="agent-card2 home-agent-card"
            style={{ height: 220, background: "var(--app-surface, #fff)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
            <div className="agent-card2-arrow">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="20" fill="#F5F5F5" />
                <g clipPath="url(#agent_bank_arrow_clip)">
                  <path d="M25 15L15 25" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16 15H25V24" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
                <defs>
                  <clipPath id="agent_bank_arrow_clip">
                    <rect width="24" height="24" fill="white" transform="translate(8 8)" />
                  </clipPath>
                </defs>
              </svg>
            </div>
            <div>
              <div style={{ width: 40, height: 40, background: "#DBEAFE", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 38 38" fill="none">
                  <path d="M4.75 33.25H33.25" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4.75 15.8333H33.25" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M7.91669 9.5L19 4.75L30.0834 9.5" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M6.33331 15.8333V33.25" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M31.6667 15.8333V33.25" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M12.6667 22.1667V26.9167" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M19 22.1667V26.9167" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M25.3333 22.1667V26.9167" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--app-text, #1A1A1A)", marginBottom: 6, lineHeight: 1.3 }}>{t.bankAgent}</div>
              <div style={{ fontSize: 11, color: "var(--app-text-secondary, #595959)", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.bankAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "var(--app-hover, #F5F5F5)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "var(--app-text-secondary, #595959)" }}>{t.bankAgentLabel}</span>
          </div>

          {/* Recruiter */}
          <div
            onClick={() => navigate("/recruiter")}
            className="agent-card2 home-agent-card"
            style={{ height: 220, background: "var(--app-surface, #fff)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
            <div className="agent-card2-arrow">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="20" fill="#F5F5F5" />
                <g clipPath="url(#agent_recruiter_arrow_clip)">
                  <path d="M25 15L15 25" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16 15H25V24" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
                <defs>
                  <clipPath id="agent_recruiter_arrow_clip">
                    <rect width="24" height="24" fill="white" transform="translate(8 8)" />
                  </clipPath>
                </defs>
              </svg>
            </div>
            <div>
              <div style={{ width: 40, height: 40, background: "#F3E8FF", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 38 38" fill="none">
                  <circle cx="19" cy="15" r="4" stroke="var(--brand-primary, #C43A92)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M9.5 33.25v-3.17c0-1.68.67-3.29 1.86-4.48 1.18-1.18 2.79-1.85 4.47-1.85h6.34c1.68 0 3.29.67 4.47 1.85 1.19 1.19 1.86 2.8 1.86 4.48v3.17" stroke="var(--brand-primary, #C43A92)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--app-text, #1A1A1A)", marginBottom: 6, lineHeight: 1.3 }}>{t.recruiterAgent}</div>
              <div style={{ fontSize: 11, color: "var(--app-text-secondary, #595959)", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.recruiterAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "var(--app-hover, #F5F5F5)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "var(--app-text-secondary, #595959)" }}>{t.recruiterAgentLabel}</span>
          </div>

          {/* Market Agent */}
          {hasFeature("market_analysis") && (
          <div
            onClick={() => navigate("/market-analysis")}
            className="agent-card2 home-agent-card"
            style={{ height: 220, background: "var(--app-surface, #fff)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
            <div className="agent-card2-arrow">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="20" fill="#F5F5F5" />
                <g clipPath="url(#agent_market_arrow_clip)">
                  <path d="M25 15L15 25" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16 15H25V24" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
                <defs>
                  <clipPath id="agent_market_arrow_clip">
                    <rect width="24" height="24" fill="white" transform="translate(8 8)" />
                  </clipPath>
                </defs>
              </svg>
            </div>
            <div>
              <div style={{ width: 40, height: 40, borderRadius: 20, overflow: "hidden", marginBottom: 10 }}>
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  <rect width="40" height="40" rx="20" fill="#E4F7EB" />
                  <path d="M11 26H25" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M17 17L20 20L17 23" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M22 23L25 26L22 29" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M11 11V29" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M11 20H20" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M26 11L29 14L26 17" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M11 14H29" stroke="#00A86B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--app-text, #1A1A1A)", marginBottom: 6, lineHeight: 1.3 }}>{t.marketAgent}</div>
              <div style={{ fontSize: 11, color: "var(--app-text-secondary, #595959)", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.marketAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "var(--app-hover, #F5F5F5)", border: "1px solid var(--app-border, #E8E8E8)", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "var(--app-text-secondary, #595959)" }}>{t.marketAgentLabel}</span>
          </div>
          )}
        </div>
      </div>

      {/* ── Recent Conversations ── */}
      <div>
        <div className="home-section-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 className="home-section-title" style={{ fontSize: 18, fontWeight: 600, color: "var(--app-text, #262626)", margin: 0 }}>{t.conversationsTitle}</h2>
          <button onClick={() => navigate("/convers")} style={{ background: "none", border: "none", color: "var(--brand-primary, #C43A92)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{t.seeAllConversations}</button>
        </div>
        {conversations.length === 0 ? (
          <p style={{ color: "#8C8C8C", fontSize: 14 }}>{t.noConversations}</p>
        ) : (
          <div className="home-conversations-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
            {conversations.map(conv => (
              <div
                key={conv.id}
                onClick={() => navigate("/convers", { state: { conversationId: conv.id } })}
                className="home-conversation-card"
                style={{ background: "var(--app-surface, #FFFFFF)", border: "1px solid var(--app-border, #F0F0F0)", borderRadius: 16, padding: 16, cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, minHeight: 120 }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#E0C0FF"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(122,30,203,0.10)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--app-border, #F0F0F0)"; e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.transform = "none"; }}
              >
                {/* Icon */}
                <svg width="36" height="36" viewBox="0 0 40 40" fill="none">
                  <rect width="40" height="40" rx="20" fill="#F5EDFF" />
                  <path d="M15 18H25M17 22H22" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M20 11c5.52 0 9 3.5 9 9 0 5.52-3.48 9-9 9-1.8 0-3.5-.5-4.9-1.4l-4.1 1.4 1.4-4.1C11.5 23.5 11 21.8 11 20c0-5.5 3.5-9 9-9z" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {/* Title */}
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--app-text, #262626)", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>
                  {conv.title || "Conversation sans titre"}
                </div>
                {/* Time */}
                <div style={{ fontSize: 11, color: "#8C8C8C", marginTop: "auto" }}>
                  {relativeTime(conv.updated_at || conv.created_at, currentLanguage)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Integrations selection modal */}
      <IntegrationsModal
        isOpen={isIntegrationsModalOpen}
        onClose={() => setIsIntegrationsModalOpen(false)}
        onSelectIntegration={(integration) => {
          setIsIntegrationsModalOpen(false);
          if (integration === 'github') setIsGitHubModalOpen(true);
          else if (integration === 'teams') setIsTeamsModalOpen(true);
          else if (integration === 'outlook') setIsOutlookModalOpen(true);
          else if (integration === 'sharepoint') setIsSharePointModalOpen(true);
          else if (integration === 'slack') setIsSlackModalOpen(true);
        }}
        language={currentLanguage}
      />

      {/* GitHub Modal */}
      <GitHubModal
        isOpen={isGitHubModalOpen}
        onClose={() => setIsGitHubModalOpen(false)}
        enableMcp={enableGithubMcp}
        setEnableMcp={setEnableGithubMcp}
        repoUrl={gitHubRepoUrl}
        setRepoUrl={setGitHubRepoUrl}
        language={currentLanguage}
        onStartConversation={onStartConversation}
      />

      {/* Teams Modal */}
      <TeamsModal
        isOpen={isTeamsModalOpen}
        onClose={() => setIsTeamsModalOpen(false)}
        enableMcp={enableTeamsMcp}
        setEnableMcp={setEnableTeamsMcp}
        language={currentLanguage}
        onStartConversation={onStartConversation}
      />

      {/* Outlook Modal */}
      <OutlookModal
        isOpen={isOutlookModalOpen}
        onClose={() => setIsOutlookModalOpen(false)}
        enableMcp={enableOutlookMcp}
        setEnableMcp={setEnableOutlookMcp}
        language={currentLanguage}
        onStartConversation={onStartConversation}
      />

      {/* SharePoint Modal */}
      <SharePointModal
        isOpen={isSharePointModalOpen}
        onClose={() => setIsSharePointModalOpen(false)}
        enableMcp={enableSharePointMcp}
        setEnableMcp={setEnableSharePointMcp}
        language={currentLanguage}
        onStartConversation={onStartConversation}
      />

      {/* Slack Modal */}
      <SlackModal
        isOpen={isSlackModalOpen}
        onClose={() => setIsSlackModalOpen(false)}
        enableMcp={false} // Slack doesn't have a state for MCP in Dashboard yet, defaulting to false or handling internal state in modal if I added it?
        setEnableMcp={() => {}} // Dummy for now as state is not lifted up for Slack
        language={currentLanguage}
        onStartConversation={onStartConversation}
      />
    </div>
  );
};

export default Dashboard;
