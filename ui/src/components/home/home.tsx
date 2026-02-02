import React, { useState, useEffect } from "react";
import styled from "styled-components";
import { useNavigate } from "react-router-dom";
import { getKeycloak } from "../../auth/keycloak-singleton.ts";

const keycloak = getKeycloak();  // ← shared instance
import { getAgentsByUser } from "../../api/agents";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

// Types pour les props
interface DashboardProps {
  userName?: string;
  workspaceName?: string;
  documentCount?: number;
  workspaceCreationDate?: string;
}

// Conteneur principal - SEULEMENT overflow-x: hidden ajouté
const MainContainer = styled.div`
  width: 100%;
  margin: 0 auto;
  padding: 16px 20px 60px 20px;
  background: white;
  font-family: 'Inter', sans-serif;
  box-sizing: border-box;
  overflow-x: hidden; /* Ajouté pour empêcher le scroll horizontal */
`;

// Sections (inchangées)
const WelcomeSection = styled.div`
  margin-bottom: 32px;
`;

const WelcomeTitle = styled.h1`
  color: #262626;
  font-size: 28px;
  font-weight: 700;
  margin: 0;
  font-family: 'Inter', sans-serif;
`;

const WorkspaceSection = styled.div`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  color: #262626;
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 16px 0;
  font-family: 'Inter', sans-serif;
`;

// Carte espace de travail (inchangée)
const WorkspaceCard = styled.div`
  width: 306px;
  height: 103px;
  padding: 16px;
  background: white;
  border-radius: 12px;
  border: 1px solid #F0F0F0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  box-sizing: border-box;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: #7A1ECB;
    box-shadow: 0 4px 12px rgba(122, 30, 203, 0.15);
  }
`;

// Header : espacement fixe et alignement parfait
const WorkspaceHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start; /* Aligné en haut pour multiline */
  gap: 12px;               /* Espace constant entre nom et menu */
  min-height: 48px;        /* Cohérence verticale */
`;

// Nom de l'espace : retour à la ligne propre + espacement contrôlé
const WorkspaceName = styled.span`
  color: #595959;
  font-size: 18px;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
  white-space: normal;
  word-break: break-word;
  overflow-wrap: break-word;
  line-height: 1.3;
  flex: 1;                 /* Prend l'espace disponible */
  max-width: 210px;        /* Laisse de la place au menu */
  text-align: left;
`;

// Stats centrées en bas
const WorkspaceStatsContainer = styled.div`
  display: flex;
  justify-content: center;
  gap: 24px;
  margin-top: 8px;
`;

const StatContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const StatText = styled.span`
  color: #595959;
  font-size: 16px;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
`;

const StatNumber = styled.span`
  color: #BFBFBF;
  font-size: 16px;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
`;

// Icônes SVG (inchangées)
const MenuIconSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <g clipPath="url(#clip0_539_1916)">
      <path d="M12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M19 13C19.2652 13 19.5196 12.8946 19.7071 12.7071C19.8946 12.5196 20 12.2652 20 12C20 11.7348 19.8946 11.4804 19.7071 11.2929C19.5196 11.1054 19.2652 11 19 11C18.7348 11 18.4804 11.1054 18.2929 11.2929C18.1054 11.4804 18 11.7348 18 12C18 12.2652 18.1054 12.5196 18.2929 12.7071C18.4804 12.8946 18.7348 13 19 13Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M5 13C5.26522 13 5.51957 12.8946 5.70711 12.7071C5.89464 12.5196 6 12.2652 6 12C6 11.7348 5.89464 11.4804 5.70711 11.2929C5.51957 11.1054 5.26522 11 5 11C4.73478 11 4.48043 11.1054 4.29289 11.2929C4.10536 11.4804 4 11.7348 4 12C4 12.2652 4.10536 12.5196 4.29289 12.7071C4.48043 12.8946 4.73478 13 5 13Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <defs>
      <clipPath id="clip0_539_1916">
        <rect width="24" height="24" fill="white" transform="matrix(0 -1 1 0 0 24)"/>
      </clipPath>
    </defs>
  </svg>
);

const DocumentIconSvg = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M15.5 13C14.5717 13 13.6815 13.3687 13.0251 14.0251C12.3687 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 12.3687 19.3185 13.0251 19.9749C13.6815 20.6313 14.5717 21 15.5 21C16.4283 21 17.3185 20.6313 17.9749 19.9749C18.6313 19.3185 19 18.4283 19 17.5V15.7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M8.5 13C9.42826 13 10.3185 13.3687 10.9749 14.0251C11.6313 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 11.6313 19.3185 10.9749 19.9749C10.3185 20.6313 9.42826 21 8.5 21C7.57174 21 6.6815 20.6313 6.02513 19.9749C5.36875 19.3185 5 18.4283 5 17.5V15.7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.4283 9 17.5 9H17" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M19 9.3V6.5C19 5.57174 18.6313 4.6815 17.9749 4.02513C17.3185 3.36875 16.4283 3 15.5 3C14.5717 3 13.6815 3.36875 13.0251 4.02513C12.3687 4.6815 12 5.57174 12 6.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M6.5 16C5.57174 16 4.6815 15.6313 4.02513 14.9749C3.36875 14.3185 3 13.4283 3 12.5C3 11.5717 3.36875 10.6815 4.02513 10.0251C4.6815 9.36875 5.57174 9 6.5 9H7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M5 9.3V6.5C5 5.57174 5.36875 4.6815 6.02513 4.02513C6.6815 3.36875 7.57174 3 8.5 3C9.42826 3 10.3185 3.36875 10.9749 4.02513C11.6313 4.6815 12 5.57174 12 6.5V16.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const AgentIconSvg = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M18 17H11C10.4696 17 9.96086 16.7893 9.58579 16.4142C9.21071 16.0391 9 15.5304 9 15V5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H15L20 8V15C20 15.5304 19.7893 16.0391 19.4142 16.4142C19.0391 16.7893 18.5304 17 18 17Z" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M16 17V19C16 19.5304 15.7893 20.0391 15.4142 20.4142C15.0391 20.7893 14.5304 21 14 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V9C5 8.46957 5.21071 7.96086 5.58579 7.58579C5.96086 7.21071 6.46957 7 7 7H9" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// Boutons (inchangés)
const PrimaryButton = styled.button`
  display: flex;
  padding: 12px 16px;
  justify-content: center;
  align-items: center;
  gap: 10px;
  border-radius: 16px;
  border: 0.5px solid #D9D9D9;
  background: #7A1ECB;
  color: white;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  min-width: 180px;
  font-family: 'Inter', sans-serif;

  &:hover {
    opacity: 0.9;
    box-shadow: 0 4px 12px rgba(122, 30, 203, 0.2);
  }
`;

const OutlineButton = styled.button`
  display: flex;
  padding: 12px 16px;
  justify-content: center;
  align-items: center;
  gap: 10px;
  border-radius: 16px;
  border: 0.5px solid #D9D9D9;
  background: #FFF;
  color: #7A1ECB;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  min-width: 180px;
  font-family: 'Inter', sans-serif;

  &:hover {
    background: #F5F0FF;
    box-shadow: 0 2px 8px rgba(122, 30, 203, 0.1);
  }
`;

const PlusIconPrimary = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 4V16" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <path d="M4 10H16" stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

const PlusIconOutline = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 4V16" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round"/>
    <path d="M4 10H16" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

// Cartes restantes (inchangées)
const ConversationCard = styled.div`
  width: 100%;
  background: #FCFCFC;
  border: 1px solid #F0F0F0;
  border-radius: 12px;
  padding: 32px;
  margin-bottom: 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
`;

const AutomationIcon = styled.div`
  width: 60px;
  height: 60px;
  margin-bottom: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  
  svg {
    width: 100%;
    height: 100%;
  }
`;

const ConversationSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60" fill="none">
    <g clipPath="url(#clip0_539_1927)">
      <path d="M30.9992 5L31.6317 5.0125C34.3038 5.1206 36.905 5.90303 39.1933 7.28694C41.4816 8.67085 43.3826 10.6113 44.7192 12.9275L44.9417 13.335L45.3867 13.4325C47.6816 13.9702 49.8275 15.0138 51.6674 16.487C53.5074 17.9601 54.9951 19.8258 56.0217 21.9475L56.2842 22.5175C57.3292 24.9144 57.7644 27.5327 57.5509 30.1388C57.3374 32.7448 56.4819 35.2574 55.0607 37.4523C53.6396 39.6471 51.697 41.4559 49.4065 42.7171C47.116 43.9783 44.5488 44.6527 41.9342 44.68L41.5742 44.675L41.4817 44.805C39.9273 46.854 37.8063 48.4022 35.381 49.258C32.9557 50.1138 30.3328 50.2397 27.8367 49.62L27.3717 49.4925L18.7842 54.6425C18.4257 54.8577 18.0189 54.9795 17.6011 54.9967C17.1834 55.014 16.7679 54.9263 16.3928 54.7415C16.0178 54.5567 15.695 54.2807 15.4542 53.9389C15.2133 53.5971 15.0621 53.2004 15.0142 52.785L14.9992 52.5V46.4125L14.8617 46.3475C13.2206 45.5168 11.867 44.212 10.9767 42.6025L10.7217 42.105C9.93025 40.4405 9.65844 38.5762 9.9417 36.755L10.0367 36.23L9.7467 36C7.58953 34.2132 5.99605 31.8399 5.15888 29.1669C4.3217 26.4939 4.27666 23.6356 5.0292 20.9375L5.2067 20.3425C6.1415 17.4707 7.94971 14.9624 10.3789 13.1678C12.8081 11.3733 15.737 10.3821 18.7567 10.3325H19.1492L19.5242 9.92C22.3578 6.9398 26.2403 5.1797 30.3492 5.0125L30.9992 5ZM34.9992 32.5H22.4992C21.8362 32.5 21.2003 32.7634 20.7314 33.2322C20.2626 33.7011 19.9992 34.337 19.9992 35C19.9992 35.663 20.2626 36.2989 20.7314 36.7678C21.2003 37.2366 21.8362 37.5 22.4992 37.5H34.9992C35.6622 37.5 36.2981 37.2366 36.767 36.7678C37.2358 36.2989 37.4992 35.663 37.4992 35C37.4992 34.337 37.2358 33.7011 36.767 33.2322C36.2981 32.7634 35.6622 32.5 34.9992 32.5ZM42.4992 22.5H17.4992C16.8362 22.5 16.2003 22.7634 15.7314 23.2322C15.2626 23.7011 14.9992 24.337 14.9992 25C14.9992 25.663 15.2626 26.2989 15.7314 26.7678C16.2003 27.2366 16.8362 27.5 17.4992 27.5H42.4992C43.1622 27.5 43.7981 27.2366 44.267 26.7678C44.7358 26.2989 44.9992 25.663 44.9992 25C44.9992 24.337 44.7358 23.7011 44.267 23.2322C43.7981 22.7634 43.1622 22.5 42.4992 22.5Z" fill="#CDACFF"/>
    </g>
    <defs>
      <clipPath id="clip0_539_1927">
        <rect width="60" height="60" fill="white"/>
      </clipPath>
    </defs>
  </svg>
);

const CardTitle = styled.h3`
  color: #454545;
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 16px 0;
  text-align: center;
  font-family: 'Inter', sans-serif;
  width: 100%;
`;

const CardDescription = styled.p`
  color: #8C8C8C;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.5;
  margin: 0 0 32px 0;
  max-width: 100%;
  text-align: center;
  font-family: 'Inter', sans-serif;
`;

const AgentCard = styled.div`
  width: 100%;
  background: #FCFCFC;
  border: 1px solid #F0F0F0;
  border-radius: 12px;
  padding: 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
`;

const ButtonsContainer = styled.div`
  display: flex;
  gap: 16px;
  justify-content: center;
  margin-top: 24px;
  flex-wrap: wrap;
`;

// Le reste du code React (Dashboard component) reste COMPLÈTEMENT inchangé
const Dashboard: React.FC<DashboardProps> = ({
  userName = "Ines",
  documentCount = 0,
}) => {
  const [userProfile, setUserProfile] = useState<{
    givenName: string;
    familyName: string;
    userName: string;
  }>({
    givenName: "",
    familyName: "",
    userName: ""
  });

  const [agentCount, setAgentCount] = useState<number>(0);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [loading, setLoading] = useState(true);

  // Langue actuelle
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return localStorage.getItem("selectedLanguage") || "Français";
  });

  // Traductions
  const translations = {
    Français: {
      welcome: "Bienvenue",
      workspaces: "Espaces de travail",
      workspaceName: "Gestion espace de travail",
      recentConversations: "Conversations récentes",
      startAutomation: "Lancez votre première automatisation !",
      conversationDesc: "Chaque conversation crée un Agent IA pour une mission spécifique dans votre espace de travail actuel.",
      startConversation: "Démarrer une conversation",
      myAgents: "Mes agents",
      createFirstAgent: "Créez votre premier Agent IA !",
      agentDesc: "Lancez une automatisation en conversation ou choisissez un modèle dans la galerie.",
      exploreAgents: "Explorer nos agents",
      createAgent: "Créer votre agent",
      agents: "Agents",
      documents: "Documents",
    },
    English: {
      welcome: "Welcome",
      workspaces: "Workspaces",
      workspaceName: "Workspace Management",
      recentConversations: "Recent conversations",
      startAutomation: "Start your first automation!",
      conversationDesc: "Each conversation creates an AI Agent for a specific mission in your current workspace.",
      startConversation: "Start a conversation",
      myAgents: "My agents",
      createFirstAgent: "Create your first AI Agent!",
      agentDesc: "Start an automation in conversation or choose a template from the gallery.",
      exploreAgents: "Explore our agents",
      createAgent: "Create your agent",
      agents: "Agents",
      documents: "Documents",
    },
    Espagnol: {
      welcome: "¡Bienvenido",
      workspaces: "Espacios de trabajo",
      workspaceName: "Gestión de espacio de travail",
      recentConversations: "Conversaciones recientes",
      startAutomation: "¡Inicia tu primera automatización!",
      conversationDesc: "Cada conversación crea un Agente IA para una misión específica en tu espacio de trabajo actual.",
      startConversation: "Iniciar una conversación",
      myAgents: "Mis agentes",
      createFirstAgent: "¡Crea tu primer Agente IA!",
      agentDesc: "Inicia una automatización en conversación o elige una plantilla de la galería.",
      exploreAgents: "Explorar nuestros agentes",
      createAgent: "Crear tu agente",
      agents: "Agentes",
      documents: "Documentos",
    },
    Deutsch: {
      welcome: "Willkommen",
      workspaces: "Arbeitsbereiche",
      workspaceName: "Arbeitsbereichsverwaltung",
      recentConversations: "Neueste Gespräche",
      startAutomation: "Starten Sie Ihre erste Automatisierung!",
      conversationDesc: "Jedes Gespräch erstellt einen KI-Agenten für eine spezifische Aufgabe in Ihrem aktuellen Arbeitsbereich.",
      startConversation: "Ein Gespräch starten",
      myAgents: "Meine Agenten",
      createFirstAgent: "Erstellen Sie Ihren ersten KI-Agenten!",
      agentDesc: "Starten Sie eine Automatisierung im Gespräch oder wählen Sie eine Vorlage aus der Galerie.",
      exploreAgents: "Unsere Agenten entdecken",
      createAgent: "Agent erstellen",
      agents: "Agenten",
      documents: "Dokumente",
    },
  };

  const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

  // Écoute des changements de langue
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

  const navigate = useNavigate();
  const { userId, isAuthenticated } = useKeycloakUser();

  useEffect(() => {
    const loadUserProfile = () => {
      try {
        setLoading(true);
        if (keycloak.tokenParsed) {
          const token = keycloak.tokenParsed;
          const givenName = token.given_name || "";
          const familyName = token.family_name || "";
          const fullName = `${givenName} ${familyName}`.trim() || userName;

          setUserProfile({
            givenName,
            familyName,
            userName: fullName
          });
        }
      } catch (error) {
        console.error("Erreur lors du chargement du profil:", error);
      } finally {
        setLoading(false);
      }
    };

    loadUserProfile();
  }, [userName]);

  useEffect(() => {
    const fetchAgentCount = async () => {
      if (!userId || !isAuthenticated) {
        setAgentCount(0);
        setLoadingCounts(false);
        return;
      }

      try {
        setLoadingCounts(true);
        const data = await getAgentsByUser(userId);
        const agentsArray = Array.isArray(data)
          ? data
          : Array.isArray(data?.agents)
            ? data.agents
            : [];

        const dynamicAgents = agentsArray.filter((agent: any) =>
          !String(agent.id).startsWith("static-")
        );

        setAgentCount(dynamicAgents.length);
      } catch (error) {
        console.error("Erreur lors du chargement des agents:", error);
        setAgentCount(0);
      } finally {
        setLoadingCounts(false);
      }
    };

    fetchAgentCount();
  }, [userId, isAuthenticated]);

  const navigateToConversations = () => navigate("/convers");
  const navigateToCreateAgent = () => navigate("/agent");
  const navigateToAgents = () => navigate("/agents");
  const navigateToWorkspaces = () => navigate("/workspaces");

  if (loading) {
    return (
      <MainContainer>
        <WelcomeSection>
          <WelcomeTitle>Chargement...</WelcomeTitle>
        </WelcomeSection>
      </MainContainer>
    );
  }

  return (
    <MainContainer>
      <WelcomeSection>
        <WelcomeTitle>{t.welcome} {userProfile.userName || userName} !</WelcomeTitle>
      </WelcomeSection>

      <WorkspaceSection>
        <SectionTitle>{t.workspaces}</SectionTitle>
        <WorkspaceCard onClick={navigateToWorkspaces}>
          <div>
            <WorkspaceHeader>
              <WorkspaceName>{t.workspaceName}</WorkspaceName>
              <MenuIconSvg />
            </WorkspaceHeader>

            <WorkspaceStatsContainer>
              <StatContainer>
                <DocumentIconSvg />
                <StatText>{t.agents}</StatText>
                <StatNumber>{loadingCounts ? "..." : agentCount}</StatNumber>
              </StatContainer>
              <StatContainer>
                <AgentIconSvg />
                <StatText>{t.documents}</StatText>
                <StatNumber>{documentCount}</StatNumber>
              </StatContainer>
            </WorkspaceStatsContainer>
          </div>
        </WorkspaceCard>
      </WorkspaceSection>

      <WorkspaceSection>
        <SectionTitle>{t.recentConversations}</SectionTitle>
        <ConversationCard>
          <AutomationIcon>
            <ConversationSvg />
          </AutomationIcon>
          <CardTitle>{t.startAutomation}</CardTitle>
          <CardDescription>{t.conversationDesc}</CardDescription>
          <PrimaryButton onClick={navigateToConversations}>
            {t.startConversation}
          </PrimaryButton>
        </ConversationCard>
      </WorkspaceSection>

      <WorkspaceSection>
        <SectionTitle>{t.myAgents}</SectionTitle>
        <AgentCard>
          <CardTitle>{t.createFirstAgent}</CardTitle>
          <CardDescription>{t.agentDesc}</CardDescription>
          <ButtonsContainer>
            <PrimaryButton onClick={navigateToAgents}>
              {t.exploreAgents}
            </PrimaryButton>
            <OutlineButton onClick={navigateToCreateAgent}>
              <PlusIconOutline />
              {t.createAgent}
            </OutlineButton>
          </ButtonsContainer>
        </AgentCard>
      </WorkspaceSection>
    </MainContainer>
  );
};

export default Dashboard;