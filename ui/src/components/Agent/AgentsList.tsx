import React, { JSX, useEffect, useState } from "react";
import "../styles.css";
import { deleteAgent, getAgentsByUser, updateAgent } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate } from "react-router-dom";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiEdit3, FiTrash2 } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const navigate = useNavigate();
    const { userId, isAuthenticated } = useKeycloakUser();

    // État pour la langue actuelle
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    // Traductions pour chaque langue
    const translations = {
        'Français': {
            loading: "Chargement...",
            delete: "Supprimer",
            edit: "Modifier",
            launch: "Lancer",
            deleteConfirmation: (name: string) => `Supprimer "${name}" ?`,
            deleteError: "Erreur suppression",
            updateError: "Erreur mise à jour",
            loadError: "Impossible de charger les agents dynamiques.",
            noDescription: "Aucune description disponible.",

            // Noms des agents
            Recruiter: "Recruiter",
            BankChat: "BankChat",
            BankChat2: "BankChat 2", // Deuxième BankChat
            QaTester: "QA Tester",
            Travel: "Agent de voyage",
            SmartDocs: "SmartDocs",
            LegalAgent: "LegalAgent",
            FinanceBot: "FinanceBot",
            GovFlow: "GovFlow",

            // Descriptions
            legalDescription: "Analysez instantanément vos contrats, identifiez les risques juridiques cachés et obtenez des conseils d'expert",
            recruiterDescription: "Analyse de CVs, extraction de compétences et matching avec des offres",
            financeDescription: "Analysez vos bilans complexes, suivez vos KPIs stratégiques et automatisez vos rapports d'audit et de risques en un clic",
            smartDocsDescription: "Créez vos contrats et documents officiels en quelques secondes et gérez les cycles de signature de manière intelligente et sécurisée",
            govFlowDescription: "Automatisez vos déclarations TVA et IS, analysez vos documents fiscaux et préparez vos audits en toute sérénité",
            qaTesterDescription: "Générez vos suites de tests unitaires, d'intégration et E2E tout en maximisant votre couverture de code automatiquement",
            bankChatDescription: "Analysez vos flux, calculez votre scoring et simulez vos emprunts avec une assistance intelligente 24/7",
            bankChat2Description: "Deuxième instance - Analysez vos flux, calculez votre scoring et simulez vos emprunts avec une assistance intelligente 24/7",
            travelDescription: "Réserver vos billets d'avion, de train ... et obtenez des conseils pour le logement",

            // Sous-titres
            recruiterSubtitle: "Matcher les meilleurs talents",
            qaTesterSubtitle: "Sécuriser votre Code & Qualité",
            bankChatSubtitle: "Gérer vos flux bancaires",
            bankChat2Subtitle: "Gestion bancaire secondaire",
            smartDocsSubtitle: "Automatiser vos Documents & Signatures",
            legalSubtitle: "Sécuriser votre Conformité & Contrats",
            financeSubtitle: "Maîtriser votre Performance Financière",
            govFlowSubtitle: "Maîtriser votre Conformité Fiscale",
            travelSubtitle: "Réservez votre voyage"
        },
        'English': {
            loading: "Loading...",
            delete: "Delete",
            edit: "Edit",
            launch: "Launch",
            deleteConfirmation: (name: string) => `Delete "${name}"?`,
            deleteError: "Error deleting",
            updateError: "Error updating",
            loadError: "Unable to load dynamic agents.",
            noDescription: "No description available.",

            // Agent names
            Recruiter: "Recruiter",
            BankChat: "BankChat",
            BankChat2: "BankChat 2",
            QaTester: "QA Tester",
            Travel: "TravelAgent",
            SmartDocs: "SmartDocs",
            LegalAgent: "LegalAgent",
            FinanceBot: "FinanceBot",
            GovFlow: "GovFlow",

            // Descriptions
            legalDescription: "Instantly analyze your contracts, identify hidden legal risks and get expert advice",
            recruiterDescription: "CV analysis, skills extraction and job matching",
            financeDescription: "Analyze your complex financial statements, track your strategic KPIs and automate your audit and risk reports with one click",
            smartDocsDescription: "Create your contracts and official documents in seconds and manage signature cycles intelligently and securely",
            govFlowDescription: "Automate your VAT and IS declarations, analyze your tax documents and prepare your audits with peace of mind",
            qaTesterDescription: "Generate your unit, integration and E2E test suites while maximizing your code coverage automatically",
            bankChatDescription: "Analyze your flows, calculate your scoring and simulate your loans with 24/7 intelligent assistance",
            bankChat2Description: "Second instance - Analyze your flows, calculate your scoring and simulate your loans with 24/7 intelligent assistance",
            travelDescription: "Book your plane and train tickets ... and get advice on accommodation",

            // Subtitles
            recruiterSubtitle: "Match the best talents",
            qaTesterSubtitle: "Secure your Code & Quality",
            bankChatSubtitle: "Manage your banking flows",
            bankChat2Subtitle: "Secondary banking management",
            smartDocsSubtitle: "Automate your Documents & Signatures",
            legalSubtitle: "Secure your Compliance & Contracts",
            financeSubtitle: "Master your Financial Performance",
            govFlowSubtitle: "Master your Tax Compliance",
            travelSubtitle: "Book your trip"
        },
        'Espagnol': {
            loading: "Cargando...",
            delete: "Eliminar",
            edit: "Editar",
            launch: "Lanzar",
            deleteConfirmation: (name: string) => `¿Eliminar "${name}"?`,
            deleteError: "Error al eliminar",
            updateError: "Error al actualizar",
            loadError: "No se pueden cargar los agentes dinámicos.",
            noDescription: "No hay descripción disponible.",

            // Nombres de agentes
            Recruiter: "Recruiter",
            BankChat: "BankChat",
            BankChat2: "BankChat 2",
            QaTester: "QA Tester",
            Travel: "ViajarAgente",
            SmartDocs: "SmartDocs",
            LegalAgent: "LegalAgent",
            FinanceBot: "FinanceBot",
            GovFlow: "GovFlow",

            // Descripciones
            legalDescription: "Analice instantáneamente sus contratos, identifique riesgos legales ocultos y obtenga asesoramiento experto",
            recruiterDescription: "Análisis de CVs, extracción de habilidades y emparejamiento con ofertas",
            financeDescription: "Analice sus estados financieros complejos, siga sus KPIs estratégicos y automatice sus informes de auditoría y riesgos con un clic",
            smartDocsDescription: "Cree sus contratos y documentos oficiales en segundos y gestione los ciclos de firma de manera inteligente y segura",
            govFlowDescription: "Automatice sus declaraciones de IVA e IS, analice sus documentos fiscales y prepare sus auditorías con tranquilidad",
            qaTesterDescription: "Genere sus suites de pruebas unitarias, de integración y E2E mientras maximiza su cobertura de código automáticamente",
            bankChatDescription: "Analice sus flujos, calcule su scoring y simule sus préstamos con asistencia inteligente 24/7",
            bankChat2Description: "Segunda instancia - Analice sus flujos, calcule su scoring y simule sus préstamos con asistencia inteligente 24/7",
            travelDescription: "Reserva tus billetes de avión y tren ... y recibe asesoramiento sobre alojamiento",

            // Subtítulos
            recruiterSubtitle: "Emparejar los mejores talentos",
            qaTesterSubtitle: "Asegurar su Código & Calidad",
            bankChatSubtitle: "Gestionar sus flujos bancarios",
            bankChat2Subtitle: "Gestión bancaria secundaria",
            smartDocsSubtitle: "Automatizar sus Documentos & Firmas",
            legalSubtitle: "Asegurar su Cumplimiento & Contratos",
            financeSubtitle: "Dominar su Rendimiento Financiero",
            govFlowSubtitle: "Dominar su Cumplimiento Fiscal",
            travelSubtitle: "Reserva tu viaje"
        },
        'Deutsch': {
            loading: "Lädt...",
            delete: "Löschen",
            edit: "Bearbeiten",
            launch: "Starten",
            deleteConfirmation: (name: string) => `"${name}" löschen?`,
            deleteError: "Fehler beim Löschen",
            updateError: "Fehler beim Aktualisieren",
            loadError: "Dynamische Agenten können nicht geladen werden.",
            noDescription: "Keine Beschreibung verfügbar.",

            // Agentennamen
            Recruiter: "Recruiter",
            BankChat: "BankChat",
            BankChat2: "BankChat 2",
            QaTester: "QA Tester",
            Travel: "ReisenAgent",
            SmartDocs: "SmartDocs",
            LegalAgent: "LegalAgent",
            FinanceBot: "FinanceBot",
            GovFlow: "GovFlow",

            // Beschreibungen
            legalDescription: "Analysieren Sie sofort Ihre Verträge, identifizieren Sie versteckte rechtliche Risiken und erhalten Sie Expertenberatung",
            recruiterDescription: "CV-Analyse, Kompetenzextraktion und Stellenvermittlung",
            financeDescription: "Analysieren Sie Ihre komplexen Bilanzen, verfolgen Sie Ihre strategischen KPIs und automatisieren Sie Ihre Prüfungs- und Risikoberichte mit einem Klick",
            smartDocsDescription: "Erstellen Sie Ihre Verträge und offiziellen Dokumente in Sekunden und verwalten Sie Signaturzyklen intelligent und sicher",
            govFlowDescription: "Automatisieren Sie Ihre MwSt- und IS-Erklärungen, analysieren Sie Ihre Steuerdokumente und bereiten Sie Ihre Audits in Ruhe vor",
            qaTesterDescription: "Generieren Sie Ihre Unit-, Integrations- und E2E-Testsuiten und maximieren Sie automatisch Ihre Code-Abdeckung",
            bankChatDescription: "Analysieren Sie Ihre Cashflows, berechnen Sie Ihr Scoring und simulieren Sie Ihre Kredite mit intelligenter 24/7-Unterstützung",
            bankChat2Description: "Zweite Instanz - Analysieren Sie Ihre Cashflows, berechnen Sie Ihr Scoring und simulieren Sie Ihre Kredite mit intelligenter 24/7-Unterstützung",
            travelDescription: "Buchen Sie Ihre Flug- und Bahntickets ... und lassen Sie sich zu Unterkünften beraten",

            // Untertitel
            recruiterSubtitle: "Die besten Talente finden",
            qaTesterSubtitle: "Sichern Sie Ihren Code & Qualität",
            bankChatSubtitle: "Verwalten Sie Ihre Bankflüsse",
            bankChat2Subtitle: "Sekundäre Bankverwaltung",
            smartDocsSubtitle: "Automatisieren Sie Ihre Dokumente & Signaturen",
            legalSubtitle: "Sichern Sie Ihre Compliance & Verträge",
            financeSubtitle: "Beherrschen Sie Ihre Finanzleistung",
            govFlowSubtitle: "Beherrschen Sie Ihre Steuercompliance",
            travelSubtitle: "Buchen Sie Ihre Reise"
        }
    };

    // Fonction pour obtenir les traductions
    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    // Écouter les changements de localStorage pour la langue
    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener('storage', handleStorageChange);

        // Vérifier régulièrement les changements
        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    useEffect(() => {
        if (!userId || !isAuthenticated) return;
        fetchAgents();
    }, [userId, isAuthenticated, currentLanguage]); // Recharger quand la langue change

    // MODIFICATION ICI: Ajout d'un deuxième BankChat dans STATIC_AGENTS_BASE
    const STATIC_AGENTS_BASE: Omit<AgentConfig, "name" | "description">[] = [
        { id: "static-recruiter", agentKey: "recruiter", basePrompt: "", temperature: 0 },
        { id: "static-qatester", agentKey: "qaTester", basePrompt: "", temperature: 0 },
        { id: "static-bankchat", agentKey: "bankChat", basePrompt: "", temperature: 0 },
        { id: "static-bankchat2", agentKey: "bankChat2", basePrompt: "", temperature: 0 }, // DEUXIÈME BANKCHAT
        { id: "static-smartdocs", agentKey: "smartDocs", basePrompt: "", temperature: 0 },
        { id: "static-legal", agentKey: "legal", basePrompt: "", temperature: 0 },
        { id: "static-finance", agentKey: "finance", basePrompt: "", temperature: 0 },
        { id: "static-govflow", agentKey: "govFlow", basePrompt: "", temperature: 0 },
        { id: "static-travel", agentKey: "travel", basePrompt: "", temperature: 0 },
    ];

    const translateAgent = (agent: AgentConfig): AgentConfig => {
        switch (agent.agentKey) {
            case "recruiter":
                return { ...agent, name: t.Recruiter, description: t.recruiterDescription };
            case "qaTester":
                return { ...agent, name: t.QaTester, description: t.qaTesterDescription };
            case "bankChat":
                return { ...agent, name: t.BankChat, description: t.bankChatDescription };
            case "bankChat2": // DEUXIÈME BANKCHAT
                return { ...agent, name: t.BankChat2, description: t.bankChat2Description };
            case "smartDocs":
                return { ...agent, name: t.SmartDocs, description: t.smartDocsDescription };
            case "legal":
                return { ...agent, name: t.LegalAgent, description: t.legalDescription };
            case "finance":
                return { ...agent, name: t.FinanceBot, description: t.financeDescription };
            case "govFlow":
                return { ...agent, name: t.GovFlow, description: t.govFlowDescription };
            case "travel":
                return { ...agent, name: t.Travel, description: t.travelDescription };
            default:
                return agent;
        }
    };

    const fetchAgents = async () => {
        if (!userId) return;
        setLoading(true);
        setError(null);

        try {
            const data = await getAgentsByUser(userId);
            const dynamicAgents = Array.isArray(data?.agents) ? data.agents : [];

            const staticAgentsTranslated = STATIC_AGENTS_BASE.map(a =>
                translateAgent(a as AgentConfig)
            );

            setAgents([
                ...staticAgentsTranslated,
                ...dynamicAgents.map((a: AgentConfig) => ({
                    ...a,
                    id: String(a.id),
                })),
            ]);
        } catch {
            setAgents(STATIC_AGENTS_BASE.map(a => translateAgent(a as AgentConfig)));
            setError(t.loadError);
        } finally {
            setLoading(false);
        }
    };

    // Objets pour les couleurs et icônes avec les nouveaux SVG
    const AGENT_CONFIGS: Record<AgentConfig["agentKey"], {
        color: string;
        bgColor: string;
        outlineColor: string;
        glowColor: string;
        icon: JSX.Element;
        tagColor: string;
    }> = {
        recruiter: {
            color: "purple",
            bgColor: "bg-purple-700",
            outlineColor: "outline-purple-700",
            glowColor: "bg-purple-400",
            tagColor: "bg-purple-700",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3353)">
                        <path
                            d="M12.6667 11.0833C12.6667 12.763 13.3339 14.3739 14.5216 15.5617C15.7094 16.7494 17.3203 17.4167 19 17.4167C20.6797 17.4167 22.2906 16.7494 23.4783 15.5617C24.6661 14.3739 25.3333 12.763 25.3333 11.0833C25.3333 9.40363 24.6661 7.79272 23.4783 6.60499C22.2906 5.41726 20.6797 4.75 19 4.75C17.3203 4.75 15.7094 5.41726 14.5216 6.60499C13.3339 7.79272 12.6667 9.40363 12.6667 11.0833Z"
                            stroke="#822FD2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M9.5 33.25V30.0833C9.5 28.4036 10.1673 26.7927 11.355 25.605C12.5427 24.4173 14.1536 23.75 15.8333 23.75H18.2083"
                            stroke="#822FD2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M23.75 28.5C23.75 29.7598 24.2504 30.968 25.1412 31.8588C26.032 32.7496 27.2402 33.25 28.5 33.25C29.7598 33.25 30.968 32.7496 31.8588 31.8588C32.7496 30.968 33.25 29.7598 33.25 28.5C33.25 27.2402 32.7496 26.032 31.8588 25.1412C30.968 24.2504 29.7598 23.75 28.5 23.75C27.2402 23.75 26.032 24.2504 25.1412 25.1412C24.2504 26.032 23.75 27.2402 23.75 28.5Z"
                            stroke="#822FD2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M31.9833 31.9833L34.8333 34.8333" stroke="#822FD2" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3353">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        bankChat: {
            color: "blue",
            bgColor: "bg-blue-700",
            outlineColor: "outline-blue-700",
            glowColor: "bg-blue-400",
            tagColor: "bg-blue-700",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3372)">
                        <path d="M4.75 33.25H33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M4.75 15.8333H33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M7.91669 9.5L19 4.75L30.0834 9.5" stroke="#0053E0" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M6.33331 15.8333V33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M31.6667 15.8333V33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M12.6667 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M19 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M25.3333 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3372">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        // DEUXIÈME BANKCHAT - Même configuration que le premier
        bankChat2: {
            color: "blue",
            bgColor: "bg-blue-700",
            outlineColor: "outline-blue-700",
            glowColor: "bg-blue-400",
            tagColor: "bg-blue-700",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3372)">
                        <path d="M4.75 33.25H33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M4.75 15.8333H33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M7.91669 9.5L19 4.75L30.0834 9.5" stroke="#0053E0" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M6.33331 15.8333V33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M31.6667 15.8333V33.25" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M12.6667 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M19 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M25.3333 22.1667V26.9167" stroke="#0053E0" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3372">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        qaTester: {
            color: "red",
            bgColor: "bg-red-600",
            outlineColor: "outline-red-600",
            glowColor: "bg-red-200",
            tagColor: "bg-red-600",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 32 32" fill="none">
                    <g clipPath="url(#clip0_1434_3395)">
                        <path
                            d="M15.28 27.7947C11.2657 26.5503 7.90217 23.7765 5.91624 20.0726C3.93031 16.3687 3.48144 12.0321 4.66662 8C8.82066 8.19009 12.8855 6.75543 16 4C19.1144 6.75543 23.1793 8.19009 27.3333 8C28.2382 11.0788 28.1964 14.3586 27.2133 17.4133"
                            stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M20 25.3333L22.6667 28L28 22.6667" stroke="#DC2626" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3395">
                            <rect width="32" height="32" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        smartDocs: {
            color: "indigo",
            bgColor: "bg-indigo-600",
            outlineColor: "outline-indigo-600",
            glowColor: "bg-indigo-400",
            tagColor: "bg-indigo-600",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3413)">
                        <path
                            d="M22.1667 4.75V11.0833C22.1667 11.5033 22.3335 11.906 22.6304 12.2029C22.9273 12.4999 23.3301 12.6667 23.75 12.6667H30.0833"
                            stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M7.91666 12.6667V7.91667C7.91666 7.07681 8.25029 6.27136 8.84415 5.6775C9.43802 5.08363 10.2435 4.75 11.0833 4.75H22.1667L30.0833 12.6667V30.0833C30.0833 30.9232 29.7497 31.7286 29.1558 32.3225C28.562 32.9164 27.7565 33.25 26.9167 33.25H19"
                            stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M4.75 22.1667C4.75 23.4264 5.25045 24.6346 6.14124 25.5254C7.03204 26.4162 8.24022 26.9167 9.5 26.9167C10.7598 26.9167 11.968 26.4162 12.8588 25.5254C13.7496 24.6346 14.25 23.4264 14.25 22.1667C14.25 20.9069 13.7496 19.6987 12.8588 18.8079C11.968 17.9171 10.7598 17.4167 9.5 17.4167C8.24022 17.4167 7.03204 17.9171 6.14124 18.8079C5.25045 19.6987 4.75 20.9069 4.75 22.1667Z"
                            stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M7.125 26.9167L4.75 34.8333L9.5 32.4583L14.25 34.8333L11.875 26.9167" stroke="#4F46E5"
                              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3413">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        legal: {
            color: "slate",
            bgColor: "bg-slate-800",
            outlineColor: "outline-slate-800",
            glowColor: "bg-slate-400",
            tagColor: "bg-slate-800",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3432)">
                        <path d="M11.0833 31.6667H26.9166" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M9.5 9.49999L19 7.91666L28.5 9.49999" stroke="#1E293B" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M19 4.75V31.6667" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M14.25 19L9.5 9.5L4.75 19C4.75 20.2598 5.25045 21.468 6.14124 22.3588C7.03204 23.2496 8.24022 23.75 9.5 23.75C10.7598 23.75 11.968 23.2496 12.8588 22.3588C13.7496 21.468 14.25 20.2598 14.25 19Z"
                            stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M33.25 19L28.5 9.5L23.75 19C23.75 20.2598 24.2504 21.468 25.1412 22.3588C26.032 23.2496 27.2402 23.75 28.5 23.75C29.7598 23.75 30.968 23.2496 31.8588 22.3588C32.7496 21.468 33.25 20.2598 33.25 19Z"
                            stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3432">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        finance: {
            color: "sky",
            bgColor: "bg-sky-700",
            outlineColor: "outline-sky-700",
            glowColor: "bg-sky-400",
            tagColor: "bg-sky-700",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3452)">
                        <path d="M14.25 19V12.6667" stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M23.75 19V15.8333" stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M19 19V17.4167" stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M4.75 6.33334H33.25" stroke="#007C9F" strokeWidth="2" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M6.33337 6.33334V22.1667C6.33337 23.0065 6.667 23.812 7.26087 24.4058C7.85473 24.9997 8.66019 25.3333 9.50004 25.3333H28.5C29.3399 25.3333 30.1453 24.9997 30.7392 24.4058C31.3331 23.812 31.6667 23.0065 31.6667 22.1667V6.33334"
                            stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M19 25.3333V31.6667" stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M14.25 31.6667H23.75" stroke="#007C9F" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3452">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        govFlow: {
            color: "emerald",
            bgColor: "bg-emerald-700",
            outlineColor: "outline-emerald-700",
            glowColor: "bg-emerald-300",
            tagColor: "bg-emerald-700",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
                    <g clipPath="url(#clip0_1434_3475)">
                        <path d="M14.25 22.1667L23.75 12.6667" stroke="#00815A" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M15.0417 14.25C15.4789 14.25 15.8333 13.8956 15.8333 13.4584C15.8333 13.0211 15.4789 12.6667 15.0417 12.6667C14.6044 12.6667 14.25 13.0211 14.25 13.4584C14.25 13.8956 14.6044 14.25 15.0417 14.25Z"
                            fill="#00815A" stroke="#00815A" strokeWidth="2.5" strokeLinecap="round"
                            strokeLinejoin="round" />
                        <path
                            d="M22.9583 22.1666C23.3955 22.1666 23.75 21.8122 23.75 21.375C23.75 20.9378 23.3955 20.5833 22.9583 20.5833C22.5211 20.5833 22.1667 20.9378 22.1667 21.375C22.1667 21.8122 22.5211 22.1666 22.9583 22.1666Z"
                            fill="#00815A" stroke="#00815A" strokeWidth="2.5" strokeLinecap="round"
                            strokeLinejoin="round" />
                        <path
                            d="M7.91666 33.25V7.91667C7.91666 7.07681 8.25029 6.27136 8.84415 5.6775C9.43802 5.08363 10.2435 4.75 11.0833 4.75H26.9167C27.7565 4.75 28.562 5.08363 29.1558 5.6775C29.7497 6.27136 30.0833 7.07681 30.0833 7.91667V33.25L25.3333 30.0833L22.1667 33.25L19 30.0833L15.8333 33.25L12.6667 30.0833L7.91666 33.25Z"
                            stroke="#00815A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <defs>
                        <clipPath id="clip0_1434_3475">
                            <rect width="38" height="38" fill="white" />
                        </clipPath>
                    </defs>
                </svg>
            ),
        },
        travel: {
            color: "yellow",
            bgColor: "bg-yellow-600",
            outlineColor: "outline-yellow-600",
            glowColor: "bg-yellow-200",
            tagColor: "bg-yellow-600",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 32 32" fill="none">
                    <path
                        d="M30 16L18 18V26L14 24V18L2 16V14L14 12V6C14 5.4477 14.4477 5 15 5H17C17.5523 5 18 5.4477 18 6V12L30 14V16Z"
                        stroke="#DC2626"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            )
        }
    };

    const getAgentConfig = (agentKey: AgentConfig["agentKey"]) =>
        AGENT_CONFIGS[agentKey] ?? {
            color: "gray",
            bgColor: "bg-gray-600",
            outlineColor: "outline-gray-600",
            glowColor: "bg-gray-400",
            tagColor: "bg-gray-600",
            icon: <div className="w-8 h-8" />,
        };

    const STATIC_AGENT_COMPONENTS: Record<string, JSX.Element> = {
        Recruiter: <Recruiter />,
    };

    const handleAgentClick = (agent: AgentConfig) => {
        switch (agent.agentKey) {
            case "legal":
                navigate("/legal");
                break;
            case "recruiter":
                navigate("/recruiter");
                break;
            case "finance":
                navigate("/finance");
                break;
            case "smartDocs":
                navigate("/smartdocs");
                break;
            case "govFlow":
                navigate("/govflow");
                break;
            case "qaTester":
                navigate("/qatester");
                break;
            case "bankChat":
                navigate("/bank-agent");
                break;
            case "bankChat2": // Même navigation pour les deux BankChat
                navigate("/bank-agent2");
                break;
            case "travel":
                navigate("/travel");
                break;
            default:
                navigate("/convers", { state: { agentId: agent.id, workspaceId: agent.workspaceId } });
        }
    };

    const handleDeleteAgent = async (agentId: string | undefined, agentName: string) => {
        if (!agentId || agentId.startsWith("static-")) return;
        if (!window.confirm(t.deleteConfirmation(agentName))) return;
        try {
            const numericId = Number(agentId);
            if (Number.isNaN(numericId)) return;
            await deleteAgent(numericId);
            setAgents(prev => prev.filter(a => a.id !== agentId));
        } catch (err) {
            alert(t.deleteError);
        }
    };

    const handleEditAgent = (agent: AgentConfig) => {
        if (agent.id?.startsWith("static-")) return;
        setEditingAgent(agent);
    };

    const handleUpdateSubmit = async (updatedData: Partial<AgentConfig>) => {
        if (!editingAgent) return;
        const numericId = Number(editingAgent.id);
        const payload = {
            name: updatedData.name,
            description: updatedData.description,
            base_prompt: updatedData.basePrompt,
            temperature: updatedData.temperature,
            client_id: updatedData.clientId,
            workspace_id: updatedData.workspaceId,
        };
        try {
            const updated = await updateAgent(numericId, payload);
            setAgents(prev => prev.map(a => (a.id === editingAgent.id ? { ...a, ...updated } : a)));
            setEditingAgent(null);
        } catch (err) {
            alert(t.updateError);
        }
    };

    if (selectedStaticAgent) {
        return <div className="static-agent-container">{STATIC_AGENT_COMPONENTS[selectedStaticAgent]}</div>;
    }

    // Fonction pour obtenir le sous-titre basé sur le nom de l'agent
    const getAgentSubtitle = (agentKey: AgentConfig["agentKey"]) => {
        switch (agentKey) {
            case "recruiter":
                return t.recruiterSubtitle;
            case "qaTester":
                return t.qaTesterSubtitle;
            case "bankChat":
                return t.bankChatSubtitle;
            case "bankChat2":
                return t.bankChat2Subtitle;
            case "smartDocs":
                return t.smartDocsSubtitle;
            case "legal":
                return t.legalSubtitle;
            case "finance":
                return t.financeSubtitle;
            case "govFlow":
                return t.govFlowSubtitle;
            case "travel":
                return t.travelSubtitle;
        }
    };


    // Fonction pour grouper les agents par ligne de 3
    const chunkArray = (arr: AgentConfig[], size: number) => {
        const chunks = [];
        for (let i = 0; i < arr.length; i += size) {
            chunks.push(arr.slice(i, i + size));
        }
        return chunks;
    };

    const agentChunks = chunkArray(agents, 3);

    return (
        <div
            className="w-full p-6 bg-white rounded-2xl outline outline-1 outline-offset-[-1px] outline-zinc-100 inline-flex flex-col justify-start items-center gap-8 overflow-x-hidden">
            {editingAgent && (
                <EditAgentModal
                    agent={editingAgent}
                    onClose={() => setEditingAgent(null)}
                    onSubmit={handleUpdateSubmit}
                />
            )}

            {/* AJOUT DU TITRE "Catalogue des agents" ici */}
            <div className="w-full">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                    {currentLanguage === 'Français' ? 'Catalogue des Agents' :
                        currentLanguage === 'English' ? 'Agents Catalog' :
                            currentLanguage === 'Espagnol' ? 'Catálogo de agentes' :
                                currentLanguage === 'Deutsch' ? 'Agentenkatalog' : 'Catalogue des agents'}
                </h1>
            </div>

            {loading && <p className="text-center">{t.loading}</p>}
            {error && <p className="text-red-500 text-center">Erreur : {error}</p>}

            {/* Grille avec les dimensions réduites */}
            <div className="w-full flex flex-col gap-4">
                {agentChunks.map((chunk, rowIndex) => (
                    <div
                        key={rowIndex}
                        className="w-full flex flex-col md:flex-row justify-start items-start gap-4"
                    >
                        {chunk.map((agent) => {
                            const idString = String(agent.id || "");
                            const isStatic = idString.startsWith("static-");
                            const config = getAgentConfig(agent.agentKey);
                            const subtitle = getAgentSubtitle(agent.agentKey);

                            return (
                                <div
                                    key={agent.id || agent.name}
                                    className="w-full md:w-[calc(33.333%-10px)] h-52 relative bg-white rounded-xl outline outline-1 outline-offset-[-1px] outline-zinc-100/50 overflow-hidden cursor-pointer hover:shadow-lg transition-all duration-300 flex flex-col"
                                    onClick={() => handleAgentClick(agent)}
                                >
                                    {/* Glow effect réduit */}
                                    <div
                                        className={`w-80 h-60 left-[50%] -translate-x-1/2 top-[-140px] absolute opacity-40 ${config.glowColor} blur-[40px]`} />

                                    <div className="w-full h-full px-3 py-4 flex flex-col justify-between flex-grow">
                                        {/* Contenu supérieur */}
                                        <div className="flex flex-col gap-2">
                                            <div className="flex justify-between items-start">
                                                <div
                                                    className="p-1.5 rounded-[18px] flex justify-center items-center gap-2">
                                                    {config.icon}
                                                </div>
                                                <div
                                                    className={`px-2 py-1 ${config.tagColor} rounded-[18px] flex justify-center items-center gap-2`}>
                                                    <div
                                                        className="justify-start text-white text-sm font-semibold font-['Inter']">
                                                        {agent.name}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="px-1.5 flex flex-col gap-2">
                                                <div
                                                    className="justify-start text-neutral-800 text-base font-semibold font-['Inter']">
                                                    {subtitle}
                                                </div>
                                                <div
                                                    className="justify-start text-zinc-600 text-xs font-medium font-['Inter'] leading-4 line-clamp-2 min-h-[32px]">
                                                    {agent.description || t.noDescription}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Section inférieure avec bouton et actions */}
                                        <div className="mt-3 flex justify-between items-center">
                                            {/* Bouton Lancer */}
                                            <div
                                                className="px-3 py-2 bg-neutral-50 rounded-xl outline outline-[0.50px] outline-offset-[-0.25px] outline-zinc-300 inline-flex justify-center items-center gap-2 overflow-hidden cursor-pointer hover:bg-neutral-100 transition-colors"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleAgentClick(agent);
                                                }}
                                            >
                                                <div
                                                    className="justify-start text-zinc-700 text-sm font-semibold font-['Inter']">
                                                    {t.launch}
                                                </div>
                                            </div>

                                            {/* Actions buttons for non-static agents */}
                                            {!isStatic && (
                                                <div className="flex gap-1.5">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleEditAgent(agent);
                                                        }}
                                                        title={t.edit}
                                                        className="text-gray-500 hover:text-gray-700 transition-colors p-1"
                                                    >
                                                        <FiEdit3 size={16} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteAgent(agent.id, agent.name);
                                                        }}
                                                        title={t.delete}
                                                        className="text-gray-500 hover:text-red-600 transition-colors p-1"
                                                    >
                                                        <FiTrash2 size={16} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}


export default AgentsList;