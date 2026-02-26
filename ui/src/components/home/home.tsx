import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import keycloak from "../../auth/keycloak";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getDefaultWorkspace } from "../../api/workspaces";
import { listConversations } from "../../api/conversations";
import { createAgent } from "../../api/agents";
import { getLLMs, getUserEffectiveDefault } from "../../api/llms";
import { LLM, AgentConfig } from "../../types";
import toast from "react-hot-toast";
import { IconX } from "@tabler/icons-react";
import "../Conversation/ChatInterface.css";
import claudeIcon from "/icons/claude.png";
import openaiIcon from "/icons/openai.png";
import grokIcon from "/icons/grok.png";
import teamsIcon from "/icons/teams.png";
import githubIcon from "/icons/github.png";
import slackIcon from "/icons/slack.png";
import outlookIcon from "/icons/outlook.png";
import sharepointIcon from "/icons/sharepoint.png";

// ─── Translations ────────────────────────────────────────────────────────────

const homeTranslations = {
  Français: {
    welcome: "Bienvenue",
    subtitle: "Décrivez votre automatisation ?",
    inputPlaceholder: "Posez votre question...",
    quickActions: [
      { label: "Résumer mes emails Outlook prioritaires", icon: "📧" },
      { label: "Note de Réunion", icon: "📝" },
      { label: "Créer un PR", icon: "💻" },
      { label: "Analyser Data", icon: "📊" },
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
    bankAgentLabel: "Agent Financier",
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
    webSearchMenu: "Recherche Web",
    codeInterpreterMenu: "Interpréteur de code",
    workspaceFilesMenu: "Fichiers de l'espace",
    modelButtonLabel: "Modèles",
  },
  English: {
    welcome: "Welcome",
    subtitle: "Describe your automation?",
    inputPlaceholder: "Ask your question...",
    quickActions: [
      { label: "Summarize my priority Outlook emails", icon: "📧" },
      { label: "Meeting Notes", icon: "📝" },
      { label: "Create a PR", icon: "💻" },
      { label: "Analyze Data", icon: "📊" },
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
    webSearchMenu: "Web Search",
    codeInterpreterMenu: "Code Interpreter",
    workspaceFilesMenu: "Workspace files",
    modelButtonLabel: "Models",
  },
  Espagnol: {
    welcome: "Bienvenido",
    subtitle: "¿Describa su automatización?",
    inputPlaceholder: "Haga su pregunta...",
    quickActions: [
      { label: "Resumir mis correos de Outlook prioritarios", icon: "📧" },
      { label: "Nota de Reunión", icon: "📝" },
      { label: "Crear un PR", icon: "💻" },
      { label: "Analizar Datos", icon: "📊" },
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
    webSearchMenu: "Búsqueda web",
    codeInterpreterMenu: "Intérprete de código",
    workspaceFilesMenu: "Archivos del espacio",
    modelButtonLabel: "Modelos",
  },
  Deutsch: {
    welcome: "Willkommen",
    subtitle: "Beschreiben Sie Ihre Automatisierung?",
    inputPlaceholder: "Stellen Sie Ihre Frage...",
    quickActions: [
      { label: "Meine priorisierten Outlook-E-Mails zusammenfassen", icon: "📧" },
      { label: "Besprechungsnotiz", icon: "📝" },
      { label: "Pull Request erstellen", icon: "💻" },
      { label: "Daten analysieren", icon: "📊" },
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
    webSearchMenu: "Websuche",
    codeInterpreterMenu: "Code-Interpreter",
    workspaceFilesMenu: "Arbeitsbereichsdateien",
    modelButtonLabel: "Modelle",
  },
};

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

const getModelIcon = (llm: LLM): { node: React.ReactNode; color: string } => {
  const source = `${llm.provider || llm.name || llm.id || ""}`.toLowerCase();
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
    <circle cx="10" cy="10" r="7.5" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
    <path d="M2.5 10H17.5" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
    <path d="M10 2.5C11.93 4.63 13.04 7.25 13.17 10C13.04 12.75 11.93 15.37 10 17.5C8.07 15.37 6.96 12.75 6.83 10C6.96 7.25 8.07 4.63 10 2.5Z" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
  </svg>
);

const CodeIntegratorIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <rect x="2.5" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
    <rect x="14.17" y="6.67" width="3.33" height="6.67" rx="0.5" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
    <rect x="8.33" y="3.33" width="3.33" height="13.33" rx="0.5" stroke={active ? "#7A1ECB" : "#595959"} strokeWidth="1.5" />
  </svg>
);

const WorkspaceFilesIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <path d="M2.5 5.83V14.17C2.5 14.61 2.68 15.03 2.99 15.34C3.3 15.66 3.72 15.83 4.17 15.83H15.83C16.28 15.83 16.7 15.66 17.01 15.34C17.32 15.03 17.5 14.61 17.5 14.17V5.83C17.5 5.39 17.32 4.97 17.01 4.66C16.7 4.35 16.28 4.17 15.83 4.17H4.17C3.72 4.17 3.3 4.35 2.99 4.66C2.68 4.97 2.5 5.39 2.5 5.83Z" stroke={active ? "#7C3AED" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.33 8.33H6.67" stroke={active ? "#7C3AED" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.33 11.67H6.67" stroke={active ? "#7C3AED" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ─── Create Agent Modal ──────────────────────────────────────────────────────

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
  const [agent, setAgent] = useState<AgentConfig>({
    name: "", description: "", basePrompt: "", temperature: 0.7, clientId: "mindstate", workspaceId,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => { setAgent(prev => ({ ...prev, workspaceId })); }, [workspaceId, isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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
      setAgent({ name: "", description: "", basePrompt: "", temperature: 0.7, clientId: "mindstate", workspaceId });
    } catch (err: any) {
      toast.error(err?.message || "Error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }}
      onClick={onClose}
    >
      <div
        style={{ width: 420, maxHeight: "95vh", overflowY: "auto", padding: "20px 24px", background: "#fff", boxShadow: "0px 0px 20px rgba(0,0,0,0.1)", borderRadius: 16, border: "1px solid #D9D9D9" }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <span style={{ color: "#262626", fontSize: 24, fontWeight: 600 }}>{t.agentModalTitle}</span>
          <button style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }} onClick={onClose}>
            <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>{t.agentNameLabel} <span style={{ color: "#F87171" }}>*</span></label>
            <input type="text" name="name" placeholder={t.agentNamePlaceholder} value={agent.name} onChange={handleChange} required
              style={{ width: "100%", height: 44, padding: "0 12px", background: "#fff", borderRadius: 12, border: "1px solid #D9D9D9", fontSize: 14, color: "#262626", boxSizing: "border-box" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>{t.agentDescriptionLabel}</label>
            <textarea name="description" placeholder={t.agentDescriptionPlaceholder} value={agent.description} onChange={handleChange} rows={2}
              style={{ width: "100%", padding: 12, background: "#fff", borderRadius: 12, border: "1px solid #D9D9D9", fontSize: 14, color: "#262626", resize: "none", boxSizing: "border-box" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>{t.agentBasePromptLabel} <span style={{ color: "#F87171" }}>*</span></label>
            <textarea name="basePrompt" placeholder={t.agentBasePromptPlaceholder} value={agent.basePrompt} onChange={handleChange} required rows={4}
              style={{ width: "100%", padding: 12, background: "#fff", borderRadius: 12, border: "1px solid #D9D9D9", fontSize: 14, color: "#262626", resize: "none", boxSizing: "border-box" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>{t.agentWorkspaceLabel}</label>
            <div style={{ width: "100%", height: 44, padding: "0 12px", background: "#FAFAFA", borderRadius: 12, border: "1px solid #D9D9D9", fontSize: 14, color: "#A3A3A3", display: "flex", alignItems: "center", boxSizing: "border-box" }}>
              {workspaceName || "Espace actuel"}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>{t.creativityLabel}</span>
              <span style={{ color: "#262626", fontSize: 14, fontWeight: 500 }}>{agent.temperature.toFixed(1)}</span>
            </div>
            <input type="range" name="temperature" min="0" max="1" step="0.1" value={agent.temperature} onChange={handleChange}
              style={{ width: "100%", accentColor: "#7A1ECB" }} />
          </div>
          <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 8 }}>
            <button type="button" onClick={onClose}
              style={{ padding: "10px 20px", background: "#fff", border: "1px solid #D9D9D9", borderRadius: 12, fontSize: 14, fontWeight: 600, color: "#595959", cursor: "pointer" }}>
              {t.cancel}
            </button>
            <button type="submit" disabled={isSubmitting}
              style={{ padding: "10px 20px", background: "#7A1ECB", border: "none", borderRadius: 12, fontSize: 14, fontWeight: 600, color: "#fff", cursor: isSubmitting ? "not-allowed" : "pointer", opacity: isSubmitting ? 0.7 : 1 }}>
              {isSubmitting ? t.creating : t.create}
            </button>
          </div>
        </form>
      </div>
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

// ─── Main Dashboard ──────────────────────────────────────────────────────────

interface Workspace { id: string; name: string; }
interface Conversation { id: string; title: string; created_at: string; updated_at?: string; }

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { userId, isAuthenticated } = useKeycloakUser();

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

  // User first name
  const [firstName, setFirstName] = useState("");
  useEffect(() => {
    if (keycloak.tokenParsed) setFirstName(keycloak.tokenParsed.given_name || keycloak.tokenParsed.preferred_username || "");
  }, []);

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
    getUserEffectiveDefault(userId).then((res: any) => setSelectedLLM(res.model || "gpt-4o-mini")).catch(() => setSelectedLLM("gpt-4o-mini"));
  }, [userId]);

  const getSelectedLLMName = () => {
    if (!selectedLLM) return t.modelButtonLabel;
    return llms.find(l => l.id === selectedLLM)?.name || selectedLLM;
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

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) setShowPlusMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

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
      },
    });
  }, [input, selectedLLM, webSearchEnabled, codeIntegratorEnabled, enableWorkspaceFiles, navigate, defaultWorkspace, userId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // Agent modal
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);

  // ─── Card hover helpers ───────────────────────────────────────────────────
  const cardHover = {
    onMouseEnter: (e: React.MouseEvent<HTMLDivElement>) => { (e.currentTarget).style.boxShadow = "0 6px 20px rgba(0,0,0,0.10)"; (e.currentTarget).style.transform = "translateY(-2px)"; },
    onMouseLeave: (e: React.MouseEvent<HTMLDivElement>) => { (e.currentTarget).style.boxShadow = "none"; (e.currentTarget).style.transform = "none"; },
  };

  return (
    <div style={{ width: "100%", maxWidth: 900, margin: "0 auto", padding: "40px 24px 80px", fontFamily: "'Inter', sans-serif", boxSizing: "border-box" }}>

      {/* ── Hero ── */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 40, textAlign: "center" }}>
        <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
          {/* Gradient blur */}
          <div style={{
            position: "absolute", width: 120, height: 110, left: "50%", top: "50%",
            transform: "translate(-50%, -50%)",
            background: "linear-gradient(179.25deg, #F68B46 4.43%, #EE5A87 49.14%, #C24F9D 99.55%)",
            filter: "blur(40px)", borderRadius: "50%", zIndex: 0, opacity: 0.55, pointerEvents: "none",
          }} />
          {/* Mindstate icon */}
          <div style={{ position: "relative", zIndex: 1 }}>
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
          </div>
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: "#262626", margin: "0 0 8px" }}>
          {t.welcome}{firstName ? `, ${firstName}` : ""} ! 👋
        </h1>
        <p style={{ fontSize: 18, color: "#595959", margin: 0 }}>{t.subtitle}</p>
      </div>

      {/* ── Input box ── */}
      <div style={{ maxWidth: 700, margin: "0 auto 24px" }}>
        <div className="input-box-new" style={{ borderRadius: 20 }}>
          <div className="input-textarea-wrapper">
            <textarea
              ref={inputRef}
              placeholder={t.inputPlaceholder}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onInput={handleTextareaInput}
              className="message-input-new"
              rows={1}
            />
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

              {/* LLM selector */}
              <div ref={llmDropdownRef} style={{ position: "relative" }}>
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
                          <span style={{ flex: 1 }}>{llm.name || llm.id}</span>
                          {llm.id === selectedLLM && (
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                              <path d="M4 10l4.5 4.5L16 7" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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

              {/* Active tool chips */}
              {webSearchEnabled && (
                <div className="active-tool-chip" onClick={() => setWebSearchEnabled(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "#7A1ECB", cursor: "pointer" }}>
                  <WebSearchIcon active /><span>{t.webSearchMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
              {codeIntegratorEnabled && (
                <div className="active-tool-chip" onClick={() => setCodeIntegratorEnabled(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "#7A1ECB", cursor: "pointer" }}>
                  <CodeIntegratorIcon active /><span>{t.codeInterpreterMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
              {enableWorkspaceFiles && (
                <div className="active-tool-chip" onClick={() => setEnableWorkspaceFiles(false)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#F5EDFF", border: "1px solid #E0C0FF", borderRadius: 8, fontSize: 12, color: "#7A1ECB", cursor: "pointer" }}>
                  <WorkspaceFilesIcon active /><span>{t.workspaceFilesMenu}</span>
                  <span style={{ marginLeft: 2, fontSize: 10 }}>✕</span>
                </div>
              )}
            </div>
            <div className="input-right-controls">
              <button className="microphone-btn-new" type="button" aria-label="Microphone"><MicrophoneIcon /></button>
              <button type="button" onClick={handleSend} disabled={!input.trim()} className="send-btn-new" aria-label="Send"><SendIcon /></button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Quick action chips ── */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", maxWidth: 700, margin: "0 auto 48px" }}>
        {t.quickActions.map((qa, i) => (
          <button
            key={i}
            onClick={() => { setInput(qa.label); inputRef.current?.focus(); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", background: "#FAFAFA", border: "1px solid #E8E8E8", borderRadius: 20, fontSize: 13, color: "#595959", cursor: "pointer", fontWeight: 500, transition: "all 0.15s ease", whiteSpace: "nowrap" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = "#7A1ECB"; e.currentTarget.style.color = "#7A1ECB"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = "#E8E8E8"; e.currentTarget.style.color = "#595959"; }}
          >
            <span>{qa.icon}</span><span>{qa.label}</span>
          </button>
        ))}
      </div>

      {/* ── Integrations ── */}
      <div style={{ marginBottom: 48, textAlign: "center" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, color: "#262626", margin: "0 0 8px" }}>{t.integrationsTitle}</h2>
        <p style={{ fontSize: 14, color: "#8C8C8C", margin: "0 0 20px" }}>{t.integrationsSubtitle}</p>
        <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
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
              style={{ width: 56, height: 56, borderRadius: 14, border: "1px solid #F0F0F0", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", transition: "box-shadow 0.2s ease, transform 0.2s ease", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 4px 12px rgba(122,30,203,0.15)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.06)"; e.currentTarget.style.transform = "none"; }}
            >
              <img src={src} alt={alt} width={30} height={30} style={{ objectFit: "contain" }} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Agents ── */}
      <div style={{ marginBottom: 48 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: "#262626", margin: 0 }}>{t.agentsTitle}</h2>
          <button onClick={() => navigate("/agents")} style={{ background: "none", border: "none", color: "#7A1ECB", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{t.seeAll}</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>

          {/* Create Agent */}
          <div
            onClick={() => setIsAgentModalOpen(true)}
            style={{ height: 220, background: "#F8F0FF", border: "2px solid #E0C0FF", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 6px 20px rgba(122,30,203,0.18)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.transform = "none"; }}
          >
            <div>
              <div style={{ width: 40, height: 40, background: "#7A1ECB", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="white" strokeWidth="2.5" strokeLinecap="round" /></svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#1A1A1A", marginBottom: 6, lineHeight: 1.3 }}>{t.createAgent}</div>
              <div style={{ fontSize: 11, color: "#595959", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.createAgentDesc}</div>
            </div>
            <button onClick={e => { e.stopPropagation(); setIsAgentModalOpen(true); }} style={{ alignSelf: "flex-start", padding: "6px 14px", background: "white", border: "1px solid #D9D9D9", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "#7A1ECB", cursor: "pointer" }}>
              ↗ {t.createAgentBtn}
            </button>
          </div>

          {/* Bank Agent */}
          <div
            onClick={() => navigate("/bank-agent")}
            style={{ height: 220, background: "#fff", border: "1px solid #E8E8E8", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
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
              <div style={{ fontWeight: 600, fontSize: 14, color: "#1A1A1A", marginBottom: 6, lineHeight: 1.3 }}>{t.bankAgent}</div>
              <div style={{ fontSize: 11, color: "#595959", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.bankAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "#F5F5F5", border: "1px solid #E8E8E8", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "#595959" }}>{t.bankAgentLabel}</span>
          </div>

          {/* Recruiter */}
          <div
            onClick={() => navigate("/recruiter")}
            style={{ height: 220, background: "#fff", border: "1px solid #E8E8E8", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
            <div>
              <div style={{ width: 40, height: 40, background: "#F3E8FF", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 38 38" fill="none">
                  <circle cx="19" cy="15" r="4" stroke="#7A1ECB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M9.5 33.25v-3.17c0-1.68.67-3.29 1.86-4.48 1.18-1.18 2.79-1.85 4.47-1.85h6.34c1.68 0 3.29.67 4.47 1.85 1.19 1.19 1.86 2.8 1.86 4.48v3.17" stroke="#7A1ECB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#1A1A1A", marginBottom: 6, lineHeight: 1.3 }}>{t.recruiterAgent}</div>
              <div style={{ fontSize: 11, color: "#595959", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.recruiterAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "#F5F5F5", border: "1px solid #E8E8E8", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "#595959" }}>{t.recruiterAgentLabel}</span>
          </div>

          {/* Market Agent */}
          <div
            onClick={() => navigate("/market-analysis")}
            style={{ height: 220, background: "#fff", border: "1px solid #E8E8E8", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box" }}
            {...cardHover}
          >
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
              <div style={{ fontWeight: 600, fontSize: 14, color: "#1A1A1A", marginBottom: 6, lineHeight: 1.3 }}>{t.marketAgent}</div>
              <div style={{ fontSize: 11, color: "#595959", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{t.marketAgentDesc}</div>
            </div>
            <span style={{ alignSelf: "flex-start", padding: "6px 14px", background: "#F5F5F5", border: "1px solid #E8E8E8", borderRadius: 10, fontSize: 12, fontWeight: 600, color: "#595959" }}>{t.marketAgentLabel}</span>
          </div>
        </div>
      </div>

      {/* ── Recent Conversations ── */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: "#262626", margin: 0 }}>{t.conversationsTitle}</h2>
          <button onClick={() => navigate("/convers")} style={{ background: "none", border: "none", color: "#7A1ECB", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{t.seeAllConversations}</button>
        </div>
        {conversations.length === 0 ? (
          <p style={{ color: "#8C8C8C", fontSize: 14 }}>{t.noConversations}</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
            {conversations.map(conv => (
              <div
                key={conv.id}
                onClick={() => navigate("/convers", { state: { conversationId: conv.id } })}
                style={{ background: "#FCFCFC", border: "1px solid #F0F0F0", borderRadius: 16, padding: 16, cursor: "pointer", transition: "all 0.2s ease", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, minHeight: 120 }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#E0C0FF"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(122,30,203,0.10)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "#F0F0F0"; e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.transform = "none"; }}
              >
                {/* Icon */}
                <svg width="36" height="36" viewBox="0 0 40 40" fill="none">
                  <rect width="40" height="40" rx="20" fill="#F5EDFF" />
                  <path d="M15 18H25M17 22H22" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M20 11c5.52 0 9 3.5 9 9 0 5.52-3.48 9-9 9-1.8 0-3.5-.5-4.9-1.4l-4.1 1.4 1.4-4.1C11.5 23.5 11 21.8 11 20c0-5.5 3.5-9 9-9z" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {/* Title */}
                <div style={{ fontSize: 13, fontWeight: 600, color: "#262626", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>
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

      {/* Agent creation modal */}
      <CreateAgentModal
        isOpen={isAgentModalOpen}
        onClose={() => setIsAgentModalOpen(false)}
        workspaceId={defaultWorkspace?.id || ""}
        workspaceName={defaultWorkspace?.name || ""}
        userId={userId || ""}
        language={currentLanguage}
      />
    </div>
  );
};

export default Dashboard;
