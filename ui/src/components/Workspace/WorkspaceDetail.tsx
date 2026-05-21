import React, { useEffect, useMemo, useState, useRef, ChangeEvent, forwardRef, useImperativeHandle } from "react";
import grokIcon from "/icons/grok.png";
import claudeIcon from "/icons/claude.png";
import openaiIcon from "/icons/openai.png";
import mindstateIcon from "../../assets/lastfav.png";
import { createPortal } from "react-dom";
import { useParams, useNavigate } from "react-router-dom";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Workspace, AgentConfig, LLM } from "../../types";
import { KeycloakTokenParsed } from "keycloak-js";
import { FaTimes } from "react-icons/fa";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getUser } from "../../api/users";
import {
  listWorkspaces,
  listWorkspaceFiles,
  uploadWorkspaceFile,
  deleteWorkspaceFile,
  downloadWorkspaceFile,
  WorkspaceFile,
  updateWorkspace,
  deleteWorkspace,
} from "../../api/workspaces";
import { getAgentsByUser, createAgent, updateAgent, deleteAgent } from "../../api/agents";
import toast from "react-hot-toast";
import { IconX, IconPencil, IconTrash } from "@tabler/icons-react";
import { listConversations, deleteConversation } from "../../api/conversations";
import { getLLMs, getDefaultLLM, setDefaultLLM, getUserEffectiveDefault } from "../../api/llms";
import { FaStop } from "react-icons/fa";
import { useRealtimeVoice } from "../../hooks/useRealtimeVoice";
interface Conversation {
  id: string;
  title: string;
  last: string;
  updated_at?: string;
}

interface Agent {
  id: string;
  name: string;
  description: string;
  basePrompt: string;
  temperature: number;
  clientId: string;
  workspaceId: string;
}


const getSelectedLanguage = () => {
  return localStorage.getItem("selectedLanguage") || "Français";
};

const workspaceTranslations = {
  Français: {
    modelsLoading: "Chargement des modèles...",
    modelsNone: "Aucun modèle disponible",
    editAgentTitle: "Modifier l'agent",
    createAgentTitle: "Créer un agent",
    editWorkspaceTitle: "Modifier l'espace",
    agentNameLabel: "Nom de l'agent",
    agentNamePlaceholder: "Entrer le nom de l'agent",
    agentDescriptionLabel: "Description",
    agentDescriptionPlaceholder: "Entrer la description",
    agentRulesLabel: "Règles et rôle de l'agent",
    agentRulesPlaceholder: "Décrivez le prompt principal de l'agent",
    workspaceSelectLabel: "Sélectionner un espace de travail",
    creativityLabel: "Créativité",
    submitting: "En cours...",
    saveAgent: "Enregistrer",
    createAgentAction: "Créer l'agent",
    workspaceLabel: "Espace de travail",
    workspaceFallback: "Espace",
    workspaceUpdated: "Espace modifié !",
    workspaceDeleted: "Espace supprimé !",
    conversationDeleted: "Conversation supprimée !",
    deleteAction: "Supprimer",
    deletingAction: "Suppression...",
    editAction: "Modifier",
    historyTab: "Historique des conversations",
    agentsTab: "Agents créés",
    documentsTab: "Documents et médias",
    noConversations: "Vos conversations apparaîtront ici. Lancez vos automatisations ci-dessus pour commencer.",
    noMessage: "Aucun message",
    noAgents: "Il n'y a pas d'agents à afficher !",
    createFirstAgent: "Créez votre premier Agent IA",
    automationSuffix: "et lancez une automatisation",
    noAgentDescription: "Aucune description fournie.",
    noDocuments: "Il n'y a pas de documents à afficher !",
    tableName: "Nom",
    tableAdded: "Ajouté le",
    tableSize: "Taille",
    deleteWorkspaceTitle: "Supprimer l'espace",
    deleteAgentTitle: "Supprimer l'agent",
    deleteMessage: "Voulez-vous vraiment supprimer",
    workspaceDescriptionFallback: "Description de l'utilisation de cet espace et son fonctionnement",
    workspaceNotFound: "Espace introuvable.",
    addAgent: "Ajouter un agent",
    uploading: "Téléversement...",
    addDocument: "Ajouter un document",
    openConversation: "Ouvrir la conversation",
    workspaceFilesLabel: "Fichiers Workspace",
    uploadFileAction: "Importer un fichier",
    webSearchLabel: "Recherche Web",
    codeInterpreterLabel: "Interpréteur de code",
    basePromptLabel: "Invite du système de base",
    basePromptPlaceholder: "Entrer l'invite",
    cancelAction: "Annuler",
    confirmAction: "Confirmer",
    nameLabel: "Nom",
    descriptionLabel: "Description",
    modelUnknown: "Modèle inconnu",
    modelError: "Erreur",
    modelChanged: "Modèle changé pour",
    modelChangeError: "Erreur lors du changement de modèle",
    fileAttached: "Fichier attaché",
    documentAdded: "Document ajouté !",
    fileDeleted: "Supprimé !",
    agentDeleted: "Agent supprimé !",
    deleteError: "Erreur lors de la suppression",
    genericError: "Erreur",
    speechNotSupported: "La reconnaissance vocale n'est pas supportée par votre navigateur.",
    speechServiceError: "Erreur de connexion au service vocal.",
    speechMicDenied: "Accès au microphone refusé. Autorisez l'accès dans les paramètres.",
    speechNetworkError: "Erreur réseau. Vérifiez votre connexion internet.",
    speechErrorPrefix: "Erreur",
    speechStartError: "Impossible de démarrer la reconnaissance vocale.",
    speechStartHint: "Commencez à parler...",
    speechRecordingTitle: "Enregistrement en cours...",
    speechRecordingHint: "Parlez maintenant. Vos mots apparaîtront ci-dessous.",
    speechStopTitle: "Arrêter l'enregistrement",
    speechStartTitle: "Reconnaissance vocale",
    inputHint: "Appuyez sur Entrée pour envoyer, Shift + Entrée pour une nouvelle ligne",
    inputPlaceholderNoAgent: "Décrivez la mission de votre agent ou mentionnez-le avec @agent...",
  },
  English: {
    modelsLoading: "Loading models...",
    modelsNone: "No models available",
    editAgentTitle: "Edit agent",
    createAgentTitle: "Create an agent",
    editWorkspaceTitle: "Edit workspace",
    agentNameLabel: "Agent name",
    agentNamePlaceholder: "Enter the agent name",
    agentDescriptionLabel: "Description",
    agentDescriptionPlaceholder: "Enter the description",
    agentRulesLabel: "Agent rules and role",
    agentRulesPlaceholder: "Describe the agent's main prompt",
    workspaceSelectLabel: "Select a workspace",
    creativityLabel: "Creativity",
    submitting: "Submitting...",
    saveAgent: "Save",
    createAgentAction: "Create agent",
    workspaceLabel: "Workspace",
    workspaceFallback: "Workspace",
    workspaceUpdated: "Workspace updated!",
    workspaceDeleted: "Workspace deleted!",
    conversationDeleted: "Conversation deleted!",
    deleteAction: "Delete",
    deletingAction: "Deleting...",
    editAction: "Edit",
    historyTab: "Conversation history",
    agentsTab: "Created agents",
    documentsTab: "Documents and media",
    noConversations: "Your conversations will appear here. Start your automations above to begin.",
    noMessage: "No message",
    noAgents: "There are no agents to display!",
    createFirstAgent: "Create your first AI Agent",
    automationSuffix: "and start automation",
    noAgentDescription: "No description provided.",
    noDocuments: "There are no documents to display!",
    tableName: "Name",
    tableAdded: "Added on",
    tableSize: "Size",
    deleteWorkspaceTitle: "Delete workspace",
    deleteAgentTitle: "Delete agent",
    deleteMessage: "Do you really want to delete",
    workspaceDescriptionFallback: "Description of how this workspace is used and how it works",
    workspaceNotFound: "Workspace not found.",
    addAgent: "Add agent",
    uploading: "Uploading...",
    addDocument: "Add document",
    openConversation: "Open conversation",
    workspaceFilesLabel: "Workspace files",
    uploadFileAction: "Upload a file",
    webSearchLabel: "Web search",
    codeInterpreterLabel: "Code interpreter",
    basePromptLabel: "Base system prompt",
    basePromptPlaceholder: "Enter the prompt",
    cancelAction: "Cancel",
    confirmAction: "Confirm",
    nameLabel: "Name",
    descriptionLabel: "Description",
    modelUnknown: "Unknown model",
    modelError: "Error",
    modelChanged: "Model changed to",
    modelChangeError: "Error changing model",
    fileAttached: "File attached",
    documentAdded: "Document added!",
    fileDeleted: "Deleted!",
    agentDeleted: "Agent deleted!",
    deleteError: "Error during deletion",
    genericError: "Error",
    speechNotSupported: "Speech recognition is not supported by your browser.",
    speechServiceError: "Unable to connect to the speech service.",
    speechMicDenied: "Microphone access denied. Allow access in your settings.",
    speechNetworkError: "Network error. Check your internet connection.",
    speechErrorPrefix: "Error",
    speechStartError: "Unable to start speech recognition.",
    speechStartHint: "Start speaking...",
    speechRecordingTitle: "Recording in progress...",
    speechRecordingHint: "Speak now. Your words will appear below.",
    speechStopTitle: "Stop recording",
    speechStartTitle: "Speech recognition",
    inputHint: "Press Enter to send, Shift + Enter for a new line",
    inputPlaceholderNoAgent: "Describe your agent's mission or mention @agent...",
  },
  Espagnol: {
    modelsLoading: "Cargando modelos...",
    modelsNone: "No hay modelos disponibles",
    editAgentTitle: "Editar agente",
    createAgentTitle: "Crear un agente",
    editWorkspaceTitle: "Editar espacio",
    agentNameLabel: "Nombre del agente",
    agentNamePlaceholder: "Ingrese el nombre del agente",
    agentDescriptionLabel: "Descripción",
    agentDescriptionPlaceholder: "Ingrese la descripción",
    agentRulesLabel: "Reglas y rol del agente",
    agentRulesPlaceholder: "Describa el prompt principal del agente",
    workspaceSelectLabel: "Seleccionar un espacio de trabajo",
    creativityLabel: "Creatividad",
    submitting: "Enviando...",
    saveAgent: "Guardar",
    createAgentAction: "Crear agente",
    workspaceLabel: "Espacio de trabajo",
    workspaceFallback: "Espacio",
    workspaceUpdated: "¡Espacio actualizado!",
    workspaceDeleted: "¡Espacio eliminado!",
    conversationDeleted: "¡Conversación eliminada!",
    deleteAction: "Eliminar",
    deletingAction: "Eliminando...",
    editAction: "Editar",
    historyTab: "Historial de conversaciones",
    agentsTab: "Agentes creados",
    documentsTab: "Documentos y medios",
    noConversations: "Tus conversaciones aparecerán aquí. Inicia tus automatizaciones arriba para comenzar.",
    noMessage: "Sin mensajes",
    noAgents: "No hay agentes para mostrar.",
    createFirstAgent: "Cree su primer Agente IA",
    automationSuffix: "y comience la automatización",
    noAgentDescription: "No se proporcionó descripción.",
    noDocuments: "No hay documentos para mostrar.",
    tableName: "Nombre",
    tableAdded: "Agregado el",
    tableSize: "Tamaño",
    deleteWorkspaceTitle: "Eliminar espacio",
    deleteAgentTitle: "Eliminar agente",
    deleteMessage: "¿Realmente desea eliminar",
    workspaceDescriptionFallback: "Descripción de cómo se usa este espacio y cómo funciona",
    workspaceNotFound: "Espacio no encontrado.",
    addAgent: "Agregar agente",
    uploading: "Cargando...",
    addDocument: "Agregar documento",
    openConversation: "Abrir conversación",
    workspaceFilesLabel: "Archivos del espacio",
    uploadFileAction: "Subir un archivo",
    webSearchLabel: "Búsqueda web",
    codeInterpreterLabel: "Intérprete de código",
    basePromptLabel: "Prompt del sistema base",
    basePromptPlaceholder: "Ingrese el prompt",
    cancelAction: "Cancelar",
    confirmAction: "Confirmar",
    nameLabel: "Nombre",
    descriptionLabel: "Descripción",
    modelUnknown: "Modelo desconocido",
    modelError: "Error",
    modelChanged: "Modelo cambiado a",
    modelChangeError: "Error al cambiar el modelo",
    fileAttached: "Archivo adjunto",
    documentAdded: "¡Documento agregado!",
    fileDeleted: "¡Eliminado!",
    agentDeleted: "¡Agente eliminado!",
    deleteError: "Error al eliminar",
    genericError: "Error",
    speechNotSupported: "El reconocimiento de voz no es compatible con tu navegador.",
    speechServiceError: "Error de conexión al servicio de voz.",
    speechMicDenied: "Acceso al micrófono denegado. Permite el acceso en la configuración.",
    speechNetworkError: "Error de red. Verifica tu conexión a internet.",
    speechErrorPrefix: "Error",
    speechStartError: "No se puede iniciar el reconocimiento de voz.",
    speechStartHint: "Empieza a hablar...",
    speechRecordingTitle: "Grabación en curso...",
    speechRecordingHint: "Habla ahora. Tus palabras aparecerán abajo.",
    speechStopTitle: "Detener grabación",
    speechStartTitle: "Reconocimiento de voz",
    inputHint: "Pulse Enter para enviar, Shift + Enter para una nueva línea",
    inputPlaceholderNoAgent: "Describa la misión de su agente o mencione @agent...",
  },
  Deutsch: {
    modelsLoading: "Modelle werden geladen...",
    modelsNone: "Keine Modelle verfügbar",
    editAgentTitle: "Agent bearbeiten",
    createAgentTitle: "Agent erstellen",
    editWorkspaceTitle: "Arbeitsbereich bearbeiten",
    agentNameLabel: "Agentenname",
    agentNamePlaceholder: "Agentennamen eingeben",
    agentDescriptionLabel: "Beschreibung",
    agentDescriptionPlaceholder: "Beschreibung eingeben",
    agentRulesLabel: "Agentenregeln und Rolle",
    agentRulesPlaceholder: "Beschreiben Sie den Hauptprompt des Agenten",
    workspaceSelectLabel: "Arbeitsbereich auswählen",
    creativityLabel: "Kreativität",
    submitting: "Wird gesendet...",
    saveAgent: "Speichern",
    createAgentAction: "Agent erstellen",
    workspaceLabel: "Arbeitsbereich",
    workspaceFallback: "Arbeitsbereich",
    workspaceUpdated: "Arbeitsbereich aktualisiert!",
    workspaceDeleted: "Arbeitsbereich gelöscht!",
    conversationDeleted: "Unterhaltung gelöscht!",
    deleteAction: "Löschen",
    deletingAction: "Wird gelöscht...",
    editAction: "Bearbeiten",
    historyTab: "Unterhaltungsverlauf",
    agentsTab: "Erstellte Agenten",
    documentsTab: "Dokumente und Medien",
    noConversations: "Ihre Unterhaltungen erscheinen hier. Starten Sie oben Ihre Automatisierungen, um zu beginnen.",
    noMessage: "Keine Nachricht",
    noAgents: "Es gibt keine Agenten zum Anzeigen.",
    createFirstAgent: "Erstellen Sie Ihren ersten KI-Agenten",
    automationSuffix: "und starten Sie die Automatisierung",
    noAgentDescription: "Keine Beschreibung vorhanden.",
    noDocuments: "Es gibt keine Dokumente zum Anzeigen.",
    tableName: "Name",
    tableAdded: "Hinzugefügt am",
    tableSize: "Größe",
    deleteWorkspaceTitle: "Arbeitsbereich löschen",
    deleteAgentTitle: "Agent löschen",
    deleteMessage: "Möchten Sie wirklich löschen",
    workspaceDescriptionFallback: "Beschreibung der Nutzung dieses Arbeitsbereichs und seiner Funktionsweise",
    workspaceNotFound: "Arbeitsbereich nicht gefunden.",
    addAgent: "Agent hinzufügen",
    uploading: "Hochladen...",
    addDocument: "Dokument hinzufügen",
    openConversation: "Unterhaltung öffnen",
    workspaceFilesLabel: "Arbeitsbereich-Dateien",
    uploadFileAction: "Datei hochladen",
    webSearchLabel: "Websuche",
    codeInterpreterLabel: "Code-Interpreter",
    basePromptLabel: "Basis-Systemprompt",
    basePromptPlaceholder: "Prompt eingeben",
    cancelAction: "Abbrechen",
    confirmAction: "Bestätigen",
    nameLabel: "Name",
    descriptionLabel: "Beschreibung",
    modelUnknown: "Unbekanntes Modell",
    modelError: "Fehler",
    modelChanged: "Modell gewechselt zu",
    modelChangeError: "Fehler beim Modellwechsel",
    fileAttached: "Datei angehängt",
    documentAdded: "Dokument hinzugefügt!",
    fileDeleted: "Gelöscht!",
    agentDeleted: "Agent gelöscht!",
    deleteError: "Fehler beim Löschen",
    genericError: "Fehler",
    speechNotSupported: "Spracherkennung wird von Ihrem Browser nicht unterstützt.",
    speechServiceError: "Verbindung zum Sprachdienst fehlgeschlagen.",
    speechMicDenied: "Mikrofonzugriff verweigert. Erlauben Sie den Zugriff in den Einstellungen.",
    speechNetworkError: "Netzwerkfehler. Prüfen Sie Ihre Internetverbindung.",
    speechErrorPrefix: "Fehler",
    speechStartError: "Spracherkennung konnte nicht gestartet werden.",
    speechStartHint: "Beginnen Sie zu sprechen...",
    speechRecordingTitle: "Aufnahme läuft...",
    speechRecordingHint: "Sprechen Sie jetzt. Ihre Worte erscheinen unten.",
    speechStopTitle: "Aufnahme stoppen",
    speechStartTitle: "Spracherkennung",
    inputHint: "Enter zum Senden, Shift + Enter für eine neue Zeile",
    inputPlaceholderNoAgent: "Beschreiben Sie die Aufgabe Ihres Agenten oder erwähnen Sie @agent...",
  },
};

const getWorkspaceTranslations = (language?: string) => {
  const key = language || getSelectedLanguage();
  return workspaceTranslations[key as keyof typeof workspaceTranslations] || workspaceTranslations.Français;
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

const MindStateIcon: React.FC = () => (
    <img src={mindstateIcon} alt="MindState AI" width={18} height={18} style={{ borderRadius: 4 }} />
);

const getModelIcon = (model: LLM) => {
  const source = `${model.provider || model.name || model.id || ""}`.toLowerCase();
  if (source.includes("mindstate")) {
    return { node: <MindStateIcon />, color: "var(--brand-primary, #C43A92)" };
  }
  if (source.includes("anthropic") || source.includes("claude")) {
    return { node: <AnthropicIcon />, color: "#F97316" };
  }
  if (source.includes("grok") || source.includes("xai")) {
    return { node: <GrokIcon />, color: "#111827" };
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
  return { node: <OpenAIIcon />, color: "#6B7280" };
};

const BackIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const UploadIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path
          d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
      />
      <polyline points="17,8 12,3 7,8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12" y1="3" x2="12" y2="15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const PDFIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
      <path d="M3 3C3 2.20435 3.31607 1.44129 3.87868 0.87868C4.44129 0.316071 5.20435 0 6 0L18 0L27 9V27C27 27.7956 26.6839 28.5587 26.1213 29.1213C25.5587 29.6839 24.7956 30 24 30H6C5.20435 30 4.44129 29.6839 3.87868 29.1213C3.31607 28.5587 3 27.7956 3 27V3Z" fill="#D92D20" />
      <path opacity="0.3" d="M18 0L27 9H21C20.2044 9 19.4413 8.68393 18.8787 8.12132C18.3161 7.55871 18 6.79565 18 6V0Z" fill="white" />
      <path d="M8.8125 24.0003V19.0908H10.749C11.121 19.0908 11.438 19.1621 11.7 19.3046C11.962 19.4451 12.162 19.6408 12.3 19.8918C12.4385 20.1408 12.5078 20.4283 12.5078 20.7543C12.5078 21.0808 12.4377 21.3686 12.2977 21.6176C12.1559 21.8681 11.9429 22.0709 11.6858 22.2003C11.4208 22.3393 11.0995 22.4088 10.722 22.4088H9.4875V21.5763H10.5547C10.7542 21.5763 10.9188 21.5421 11.0482 21.4736C11.1735 21.4099 11.2758 21.3087 11.3408 21.1841C11.4058 21.0591 11.4383 20.9161 11.4383 20.7551C11.4383 20.5921 11.4058 20.4496 11.3408 20.3276C11.2758 20.204 11.1734 20.1043 11.0482 20.0426C10.9172 19.9741 10.751 19.9398 10.5495 19.9398H9.84975V24.0003H8.8125ZM14.9227 24.0003H13.1827V19.0908H14.937C15.4305 19.0908 15.8555 19.1893 16.212 19.3863C16.568 19.5813 16.842 19.8618 17.034 20.2278C17.2275 20.5933 17.3243 21.0308 17.3243 21.5403C17.3243 22.0523 17.2275 22.4921 17.034 22.8596C16.842 23.2271 16.5665 23.5091 16.2075 23.7056C15.849 23.9021 15.4207 24.0003 14.9227 24.0003ZM14.22 23.1108H14.8793C15.1863 23.1108 15.4443 23.0566 15.6533 22.9481C15.8643 22.8381 16.0225 22.6681 16.128 22.4381C16.235 22.2061 16.2885 21.9071 16.2885 21.5411C16.2885 21.1781 16.235 20.8816 16.128 20.6516C16.0326 20.4337 15.866 20.2547 15.6555 20.1438C15.4465 20.0348 15.1885 19.9803 14.8815 19.9803H14.22V23.1108ZM18.093 24.0003V19.0908H21.3435V19.9473H19.131V21.1173H21.1275V21.9723H19.131V24.0003H18.093Z" fill="white" />
    </svg>
);

const ImageFileIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
      <path d="M3 3C3 2.20435 3.31607 1.44129 3.87868 0.87868C4.44129 0.316071 5.20435 0 6 0L18 0L27 9V27C27 27.7956 26.6839 28.5587 26.1213 29.1213C25.5587 29.6839 24.7956 30 24 30H6C5.20435 30 4.44129 29.6839 3.87868 29.1213C3.31607 28.5587 3 27.7956 3 27V3Z" fill="var(--brand-primary, #C43A92)" />
      <path opacity="0.3" d="M18 0L27 9H21C20.2044 9 19.4413 8.68393 18.8787 8.12132C18.3161 7.55871 18 6.79565 18 6V0Z" fill="white" />
      <path d="M8.64682 19.0909H9.67432V22.5139C9.67432 22.8299 9.60307 23.1047 9.46057 23.3382C9.32012 23.5702 9.11639 23.7572 8.87332 23.8774C8.62282 24.0039 8.33132 24.0672 7.99882 24.0672C7.70332 24.0672 7.43482 24.0152 7.19332 23.9112C6.95976 23.8115 6.76128 23.6444 6.62332 23.4312C6.48282 23.2162 6.41307 22.9454 6.41407 22.6189H7.44682C7.45032 22.7484 7.47657 22.8594 7.52557 22.9519C7.57327 23.041 7.64566 23.1145 7.73407 23.1634C7.83221 23.2126 7.94085 23.237 8.05057 23.2347C8.17807 23.2347 8.28607 23.2077 8.37457 23.1537C8.46597 23.0952 8.53697 23.0097 8.57782 22.9092C8.62823 22.7837 8.65199 22.6491 8.64757 22.5139L8.64682 19.0909ZM10.5323 23.9997V19.0902H12.4688C12.8413 19.0902 13.1588 19.1614 13.4213 19.3039C13.6833 19.4444 13.8828 19.6402 14.0198 19.8912C14.1593 20.1402 14.2288 20.4277 14.2283 20.7537C14.2283 21.0802 14.1581 21.3679 14.0176 21.6169C13.8759 21.8673 13.6632 22.0701 13.4063 22.1997C13.1413 22.3387 12.8201 22.4082 12.4426 22.4082H11.2081V21.5757H12.2746C12.4746 21.5757 12.6393 21.5414 12.7688 21.4729C12.8941 21.4092 12.9963 21.308 13.0613 21.1834C13.1288 21.0507 13.1623 20.9033 13.1588 20.7544C13.1621 20.6061 13.1286 20.4592 13.0613 20.3269C12.9964 20.2034 12.894 20.1036 12.7688 20.0419C12.6378 19.9734 12.4716 19.9392 12.2701 19.9392H11.5703V23.9997H10.5323ZM14.9026 23.9997V19.0902H18.2101V19.9467H15.9406V21.1167H18.0406V21.9717H15.9406V23.1439H18.2206V23.9997H14.9026ZM22.2908 20.6772C22.2607 20.5672 22.2128 20.4628 22.1491 20.3682C22.024 20.1866 21.8402 20.0537 21.6286 19.9917C21.5097 19.9573 21.3864 19.9403 21.2626 19.9414C21.0111 19.9414 20.7906 20.0039 20.6011 20.1289C20.4045 20.2636 20.2513 20.4525 20.1601 20.6727C20.0551 20.9087 20.0023 21.1979 20.0018 21.5404C20.0018 21.8824 20.0538 22.1732 20.1578 22.4127C20.2613 22.6527 20.4083 22.8357 20.5988 22.9617C20.7888 23.0867 21.0133 23.1492 21.2723 23.1492C21.5073 23.1492 21.7078 23.1074 21.8738 23.0239C22.0418 22.9394 22.1696 22.8204 22.2571 22.6669C22.3471 22.5139 22.3921 22.3324 22.3921 22.1224L22.6021 22.1539H21.3368V21.3724H23.3918V21.9912C23.3918 22.4227 23.3006 22.7934 23.1181 23.1034C22.9392 23.4075 22.6782 23.655 22.3651 23.8174C22.0456 23.9839 21.6796 24.0669 21.2671 24.0664C20.8071 24.0664 20.4028 23.9652 20.0543 23.7627C19.7045 23.5574 19.4216 23.2553 19.2398 22.8927C19.0463 22.5152 18.9496 22.0677 18.9496 21.5502C18.9496 21.1522 19.0071 20.7972 19.1221 20.4852C19.2277 20.1889 19.3943 19.9181 19.6111 19.6902C19.8211 19.4732 20.0648 19.3077 20.3423 19.1937C20.6198 19.0802 20.9211 19.0234 21.2461 19.0234C21.5241 19.0234 21.7828 19.0642 22.0223 19.1457C22.2623 19.2257 22.4748 19.3392 22.6598 19.4862C22.8473 19.6337 22.9998 19.8087 23.1173 20.0112C23.2363 20.2122 23.3123 20.4342 23.3453 20.6772H22.2908Z" fill="white" />
    </svg>
);

const DocIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
      <path d="M3 3C3 2.20435 3.31607 1.44129 3.87868 0.87868C4.44129 0.316071 5.20435 0 6 0L18 0L27 9V27C27 27.7956 26.6839 28.5587 26.1213 29.1213C25.5587 29.6839 24.7956 30 24 30H6C5.20435 30 4.44129 29.6839 3.87868 29.1213C3.31607 28.5587 3 27.7956 3 27V3Z" fill="#2563EB" />
      <path opacity="0.3" d="M18 0L27 9H21C20.2044 9 19.4413 8.68393 18.8787 8.12132C18.3161 7.55871 18 6.79565 18 6V0Z" fill="white" />
      <path d="M9 12H21V14H9V12ZM9 16H17V18H9V16ZM9 20H13V22H9V20Z" fill="white" />
    </svg>
);

const FileIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
      <path d="M3 3C3 2.20435 3.31607 1.44129 3.87868 0.87868C4.44129 0.316071 5.20435 0 6 0L18 0L27 9V27C27 27.7956 26.6839 28.5587 26.1213 29.1213C25.5587 29.6839 24.7956 30 24 30H6C5.20435 30 4.44129 29.6839 3.87868 29.1213C3.31607 28.5587 3 27.7956 3 27V3Z" fill="#6B7280" />
      <path opacity="0.3" d="M18 0L27 9H21C20.2044 9 19.4413 8.68393 18.8787 8.12132C18.3161 7.55871 18 6.79565 18 6V0Z" fill="white" />
      <path d="M10.5 12H19.5V13H10.5V12Z" fill="white" />
      <path d="M10.5 15H16.5V16H10.5V15Z" fill="white" />
    </svg>
);

const EmptyDocIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="50" height="48" viewBox="0 0 50 48" fill="none" style={{ width: '56px', height: '56px' }}>
      <path
          d="M25 0C25.663 0.000141594 26.2988 0.263627 26.7675 0.7325L31.0375 5H42.5C44.413 4.99989 46.2538 5.73081 47.6456 7.04321C49.0375 8.35561 49.8753 10.1503 49.9875 12.06L50 12.5V30C50 31.9891 49.2098 33.8968 47.8033 35.3033C46.3968 36.7098 44.4891 37.5 42.5 37.5H40V40C40 41.9891 39.2098 43.8968 37.8033 45.3033C36.3968 46.7098 34.4891 47.5 32.5 47.5H7.5C5.51088 47.5 3.60322 46.7098 2.1967 45.3033C0.790177 43.8968 0 41.9891 0 40V17.5C0 15.5109 0.790177 13.6032 2.1967 12.1967C3.60322 10.7902 5.51088 10 7.5 10H10V7.5C10 5.51088 10.7902 3.60322 12.1967 2.1967C13.6032 0.790177 15.5109 0 17.5 0H25ZM10 15H7.5C6.83696 15 6.20107 15.2634 5.73223 15.7322C5.26339 16.2011 5 16.837 5 17.5V40C5 40.663 5.26339 41.2989 5.73223 41.7678C6.20107 42.2366 6.83696 42.5 7.5 42.5H32.5C33.163 42.5 33.7989 42.2366 34.2678 41.7678C34.7366 41.2989 35 40.663 35 40V37.5H17.5C15.5109 37.5 13.6032 36.7098 12.1967 35.3033C10.7902 33.8968 10 31.9891 10 30V15Z"
          fill="#CDACFF"
      />
    </svg>
);

const DownloadIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" />
      <polyline points="7,10 12,15 17,10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
);

export const BreadcrumbIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none">
      <g clipPath="url(#clip0_962_38006)">
        <path d="M6.75 4.5L11.25 9L6.75 13.5" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <defs>
        <clipPath id="clip0_962_38006">
          <rect width="18" height="18" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

export const AddAgentIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clipPath="url(#clip0_962_38012)">
        <path d="M10 4.16675V15.8334" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4.16797 10H15.8346" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <defs>
        <clipPath id="clip0_962_38012">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

export const AddDocumentIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clipPath="url(#clip0_962_38018)">
        <path
            d="M5.83452 15C4.79475 15 3.79756 14.6049 3.06234 13.9017C2.32711 13.1984 1.91406 12.2446 1.91406 11.25C1.91406 10.2554 2.32711 9.30161 3.06234 8.59835C3.79756 7.89509 4.79475 7.5 5.83452 7.5C6.08009 6.40598 6.79849 5.44457 7.83167 4.82726C8.34326 4.5216 8.91672 4.30962 9.51933 4.20343C10.1219 4.09723 10.7419 4.0989 11.3438 4.20833C11.9457 4.31777 12.5177 4.53283 13.0273 4.84123C13.5368 5.14964 13.9739 5.54535 14.3135 6.00577C14.6531 6.4662 14.8886 6.98232 15.0066 7.52466C15.1246 8.06701 15.1228 8.62496 15.0012 9.16667H15.8345C16.6081 9.16667 17.3499 9.47396 17.8969 10.0209C18.4439 10.5679 18.7512 11.3098 18.7512 12.0833C18.7512 12.8569 18.4439 13.5987 17.8969 14.1457C17.3499 14.6927 16.6081 15 15.8345 15H15.0012"
            stroke="#454545"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path d="M7.5 12.5L10 10L12.5 12.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10 10V17.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <defs>
        <clipPath id="clip0_962_38018">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

export const ThreeDotsIcon = () => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        className="stroke-neutral-500 hover:stroke-purple-700 transition-colors cursor-pointer"
    >
      <path
          d="M12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13Z"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
      />
      <path
          d="M19 13C19.2652 13 19.5196 12.8946 19.7071 12.7071C19.8946 12.5196 20 12.2652 20 12C20 11.7348 19.8946 11.4804 19.7071 11.2929C19.5196 11.1054 19.2652 11 19 11C18.7348 11 18.4804 11.1054 18.2929 11.2929C18.1054 11.4804 18 11.7348 18 12C18 12.2652 18.1054 12.5196 18.2929 12.7071C18.4804 12.8946 18.7348 13 19 13Z"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
      />
      <path
          d="M5 13C5.26522 13 5.51957 12.8946 5.70711 12.7071C5.89464 12.5196 6 12.2652 6 12C6 11.7348 5.89464 11.4804 5.70711 11.2929C5.51957 11.1054 5.26522 11 5 11C4.73478 11 4.48043 11.1054 4.29289 11.2929C4.10536 11.4804 4 11.7348 4 12C4 12.2652 4.10536 12.5196 4.29289 12.7071C4.48043 12.8946 4.73478 13 5 13Z"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
      />
    </svg>
);

const SendButtonIcon = () => (
    <div className="w-6 h-6 relative">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M22 2L11 13" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
);

const ModelIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clipPath="url(#clip0_1084_1631)">
        <path
            d="M10.832 5.83333C11.2655 5.7185 11.6882 5.56626 12.0954 5.37833C12.8545 5.01333 13.3404 4.5325 13.7095 3.76833C13.882 3.41167 14.0279 2.995 14.1654 2.5C14.3029 2.99583 14.4487 3.4125 14.6212 3.7675C14.9904 4.5325 15.4762 5.01333 16.2354 5.37833C16.5904 5.54917 17.0062 5.695 17.4987 5.83333C17.0652 5.94843 16.6425 6.10095 16.2354 6.28917C15.4762 6.65417 14.9904 7.135 14.6212 7.89917C14.4315 8.30714 14.279 8.73135 14.1654 9.16667C14.0279 8.67167 13.882 8.25417 13.7095 7.89917C13.3404 7.13417 12.8545 6.65417 12.0954 6.28917C11.6887 6.09975 11.2659 5.94719 10.832 5.83333Z"
            stroke="#595959"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M2.5 11.6666C2.9648 11.5378 3.42408 11.3899 3.87667 11.2233C5.995 10.4291 7.0875 9.35825 7.89 7.21825C8.05786 6.76326 8.20578 6.30115 8.33333 5.83325C8.46089 6.30115 8.60881 6.76326 8.77667 7.21825C9.57917 9.35742 10.6725 10.4291 12.79 11.2233C13.2067 11.3788 13.6656 11.5266 14.1667 11.6666C13.7019 11.7953 13.2426 11.9432 12.79 12.1099C10.6717 12.9041 9.57833 13.9749 8.77667 16.1149C8.60881 16.5699 8.46089 17.032 8.33333 17.4999C8.20578 17.032 8.05786 16.5699 7.89 16.1149C7.0875 13.9749 5.99417 12.9041 3.87667 12.1099C3.42408 11.9432 2.9648 11.7953 2.5 11.6666Z"
            stroke="#595959"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id="clip0_1084_1631">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

const ChevronDownIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clipPath="url(#clip0_1084_1636)">
        <path d="M5 7.5L10 12.5L15 7.5" stroke="#262626" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <defs>
        <clipPath id="clip0_1084_1636">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

const PlusIconChat = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clipPath="url(#clip0_1084_1640)">
        <path d="M10 4.16675V15.8334" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4.16797 10H15.8346" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <defs>
        <clipPath id="clip0_1084_1640">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
);



const HistoryIcon = ({ isActive = false }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
      <g clipPath="url(#clip0_962_38040)">
        <path
            d="M12 8V12L14 14"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M3.05078 11.0001C3.27487 8.80013 4.30105 6.75968 5.93351 5.26803C7.56598 3.77639 9.69048 2.93795 11.9017 2.9127C14.1128 2.88744 16.2559 3.67713 17.922 5.1311C19.5882 6.58507 20.6607 8.60155 20.935 10.7958C21.2092 12.99 20.6661 15.2085 19.4091 17.0278C18.1522 18.8472 16.2694 20.1401 14.1201 20.6599C11.9707 21.1797 9.70519 20.89 7.75578 19.8461C5.80636 18.8022 4.3095 17.0772 3.55078 15.0001M3.05078 20.0001V15.0001H8.05078"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id="clip0_962_38040">
          <rect width="24" height="24" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

const AgentsIcon = ({ isActive = false }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
      <g clipPath="url(#clip0_962_38046)">
        <path
            d="M15.5 13C14.5717 13 13.6815 13.3687 13.0251 14.0251C12.3687 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 12.3687 19.3185 13.0251 19.9749C13.6815 20.6313 14.5717 21 15.5 21C16.4283 21 17.3185 20.6313 17.9749 19.9749C18.6313 19.3185 19 18.4283 19 17.5V15.7"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M8.5 13C9.42826 13 10.3185 13.3687 10.9749 14.0251C11.6313 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 11.6313 19.3185 10.9749 19.9749C10.3185 20.6313 9.42826 21 8.5 21C7.57174 21 6.6815 20.6313 6.02513 19.9749C5.36875 19.3185 5 18.4283 5 17.5V15.7"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.4283 9 17.5 9H17"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M19 9.3V6.5C19 5.57174 18.6313 4.6815 17.9749 4.02513C17.3185 3.36875 16.4283 3 15.5 3C14.5717 3 13.6815 3.36875 13.0251 4.02513C12.3687 4.6815 12 5.57174 12 6.5"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M6.5 16C5.57174 16 4.6815 15.6313 4.02513 14.9749C3.36875 14.3185 3 13.4283 3 12.5C3 11.5717 3.36875 10.6815 4.02513 10.0251C4.6815 9.36875 5.57174 9 6.5 9H7"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M5 9.3V6.5C5 5.57174 5.36875 4.6815 6.02513 4.02513C6.6815 3.36875 7.57174 3 8.5 3C9.42826 3 10.3185 3.36875 10.9749 4.02513C11.6313 4.6815 12 5.57174 12 6.5V16.5"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id="clip0_962_38046">
          <rect width="24" height="24" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

const DocumentsIcon = ({ isActive = false }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
      <g clipPath="url(#clip0_962_38056)">
        <path
            d="M15 3V7C15 7.26522 15.1054 7.51957 15.2929 7.70711C15.4804 7.89464 15.7348 8 16 8H20"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M18 17H11C10.4696 17 9.96086 16.7893 9.58579 16.4142C9.21071 16.0391 9 15.5304 9 15V5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H15L20 8V15C20 15.5304 19.7893 16.0391 19.4142 16.4142C19.0391 16.7893 18.5304 17 18 17Z"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M16 17V19C16 19.5304 15.7893 20.0391 15.4142 20.4142C15.0391 20.7893 14.5304 21 14 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V9C5 8.46957 5.21071 7.96086 5.58579 7.58579C5.96086 7.21071 6.46957 7 7 7H9"
            stroke={isActive ? "var(--brand-primary, #C43A92)" : "#595959"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id="clip0_962_38056">
          <rect width="24" height="24" fill="white" />
        </clipPath>
      </defs>
    </svg>
);

const ToolsMenuPopover: React.FC<{
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  webSearch: boolean;
  setWebSearch: (v: boolean) => void;
  codeIntegrator: boolean;
  setCodeIntegrator: (v: boolean) => void;
  enableWorkspaceFiles: boolean;
  setEnableWorkspaceFiles: (v: boolean) => void;
}> = ({ fileInputRef, webSearch, setWebSearch, codeIntegrator, setCodeIntegrator, enableWorkspaceFiles, setEnableWorkspaceFiles }) => {
  const t = getWorkspaceTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const [buttonRect, setButtonRect] = useState<DOMRect | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Update position on scroll and resize
  useEffect(() => {
    if (!isOpen || !buttonRef.current) return;

    const updatePosition = () => {
      if (buttonRef.current) {
        setButtonRect(buttonRef.current.getBoundingClientRect());
      }
    };

    // Initial position
    updatePosition();

    // Update on scroll and resize
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
          popoverRef.current &&
          !popoverRef.current.contains(event.target as Node) &&
          buttonRef.current &&
          !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
    setIsOpen(false);
  };

  return (
      <div className="relative">
        <div
            ref={buttonRef}
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 bg-[#FAFAFA] rounded-full cursor-pointer hover:bg-neutral-100 transition-colors"
        >
          <PlusIconChat />
        </div>

        {isOpen && buttonRect && createPortal(
            <div
                ref={popoverRef}
                className="fixed z-50"
                style={{
                  top: buttonRect.bottom + 8,
                  left: buttonRect.left,
                  transform: 'translateX(0)',
                }}
            >
              <div className="p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 inline-flex flex-col justify-start items-start gap-3">
                <div className="self-stretch flex flex-col justify-start items-start gap-1" style={{ maxHeight: "calc(4 * 52px + 3 * 4px)", overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "#E4E4E7 transparent" }}>                  <div
                      onClick={handleUploadClick}
                      className="w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors hover:bg-neutral-50"
                  >
                    <div className="w-5 h-5 justify-center items-center flex">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <path d="M10.22 4.28553L4.8033 9.7022C4.47178 10.0337 4.28553 10.4834 4.28553 10.9522C4.28553 11.421 4.47178 11.8707 4.8033 12.2022C5.13482 12.5337 5.58446 12.72 6.0533 12.72C6.52214 12.72 6.97178 12.5337 7.3033 12.2022L12.72 6.78553C13.383 6.12249 13.7555 5.22322 13.7555 4.28553C13.7555 3.34785 13.383 2.44858 12.72 1.78553C12.0569 1.12249 11.1576 0.75 10.22 0.75C9.28229 0.75 8.38301 1.12249 7.71997 1.78553L2.3033 7.2022C1.30874 8.19676 0.75 9.54568 0.75 10.9522C0.75 12.3587 1.30874 13.7076 2.3033 14.7022C3.29786 15.6968 4.64678 16.2555 6.0533 16.2555C7.45982 16.2555 8.80874 15.6968 9.8033 14.7022L15.22 9.28553" />
                        <path d="M10 5.83337V14.1667" stroke="#525252" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M5.83301 10H14.1663" stroke="#525252" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div className="text-neutral-600 text-sm font-medium font-['Inter'] leading-tight">{t.uploadFileAction}</div>
                  </div>

                  <div
                      onClick={() => {
                        setWebSearch(!webSearch);
                        setIsOpen(false);
                      }}
                      className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${webSearch ? "bg-[#FFF0F5]" : "hover:bg-neutral-50"
                      }`}
                  >
                    <div className="w-5 h-5 flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <g clipPath="url(#clip0_web)">
                          <path
                              d="M2.5 10C2.5 10.9849 2.69399 11.9602 3.0709 12.8701C3.44781 13.7801 4.00026 14.6069 4.6967 15.3033C5.39314 15.9997 6.21993 16.5522 7.12987 16.9291C8.03982 17.306 9.01509 17.5 10 17.5C10.9849 17.5 11.9602 17.306 12.8701 16.9291C13.7801 16.5522 14.6069 15.9997 15.3033 15.3033C15.9997 14.6069 16.5522 13.7801 16.9291 12.8701C17.306 11.9602 17.5 10.9849 17.5 10C17.5 8.01088 16.7098 6.10322 15.3033 4.6967C13.8968 3.29018 11.9891 2.5 10 2.5C8.01088 2.5 6.10322 3.29018 4.6967 4.6967C3.29018 6.10322 2.5 8.01088 2.5 10Z"
                              stroke={webSearch ? "var(--brand-primary, #C43A92)" : "#525252"}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                          />
                          <path
                              d="M3 7.5H17"
                              stroke={webSearch ? "var(--brand-primary, #C43A92)" : "#525252"}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                          />
                          <path
                              d="M3 12.5H17"
                              stroke={webSearch ? "var(--brand-primary, #C43A92)" : "#525252"}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                          />
                          <path
                              d="M9.58176 2.5C8.17787 4.74968 7.43359 7.34822 7.43359 10C7.43359 12.6518 8.17787 15.2503 9.58176 17.5"
                              stroke={webSearch ? "var(--brand-primary, #C43A92)" : "#525252"}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                          />
                          <path
                              d="M10.418 2.5C11.8219 4.74968 12.5661 7.34822 12.5661 10C12.5661 12.6518 11.8219 15.2503 10.418 17.5"
                              stroke={webSearch ? "var(--brand-primary, #C43A92)" : "#525252"}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                          />
                        </g>
                        <defs>
                          <clipPath id="clip0_web">
                            <rect width="20" height="20" fill="white" />
                          </clipPath>
                        </defs>
                      </svg>
                    </div>

                    <span
                        className={`text-sm font-medium ${webSearch ? "text-[var(--brand-primary)]" : "text-zinc-600"
                        }`}
                    >
                  {t.webSearchLabel}
                </span>
                  </div>


                  <div
                      onClick={() => { setCodeIntegrator(!codeIntegrator); setIsOpen(false); }}
                      className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${codeIntegrator ? "bg-[#FFF0F5]" : "hover:bg-neutral-50"}`}
                  >
                    <div className="w-5 h-5 justify-center items-center flex">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <path d="M5.83301 14.1666L1.66634 9.99996L5.83301 5.83329" stroke={codeIntegrator ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M14.167 5.83329L18.3337 9.99996L14.167 14.1666" stroke={codeIntegrator ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M11.6663 3.33329L8.33301 16.6666" stroke={codeIntegrator ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div style={{ color: codeIntegrator ? "var(--brand-primary, #C43A92)" : "var(--app-text-secondary, #525252)" }} className="text-sm font-medium font-['Inter'] leading-tight">{t.codeInterpreterLabel}</div>
                  </div>
                  <div
                      onClick={() => { setEnableWorkspaceFiles(!enableWorkspaceFiles); setIsOpen(false); }}
                      className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${enableWorkspaceFiles ? "bg-[#FFF0F5]" : "hover:bg-neutral-50"}`}
                  >
                    <div className="w-5 h-5 justify-center items-center flex">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <path d="M2.5 5.83301V14.1663C2.5 14.6087 2.67559 15.0329 2.98816 15.3455C3.30072 15.6581 3.72464 15.8337 4.16667 15.8337H15.8333C16.2754 15.8337 16.6993 15.6581 17.0118 15.3455C17.3244 15.0329 17.5 14.6087 17.5 14.1663V5.83301C17.5 5.39098 17.3244 4.96706 17.0118 4.65449C16.6993 4.34193 16.2754 4.16634 15.8333 4.16634H4.16667C3.72464 4.16634 3.30072 4.34193 2.98816 4.65449C2.67559 4.96706 2.5 5.39098 2.5 5.83301Z" stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M13.3337 8.33301H6.66699" stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M13.3337 11.667H6.66699" stroke={enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "#525252"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div style={{ color: enableWorkspaceFiles ? "var(--brand-primary, #C43A92)" : "var(--app-text-secondary, #525252)" }} className="text-sm font-medium font-['Inter'] leading-tight">{t.workspaceFilesLabel}</div>
                  </div>
                </div>
              </div>
            </div>,
            document.body
        )}
      </div>
  );
};

// Composant pour le menu de sélection de modèle
// Composant pour le menu de sélection de modèle – CHARGEMENT DYNAMIQUE DEPUIS LE BACKEND
const ModelSelectPopover: React.FC<{
  selectedModelId: string | null;
  setSelectedModelId: (id: string | null) => void;
  selectedModelName: string;
  setSelectedModelName: (name: string) => void;
  userId?: string;
}> = ({
        selectedModelId,
        setSelectedModelId,
        selectedModelName,
        setSelectedModelName,
        userId,
      }) => {
  const t = getWorkspaceTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const [llms, setLlms] = useState<LLM[]>([]);
  const [loading, setLoading] = useState(true);
  const buttonRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [buttonPosition, setButtonPosition] = useState<{ top: number; left: number } | null>(null);

  // Load LLMs
  useEffect(() => {
    const load = async () => {
      try {
        if (!userId) return;
        setLoading(true);
        const data = await getLLMs();
        const models = data.llms || [];
        setLlms(models);

        const def = await getUserEffectiveDefault(userId);
        console.log("def", def);
        const defaultId = def.model;
        setSelectedModelId(defaultId);
        const defaultModel = models.find((m) => m.id === defaultId);
        setSelectedModelName(defaultModel?.name || defaultId || t.modelUnknown);
      } catch (err) {
        console.error("Erreur chargement modèles :", err);
        toast.error(t.genericError);
        setSelectedModelName(t.modelError);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [setSelectedModelId, setSelectedModelName, userId]);

  // Update position on scroll/resize when popover is open
  useEffect(() => {
    if (!isOpen || !buttonRef.current) return;

    const updatePosition = () => {
      const rect = buttonRef.current!.getBoundingClientRect();
      setButtonPosition({
        top: rect.bottom + 8,
        left: rect.left
      });
    };

    // Initial position
    updatePosition();

    // Update on scroll and resize
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
          popoverRef.current &&
          !popoverRef.current.contains(event.target as Node) &&
          buttonRef.current &&
          !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleModelSelect = async (modelId: string, modelName: string) => {
    setSelectedModelId(modelId);
    setSelectedModelName(modelName);
    setIsOpen(false);
    try {
      await setDefaultLLM({
        model: modelId,
        scope: "global",
        scope_id: "global"
      });
      toast.success(`${t.modelChanged} ${modelName}`);
    } catch (err) {
      toast.error(t.modelChangeError);
    }
  };

  return (
      <div className="relative">
        <div
            ref={buttonRef}
            onClick={() => setIsOpen(!isOpen)}
            className="flex items-center gap-2 px-3 py-2 bg-[#FAFAFA] rounded-2xl cursor-pointer hover:bg-neutral-100 transition-colors"
            style={{ border: "1px solid var(--app-border, #E4E4E7)" }}
        >
          <ModelIcon />
          <span className="text-sm font-medium text-[#262626]">
            {loading ? "Chargement..." : selectedModelName}
          </span>
          <ChevronDownIcon />
        </div>

        {isOpen && buttonPosition &&
            createPortal(
                <>
                  <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsOpen(false)}
                  />
                  <div
                      ref={popoverRef}
                      className="fixed z-50 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300"
                      style={{
                        width: "260px",
                        padding: "12px",
                        top: buttonPosition.top,
                        left: buttonPosition.left,
                      }}
                  >
                    <div className="self-stretch flex flex-col justify-start items-start gap-1 model-list-scroll" style={{ maxHeight: "calc(4 * 52px + 3 * 4px)", overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "#E4E4E7 transparent" }}>                      {loading ? (
                          <div className="w-full p-4 text-center text-neutral-500">{t.modelsLoading}</div>
                      ) : llms.length === 0 ? (
                          <div className="w-full p-4 text-center text-neutral-500">{t.modelsNone}</div>
                      ) : (
                          llms.map((model) => {
                            const icon = getModelIcon(model);
                            return (
                                <div
                                    key={model.id}
                                    onClick={() => handleModelSelect(model.id, model.name || model.id)}
                                    className={`w-full p-2 rounded-lg flex items-center gap-2 cursor-pointer transition-colors ${selectedModelId === model.id ? "bg-[#FFF7F0]" : "hover:bg-neutral-50"
                                    }`}
                                >
                                  <div
                                      style={{
                                        width: 20,
                                        height: 20,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                        color: icon.color,
                                      }}
                                  >
                                    {icon.node}
                                  </div>
                                  <span
                                      className={`text-sm font-medium ${selectedModelId === model.id ? "text-[var(--brand-primary)]" : "text-zinc-700"
                                      }`}
                                  >
                            {model.name || model.id}
                          </span>
                                </div>
                            );
                          })
                      )}
                    </div>
                  </div>
                </>,
                document.body
            )}
      </div>
  );
};
const FileMenuPopover: React.FC<{
  file: WorkspaceFile;
  onDownload: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}> = ({ file, onDownload, onDelete, isDeleting }) => {
  const t = getWorkspaceTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [buttonPosition, setButtonPosition] = useState<{ top: number; left: number } | null>(null);

  // Update position on scroll/resize when popover is open
  useEffect(() => {
    if (!isOpen || !buttonRef.current) return;

    const updatePosition = () => {
      const rect = buttonRef.current!.getBoundingClientRect();
      setButtonPosition({
        top: rect.bottom + 4,
        left: rect.right - 160 // Align right edge with button
      });
    };

    // Initial position
    updatePosition();

    // Update on scroll and resize
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
          popoverRef.current &&
          !popoverRef.current.contains(event.target as Node) &&
          buttonRef.current &&
          !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
      <div style={{ position: "relative", display: "inline-block" }}>
        <button
            ref={buttonRef}
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(!isOpen);
            }}
            style={{
              background: "none",
              border: "none",
              padding: "4px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
        >
          <div style={{ display: "flex", gap: 4, rotate: "90deg" }}>
            <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
            <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
            <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
          </div>
        </button>

        {isOpen && buttonPosition &&
            createPortal(
                <>
                  <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsOpen(false)}
                      style={{ zIndex: 9998 }}
                  />
                  <div
                      ref={popoverRef}
                      className="fixed z-50 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden"
                      style={{
                        width: "160px",
                        top: buttonPosition.top,
                        left: buttonPosition.left,
                        zIndex: 9999,
                      }}
                  >
                    <button
                        onClick={() => {
                          onDownload();
                          setIsOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "12px 16px",
                          background: "none",
                          border: "none",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          color: "var(--app-text-secondary, #52525B)",
                          cursor: "pointer",
                          fontSize: 14,
                          fontFamily: "'Inter', sans-serif",
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "var(--app-hover, #FAFAFA)"}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                    >
                      <DownloadIcon />
                      Télécharger
                    </button>
                    <button
                        onClick={() => {
                          onDelete();
                          setIsOpen(false);
                        }}
                        disabled={isDeleting}
                        style={{
                          width: "100%",
                          padding: "12px 16px",
                          background: "none",
                          border: "none",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          color: isDeleting ? "#9CA3AF" : "#DC2626",
                          cursor: isDeleting ? "not-allowed" : "pointer",
                          fontSize: 14,
                          fontFamily: "'Inter', sans-serif",
                        }}
                        onMouseEnter={(e) => {
                          if (!isDeleting) {
                            e.currentTarget.style.backgroundColor = "#FEF2F2";
                          }
                        }}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                    >
                      <IconTrash size={16} />
                      {isDeleting ? t.deletingAction : t.deleteAction}
                    </button>
                  </div>
                </>,
                document.body
            )}
      </div>
  );
};
const AgentMenuPopover: React.FC<{
  agent: Agent;
  onEdit: () => void;
  onDelete: () => void;
  onOpenConversation?: () => void;
}> = ({ agent, onEdit, onDelete, onOpenConversation }) => {
  const t = getWorkspaceTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [buttonPosition, setButtonPosition] = useState<{ top: number; left: number } | null>(null);

  // Update position on scroll/resize when popover is open
  useEffect(() => {
    if (!isOpen || !buttonRef.current) return;

    const updatePosition = () => {
      const rect = buttonRef.current!.getBoundingClientRect();
      setButtonPosition({
        top: rect.bottom + 8,
        left: rect.right - 160 // Align right edge with button
      });
    };

    // Initial position
    updatePosition();

    // Update on scroll and resize
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
          popoverRef.current &&
          !popoverRef.current.contains(event.target as Node) &&
          buttonRef.current &&
          !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
      <div style={{ position: "relative" }}>
        {/* Bouton trois points ultra minimaliste */}
        <div
            ref={buttonRef}
            className="flex flex-col items-center justify-center gap-1 cursor-pointer p-1"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(!isOpen);
            }}
        >
          <div className="w-1 h-1 bg-gray-400 rounded-full" />
          <div className="w-1 h-1 bg-gray-400 rounded-full" />
          <div className="w-1 h-1 bg-gray-400 rounded-full" />
        </div>

        {isOpen && buttonPosition &&
            createPortal(
                <>
                  <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsOpen(false)}
                      style={{ zIndex: 9998 }}
                  />
                  <div
                      ref={popoverRef}
                      className="fixed z-50 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden"
                      style={{
                        width: "200px",
                        top: buttonPosition.top,
                        left: buttonPosition.left,
                        zIndex: 9999,
                      }}
                  >
                    {onOpenConversation && (
                        <button
                            onClick={() => {
                              onOpenConversation();
                              setIsOpen(false);
                            }}
                            className="w-full px-4 py-3 flex items-center gap-3 text-gray-700 hover:bg-gray-50 transition-colors text-sm"
                        >
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ marginRight: "4px" }}>
                            <path d="M8 3.33337V12.6667" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3.33301 8H12.6663" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          {t.openConversation}
                        </button>
                    )}

                    <button
                        onClick={() => {
                          onEdit();
                          setIsOpen(false);
                        }}
                        className="w-full px-4 py-3 flex items-center gap-3 text-gray-700 hover:bg-gray-50 transition-colors text-sm"
                    >
                      <IconPencil size={16} />
                      {t.editAction}
                    </button>

                    <button
                        onClick={() => {
                          onDelete();
                          setIsOpen(false);
                        }}
                        className="w-full px-4 py-3 flex items-center gap-3 text-red-600 hover:bg-red-50 transition-colors text-sm"
                    >
                      <IconTrash size={16} />
                      {t.deleteAction}
                    </button>
                  </div>
                </>,
                document.body
            )}
      </div>
  );
};
const getFileIcon = (contentType: string | undefined, filename: string) => {
  const type = contentType?.toLowerCase() || '';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (type.includes('pdf') || ext === 'pdf') return <PDFIcon />;
  if (type.includes('image') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return <ImageFileIcon />;
  if (type.includes('word') || ['doc', 'docx'].includes(ext)) return <DocIcon />;
  return <FileIcon />;
};

const formatFileSize = (bytes: number | undefined | null): string => {
  console.log('Bytes received:', bytes); // Debug

  if (!bytes || bytes === 0 || bytes === null || bytes === undefined) {
    return '0 B';
  }

  // Convertir en KB
  const kb = bytes / 1024;

  // Si moins de 1 KB, afficher en bytes
  if (kb < 1) return `${bytes} B`;

  // Si moins de 1024 KB, afficher en KB avec 0 ou 1 décimale
  if (kb < 1024) {
    return kb % 1 === 0 ? `${Math.floor(kb)} KB` : `${kb.toFixed(1)} KB`;
  }

  // Convertir en MB
  const mb = kb / 1024;

  // Si moins de 1024 MB, afficher en MB avec 1 ou 2 décimales
  if (mb < 1024) {
    return mb < 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
  }

  // Convertir en GB
  const gb = mb / 1024;

  // Si moins de 1024 GB, afficher en GB avec 1 ou 2 décimales
  if (gb < 1024) {
    return gb < 10 ? `${gb.toFixed(1)} GB` : `${gb.toFixed(2)} GB`;
  }

  // Convertir en TB (pour les très gros fichiers)
  const tb = gb / 1024;
  return tb < 10 ? `${tb.toFixed(1)} TB` : `${tb.toFixed(2)} TB`;
};

const formatDate = (iso: string): string => {
  try {
    return new Date(iso).toLocaleDateString('fr-FR');
  } catch {
    return iso;
  }
};

interface AgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName: string;
  userId: string;
  onAgentCreated: (agent: Agent) => void;
  onAgentUpdated: (agent: Agent) => void;
  editingAgent: Agent | null;
}

const AgentModal: React.FC<AgentModalProps> = ({
                                                 isOpen,
                                                 onClose,
                                                 workspaceId,
                                                 workspaceName,
                                                 userId,
                                                 onAgentCreated,
                                                 onAgentUpdated,
                                                 editingAgent,
                                               }) => {
  const t = getWorkspaceTranslations();
  const [agent, setAgent] = useState<AgentConfig>({
    name: "",
    description: "",
    basePrompt: "",
    temperature: 0.7,
    workspaceId,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Vérifier si les champs requis sont remplis
  const isFormValid = agent.name.trim() !== "" && agent.basePrompt.trim() !== "";

  useEffect(() => {
    if (editingAgent) {
      setAgent({
        name: editingAgent.name,
        description: editingAgent.description,
        basePrompt: editingAgent.basePrompt,
        temperature: editingAgent.temperature,
        workspaceId: editingAgent.workspaceId,
      });
    } else {
      setAgent({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        workspaceId,
      });
    }
  }, [editingAgent, workspaceId, isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setAgent((prev) => ({
      ...prev,
      [name]: name === "temperature" ? parseFloat(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingAgent) {
        const updated = await updateAgent(Number(editingAgent.id), {
          name: agent.name,
          description: agent.description,
          basePrompt: agent.basePrompt,
          temperature: agent.temperature,
          workspaceId: agent.workspaceId,
        });
        toast.success(t.editAgentTitle);
        onAgentUpdated({ ...editingAgent, ...updated });
      } else {
        const res = await createAgent({ ...agent, userId });
        toast.success(t.createAgentTitle);
        onAgentCreated(res);
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.message || t.genericError);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
      <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/40"
          onClick={onClose}
      >
        <div
            className="w-[480px] px-6 py-5 bg-white rounded-2xl shadow-[0px_0px_20px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 flex flex-col gap-8"
            onClick={(e) => e.stopPropagation()}
        >
          {/* Header avec X gris */}
          <div className="self-stretch flex items-center justify-between">
            <div className="text-neutral-800 text-2xl font-semibold font-['Inter']">
              {editingAgent ? t.editAgentTitle : t.createAgentTitle}
            </div>
            <button
                onClick={onClose}
                className="text-gray-500 hover:text-gray-700 transition-colors"
            >
              <IconX size={24} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="self-stretch flex flex-col gap-4">
            {/* Nom */}
            <div className="self-stretch flex flex-col gap-3">
              <div className="self-stretch flex items-center gap-1">
              <span className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                {t.agentNameLabel}
              </span>
                <span className="text-red-400 text-sm font-medium font-['Inter'] leading-5">*</span>
              </div>
              <input
                  type="text"
                  name="name"
                  value={agent.name}
                  onChange={handleChange}
                  required
                  placeholder={t.agentNamePlaceholder}
                  className="self-stretch h-11 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Description */}
            <div className="self-stretch flex flex-col gap-3">
              <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                {t.agentDescriptionLabel}
              </div>
              <textarea
                  name="description"
                  value={agent.description}
                  onChange={handleChange}
                  rows={4}
                  placeholder={t.agentDescriptionPlaceholder}
                  className="self-stretch min-h-20 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] resize-none text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Invite système */}
            <div className="self-stretch flex flex-col gap-3">
              <div className="flex items-center gap-1">
              <span className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                {t.basePromptLabel}
              </span>
                <span className="text-red-400 text-sm font-medium font-['Inter'] leading-5">*</span>
              </div>
              <textarea
                  name="basePrompt"
                  value={agent.basePrompt}
                  onChange={handleChange}
                  required
                  rows={4}
                  placeholder={t.basePromptPlaceholder}
                  className="self-stretch min-h-20 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] resize-none text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Workspace */}
            <div className="self-stretch flex flex-col gap-3">
              <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                {t.workspaceLabel}
              </div>
              <div className="self-stretch h-11 px-2 py-3 bg-neutral-100 rounded-xl outline outline-[0.50px] outline-zinc-300 flex items-center">
                <div className="text-neutral-400 text-sm font-medium font-['Inter'] leading-4">
                  {workspaceName || t.workspaceFallback}
                </div>
              </div>
            </div>

            {/* Créativité */}
            <div className="self-stretch flex flex-col gap-3">
              <div className="self-stretch flex items-center justify-between">
                <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                  {t.creativityLabel}
                </div>
                <div className="text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                  {agent.temperature.toFixed(1)}
                </div>
              </div>
              <div className="self-stretch h-5 bg-neutral-100 rounded-full relative overflow-hidden">
                {/* Barre mauve */}
                <div
                    className="absolute inset-y-0 left-0 bg-[var(--brand-primary)] rounded-full transition-all duration-200"
                    style={{ width: `${agent.temperature * 100}%` }}
                />
                {/* Cercle blanc - aligné exactement sur la ligne mauve */}
                <div
                    className="absolute top-1/2 -translate-y-1/2 w-8 h-8 bg-white rounded-full shadow-[0px_0px_4px_0px_rgba(0,0,0,0.25)] pointer-events-none transition-all duration-200"
                    style={{
                      left: `calc(${agent.temperature * 100}% - 16px)`,
                    }}
                />
                {/* Input invisible pour le drag */}
                <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    name="temperature"
                    value={agent.temperature}
                    onChange={handleChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
              </div>
            </div>

            {/* Boutons - MODIFIÉS */}
            <div className="self-stretch flex gap-3">
              <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 px-4 py-3 bg-neutral-50 rounded-2xl outline outline-[0.50px] outline-offset-[-0.25px] outline-zinc-300 flex justify-center items-center text-zinc-700 text-base font-semibold font-['Inter'] transition-all duration-200 hover:bg-neutral-100"
                  style={{ borderRadius: "16px" }}
              >
                {t.cancelAction}
              </button>
              <button
                  type="submit"
                  disabled={isSubmitting || !isFormValid}
                  className="flex-1 px-4 py-3 rounded-2xl flex justify-center items-center text-white text-base font-semibold font-['Inter'] disabled:opacity-50 transition-all duration-200"
                  style={{
                    borderRadius: "16px",
                    backgroundColor: isFormValid ? "var(--brand-primary, #C43A92)" : "var(--brand-primary, #C43A92)",
                    opacity: isFormValid ? 1 : 0.5
                  }}
              >
                {isSubmitting ? t.submitting : editingAgent ? t.saveAgent : t.createAgentAction}
              </button>
            </div>
          </form>
        </div>
      </div>,
      document.body
  );
};
interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace | null;
  userId: string;
  onWorkspaceUpdated: (w: Workspace) => void;
}

const WorkspaceEditModal: React.FC<WorkspaceModalProps> = ({ isOpen, onClose, workspace, userId, onWorkspaceUpdated }) => {
  const t = getWorkspaceTranslations();
  const [form, setForm] = useState({ name: "", description: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (workspace) setForm({ name: workspace.name, description: workspace.description || "" });
  }, [workspace, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setIsSubmitting(true);
    try {
      const updated = await updateWorkspace(workspace.id, { name: form.name, description: form.description, user_id: userId });
      toast.success(t.workspaceUpdated);
      onWorkspaceUpdated(updated);
      onClose();
    } catch (err: any) {
      toast.error(err.message || t.genericError);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !workspace) return null;

  return createPortal(
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
        <div style={{ width: 480, padding: "20px 24px", background: "var(--app-surface, white)", boxShadow: "0px 0px 20px rgba(0,0,0,0.1)", borderRadius: 16, border: "1px solid var(--app-border, #D9D9D9)" }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
            <span style={{ color: "var(--app-text, #262626)", fontSize: 24, fontWeight: 600, fontFamily: "Inter" }}>{t.editWorkspaceTitle}</span>
            <button style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }} onClick={onClose}>
              <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
            </button>
          </div>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ color: "var(--app-text-secondary, #52525B)", fontSize: 14, fontWeight: 500 }}>
                {t.nameLabel} <span style={{ color: "#F87171" }}>*</span>
              </label>
              <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  style={{
                    width: "100%",
                    height: 44,
                    padding: "0 12px",
                    background: "var(--app-surface, white)",
                    borderRadius: 12,
                    border: "1px solid var(--app-border, #D9D9D9)",
                    fontSize: 14,
                    color: "var(--app-text, #262626)",
                    boxSizing: "border-box",
                  }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ color: "var(--app-text-secondary, #52525B)", fontSize: 14, fontWeight: 500 }}>{t.descriptionLabel}</label>
              <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={4}
                  style={{
                    width: "100%",
                    padding: 12,
                    background: "var(--app-surface, white)",
                    borderRadius: 12,
                    border: "1px solid var(--app-border, #D9D9D9)",
                    fontSize: 14,
                    color: "var(--app-text, #262626)",
                    resize: "none",
                    boxSizing: "border-box",
                  }}
              />
            </div>
            <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
              <button
                  type="button"
                  onClick={onClose}
                  style={{
                    flex: 1,
                    padding: "12px 8px",
                    background: "var(--app-hover, #FAFAFA)",
                    borderRadius: 12,
                    border: "1px solid var(--app-border, #D9D9D9)",
                    color: "var(--app-text-secondary, #52525B)",
                    fontSize: 16,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
              >
                {t.cancelAction}
              </button>
              <button
                  type="submit"
                  disabled={isSubmitting || !form.name.trim()}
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
                {isSubmitting ? t.submitting : t.editAction}
              </button>
            </div>
          </form>
        </div>
      </div>,
      document.body
  );
};

interface DeleteModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onClose: () => void;
  onConfirm: () => void;
}

const DeleteModal: React.FC<DeleteModalProps> = ({ isOpen, title, message, onClose, onConfirm }) => {
  const t = getWorkspaceTranslations();
  if (!isOpen) return null;

  return createPortal(
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
        <div style={{ width: 400, padding: 24, background: "var(--app-surface, white)", borderRadius: 16, boxShadow: "0px 0px 20px rgba(0,0,0,0.1)" }} onClick={(e) => e.stopPropagation()}>
          <h3 style={{ color: "var(--app-text, #262626)", fontSize: 18, fontWeight: 600, margin: "0 0 12px 0" }}>{title}</h3>
          <p style={{ color: "var(--app-text-secondary, #52525B)", fontSize: 14, margin: "0 0 24px 0" }}>{message}</p>
          <div style={{ display: "flex", gap: 12 }}>
            <button
                onClick={onClose}
                style={{
                  flex: 1,
                  padding: 12,
                  background: "var(--app-hover, #FAFAFA)",
                  borderRadius: 12,
                  border: "1px solid var(--app-border, #D9D9D9)",
                  color: "var(--app-text-secondary, #52525B)",
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
            >
              {t.cancelAction}
            </button>
            <button
                onClick={onConfirm}
                style={{
                  flex: 1,
                  padding: 12,
                  background: "#DC2626",
                  borderRadius: 12,
                  border: "none",
                  color: "#fff",
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
            >
              {t.deleteAction}
            </button>
          </div>
        </div>
      </div>,
      document.body
  );
};

const AgentMentionPopover: React.FC<{ agents: Agent[]; onSelect: (agentName: string) => void }> = ({ agents, onSelect }) => {
  const t = getWorkspaceTranslations();
  if (agents.length === 0) return null;

  return createPortal(
      <div className="fixed z-50 bottom-32 left-1/2 -translate-x-1/2">
        <div className="p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 inline-flex flex-col justify-start items-start gap-3">
          <div className="self-stretch flex flex-col justify-start items-start gap-1">
            <div className="self-stretch p-2 rounded-lg inline-flex justify-start items-center gap-2">
              <div className="text-neutral-400 text-sm font-medium font-['Inter'] leading-4">{t.agentsTab}</div>
            </div>
            {agents.map((agent) => (
                <div
                    key={agent.id}
                    onClick={() => onSelect(agent.name)}
                    className="self-stretch p-2 rounded-lg inline-flex justify-start items-center gap-2 cursor-pointer hover:bg-neutral-50 transition-colors"
                >
                  <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-4">{agent.name}</div>
                </div>
            ))}
          </div>
        </div>
      </div>,
      document.body
  );
};

interface WorkspaceDetailProps {
  onStartChat?: (
      prompt: string,
      agentId: string | null,
      modelId: string | null,
      file: File | null,
      webSearch: boolean,
      codeIntegrator: boolean,
      workspaceFiles: boolean,
      conversationId?: string | null
  ) => void;
}

// Expose methods to parent via ref
export interface WorkspaceDetailHandle {
  openAddAgentModal: () => void;
  triggerFileUpload: () => void;
}

const WorkspaceDetail = forwardRef(function WorkspaceDetail(
    { onStartChat }: WorkspaceDetailProps,
    ref: React.ForwardedRef<WorkspaceDetailHandle>
) {
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
  const [hoveredConvId, setHoveredConvId] = useState<string | null>(null);
  const convMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
  const t = useMemo(() => getWorkspaceTranslations(currentLanguage), [currentLanguage]);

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

  const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(null);
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null); // Added fix
  const [loadingWs, setLoadingWs] = useState(true);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [agentCount, setAgentCount] = useState(0);
  const [openFileMenuId, setOpenFileMenuId] = useState<string | null>(null);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: "workspace" | "agent"; id: string; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"history" | "agents" | "documents">("history");
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState<boolean>(true);
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);

  const [isFocused, setIsFocused] = useState(false);
  const { userId, isAuthenticated } = useKeycloakUser();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [showMentionPopover, setShowMentionPopover] = useState(false);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [selectedModelName, setSelectedModelName] = useState<string>(t.modelsLoading);
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [isLoadingResponse, setIsLoadingResponse] = useState(false);




  const [selectedFile, setSelectedFile] = useState<File | null>(null); // This is likely unused, let's use chatFile
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [codeIntegrator, setCodeIntegrator] = useState(false);
  const [enableWorkspaceFiles, setEnableWorkspaceFiles] = useState(false);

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
      setMessages((prev) => [...prev, { role, content: text }]);
    },
    onConversationCreated: (convId) => {
      if (workspaceId && userId) {
        listConversations(userId, 20, workspaceId)
            .then((res: any) => {
              const list = res.conversations ?? res.items ?? res ?? [];
              setConversations(list);
            })
            .catch(console.error);
      }
    }
  });

  const chatFileInputRef = useRef<HTMLInputElement>(null);

  const handleChatFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setChatFile(file);
      toast.success(`${t.fileAttached} "${file.name}"`);
    }
  };

  const [isUploading, setIsUploading] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showAgentDropdown, setShowAgentDropdown] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionStartIndex, setMentionStartIndex] = useState(-1);
  const [agentLocked, setAgentLocked] = useState(false);
  const [filteredAgents, setFilteredAgents] = useState<Agent[]>([]);

  // Expose methods to parent component via ref
  useImperativeHandle(ref, () => ({
    openAddAgentModal: () => {
      setEditingAgent(null);
      setIsAgentModalOpen(true);
    },
    triggerFileUpload: () => {
      fileInputRef.current?.click();
    }
  }), []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!openConvMenuId) return;
      const el = convMenuRefs.current[openConvMenuId];
      if (el && !el.contains(e.target as Node)) {
        setOpenConvMenuId(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openConvMenuId]);

  // fetch conversations for workspace
  useEffect(() => {
    console.log("WorkspaceId on render:", workspaceId, userId);
    if (!workspaceId || !userId) return;
    const limit = 20;
    setLoadingConversations(true);
    listConversations(userId, limit, workspaceId)
        .then((res: any) => {
          // adapt depending on your API return shape
          const list = res.conversations ?? res.items ?? res ?? [];
          console.log("Conversations list:", list);
          setConversations(list);
        })
        .catch((err: any) => {
          console.error("Failed to load conversations", err);
        })
        .finally(() => setLoadingConversations(false));
  }, [workspaceId, userId]);



  useEffect(() => {
    if (!userId || !isAuthenticated) return;

    const loadUserProfile = async () => {
      try {
        const profileData = await getUser(userId);
        setUserProfile(profileData);
      } catch (err) {
        console.error("Erreur chargement profil pour avatar:", err);
      }
    };

    loadUserProfile();
  }, [userId, isAuthenticated]);

  // delete a conversation
  const handleDeleteConversation = async (id: string) => {
    if (!id || !userId) return;
    setDeletingConvId(id);
    try {
      await deleteConversation(id, userId);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      toast.success(t.conversationDeleted);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || t.deleteError);
    } finally {
      setDeletingConvId(null);
    }
  };

  // open a conversation (navigate — adapt path/state if needed)
  const handleOpenConversationCard = async (conv: Conversation) => {
    if (onStartChat) {
      onStartChat(
          "", // empty prompt - we're loading existing conversation
          null, // agentId - will be loaded from conversation
          selectedModelId,
          null, // no file
          webSearch,
          codeIntegrator,
          enableWorkspaceFiles,
          conv.id // ← PASS THE CONVERSATION ID
      );
    }
  };

  useEffect(() => {
    const handler = () => {
      setOpenFileMenuId(null);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !userId || !workspaceId) return;
    setLoadingWs(true);
    listWorkspaces(userId)
        .then((d) => {
          const found = (d.workspaces || []).find((w: Workspace) => w.id === workspaceId);
          if (!found) setError(t.workspaceNotFound);
          else setWorkspace(found);
        })
        .catch((e) => setError(e.message))
        .finally(() => setLoadingWs(false));
  }, [isAuthenticated, userId, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    setLoadingFiles(true);
    listWorkspaceFiles(workspaceId)
        .then((r) => {
          setFiles(r.files || []);
          setFileCount(r.count ?? r.files?.length ?? 0);
          console.log("Workspace files:", r);
        })
        .catch(console.error)
        .finally(() => setLoadingFiles(false));

  }, [workspaceId]);

  // Copied from ChatInterface to ensure consistency
  const normalizeAgents = (data: any): Agent[] => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.agents)) return data.agents;
    if (Array.isArray(data?.data)) return data.data;
    return [];
  };

  useEffect(() => {
    if (!isAuthenticated || !userId || !workspaceId) return;
    setLoadingAgents(true);
    getAgentsByUser(userId, workspaceId)
        .then((r) => {
          const list = normalizeAgents(r); // Use robust normalization
          setAgents(list);
          setAgentCount(list.length);
        })
        .catch(console.error)
        .finally(() => setLoadingAgents(false));
  }, [isAuthenticated, userId, workspaceId]);

  const handleTriggerUpload = () => fileInputRef.current?.click();

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !workspaceId) {
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const nf = await uploadWorkspaceFile(workspaceId, file);
      setFiles((p) => [nf, ...p]);
      setFileCount((p) => p + 1);
      toast.success(t.documentAdded);
    } catch (err: any) {
      toast.error(err.message || t.genericError);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!workspaceId) return;
    setDeletingFileId(fileId);
    try {
      await deleteWorkspaceFile(workspaceId, fileId);
      setFiles((p) => p.filter((f) => f.id !== fileId));
      setFileCount((p) => Math.max(p - 1, 0));
      toast.success(t.fileDeleted);
    } catch (err: any) {
      toast.error(err.message || t.genericError);
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleDownloadFile = async (file: WorkspaceFile) => {
    if (!workspaceId) return;
    try {
      await downloadWorkspaceFile(workspaceId, file.id, file.filename);
    } catch (err: any) {
      toast.error(err.message || t.genericError);
    }
  };

  const handleAgentCreated = (a: Agent) => {
    setAgents((p) => [a, ...p]);
    setAgentCount((p) => p + 1);
  };

  const handleAgentUpdated = (a: Agent) => {
    setAgents((p) => p.map((x) => (x.id === a.id ? a : x)));
  };

  const handleOpenConversation = (id: string) => {
    navigate("/convers", { state: { agentId: id, workspaceId, prompt: "" } });
  };

  const handleEditAgent = (a: Agent) => {
    setEditingAgent(a);
    setIsAgentModalOpen(true);

  };

  const handleDeleteAgent = (id: string, name: string) => {
    setDeleteTarget({ type: "agent", id, name });
    setDeleteModalOpen(true);

  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "agent") {
      try {
        await deleteAgent(Number(deleteTarget.id));
        setAgents((p) => p.filter((a) => a.id !== deleteTarget.id));
        setAgentCount((p) => Math.max(p - 1, 0));
        toast.success(t.agentDeleted);
      } catch {
        toast.error(t.genericError);
      }
    } else {
      try {
        await deleteWorkspace(deleteTarget.id);
        toast.success(t.workspaceDeleted);
        navigate("/workspaces");
      } catch {
        toast.error(t.genericError);
      }
    }
    setDeleteModalOpen(false);
    setDeleteTarget(null);
  };

  const handleWorkspaceUpdated = (u: Workspace) => setWorkspace(u);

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
    if (agentLocked) {
      return;
    }

    if (!selectedAgentId) return;
    const name = getAgentNameById(selectedAgentId);
    if (name) {
      const pattern = new RegExp(`@${escapeRegExp(name)}\\s?`, 'g');
      setMessage(prev => prev.replace(pattern, ''));
    }
    setSelectedAgentId(null);
    setShowAgentDropdown(false);
    textareaRef.current?.focus();
  };

  const selectAgent = (agent: Agent) => {
    const rawName = agent.name || `Agent ${agent.id}`;
    // Normalize: remove any leading @ in the agent name (defensive)
    const agentName = rawName.replace(/^@+/, '').trim();

    // Remove any previously inserted agent mention (if exists)
    if (selectedAgentId) {
      const prevName = getAgentNameById(selectedAgentId) || `Agent ${selectedAgentId}`;
      const prevPattern = new RegExp(`@${escapeRegExp(prevName)}\\s?`, 'g');
      setMessage(prev => prev.replace(prevPattern, ''));
    }

    // Insert mention where user typed '@' (mentionStartIndex), otherwise append at end
    setMessage(prev => {
      if (mentionStartIndex >= 0) {
        const before = prev.slice(0, mentionStartIndex); // up to the '@'
        const after = prev.slice(mentionStartIndex + (mentionSearch.length + 1)); // after '@search'
        // Insert exactly one '@' + name + space
        return `${before}@${agentName} ${after}`.replace(/\s{2,}/g, ' ').trimStart();
      }
      // fallback append at the end
      return `${prev.trimEnd()} @${agentName} `.trimStart();
    });

    setSelectedAgentId(String(agent.id));
    setShowAgentDropdown(false);
    setMentionSearch('');
    // keep focus on input
    textareaRef.current?.focus();
  };

  const getLockedAgentMention = () => {
    if (!selectedAgentId) return null;
    const name = getAgentNameById(selectedAgentId);
    return name ? `@${name}` : null;
  };

  const handleMessageChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart || 0;

    // If agent is locked, protect the locked mention at the start
    if (agentLocked && selectedAgentId) {
      const lockedMention = getLockedAgentMention(); // e.g. "@AgentName"
      const prev = message; // previous state

      if (lockedMention) {
        // 1) If user removed or changed the beginning, restore previous or enforce mention
        if (!value.startsWith(lockedMention)) {
          const restore = prev && prev.startsWith(lockedMention) ? prev : `${lockedMention} `;
          setMessage(restore);

          // restore caret to after the mention
          window.requestAnimationFrame(() => {
            const pos = restore.length;
            textareaRef.current?.setSelectionRange(pos, pos);
          });
          return;
        }
        // 2) Prevent editing inside the mention itself
        const mentionEnd = lockedMention.length;
        // if caret is inside mention and attempt to edit (cursor at or before mentionEnd)
        if (cursorPos <= mentionEnd) {
          // ensure beginning equals the locked mention
          if (value.slice(0, mentionEnd) !== lockedMention) {
            const restore = prev && prev.startsWith(lockedMention) ? prev : `${lockedMention} `;
            setMessage(restore);
            window.requestAnimationFrame(() => {
              textareaRef.current?.setSelectionRange(mentionEnd + 1, mentionEnd + 1);
            });
            return;
          }
        }
      }
    }

    // Normal update
    setMessage(value);
    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1 && !agentLocked) {
      const afterAt = textBeforeCursor.slice(lastAtIndex + 1);

      // Only show dropdown if there's no space after @
      if (!afterAt.includes(" ")) {
        setMentionSearch(afterAt.toLowerCase());
        setMentionStartIndex(lastAtIndex);
        setShowAgentDropdown(true);

        const filtered = agents.filter((agent) =>
            (agent.name || `Agent ${agent.id}`).toLowerCase().includes(afterAt.toLowerCase())
        );
        setFilteredAgents(filtered);
      } else {
        setShowAgentDropdown(false);
      }
    } else {
      setShowAgentDropdown(false);
    }
  };
  const handleSendMessage = async () => {
    if (!message.trim() || isSending || !userId || !workspaceId) return;

    let userMessage = message.trim();
    console.log("🔵 WorkspaceDetail - handleSendMessage called with:", userMessage);

    // Nettoyer le message pour enlever la mention @agent si elle existe
    let cleanMessage = userMessage;
    if (selectedAgentId) {
      const agentName = getAgentNameById(selectedAgentId);
      if (agentName) {
        // Enlever la mention @NomAgent du message (peut être au début ou ailleurs)
        const mentionPattern = new RegExp(`@${escapeRegExp(agentName)}\\s?`, 'g');
        cleanMessage = cleanMessage.replace(mentionPattern, '').trim();
      }
    }

    // Ne garder que le texte propre (sans mention) pour l'envoi
    const finalMessage = cleanMessage || userMessage;

    // Clear input after sending (garder le message dans l'input ? ou vider ?)
    if (selectedAgentId) {
      // Garder la mention dans l'input après envoi
      const name = getAgentNameById(selectedAgentId) || '';
      setMessage(name ? `@${name} ` : "");
    } else {
      setMessage("");
    }

    if (onStartChat) {
      console.log("🔵 WorkspaceDetail - calling onStartChat with:", finalMessage);
      onStartChat(
          finalMessage,  // ← Envoie le message SANS la mention @agent
          selectedAgentId,
          selectedModelId,
          chatFile,
          webSearch,
          codeIntegrator,
          enableWorkspaceFiles
      );
    }
  };

  const getInitials = () => {
    if (!userProfile) return "A";

    const first = userProfile.first_name || userProfile.given_name || "";
    const last = userProfile.last_name || userProfile.family_name || "";

    if (first && last) return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
    if (first) return first.charAt(0).toUpperCase();
    if (last) return last.charAt(0).toUpperCase();
    if (userProfile.preferred_username) return userProfile.preferred_username.charAt(0).toUpperCase();
    if (userProfile.email) return userProfile.email.charAt(0).toUpperCase();

    return "A";
  };
  return (
      <div className="workspace-detail-root" style={{ width: "100%", minHeight: "100dvh", fontFamily: "'Inter', sans-serif" }}>
        <div className="workspace-detail-shell" style={{ width: "100%", background: "var(--app-surface, white)", borderRadius: 16, border: "1px solid #f4f4f5", padding: 24, display: "flex", flexDirection: "column", gap: 32, boxSizing: "border-box" }}>
          {/* Header removed from here, renders in Dashboard */}

          <div className="w-full flex flex-col ga-8">
            <div className="flex flex-col gap-4">

              <div style={{ color: "var(--app-text-muted, #737373)", fontSize: 16, fontWeight: 500 }}>
                {workspace?.description || t.workspaceDescriptionFallback}
              </div>
            </div>
            {/* ChatInterface moderne avec le même style de conteneur que avant */}
            {/* Description de l'espace */}
            {/* ==================== CHAT INPUT - ESPACE RÉDUIT ENTRE PLACEHOLDER ET HINT ==================== */}
            <div
                data-propriété-1="activated"
                className="workspace-chat-composer"
                style={{
                  alignSelf: 'stretch',
                  padding: 24,
                  background: 'var(--app-surface, white)',
                  borderRadius: 12,
                  border: '1px solid var(--app-border, #E2E8F0)',
                  outline: 'none',
                  boxShadow: '0 10px 28px rgba(15, 23, 42, 0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  minHeight: 180,
                  gap: 8,
                  position: 'relative', // ⭐ AJOUTEZ CETTE LIGNE
                }}
            >

              {/* Zone de texte - grandit vers le haut */}
              {/* Zone de texte - fichiers EN HAUT, texte EN BAS */}
              {/* Zone de texte - grandit vers le haut */}
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%' }}>

                {/* ==================== FICHIERS ATTACHÉS (EN HAUT) ==================== */}
                {(chatFile || files.length > 0) && (
                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 12,
                    }}>
                      {/* Fichier uploadé via chat */}
                      {chatFile && (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 12px',
                            background: 'var(--app-surface, #fff)',
                            borderRadius: 12,
                            border: '0.5px solid var(--app-border, #E4E4E7)',
                            maxWidth: '200px',
                            minWidth: '120px',
                            flexShrink: 0,
                          }}>
                            {getFileIcon(chatFile.type, chatFile.name)}
                            <div style={{
                              display: 'flex',
                              flexDirection: 'column',
                              flex: 1,
                              minWidth: 0,
                            }}>
            <span style={{
              color: 'var(--app-text-secondary, #52525B)',
              fontSize: 14,
              fontWeight: 500,
              fontFamily: 'Inter',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {chatFile.name}
            </span>
                              <span style={{
                                color: 'var(--app-text-muted, #A3A3A3)',
                                fontSize: 12,
                                fontFamily: 'Inter',
                                marginTop: 2,
                              }}>
              {formatFileSize(chatFile.size)}
            </span>
                            </div>
                            <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setChatFile(null);
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: '4px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: 'var(--app-text-muted, #A3A3A3)',
                                  flexShrink: 0,
                                  marginLeft: 'auto',
                                  borderRadius: '50%',
                                  transition: 'background-color 0.2s',
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--app-hover, #F5F5F5)'}
                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                            >
                              <FaTimes size={12} />
                            </button>
                          </div>
                      )}

                      {/* Fichiers du workspace */}
                      {files.slice(0, chatFile ? 2 : 3).map((file) => (
                          <div key={file.id} style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 12px',
                            background: 'var(--app-surface, #fff)',
                            borderRadius: 12,
                            border: '0.5px solid var(--app-border, #E4E4E7)',
                            maxWidth: '200px',
                            minWidth: '120px',
                            flexShrink: 0,
                          }}>
                            {getFileIcon(file.content_type || undefined, file.filename)}
                            <div style={{
                              display: 'flex',
                              flexDirection: 'column',
                              flex: 1,
                              minWidth: 0,
                            }}>
            <span style={{
              color: 'var(--app-text-secondary, #52525B)',
              fontSize: 14,
              fontWeight: 500,
              fontFamily: 'Inter',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {file.filename}
            </span>
                              <span style={{
                                color: 'var(--app-text-muted, #A3A3A3)',
                                fontSize: 12,
                                fontFamily: 'Inter',
                                marginTop: 2,
                              }}>
              {formatFileSize(file.file_size_bytes)}
            </span>
                            </div>
                          </div>
                      ))}

                      {files.length > (chatFile ? 2 : 3) && (
                          <div style={{
                            padding: '6px 12px',
                            background: 'var(--app-hover, #fafafa)',
                            borderRadius: 12,
                            border: '0.5px solid var(--app-border, #E4E4E7)',
                            color: 'var(--app-text-muted, #A3A3A3)',
                            fontSize: 14,
                            fontWeight: 500,
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            +{files.length - (chatFile ? 2 : 3)} autres
                          </div>
                      )}
                    </div>
                )}

                {/* ==================== AGENT BADGE (si sélectionné) ==================== */}
                {selectedAgentId && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'rgba(124, 58, 237, 0.1)',
                      padding: '4px 8px',
                      borderRadius: '8px',
                      gap: '8px',
                      marginBottom: '8px',
                      alignSelf: 'flex-start',
                      border: '1px solid rgba(124, 58, 237, 0.2)'
                    }}>
      <span style={{
        width: '20px',
        height: '20px',
        borderRadius: '50%',
        background: 'var(--brand-primary, #C43A92)',
        color: 'white',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '10px',
        fontWeight: 'bold'
      }}>
        {(getAgentNameById(selectedAgentId) || 'A')[0].toUpperCase()}
      </span>
                      <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--brand-primary, #C43A92)' }}>
        {getAgentNameById(selectedAgentId)}
      </span>
                      {!agentLocked && (
                          <button
                              onClick={removeSelectedAgent}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: '2px',
                                cursor: 'pointer',
                                color: 'var(--brand-primary, #C43A92)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '50%',
                                transition: 'background 0.2s'
                              }}
                          >
                            <FaTimes size={12} />
                          </button>
                      )}
                    </div>
                )}

                {/* ==================== PLACEHOLDER (quand vide) ==================== */}
                {message.trim() === '' && !isFocused && !chatFile && (
                    <div
                        onClick={() => textareaRef.current?.focus()}
                        style={{
                          position: 'absolute',
                          top: selectedAgentId ? 48 : 12,
                          left: 0,
                          right: 0,
                          pointerEvents: 'auto',
                          cursor: 'text',
                          color: 'var(--app-text-muted, #8C8C8C)',
                          fontSize: 16,
                          fontFamily: 'Inter',
                          fontWeight: '400',
                          lineHeight: '19.2px',
                        }}
                    >
                      {t.inputPlaceholderNoAgent.split("@agent")[0]}
                      <span style={{ color: '#BB8DFE' }}>@agent</span>
                      {t.inputPlaceholderNoAgent.split("@agent")[1]}
                    </div>
                )}

                {/* ==================== LIVE VOICE TRANSCRIPT ==================== */}
                {isVoiceActive && (userTranscript || aiTranscript) && (
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      padding: '10px 14px',
                      background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.06), rgba(231, 60, 126, 0.04))',
                      borderRadius: 10,
                      border: '1px solid rgba(124, 58, 237, 0.15)',
                      marginBottom: 8,
                      maxHeight: 120,
                      overflowY: 'auto',
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        fontFamily: 'Inter',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--brand-primary, #C43A92)',
                      }}>
        <span style={{
          width: 6, height: 6, borderRadius: '50%',
          background: 'var(--brand-primary, #C43A92)',
          animation: 'voiceDotPulse 1.2s ease-in-out infinite',
        }} />
                        <span>Live Voice</span>
                      </div>
                      {userTranscript && (
                          <div style={{ fontSize: 14, fontFamily: 'Inter', color: 'var(--app-text, #262626)', lineHeight: 1.5 }}>
                            🎤 {userTranscript}
                          </div>
                      )}
                      {aiTranscript && (
                          <div style={{ fontSize: 14, fontFamily: 'Inter', color: 'var(--brand-primary, #C43A92)', fontStyle: 'italic', lineHeight: 1.5 }}>
                            🤖 {aiTranscript}
                          </div>
                      )}
                    </div>
                )}

                {/* ==================== @MENTION DROPDOWN (AJOUTÉ) ==================== */}
                {/* ==================== @MENTION DROPDOWN (VERSION MODIFIÉE - VERS LE BAS) ==================== */}
                {showAgentDropdown && filteredAgents.length > 0 && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',  // ← Change bottom: 100% pour top: 100% (s'ouvre vers le bas)
                      left: 0,
                      marginTop: '4px',  // ← marginBottom devient marginTop
                      width: '280px',
                      background: 'white',
                      borderRadius: '12px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                      border: '1px solid #E5E7EB',
                      zIndex: 50,
                      maxHeight: '300px',
                      overflowY: 'auto'
                    }}>
                      <div className="flex flex-col p-2 gap-1">
                        {/* Titre - même style que le header */}
                        <div className="px-3 py-2 text-xs font-medium text-zinc-400 uppercase tracking-wider">
                          {t.agentsTab}
                        </div>

                        {/* Liste des agents */}
                        {filteredAgents.map((agent) => (
                            <div
                                key={agent.id}
                                onClick={() => selectAgent(agent)}
                                className="p-3 rounded-lg hover:bg-[#FFF7F0] cursor-pointer transition-colors flex items-center gap-3"
                            >
                              <div className="w-8 h-8 bg-[#FFF0F5] rounded-full flex items-center justify-center flex-shrink-0">
            <span className="text-[var(--brand-primary)] text-sm font-medium">
              {(agent.name || 'A')[0].toUpperCase()}
            </span>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-zinc-700 text-sm font-medium truncate">{agent.name}</div>
                                <div className="text-zinc-400 text-xs truncate">{agent.description || t.noAgentDescription}</div>
                              </div>
                            </div>
                        ))}
                      </div>
                    </div>
                )}

                {/* ==================== TEXTAREA (message) EN BAS ==================== */}
                <textarea
                    className="workspace-chat-textarea"
                    ref={textareaRef}
                    value={message}
                    onChange={handleMessageChange}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (message.trim()) handleSendMessage();
                      }
                    }}
                    placeholder=""
                    style={{
                      alignSelf: 'stretch',
                      minHeight: 80,
                      maxHeight: 300,
                      padding: '8px 0',
                      background: 'transparent',
                      border: 'none',
                      resize: 'none',
                      fontSize: 16,
                      fontFamily: 'Inter',
                      color: 'var(--app-text, #262626)',
                      outline: 'none',
                      marginTop: 4,
                      position: 'relative',
                      zIndex: 1,
                    }}
                    rows={3}
                />
              </div>

              {/* Hint + icônes - tout en bas, plus compact */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8, // réduit ici aussi
              }}>
                {/* Hint */}
                <div style={{
                  color: '#BFBFBF',
                  fontSize: 14,
                  fontFamily: 'Inter',
                  fontWeight: '500',
                }}>
                  {t.inputHint}
                </div>

                {/* Icônes en bas */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {/* Hidden input for chat attachment */}
                    <input type="file" ref={chatFileInputRef} hidden onChange={handleChatFileSelect} />

                    <ToolsMenuPopover
                        fileInputRef={chatFileInputRef}
                        webSearch={webSearch}
                        setWebSearch={setWebSearch}
                        codeIntegrator={codeIntegrator}
                        setCodeIntegrator={setCodeIntegrator}
                        enableWorkspaceFiles={enableWorkspaceFiles}
                        setEnableWorkspaceFiles={setEnableWorkspaceFiles}
                    />
                    {/*{chatFile && (
  <div className="flex items-center gap-2 bg-neutral-100 px-2 py-1 rounded text-xs">
    <span>📎 {chatFile.name}</span>
    <button onClick={(e) => { e.stopPropagation(); setChatFile(null); }}>×</button>
  </div>
)}*/}
                    <ModelSelectPopover
                        selectedModelId={selectedModelId}
                        setSelectedModelId={setSelectedModelId}
                        selectedModelName={selectedModelName}
                        setSelectedModelName={setSelectedModelName}
                        userId={userId!}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: 12 }}>
                    {/* ============ REALTIME VOICE BUTTON ============ */}
                    <button
                        onClick={() => {
                          if (isVoiceActive) {
                            stopVoice();
                          } else if (selectedAgentId && userId) {
                            startVoice(
                                selectedAgentId,
                                userId,
                                workspaceId || null,
                                openConvMenuId || undefined,
                                {
                                  enable_web_search: webSearch,
                                  enable_code_interpreter: codeIntegrator,
                                  enable_workspace_files: enableWorkspaceFiles,
                                }
                            );
                          } else if (userId) {
                            // Use agent "1" as default if none selected
                            startVoice(
                                "1",
                                userId,
                                workspaceId || null,
                                openConvMenuId || undefined,
                                {
                                  enable_web_search: webSearch,
                                  enable_code_interpreter: codeIntegrator,
                                  enable_workspace_files: enableWorkspaceFiles,
                                }
                            );
                          }
                        }}
                        disabled={isSending}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          backgroundColor: isVoiceActive ? 'rgba(124, 58, 237, 0.12)' : 'var(--app-hover, #FAFAFA)',
                          border: isVoiceActive ? '2px solid var(--brand-primary, #C43A92)' : '1px solid var(--app-border, #E4E4E7)',
                          cursor: isSending ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                          transition: 'all 0.3s ease',
                          boxShadow: isVoiceActive ? '0 0 12px rgba(124, 58, 237, 0.3)' : 'none',
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                        title={isVoiceActive ? 'Stop voice chat' : 'Start voice chat'}
                        type="button"
                    >
                      {isVoiceActive ? (
                          /* Animated waveform bars when active */
                          <div style={{ display: 'flex', alignItems: 'center', gap: 2, height: 16 }}>
                            {[0, 1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    style={{
                                      width: 3,
                                      borderRadius: 2,
                                      background: 'linear-gradient(180deg, var(--brand-primary, #C43A92), #E73C7E)',
                                      animation: `voiceWave 0.8s ease-in-out ${i * 0.15}s infinite alternate`,
                                    }}
                                />
                            ))}
                          </div>
                      ) : (
                          /* Mic SVG icon when idle */
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 20 20" fill="none">
                            <path d="M7.5 4.167C7.5 3.504 7.763 2.868 8.232 2.399C8.701 1.93 9.337 1.667 10 1.667C10.663 1.667 11.299 1.93 11.768 2.399C12.237 2.868 12.5 3.504 12.5 4.167V8.333C12.5 8.996 12.237 9.632 11.768 10.101C11.299 10.57 10.663 10.833 10 10.833C9.337 10.833 8.701 10.57 8.232 10.101C7.763 9.632 7.5 8.996 7.5 8.333V4.167Z" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M4.168 8.333C4.168 9.88 4.783 11.364 5.877 12.458C6.97 13.552 8.454 14.167 10.001 14.167C11.548 14.167 13.032 13.552 14.126 12.458C15.22 11.364 15.835 9.88 15.835 8.333" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M6.668 17.5H13.335" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M10 14.167V17.5" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                      )}
                    </button>
                    {/* ============ END REALTIME VOICE BUTTON ============ */}

                    <div
                        style={{
                          padding: 8,
                          background: 'var(--brand-primary, #C43A92)',
                          borderRadius: '50%',
                          cursor: message.trim() ? 'pointer' : 'not-allowed',
                          opacity: message.trim() ? 1 : 0.5,
                        }}
                        onClick={message.trim() ? handleSendMessage : undefined}
                    >
                      <SendButtonIcon />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ==================== CHAT INPUT EXACT COMME DANS CHATINTERFACE ==================== */}


            <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
              <div style={{ display: "flex", alignItems: "center", borderBottom: "1px solid var(--app-border, #E4E4E7)" }}>
                <div
                    onClick={() => setActiveTab("history")}
                    style={{
                      padding: "12px 24px",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      borderBottom: activeTab === "history" ? "2px solid var(--brand-primary, #C43A92)" : "2px solid transparent",
                    }}
                >
                  <HistoryIcon isActive={activeTab === "history"} />
                  <span style={{ color: activeTab === "history" ? "var(--brand-primary, #C43A92)" : "#737373", fontWeight: 500 }}>{t.historyTab}</span>
                </div>
                <div
                    onClick={() => setActiveTab("agents")}
                    style={{
                      padding: "12px 24px",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      borderBottom: activeTab === "agents" ? "2px solid var(--brand-primary, #C43A92)" : "2px solid transparent",
                    }}
                >
                  <AgentsIcon isActive={activeTab === "agents"} />
                  <span style={{ color: activeTab === "agents" ? "var(--brand-primary, #C43A92)" : "#737373", fontWeight: 500 }}>{t.agentsTab}</span>
                </div>
                <div
                    onClick={() => setActiveTab("documents")}
                    style={{
                      padding: "12px 24px",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      borderBottom: activeTab === "documents" ? "2px solid var(--brand-primary, #C43A92)" : "2px solid transparent",
                    }}
                >
                  <DocumentsIcon isActive={activeTab === "documents"} />
                  <span style={{ color: activeTab === "documents" ? "var(--brand-primary, #C43A92)" : "#737373", fontWeight: 500 }}>{t.documentsTab}</span>
                </div>
              </div>

              {activeTab === "history" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    {/*<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>
                 <div style={{ fontSize: 20, fontWeight: 500, color: "#262626" }}>
  Historique
</div>
                </div>*/}

                    {loadingConversations ? (
                        <div style={{ padding: 24, background: "var(--app-hover, #FAFAFA)", borderRadius: 12 }}>
                          <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
                        </div>
                    ) : conversations.length === 0 ? (
                        <div style={{ padding: 64, background: "var(--app-hover, #FAFAFA)", borderRadius: 16, textAlign: "center" }}>
                          {t.noConversations}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                          {conversations.map((conv) => {
                            const time = conv.updated_at
                                ? new Date(conv.updated_at).toLocaleTimeString("fr-FR", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                                : "";

                            const isHovered = hoveredConvId === conv.id;
                            const isMenuOpen = openConvMenuId === conv.id;
                            const isDeleting = deletingConvId === conv.id;

                            return (
                                <div
                                    className="workspace-conversation-card"
                                    key={conv.id}
                                    onClick={() => handleOpenConversationCard(conv)}
                                    onMouseEnter={() => setHoveredConvId(conv.id)}
                                    onMouseLeave={() => setHoveredConvId(null)}
                                    style={{
                                      position: "relative",
                                      padding: 16,
                                      background: "var(--app-surface, white)",
                                      borderRadius: 12,
                                      border: "1px solid #f4f4f5",
                                      cursor: "pointer",
                                      display: "flex",
                                      gap: 12,
                                      alignItems: "flex-start",
                                      transition: "all 160ms ease",
                                      transform: isHovered ? "translateY(-2px)" : "none",
                                      boxShadow: isHovered ? "0 6px 20px rgba(0,0,0,0.06)" : "none",
                                    }}
                                >
                                  {/* Avatar */}
                                  <div
                                      className="user-avatar"
                                      style={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: "50%",
                                        overflow: "hidden",
                                        position: "relative",
                                        backgroundColor: "var(--app-surface, white)"  // fond violet par défaut (fallback)
                                      }}
                                  >
                                    {/* Photo de profil si elle existe */}
                                    {userProfile?.profile_image_url && (
                                        <img
                                            src={userProfile.profile_image_url}
                                            alt="Photo de profil"
                                            style={{
                                              width: "100%",
                                              height: "100%",
                                              objectFit: "cover",
                                              position: "absolute",
                                              top: 0,
                                              left: 0,
                                            }}
                                            onError={(e) => {
                                              // Si l’image ne charge pas ou lien cassé → on la cache
                                              e.currentTarget.style.display = "none";
                                            }}
                                        />
                                    )}

                                    {/* Initiales – toujours présentes, mais masquées si photo valide */}
                                    <div
                                        style={{
                                          position: "absolute",
                                          inset: 0,
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          color: "white",
                                          fontSize: 16,
                                          fontWeight: "bold",
                                          // Masque les initiales uniquement si une image est présente ET visible
                                          visibility: userProfile?.profile_image_url ? "hidden" : "visible",
                                        }}
                                    >
                                      {getInitials()}
                                    </div>
                                  </div>

                                  {/* Content */}
                                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                                    <div style={{ color: "var(--app-text, #262626)", fontWeight: 600 }}>
                                      {conv.title || "Sans titre"}
                                    </div>

                                    <div
                                        style={{
                                          color: "#6b6b6b",
                                          overflow: "hidden",
                                          display: "-webkit-box",
                                          WebkitLineClamp: 2,
                                          WebkitBoxOrient: "vertical",
                                        }}
                                    >
                                      <ReactMarkdown
                                          remarkPlugins={[remarkGfm]}
                                          components={{
                                            p: ({ node, ...props }) => <p style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h1: ({ node, ...props }) => <h1 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h2: ({ node, ...props }) => <h2 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h3: ({ node, ...props }) => <h3 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h4: ({ node, ...props }) => <h4 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h5: ({ node, ...props }) => <h5 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            h6: ({ node, ...props }) => <h6 style={{ margin: 0, fontSize: 14 }} {...props} />,
                                            ul: ({ node, ...props }) => <ul style={{ margin: 0, paddingLeft: 16 }} {...props} />,
                                            ol: ({ node, ...props }) => <ol style={{ margin: 0, paddingLeft: 16 }} {...props} />,
                                            li: ({ node, ...props }) => <li style={{ margin: 0 }} {...props} />,
                                            code: ({ node, ...props }) => <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }} {...props} />,
                                            pre: ({ node, ...props }) => <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }} {...props} />,
                                            hr: () => null,
                                            blockquote: ({ node, ...props }) => <blockquote style={{ margin: 0, paddingLeft: 8, borderLeft: '2px solid #ddd' }} {...props} />,
                                          }}
                                      >
                                        {conv.last || t.noMessage}
                                      </ReactMarkdown>
                                    </div>

                                    <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                                      {time}
                                    </div>
                                  </div>

                                  {/* ===== THREE DOTS (TOP RIGHT) ===== */}
                                  <div
                                      ref={(el) => { convMenuRefs.current[conv.id] = el; }}
                                      onClick={(e) => e.stopPropagation()}
                                      style={{
                                        position: "absolute",
                                        top: 10,
                                        right: 10,
                                      }}
                                  >
                                    <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenConvMenuId(isMenuOpen ? null : conv.id);
                                        }}
                                        style={{
                                          width: 32,
                                          height: 32,
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          background: isMenuOpen ? "#F4F4F5" : "transparent",
                                          border: "none",
                                          borderRadius: 8,
                                          cursor: "pointer",
                                          fontSize: 18,
                                          color: "var(--app-text-secondary, #525252)",
                                        }}
                                    >
                                      ⋮
                                    </button>

                                    {/* ===== TOOLTIP MENU ===== */}
                                    {isMenuOpen && (
                                        <div
                                            style={{
                                              position: "absolute",
                                              right: 0,
                                              top: 36,
                                              background: "var(--app-surface, white)",
                                              borderRadius: 12,
                                              border: "1px solid #E5E5E5",
                                              boxShadow: "0 12px 32px rgba(0,0,0,0.12)",
                                              minWidth: 180,
                                              zIndex: 1000,
                                              overflow: "hidden",
                                            }}
                                        >
                                          <div
                                              onClick={() => {
                                                if (!isDeleting) handleDeleteConversation(conv.id);
                                                setOpenConvMenuId(null);
                                              }}
                                              style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 12,
                                                padding: "12px 14px",
                                                cursor: isDeleting ? "not-allowed" : "pointer",
                                                color: "#DC2626",
                                                fontSize: 14,
                                                fontWeight: 500,
                                                opacity: isDeleting ? 0.6 : 1,
                                              }}
                                              onMouseEnter={(e) => (e.currentTarget.style.background = "#FEF2F2")}
                                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                                          >
                                            <IconTrash size={16} />
                                            {isDeleting ? t.deletingAction : t.deleteAction}
                                          </div>
                                        </div>
                                    )}
                                  </div>
                                  {/* ===== END MENU ===== */}
                                </div>
                            );
                          })}


                        </div>
                    )}
                  </div>
              )}


              {activeTab === "agents" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>

                      {/*<button
                    onClick={() => {
                      setEditingAgent(null);
                      setIsAgentModalOpen(true);
                    }}
                    style={{
                      padding: "12px 20px",
                      background: "var(--brand-primary, #C43A92)",
                      border: "none",
                      borderRadius: 32,
                      color: "#fff",
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Ajouter un agent
                  </button>*/}
                    </div>
                    {loadingAgents ? (
                        <div style={{ padding: 24, background: "var(--app-hover, #FAFAFA)", borderRadius: 12 }}>
                          <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
                        </div>
                    ) : agents.length === 0 ? (
                        <div style={{ padding: 64, background: "var(--app-hover, #FAFAFA)", borderRadius: 16, textAlign: "center" }}>
                          <p style={{ fontSize: 18, color: "var(--app-text-secondary, #52525B)" }}>{t.noAgents}</p>
                          <p style={{ color: "var(--app-text-muted, #A3A3A3)" }}>
                            <button
                                onClick={() => {
                                  setEditingAgent(null);
                                  setIsAgentModalOpen(true);
                                }}
                                style={{ color: "var(--brand-primary, #C43A92)", background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
                            >
                              {t.createFirstAgent}
                            </button>{" "}
                            {t.automationSuffix}
                          </p>
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                          {agents.map((agent) => (
                              <div
                                  key={agent.id}
                                  className="w-80 p-3 bg-white rounded-xl outline outline-1 outline-offset-[-1px] outline-zinc-100 flex flex-col gap-2"
                                  style={{ cursor: "default" }}  // ← REMPLACE cursor-pointer par default
                                  // onClick={() => handleOpenConversation(agent.id)}  ← SUPPRIME cette ligne
                              >
                                <div className="p-2 flex items-start gap-3">
                                  {/* Icône Agent (ton SVG avec les deux silhouettes) */}
                                  <div className="w-10 h-10 p-2 bg-[#FFF0F5] rounded-[20px] flex items-center justify-center flex-shrink-0">
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                      <g clipPath="url(#clip0_942_10007)">
                                        <path d="M15.5 13C14.5717 13 13.6815 13.3687 13.0251 14.0251C12.3687 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 12.3687 19.3185 13.0251 19.9749C13.6815 20.6313 14.5717 21 15.5 21C16.4283 21 17.3185 20.6313 17.9749 19.9749C18.6313 19.3185 19 18.4283 19 17.5V15.7" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M8.5 13C9.42826 13 10.3185 13.3687 10.9749 14.0251C11.6313 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 11.6313 19.3185 10.9749 19.9749C10.3185 20.6313 9.42826 21 8.5 21C7.57174 21 6.6815 20.6313 6.02513 19.9749C5.36875 19.3185 5 18.4283 5 17.5V15.7" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.4283 9 17.5 9H17" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M19 9.3V6.5C19 5.57174 18.6313 4.6815 17.9749 4.02513C17.3185 3.36875 16.4283 3 15.5 3C14.5717 3 13.6815 3.36875 13.0251 4.02513C12.3687 4.6815 12 5.57174 12 6.5" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M6.5 16C5.57174 16 4.6815 15.6313 4.02513 14.9749C3.36875 14.3185 3 13.4283 3 12.5C3 11.5717 3.36875 10.6815 4.02513 10.0251C4.6815 9.36875 5.57174 9 6.5 9H7" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M5 9.3V6.5C5 5.57174 5.36875 4.6815 6.02513 4.02513C6.6815 3.36875 7.57174 3 8.5 3C9.42826 3 10.3185 3.36875 10.9749 4.02513C11.6313 4.6815 12 5.57174 12 6.5V16.5" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                      </g>
                                      <defs>
                                        <clipPath id="clip0_942_10007">
                                          <rect width="24" height="24" fill="white" />
                                        </clipPath>
                                      </defs>
                                    </svg>
                                  </div>

                                  {/* Contenu texte */}
                                  <div className="flex-1 flex flex-col gap-2">
                                    <div className="text-zinc-600 text-base font-medium leading-5 line-clamp-1">
                                      {agent.name}
                                    </div>
                                    <div className="text-neutral-400 text-sm leading-5 line-clamp-3">
                                      {agent.description || t.noAgentDescription}
                                    </div>
                                  </div>

                                  {/* Trois points — version ultra minimaliste sans SVG */}
                                  <AgentMenuPopover
                                      agent={agent}
                                      onEdit={() => handleEditAgent(agent)}
                                      onDelete={() => handleDeleteAgent(agent.id, agent.name)}
                                  />
                                </div>

                                {/* Bouton Ouvrir la conversation */}
                                {/*<button
      onClick={(e) => {
        e.stopPropagation();
        handleOpenConversation(agent.id);
      }}
      className="mt-2 px-4 py-2 bg-[#FFF7F0] rounded-lg text-[var(--brand-primary)] text-sm font-medium hover:bg-[#FFF0F5] transition-colors"
    >
      Ouvrir la conversation
    </button>*/}


                                <div data-agent={agent.id} className="absolute w-0 h-0 pointer-events-none" />
                              </div>
                          ))}
                        </div>
                    )}
                  </div>
              )}

              {activeTab === "documents" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>

                      {/*<button
                    onClick={handleTriggerUpload}
                    disabled={uploading}
                    style={{
                      padding: "12px 20px",
                      background: "#FAFAFA",
                      border: "1px solid #D9D9D9",
                      borderRadius: 32,
                      color: "#454545",
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      opacity: uploading ? 0.6 : 1,
                    }}
                    className="hover:bg-neutral-100 transition-colors"
                  >
                    <AddDocumentIcon />
                    {uploading ? t.uploading : t.addDocument}
                  </button>*/}
                    </div>
                    {loadingFiles ? (
                        <div style={{ padding: 24, background: "var(--app-hover, #FAFAFA)", borderRadius: 12 }}>
                          <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
                        </div>
                    ) : files.length === 0 ? (
                        <div
                            style={{
                              padding: 64,
                              background: "var(--app-hover, #FAFAFA)",
                              borderRadius: 16,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                              textAlign: "center",
                            }}
                        >
                          <EmptyDocIcon />

                          <p
                              style={{
                                fontSize: 18,
                                color: "var(--app-text-secondary, #52525B)",
                                marginTop: 24,
                              }}
                          >
                            {t.noDocuments}
                          </p>
                        </div>

                    ) : (
                        <div style={{ overflowX: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 8px" }}>
                            <thead>
                            <tr>
                              <th style={{ textAlign: "left", padding: "16px", background: "var(--app-hover, #FAFAFA)" }}>{t.tableName}</th>
                              <th style={{ textAlign: "left", padding: "16px", background: "var(--app-hover, #FAFAFA)" }}>{t.tableAdded}</th>
                              <th style={{ textAlign: "left", padding: "16px", background: "var(--app-hover, #FAFAFA)" }}>{t.tableSize}</th>
                              <th style={{ padding: "16px", background: "var(--app-hover, #FAFAFA)" }}></th>
                            </tr>
                            </thead>
                            <tbody>
                            {files.map((file, idx) => (
                                <tr key={file.id}>
                                  <td style={{ padding: "16px", display: "flex", alignItems: "center", gap: 12, background: "var(--app-surface, white)", borderRadius: idx === 0 ? "12px 0 0 12px" : 0 }}>
                                    {getFileIcon(file.content_type || undefined, file.filename)}
                                    <span style={{ color: "var(--app-text, #262626)" }}>{file.filename}</span>
                                  </td>
                                  <td style={{ padding: "16px", color: "var(--app-text-muted, #A3A3A3)", background: "var(--app-surface, white)" }}>{formatDate(file.created_at)}</td>
                                  <td style={{ padding: "16px", color: "var(--app-text-muted, #A3A3A3)", background: "var(--app-surface, white)" }}>
                                    {formatFileSize(file.file_size_bytes || 0)}
                                  </td>
                                  <td style={{ padding: "16px", textAlign: "right", background: "var(--app-surface, white)", borderRadius: idx === files.length - 1 ? "0 12px 12px 0" : 0 }}>
                                    <FileMenuPopover
                                        file={file}
                                        onDownload={() => handleDownloadFile(file)}
                                        onDelete={() => handleDeleteFile(file.id)}
                                        isDeleting={deletingFileId === file.id}
                                    />
                                  </td>

                                </tr>
                            ))}
                            </tbody>
                          </table>
                        </div>
                    )}
                  </div>
              )}
            </div>
          </div>

          {error && <div style={{ color: "#DC2626", padding: 16 }}>{error}</div>}

          {/* Hidden file input for document uploads */}
          <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              onChange={handleFileChange}
          />

          <AgentModal
              isOpen={isAgentModalOpen}
              onClose={() => {
                setIsAgentModalOpen(false);
                setEditingAgent(null);
              }}
              workspaceId={workspaceId || ""}
              workspaceName={workspace?.name || ""}
              userId={userId || ""}
              onAgentCreated={handleAgentCreated}
              onAgentUpdated={handleAgentUpdated}
              editingAgent={editingAgent}
          />

          <WorkspaceEditModal
              isOpen={isWorkspaceModalOpen}
              onClose={() => setIsWorkspaceModalOpen(false)}
              workspace={workspace}
              userId={userId || ""}
              onWorkspaceUpdated={handleWorkspaceUpdated}
          />

          <DeleteModal
              isOpen={deleteModalOpen}
              title={deleteTarget?.type === "workspace" ? t.deleteWorkspaceTitle : t.deleteAgentTitle}
              message={`${t.deleteMessage} "${deleteTarget?.name}" ?`}
              onClose={() => {
                setDeleteModalOpen(false);
                setDeleteTarget(null);
              }}
              onConfirm={confirmDelete}
          />
          <style>{`
  @keyframes skeleton {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
    @keyframes bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}
  }
  @keyframes skeleton {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  @keyframes bounce {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-8px); }
  }
  
   @keyframes voiceWave {
     0% { height: 4px; }
     100% { height: 14px; }
   }
   @keyframes voiceDotPulse {
     0%, 100% { opacity: 1; }
     50% { opacity: 0.3; }
   }
   .model-list-scroll::-webkit-scrollbar {
  width: 4px;
}
.model-list-scroll::-webkit-scrollbar-thumb {
  background: #E4E4E7;
  border-radius: 4px;
}
.model-list-scroll::-webkit-scrollbar-track {
  background: transparent;
}
`}</style>
        </div>
      </div>
  );
});

export default WorkspaceDetail;
