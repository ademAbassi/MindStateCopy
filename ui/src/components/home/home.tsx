import React, { useState, useEffect } from "react";
import styled from "styled-components";
import { useNavigate } from "react-router-dom"; // Import pour la navigation
import keycloak from "../../auth/keycloak"; // Importez votre instance keycloak

// Types pour les props
interface DashboardProps {
  userName?: string;
  workspaceName?: string;
  documentCount?: number;
  agentCount?: number;
  workspaceCreationDate?: string;
}

// Conteneur principal - RÉDUIT
const MainContainer = styled.div`
  width: 100%;
  max-width: 800px; /* Réduit */
  margin: 0 auto;
  padding: 16px 20px; /* Réduit */
  background: white;
  font-family: 'Inter', sans-serif;
  border-radius: 12px; /* Réduit */
  border: 1px solid #F0F0F0;
`;

// Section de bienvenue
const WelcomeSection = styled.div`
  margin-bottom: 24px; /* Réduit */
`;

const WelcomeTitle = styled.h1`
  color: #262626;
  font-size: 28px; /* Réduit */
  font-weight: 700;
  margin: 0;
`;

// Section espaces de travail
const WorkspaceSection = styled.div`
  margin-bottom: 24px; /* Réduit */
`;

const SectionTitle = styled.h2`
  color: #262626;
  font-size: 20px; /* Réduit */
  font-weight: 600;
  margin: 0 0 12px 0; /* Réduit */
`;

// Carte espace de travail - RÉDUITE
const WorkspaceCard = styled.div`
  width: 100%;
  background: #FCFCFC;
  border: 1px solid #F0F0F0;
  border-radius: 8px; /* Réduit */
  padding: 16px; /* Réduit */
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  min-height: 100px; /* Réduit */
`;

const WorkspaceInfo = styled.div`
  flex: 1;
`;

const WorkspaceName = styled.h3`
  color: #595959;
  font-size: 16px; /* Réduit */
  font-weight: 500;
  margin: 0 0 12px 0; /* Réduit */
`;

const WorkspaceStats = styled.div`
  display: flex;
  gap: 20px; /* Réduit */
  margin-bottom: 8px; /* Réduit */
`;

const StatItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px; /* Réduit */
`;

const IconWrapper = styled.div`
  width: 18px; /* Réduit */
  height: 18px; /* Réduit */
  display: flex;
  align-items: center;
  justify-content: center;
`;

const StatText = styled.span`
  color: #595959;
  font-size: 14px; /* Réduit */
  font-weight: 500;
`;

const StatNumber = styled.span`
  color: #BFBFBF;
  font-size: 14px; /* Réduit */
  font-weight: 500;
`;

const CreationDate = styled.div`
  color: #8C8C8C;
  font-size: 12px; /* Réduit */
  font-weight: 500;
  margin-top: 4px;
`;

// Menu trois points
const ThreeDots = styled.div`
  width: 24px; /* Réduit */
  height: 24px; /* Réduit */
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
`;

const DotsContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
`;

const Dot = styled.div`
  width: 4px;
  height: 4px;
  background: #BFBFBF;
  border-radius: 50%;
`;

// Section conversations - RÉDUITE
const ConversationCard = styled.div`
  width: 100%;
  background: #FCFCFC;
  border: 1px solid #F0F0F0;
  border-radius: 8px; /* Réduit */
  padding: 20px; /* Réduit */
  text-align: center;
  margin-bottom: 24px; /* Réduit */
  min-height: 200px; /* Réduit */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
`;

// Conteneur pour l'icône SVG - RÉDUIT
const AutomationIcon = styled.div`
  width: 40px; /* Réduit */
  height: 37px; /* Réduit */
  margin-bottom: 16px; /* Réduit */
  
  svg {
    width: 100%;
    height: 100%;
  }
`;

const CardTitle = styled.h3`
  color: #454545;
  font-size: 16px; /* Réduit */
  font-weight: 600;
  margin: 0 0 12px 0; /* Réduit */
  text-align: center;
`;

const CardDescription = styled.p`
  color: #8C8C8C;
  font-size: 14px; /* Réduit */
  font-weight: 500;
  line-height: 1.4; /* Réduit */
  margin: 0 0 20px 0; /* Réduit */
  max-width: 450px; /* Réduit */
  text-align: center;
`;

const PurpleButton = styled.button`
  background: #7A1ECB;
  color: white;
  border: none;
  border-radius: 8px; /* Réduit */
  padding: 10px 24px; /* Réduit */
  font-size: 14px; /* Réduit */
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s;
  min-width: 180px; /* Réduit */

  &:hover {
    opacity: 0.9;
  }
`;

// Section agents - RÉDUITE
const AgentCard = styled.div`
  width: 100%;
  background: #FCFCFC;
  border: 1px solid #F0F0F0;
  border-radius: 8px; /* Réduit */
  padding: 20px; /* Réduit */
  text-align: center;
  min-height: 200px; /* Réduit */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
`;

const ButtonsContainer = styled.div`
  display: flex;
  gap: 12px; /* Réduit */
  justify-content: center;
  margin-top: 20px; /* Réduit */
`;

const OutlineButton = styled.button`
  background: white;
  color: #7A1ECB;
  border: 0.5px solid #D9D9D9;
  border-radius: 8px; /* Réduit */
  padding: 10px 20px; /* Réduit */
  font-size: 14px; /* Réduit */
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px; /* Réduit */
  transition: all 0.2s;
  min-width: 150px; /* Réduit */

  &:hover {
    background: #F9F9F9;
    border-color: #7A1ECB;
  }
`;

const PlusIcon = styled.div`
  width: 16px; /* Réduit */
  height: 16px; /* Réduit */
  position: relative;
  
  &::before, &::after {
    content: '';
    position: absolute;
    background: #7A1ECB;
    border-radius: 1px;
  }
  
  &::before {
    width: 2px;
    height: 10px; /* Réduit */
    top: 3px; /* Ajusté */
    left: 7px; /* Ajusté */
  }
  
  &::after {
    width: 10px; /* Réduit */
    height: 2px;
    top: 7px; /* Ajusté */
    left: 3px; /* Ajusté */
  }
`;

// Composants icônes - RÉDUITS
const DocumentIcon = () => (
  <IconWrapper>
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M4.5 4H13.5M4.5 6.75H13.5M4.5 9.5H13.5M4.5 12.25H13.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  </IconWrapper>
);

const AgentIcon = () => (
  <IconWrapper>
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M9 4.5C9 5.985 7.985 7 6.5 7C5.015 7 4 5.985 4 4.5C4 3.015 5.015 2 6.5 2C7.985 2 9 3.015 9 4.5Z" stroke="#595959" strokeWidth="1.5"/>
      <path d="M11.7 7C13.185 7 14.2 5.985 14.2 4.5C14.2 3.015 13.185 2 11.7 2" stroke="#595959" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M4.5 10.8H8.1C9.585 10.8 10.8 11.715 10.8 13.05V15.3H1.8V13.05C1.8 11.715 3.015 10.8 4.5 10.8Z" stroke="#595959" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M13.5 10.8H14.4C15.885 10.8 17.1 11.715 17.1 13.05V15.3H11.7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </IconWrapper>
);

// SVG d'automatisation réduit
const AutomationSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="40" height="37" viewBox="0 0 54 50" fill="none" preserveAspectRatio="xMidYMid meet">
    <path d="M26.5031 0L27.1356 0.0125003C29.8077 0.120602 32.4089 0.903028 34.6972 2.28694C36.9855 3.67085 38.8865 5.61125 40.2231 7.9275L40.4456 8.335L40.8906 8.4325C43.1855 8.9702 45.3314 10.0138 47.1713 11.487C49.0113 12.9601 50.499 14.8258 51.5256 16.9475L51.7881 17.5175C52.8331 19.9144 53.2683 22.5327 53.0548 25.1388C52.8413 27.7448 51.9858 30.2574 50.5646 32.4523C49.1435 34.6471 47.2009 36.4559 44.9104 37.7171C42.6199 38.9783 40.0527 39.6527 37.4381 39.68L37.0781 39.675L36.9856 39.805C35.4313 41.854 33.3102 43.4022 30.8849 44.258C28.4597 45.1138 25.8367 45.2397 23.3406 44.62L22.8756 44.4925L14.2881 49.6425C13.9296 49.8577 13.5228 49.9795 13.105 49.9967C12.6873 50.014 12.2718 49.9263 11.8968 49.7415C11.5217 49.5567 11.1989 49.2807 10.9581 48.9389C10.7172 48.5971 10.566 48.2004 10.5181 47.785L10.5031 47.5V41.4125L10.3656 41.3475C8.72449 40.5168 7.37094 39.212 6.48061 37.6025L6.22561 37.105C5.43415 35.4405 5.16235 33.5762 5.44561 31.755L5.54061 31.23L5.25061 31C3.09344 29.2132 1.49996 26.8399 0.662781 24.1669C-0.174396 21.4939 -0.219435 18.6356 0.533111 15.9375L0.71061 15.3425C1.64541 12.4707 3.45361 9.96239 5.88279 8.16785C8.31197 6.3733 11.2409 5.38206 14.2606 5.3325H14.6531L15.0281 4.92C17.8617 1.9398 21.7442 0.179697 25.8531 0.0125003L26.5031 0ZM30.5031 27.5H18.0031C17.3401 27.5 16.7042 27.7634 16.2353 28.2322C15.7665 28.7011 15.5031 29.337 15.5031 30C15.5031 30.663 15.7665 31.2989 16.2353 31.7678C16.7042 32.2366 17.3401 32.5 18.0031 32.5H30.5031C31.1662 32.5 31.802 32.2366 32.2709 31.7678C32.7397 31.2989 33.0031 30.663 33.0031 30C33.0031 29.337 32.7397 28.7011 32.2709 28.2322C31.802 27.7634 31.1662 27.5 30.5031 27.5ZM38.0031 17.5H13.0031C12.3401 17.5 11.7042 17.7634 11.2353 18.2322C10.7665 18.7011 10.5031 19.337 10.5031 20C10.5031 20.663 10.7665 21.2989 11.2353 21.7678C11.7042 22.2366 12.3401 22.5 13.0031 22.5H38.0031C38.6662 22.5 39.302 22.2366 39.7709 21.7678C40.2397 21.2989 40.5031 20.663 40.5031 20C40.5031 19.337 40.2397 18.7011 39.7709 18.2322C39.302 17.7634 38.6662 17.5 38.0031 17.5Z" fill="#CDACFF"/>
  </svg>
);

const Dashboard: React.FC<DashboardProps> = ({
  userName = "Ines",
  workspaceName = "Nom premier espace",
  documentCount = 0,
  agentCount = 0,
  workspaceCreationDate = "Date : 2024/01/02"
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
  
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate(); // Hook pour la navigation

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

  // Fonctions de navigation
  const navigateToConversations = () => {
    navigate("/convers"); // Vers la page des conversations
  };

  const navigateToCreateAgent = () => {
    navigate("/agent"); // Vers la page de création d'agent
  };

  const navigateToAgents = () => {
    navigate("/agents"); // Vers la page d'exploration des agents
  };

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
      {/* Section de bienvenue */}
      <WelcomeSection>
        <WelcomeTitle>Bienvenue {userProfile.userName || userName} !</WelcomeTitle>
      </WelcomeSection>

      {/* Espaces de travail */}
      <WorkspaceSection>
        <SectionTitle>Espaces de travail</SectionTitle>
        <WorkspaceCard>
          <WorkspaceInfo>
            <WorkspaceName>{workspaceName}</WorkspaceName>
            <WorkspaceStats>
              <StatItem>
                <DocumentIcon />
                <StatText>Documents</StatText>
                <StatNumber>{documentCount}</StatNumber>
              </StatItem>
              <StatItem>
                <AgentIcon />
                <StatText>Agents</StatText>
                <StatNumber>{agentCount}</StatNumber>
              </StatItem>
            </WorkspaceStats>
            <CreationDate>{workspaceCreationDate}</CreationDate>
          </WorkspaceInfo>
          <ThreeDots>
            <DotsContainer>
              <Dot />
              <Dot />
              <Dot />
            </DotsContainer>
          </ThreeDots>
        </WorkspaceCard>
      </WorkspaceSection>

      {/* Conversations récentes */}
      <WorkspaceSection>
        <SectionTitle>Conversations récentes</SectionTitle>
        <ConversationCard>
          <AutomationIcon>
            <AutomationSvg />
          </AutomationIcon>
          <CardTitle>Lancez votre première automatisation !</CardTitle>
          <CardDescription>
            Chaque conversation crée un Agent M pour une mission spécifique dans votre espace de travail actuel.
          </CardDescription>
          <PurpleButton onClick={navigateToConversations}>
            Démarrer une conversation
          </PurpleButton>
        </ConversationCard>
      </WorkspaceSection>

      {/* Mes agents */}
      <WorkspaceSection>
        <SectionTitle>Mes agents</SectionTitle>
        <AgentCard>
          <CardTitle>Créez votre premier Agent M !</CardTitle>
          <CardDescription>
            Lancez une automatisation en conversation ou choisissez un modèle dans la galerie.
          </CardDescription>
          <ButtonsContainer>
            <PurpleButton onClick={navigateToAgents}>
              Explorer nos agents
            </PurpleButton>
            <OutlineButton onClick={navigateToCreateAgent}>
              <PlusIcon />
              Créer votre agent
            </OutlineButton>
          </ButtonsContainer>
        </AgentCard>
      </WorkspaceSection>
    </MainContainer>
  );
};

export default Dashboard;