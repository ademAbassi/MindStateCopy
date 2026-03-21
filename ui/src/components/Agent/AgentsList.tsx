import React, { JSX, useEffect, useState } from "react";
import "../styles.css";
import { deleteAgent, getAgentsByUser, updateAgent, createAgent } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate } from "react-router-dom";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiEdit3, FiTrash2, FiSearch, FiArrowUpRight } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Building2, Rocket } from "lucide-react";
import toast from "react-hot-toast";
import { listWorkspaces } from "../../api/workspaces";

export interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

type AgentKey = NonNullable<AgentConfig["agentKey"]>;

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string>("Tout");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

    // États pour le formulaire de création
    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        workspaceId: ""
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);

    const navigate = useNavigate();
    const { userId, isAuthenticated } = useKeycloakUser();

    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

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
            searchPlaceholder: "Rechercher un agent (ex: contrat...)",
            createYourAgent: "Créer votre propre agent IA",
            configureAssistant: "Configurez un assistant sur mesure adapté à vos besoins uniques et vos propres bases de données.",
            createAgent: "Créer un agent",
            categories: {
                tout: "Tout",
                banqueAssurances: "Banque et Assurances",
                gouvernance: "Gouvernance",
                service: "Service",
                support: "Support",
                veille: "Veille et Analyse" // NOUVELLE CATÉGORIE
            },
            Recruiter: "Recruteur",
            BankChat: "Agent Bancaire",
            InsuranceChat: "Assurance",
            QaTester: "QA Testeur",
            Travel: "Agent de voyage",
            SmartDocs: "Agent Contractuel",
            LegalAgent: "Agent Légal",
            FinanceBot: "Agent Financier",
            GovFlow: "GovFlow",
            Scrapper: "Agent Scrapper", // NOUVEAU
            legalDescription: "Analyser instantanément vos contrats, identifier les risques juridiques cachés et obtenir des conseils d'expert.",
            recruiterDescription: "Analyser les CV et les descriptions des offres pour assurer une adéquation précise entre les candidats et les postes.",
            financeDescription: "Analyser vos bilans complexes, suivre vos KPIs stratégiques et automatiser vos rapports d'audit et de risques en un clic.",
            smartDocsDescription: "Créer vos contrats et documents officiels en quelques secondes et gérer les cycles de signature de manière intelligente et sécurisée.",
            govFlowDescription: "Automatiser vos obligations TVA et IS, analyser vos documents fiscaux et audits en toute sérénité.",
            qaTesterDescription: "Générer vos suites de tests unitaires, d'intégration et E2E tout en maximisant votre couverture de code automatiquement.",
            bankChatDescription: "Analyser vos flux bancaires et simuler vos emprunts via une assistance intelligente.",
            insuranceChatDescription: "Gérer vos contrats d'assurance, obtenir des devis personnalisés et simuler vos garanties.",
            travelDescription: "Réserver vos transports et trouver les meilleurs logements pour vos clients en quelques clics.",
            scrapperDescription: "Scraper et analyser automatiquement les appels d'offres publics, suivre les opportunités et recevoir des alertes personnalisées.", // NOUVEAU
            recruiterSubtitle: "Matcher vos opportunités et talents",
            qaTesterSubtitle: "Optimiser votre code et qualité",
            bankChatSubtitle: "Gérer vos flux bancaires",
            insuranceChatSubtitle: "Gestion de vos assurances",
            smartDocsSubtitle: "Automatiser vos documents et signatures",
            legalSubtitle: "Valider votre conformité et contrats",
            financeSubtitle: "Maîtriser votre performance financière",
            govFlowSubtitle: "Optimiser votre conformité fiscale",
            travelSubtitle: "Planifier vos déplacements et logements",
            scrapperSubtitle: "Veille automatisée des appels d'offres", // NOUVEAU

            // Traductions pour le formulaire
            createTitle: "Créer un agent",
            agentNameLabel: "Nom de l'agent",
            agentNamePlaceholder: "Entrez le nom de l'agent",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Entrez la description de l'agent",
            rulesLabel: "Règles et rôle de l'agent",
            rulesPlaceholder: "Décrivez le prompt principal de l'agent",
            workspaceLabel: "Sélectionner un espace de travail",
            workspaceLoading: "Chargement des espaces de travail...",
            workspaceEmpty: "Aucun espace de travail disponible",
            creativityLabel: "Créativité",
            cancel: "Annuler",
            submit: "Créer agent",
            submitting: "Création...",
            loadWorkspacesError: "Échec du chargement des espaces de travail",
            createSuccess: "Agent créé avec succès !",
            createError: "La création de l'agent a échoué",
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
            searchPlaceholder: "Search for an agent (e.g: contract, tender...)",
            createYourAgent: "Create your own AI agent",
            configureAssistant: "Configure a custom assistant tailored to your unique needs and your own databases.",
            createAgent: "Create an agent",
            categories: {
                tout: "All",
                banqueAssurances: "Banking and Insurance",
                gouvernance: "Governance",
                service: "Service",
                support: "Support",
                veille: "Monitoring and Analysis" // NEW CATEGORY
            },
            Recruiter: "Recruiter",
            BankChat: "Bank Agent",
            InsuranceChat: "Insurance",
            QaTester: "QA Tester",
            Travel: "Travel Agent",
            SmartDocs: "Contract Agent",
            LegalAgent: "Legal Agent",
            FinanceBot: "Financial Agent",
            GovFlow: "GovFlow",
            Scrapper: "Scrapper Agent", // NEW
            legalDescription: "Instantly analyze your contracts, identify hidden legal risks and get expert advice.",
            recruiterDescription: "Analyze CVs and job descriptions to ensure accurate matching between candidates and positions.",
            financeDescription: "Analyze your complex financial statements, track your strategic KPIs and automate your audit and risk reports with one click.",
            smartDocsDescription: "Create your contracts and official documents in seconds and manage signature cycles intelligently and securely.",
            govFlowDescription: "Automate your VAT and IS obligations, analyze your tax documents and audits with peace of mind.",
            qaTesterDescription: "Generate your unit, integration and E2E test suites while maximizing your code coverage automatically.",
            bankChatDescription: "Analyze your banking flows and simulate your loans with intelligent assistance.",
            insuranceChatDescription: "Manage your insurance contracts, get personalized quotes and simulate your coverage.",
            travelDescription: "Book your transport and find the best accommodation for your clients in a few clicks.",
            scrapperDescription: "Automatically scrape and analyze public tenders, track opportunities and receive personalized alerts.", // NEW
            recruiterSubtitle: "Match opportunities and talents",
            qaTesterSubtitle: "Optimize your code and quality",
            bankChatSubtitle: "Manage your banking flows",
            insuranceChatSubtitle: "Insurance management",
            smartDocsSubtitle: "Automate your documents and signatures",
            legalSubtitle: "Validate your compliance and contracts",
            financeSubtitle: "Master your financial performance",
            govFlowSubtitle: "Optimize your tax compliance",
            travelSubtitle: "Plan your travel and accommodation",
            scrapperSubtitle: "Automated tender monitoring", // NEW

            // Form translations
            createTitle: "Create an agent",
            agentNameLabel: "Agent name",
            agentNamePlaceholder: "Enter the agent name",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Enter the agent description",
            rulesLabel: "Agent rules and role",
            rulesPlaceholder: "Describe the agent's main prompt",
            workspaceLabel: "Select a workspace",
            workspaceLoading: "Loading workspaces...",
            workspaceEmpty: "No workspace available",
            creativityLabel: "Creativity",
            cancel: "Cancel",
            submit: "Create agent",
            submitting: "Creating...",
            loadWorkspacesError: "Failed to load workspaces",
            createSuccess: "Agent created successfully!",
            createError: "Agent creation failed",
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
            searchPlaceholder: "Buscar un agente (ej: contrato, licitación...)",
            createYourAgent: "Crea tu propio agente IA",
            configureAssistant: "Configura un asistente personalizado adaptado a tus necesidades únicas y tus propias bases de datos.",
            createAgent: "Crear un agente",
            categories: {
                tout: "Todo",
                banqueAssurances: "Banca y Seguros",
                gouvernance: "Gobernanza",
                service: "Servicio",
                support: "Soporte",
                veille: "Monitoreo y Análisis"
            },
            Recruiter: "Reclutador",
            BankChat: "Agente Bancario",
            InsuranceChat: "Seguros",
            QaTester: "Probador QA",
            Travel: "Agente de viajes",
            SmartDocs: "Agente Contractual",
            LegalAgent: "Agente Legal",
            FinanceBot: "Agente Financiero",
            GovFlow: "GovFlow",
            Scrapper: "Agente Scrapper",
            legalDescription: "Analice instantáneamente sus contratos, identifique riesgos legales ocultos y obtenga asesoramiento experto.",
            recruiterDescription: "Analice CVs y descripciones de puestos para asegurar una coincidencia precisa entre candidatos y posiciones.",
            financeDescription: "Analice sus balances complejos, siga sus KPIs estratégicos y automatice sus informes de auditoría y riesgos con un clic.",
            smartDocsDescription: "Cree sus contratos y documentos oficiales en segundos y gestione los ciclos de firma de manera inteligente y segura.",
            govFlowDescription: "Automatice sus obligaciones de IVA e IS, analice sus documentos fiscales y auditorías con tranquilidad.",
            qaTesterDescription: "Genere sus suites de pruebas unitarias, de integración y E2E mientras maximiza su cobertura de código automáticamente.",
            bankChatDescription: "Analice sus flujos bancarios y simule sus préstamos con asistencia inteligente.",
            insuranceChatDescription: "Gestione sus contratos de seguro, obtenga presupuestos personalizados y simule sus coberturas.",
            travelDescription: "Reserve sus transportes y encuentre los mejores alojamientos para sus clientes en pocos clics.",
            scrapperDescription: "Scrapear y analizar automáticamente licitaciones públicas, rastrear oportunidades y recibir alertas personalizadas.",
            recruiterSubtitle: "Emparejar oportunidades y talentos",
            qaTesterSubtitle: "Optimizar su código y calidad",
            bankChatSubtitle: "Gestionar sus flujos bancarios",
            insuranceChatSubtitle: "Gestión de sus seguros",
            smartDocsSubtitle: "Automatizar sus documentos y firmas",
            legalSubtitle: "Validar su cumplimiento y contratos",
            financeSubtitle: "Dominar su rendimiento financiero",
            govFlowSubtitle: "Optimizar su cumplimiento fiscal",
            travelSubtitle: "Planificar sus viajes y alojamientos",
            scrapperSubtitle: "Monitoreo automatizado de licitaciones",

            // Traductions pour le formulaire
            createTitle: "Crear un agente",
            agentNameLabel: "Nombre del agente",
            agentNamePlaceholder: "Ingrese el nombre del agente",
            descriptionLabel: "Descripción",
            descriptionPlaceholder: "Ingrese la descripción del agente",
            rulesLabel: "Reglas y rol del agente",
            rulesPlaceholder: "Describa el prompt principal del agente",
            workspaceLabel: "Seleccionar un espacio de trabajo",
            workspaceLoading: "Cargando espacios de trabajo...",
            workspaceEmpty: "No hay espacios de trabajo disponibles",
            creativityLabel: "Creatividad",
            cancel: "Cancelar",
            submit: "Crear agente",
            submitting: "Creando...",
            loadWorkspacesError: "Error al cargar espacios de trabajo",
            createSuccess: "¡Agente creado con éxito!",
            createError: "La creación del agente falló",
        },
        'Deutsch': {
            loading: "Laden...",
            delete: "Löschen",
            edit: "Bearbeiten",
            launch: "Starten",
            deleteConfirmation: (name: string) => `"${name}" löschen?`,
            deleteError: "Fehler beim Löschen",
            updateError: "Fehler beim Aktualisieren",
            loadError: "Dynamische Agenten können nicht geladen werden.",
            noDescription: "Keine Beschreibung verfügbar.",
            searchPlaceholder: "Agenten suchen (z.B: Vertrag, Ausschreibung...)",
            createYourAgent: "Erstellen Sie Ihren eigenen KI-Agenten",
            configureAssistant: "Konfigurieren Sie einen maßgeschneiderten Assistenten, der auf Ihre individuellen Bedürfnisse und Ihre eigenen Datenbanken zugeschnitten ist.",
            createAgent: "Agent erstellen",
            categories: {
                tout: "Alle",
                banqueAssurances: "Banken und Versicherungen",
                gouvernance: "Governance",
                service: "Service",
                support: "Support",
                veille: "Überwachung und Analyse"
            },
            Recruiter: "Personalvermittler",
            BankChat: "Bankagent",
            InsuranceChat: "Versicherung",
            QaTester: "QA-Tester",
            Travel: "Reiseagent",
            SmartDocs: "Vertragsagent",
            LegalAgent: "Rechtsagent",
            FinanceBot: "Finanzagent",
            GovFlow: "GovFlow",
            Scrapper: "Scrapper-Agent",
            legalDescription: "Analysieren Sie sofort Ihre Verträge, identifizieren Sie versteckte rechtliche Risiken und erhalten Sie Expertenrat.",
            recruiterDescription: "Analysieren Sie Lebensläufe und Stellenbeschreibungen, um eine genaue Übereinstimmung zwischen Kandidaten und Positionen sicherzustellen.",
            financeDescription: "Analysieren Sie Ihre komplexen Bilanzen, verfolgen Sie Ihre strategischen KPIs und automatisieren Sie Ihre Prüfungs- und Risikoberichte mit einem Klick.",
            smartDocsDescription: "Erstellen Sie Ihre Verträge und offiziellen Dokumente in Sekunden und verwalten Sie Signaturzyklen intelligent und sicher.",
            govFlowDescription: "Automatisieren Sie Ihre Mehrwertsteuer- und IS-Pflichten, analysieren Sie Ihre Steuerdokumente und Prüfungen mit Gelassenheit.",
            qaTesterDescription: "Generieren Sie Ihre Unit-, Integrations- und E2E-Testsuiten und maximieren Sie automatisch Ihre Codeabdeckung.",
            bankChatDescription: "Analysieren Sie Ihre Bankbewegungen und simulieren Sie Ihre Kredite mit intelligenter Unterstützung.",
            insuranceChatDescription: "Verwalten Sie Ihre Versicherungsverträge, erhalten Sie personalisierte Angebote und simulieren Sie Ihre Deckungen.",
            travelDescription: "Buchen Sie Ihre Transportmittel und finden Sie die besten Unterkünfte für Ihre Kunden mit wenigen Klicks.",
            scrapperDescription: "Automatisches Scrapen und Analysieren öffentlicher Ausschreibungen, Verfolgen von Chancen und Erhalten personalisierter Benachrichtigungen.",
            recruiterSubtitle: "Chancen und Talente zusammenbringen",
            qaTesterSubtitle: "Optimieren Sie Ihren Code und Ihre Qualität",
            bankChatSubtitle: "Verwalten Sie Ihre Bankbewegungen",
            insuranceChatSubtitle: "Verwaltung Ihrer Versicherungen",
            smartDocsSubtitle: "Automatisieren Sie Ihre Dokumente und Signaturen",
            legalSubtitle: "Validieren Sie Ihre Compliance und Verträge",
            financeSubtitle: "Meistern Sie Ihre finanzielle Leistung",
            govFlowSubtitle: "Optimieren Sie Ihre Steuerkonformität",
            travelSubtitle: "Planen Sie Ihre Reisen und Unterkünfte",
            scrapperSubtitle: "Automatisierte Ausschreibungsüberwachung",

            // Form translations
            createTitle: "Agent erstellen",
            agentNameLabel: "Agentenname",
            agentNamePlaceholder: "Agentennamen eingeben",
            descriptionLabel: "Beschreibung",
            descriptionPlaceholder: "Agentenbeschreibung eingeben",
            rulesLabel: "Agentenregeln und Rolle",
            rulesPlaceholder: "Beschreiben Sie den Hauptprompt des Agenten",
            workspaceLabel: "Arbeitsbereich auswählen",
            workspaceLoading: "Arbeitsbereiche werden geladen...",
            workspaceEmpty: "Keine Arbeitsbereiche verfügbar",
            creativityLabel: "Kreativität",
            cancel: "Abbrechen",
            submit: "Agent erstellen",
            submitting: "Erstellen...",
            loadWorkspacesError: "Arbeitsbereiche konnten nicht geladen werden",
            createSuccess: "Agent erfolgreich erstellt!",
            createError: "Agent konnte nicht erstellt werden",
        }
    };

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener('storage', handleStorageChange);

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
    }, [userId, isAuthenticated, currentLanguage]);

    // Load workspaces for this user when modal opens
    useEffect(() => {
        if (!userId || !isCreateModalOpen) return;

        (async () => {
            try {
                const data = await listWorkspaces(userId);
                const wsList = data.workspaces || [];
                setWorkspaces(wsList);

                if (wsList.length > 0 && !agent.workspaceId) {
                    setAgent(prev => ({
                        ...prev,
                        workspaceId: wsList[0].id,
                    }));
                }
            } catch (error: any) {
                toast.error(error.message || t.loadWorkspacesError);
            } finally {
                setIsLoadingWorkspaces(false);
            }
        })();
    }, [userId, isCreateModalOpen, currentLanguage]);

    const agentCategories: Record<string, string[]> = {
        "Tout": [],
        "Banque et Assurances": ["bankChat", "insuranceChat", "finance"],
        "Gouvernance": ["govFlow", "legal", "smartDocs"],
        "Service": ["recruiter", "travel"],
        "Support": ["qaTester"],
        "Veille et Analyse": ["scrapper"] // NOUVELLE CATÉGORIE
    };

    const STATIC_AGENTS_BASE: Omit<AgentConfig, "name" | "description">[] = [
        { id: "static-recruiter", agentKey: "recruiter", basePrompt: "", temperature: 0 },
        { id: "static-qatester", agentKey: "qaTester", basePrompt: "", temperature: 0 },
        { id: "static-bankchat", agentKey: "bankChat", basePrompt: "", temperature: 0 },
        { id: "static-insurancechat", agentKey: "insuranceChat", basePrompt: "", temperature: 0 },
        { id: "static-smartdocs", agentKey: "smartDocs", basePrompt: "", temperature: 0 },
        { id: "static-legal", agentKey: "legal", basePrompt: "", temperature: 0 },
        { id: "static-finance", agentKey: "finance", basePrompt: "", temperature: 0 },
        { id: "static-govflow", agentKey: "govFlow", basePrompt: "", temperature: 0 },
        { id: "static-travel", agentKey: "travel", basePrompt: "", temperature: 0 },
        { id: "static-scrapper", agentKey: "scrapper", basePrompt: "", temperature: 0 }, // NOUVEAU
    ];

    const translateAgent = (agent: AgentConfig): AgentConfig => {
        switch (agent.agentKey) {
            case "recruiter":
                return { ...agent, name: t.Recruiter, description: t.recruiterDescription };
            case "qaTester":
                return { ...agent, name: t.QaTester, description: t.qaTesterDescription };
            case "bankChat":
                return { ...agent, name: t.BankChat, description: t.bankChatDescription };
            case "insuranceChat":
                return { ...agent, name: t.InsuranceChat, description: t.insuranceChatDescription };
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
            case "scrapper": // NOUVEAU
                return { ...agent, name: t.Scrapper, description: t.scrapperDescription };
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

    const AGENT_CONFIGS: Record<AgentKey, {
        icon: JSX.Element;
        iconBgColor: string;
        iconColor: string;
        buttonBg: string;
        buttonHoverBg: string;
    }> = {
        recruiter: {
            iconBgColor: "bg-purple-100",
            iconColor: "text-purple-700",
            buttonBg: "bg-purple-50",
            buttonHoverBg: "hover:bg-purple-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-purple-700">
                    <g clipPath="url(#clip0_1434_3353)">
                        <path
                            d="M12.6667 11.0833C12.6667 12.763 13.3339 14.3739 14.5216 15.5617C15.7094 16.7494 17.3203 17.4167 19 17.4167C20.6797 17.4167 22.2906 16.7494 23.4783 15.5617C24.6661 14.3739 25.3333 12.763 25.3333 11.0833C25.3333 9.40363 24.6661 7.79272 23.4783 6.60499C22.2906 5.41726 20.6797 4.75 19 4.75C17.3203 4.75 15.7094 5.41726 14.5216 6.60499C13.3339 7.79272 12.6667 9.40363 12.6667 11.0833Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M9.5 33.25V30.0833C9.5 28.4036 10.1673 26.7927 11.355 25.605C12.5427 24.4173 14.1536 23.75 15.8333 23.75H18.2083"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M23.75 28.5C23.75 29.7598 24.2504 30.968 25.1412 31.8588C26.032 32.7496 27.2402 33.25 28.5 33.25C29.7598 33.25 30.968 32.7496 31.8588 31.8588C32.7496 30.968 33.25 29.7598 33.25 28.5C33.25 27.2402 32.7496 26.032 31.8588 25.1412C30.968 24.2504 29.7598 23.75 28.5 23.75C27.2402 23.75 26.032 24.2504 25.1412 25.1412C24.2504 26.032 23.75 27.2402 23.75 28.5Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M31.9833 31.9833L34.8333 34.8333" stroke="currentColor" strokeWidth="2.5"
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
            iconBgColor: "bg-blue-100",
            iconColor: "text-blue-700",
            buttonBg: "bg-blue-50",
            buttonHoverBg: "hover:bg-blue-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-blue-700">
                    <g clipPath="url(#clip0_1434_3372)">
                        <path d="M4.75 33.25H33.25" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M4.75 15.8333H33.25" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M7.91669 9.5L19 4.75L30.0834 9.5" stroke="currentColor" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M6.33331 15.8333V33.25" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M31.6667 15.8333V33.25" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M12.6667 22.1667V26.9167" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M19 22.1667V26.9167" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M25.3333 22.1667V26.9167" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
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
        insuranceChat: {
            iconBgColor: "bg-green-100",
            iconColor: "text-green-600",
            buttonBg: "bg-green-50",
            buttonHoverBg: "hover:bg-green-100",
            icon: (
                <Building2
                    size={24}
                    strokeWidth={1.6}
                    className="text-green-600"
                />
            ),
        },
        qaTester: {
            iconBgColor: "bg-red-100",
            iconColor: "text-red-600",
            buttonBg: "bg-red-50",
            buttonHoverBg: "hover:bg-red-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 32 32" fill="none" className="text-red-600">
                    <g clipPath="url(#clip0_1434_3395)">
                        <path
                            d="M15.28 27.7947C11.2657 26.5503 7.90217 23.7765 5.91624 20.0726C3.93031 16.3687 3.48144 12.0321 4.66662 8C8.82066 8.19009 12.8855 6.75543 16 4C19.1144 6.75543 23.1793 8.19009 27.3333 8C28.2382 11.0788 28.1964 14.3586 27.2133 17.4133"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M20 25.3333L22.6667 28L28 22.6667" stroke="currentColor" strokeWidth="2.5"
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
            iconBgColor: "bg-indigo-100",
            iconColor: "text-indigo-600",
            buttonBg: "bg-indigo-50",
            buttonHoverBg: "hover:bg-indigo-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-indigo-600">
                    <g clipPath="url(#clip0_1434_3413)">
                        <path
                            d="M22.1667 4.75V11.0833C22.1667 11.5033 22.3335 11.906 22.6304 12.2029C22.9273 12.4999 23.3301 12.6667 23.75 12.6667H30.0833"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M7.91666 12.6667V7.91667C7.91666 7.07681 8.25029 6.27136 8.84415 5.6775C9.43802 5.08363 10.2435 4.75 11.0833 4.75H22.1667L30.0833 12.6667V30.0833C30.0833 30.9232 29.7497 31.7286 29.1558 32.3225C28.562 32.9164 27.7565 33.25 26.9167 33.25H19"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M4.75 22.1667C4.75 23.4264 5.25045 24.6346 6.14124 25.5254C7.03204 26.4162 8.24022 26.9167 9.5 26.9167C10.7598 26.9167 11.968 26.4162 12.8588 25.5254C13.7496 24.6346 14.25 23.4264 14.25 22.1667C14.25 20.9069 13.7496 19.6987 12.8588 18.8079C11.968 17.9171 10.7598 17.4167 9.5 17.4167C8.24022 17.4167 7.03204 17.9171 6.14124 18.8079C5.25045 19.6987 4.75 20.9069 4.75 22.1667Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M7.125 26.9167L4.75 34.8333L9.5 32.4583L14.25 34.8333L11.875 26.9167" stroke="currentColor"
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
            iconBgColor: "bg-slate-100",
            iconColor: "text-slate-800",
            buttonBg: "bg-slate-50",
            buttonHoverBg: "hover:bg-slate-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-slate-800">
                    <g clipPath="url(#clip0_1434_3432)">
                        <path d="M11.0833 31.6667H26.9166" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M9.5 9.49999L19 7.91666L28.5 9.49999" stroke="currentColor" strokeWidth="2.5"
                              strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M19 4.75V31.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M14.25 19L9.5 9.5L4.75 19C4.75 20.2598 5.25045 21.468 6.14124 22.3588C7.03204 23.2496 8.24022 23.75 9.5 23.75C10.7598 23.75 11.968 23.2496 12.8588 22.3588C13.7496 21.468 14.25 20.2598 14.25 19Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path
                            d="M33.25 19L28.5 9.5L23.75 19C23.75 20.2598 24.2504 21.468 25.1412 22.3588C26.032 23.2496 27.2402 23.75 28.5 23.75C29.7598 23.75 30.968 23.2496 31.8588 22.3588C32.7496 21.468 33.25 20.2598 33.25 19Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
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
            iconBgColor: "bg-sky-100",
            iconColor: "text-sky-700",
            buttonBg: "bg-sky-50",
            buttonHoverBg: "hover:bg-sky-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-sky-700">
                    <g clipPath="url(#clip0_1434_3452)">
                        <path d="M14.25 19V12.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M23.75 19V15.8333" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M19 19V17.4167" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M4.75 6.33334H33.25" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M6.33337 6.33334V22.1667C6.33337 23.0065 6.667 23.812 7.26087 24.4058C7.85473 24.9997 8.66019 25.3333 9.50004 25.3333H28.5C29.3399 25.3333 30.1453 24.9997 30.7392 24.4058C31.3331 23.812 31.6667 23.0065 31.6667 22.1667V6.33334"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M19 25.3333V31.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path d="M14.25 31.6667H23.75" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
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
            iconBgColor: "bg-emerald-100",
            iconColor: "text-emerald-700",
            buttonBg: "bg-emerald-50",
            buttonHoverBg: "hover:bg-emerald-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-emerald-700">
                    <g clipPath="url(#clip0_1434_3475)">
                        <path d="M14.25 22.1667L23.75 12.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                              strokeLinejoin="round" />
                        <path
                            d="M15.0417 14.25C15.4789 14.25 15.8333 13.8956 15.8333 13.4584C15.8333 13.0211 15.4789 12.6667 15.0417 12.6667C14.6044 12.6667 14.25 13.0211 14.25 13.4584C14.25 13.8956 14.6044 14.25 15.0417 14.25Z"
                            fill="currentColor" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                            strokeLinejoin="round" />
                        <path
                            d="M22.9583 22.1666C23.3955 22.1666 23.75 21.8122 23.75 21.375C23.75 20.9378 23.3955 20.5833 22.9583 20.5833C22.5211 20.5833 22.1667 20.9378 22.1667 21.375C22.1667 21.8122 22.5211 22.1666 22.9583 22.1666Z"
                            fill="currentColor" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                            strokeLinejoin="round" />
                        <path
                            d="M7.91666 33.25V7.91667C7.91666 7.07681 8.25029 6.27136 8.84415 5.6775C9.43802 5.08363 10.2435 4.75 11.0833 4.75H26.9167C27.7565 4.75 28.562 5.08363 29.1558 5.6775C29.7497 6.27136 30.0833 7.07681 30.0833 7.91667V33.25L25.3333 30.0833L22.1667 33.25L19 30.0833L15.8333 33.25L12.6667 30.0833L7.91666 33.25Z"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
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
            iconBgColor: "bg-yellow-100",
            iconColor: "text-yellow-600",
            buttonBg: "bg-yellow-50",
            buttonHoverBg: "hover:bg-yellow-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 32 32" fill="none" className="text-yellow-600">
                    <path
                        d="M30 16L18 18V26L14 24V18L2 16V14L14 12V6C14 5.4477 14.4477 5 15 5H17C17.5523 5 18 5.4477 18 6V12L30 14V16Z"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            )
        },
        scrapper: { // NOUVEAU
            iconBgColor: "bg-orange-100",
            iconColor: "text-orange-600",
            buttonBg: "bg-orange-50",
            buttonHoverBg: "hover:bg-orange-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-orange-600">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
            )
        }
    };

    const CREATE_AGENT_CONFIG = {
        iconBgColor: "bg-[#822FD2]",
        iconColor: "text-white",
        buttonBg: "bg-purple-50",
        buttonHoverBg: "hover:bg-purple-100",
        icon: <Rocket size={24} className="text-white" />
    };

    const getAgentConfig = (agentKey?: AgentKey) =>
        (agentKey ? AGENT_CONFIGS[agentKey] : undefined) ?? {
            iconBgColor: "bg-gray-100",
            iconColor: "text-gray-600",
            buttonBg: "bg-gray-50",
            buttonHoverBg: "hover:bg-gray-100",
            icon: <div className="w-6 h-6" />,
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
            case "insuranceChat":
                navigate("/insurance-agent");
                break;
            case "travel":
                navigate("/travel");
                break;
            case "scrapper": // NOUVEAU
                navigate("/scrapper");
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

    const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
    ) => {
        const {name, value} = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const payload = {...agent, userId};
            const res = await createAgent(payload);
            if (res.id) {
                toast.success(t.createSuccess);
                fetchAgents();
                setIsCreateModalOpen(false);
                // Réinitialiser le formulaire
                setAgent({
                    name: "",
                    description: "",
                    basePrompt: "",
                    temperature: 0.7,
                    workspaceId: workspaces.length > 0 ? workspaces[0].id : ""
                });
            }
        } catch (err: any) {
            toast.error(
                err?.response?.data?.message ||
                err?.message ||
                t.createError
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCloseModal = () => {
        setIsCreateModalOpen(false);
        // Réinitialiser le formulaire
        setAgent({
            name: "",
            description: "",
            basePrompt: "",
            temperature: 0.7,
            workspaceId: workspaces.length > 0 ? workspaces[0].id : ""
        });
    };

    const getFilteredAgents = () => {
        let filtered = agents;

        if (selectedCategory !== "Tout") {
            const categoryAgents = agentCategories[selectedCategory] || [];
            filtered = filtered.filter(agent =>
                !!agent.agentKey && categoryAgents.includes(agent.agentKey)
            );
        }

        if (searchQuery.trim() !== "") {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(agent =>
                agent.name.toLowerCase().includes(query) ||
                (agent.description && agent.description.toLowerCase().includes(query)) ||
                (agent.agentKey && agent.agentKey.toLowerCase().includes(query))
            );
        }

        return filtered;
    };

    if (selectedStaticAgent) {
        return <div className="static-agent-container">{STATIC_AGENT_COMPONENTS[selectedStaticAgent]}</div>;
    }

    const getAgentSubtitle = (agentKey?: AgentKey) => {
        switch (agentKey) {
            case "recruiter":
                return t.recruiterSubtitle;
            case "qaTester":
                return t.qaTesterSubtitle;
            case "bankChat":
                return t.bankChatSubtitle;
            case "insuranceChat":
                return t.insuranceChatSubtitle;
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
            case "scrapper": // NOUVEAU
                return t.scrapperSubtitle;
            default:
                return "";
        }
    };

    const filteredAgents = getFilteredAgents();

    return (
        <div className="w-full p-4 sm:p-6 bg-white rounded-2xl outline outline-1 outline-offset-[-1px] outline-zinc-100 inline-flex flex-col justify-start items-center gap-4 sm:gap-6 overflow-x-hidden">
            {editingAgent && (
                <EditAgentModal
                    agent={editingAgent}
                    onClose={() => setEditingAgent(null)}
                    onSubmit={handleUpdateSubmit}
                />
            )}

            <div className="w-full flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex flex-col gap-2 w-full md:w-auto">
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                        {currentLanguage === 'Français' ? 'Catalogue des Agents' :
                            currentLanguage === 'English' ? 'Agents Catalog' :
                                currentLanguage === 'Espagnol' ? 'Catálogo de Agentes' :
                                    currentLanguage === 'Deutsch' ? 'Agentenkatalog' : 'Catalogue des Agents'}
                    </h1>
                    <p className="text-sm sm:text-base text-gray-600 max-w-2xl">
                        {currentLanguage === 'Français'
                            ? 'Exploitez la puissance de nos agents experts pour automatiser vos flux métiers et transformer durablement votre productivité.'
                            : currentLanguage === 'English'
                                ? 'Harness the power of our expert agents to automate your business workflows and sustainably transform your productivity.'
                                : currentLanguage === 'Espagnol'
                                    ? 'Aproveche el poder de nuestros agentes expertos para automatizar sus flujos de trabajo y transformar su productividad de manera sostenible.'
                                    : 'Nutzen Sie die Leistungsfähigkeit unserer Expertenagenten, um Ihre Geschäftsabläufe zu automatisieren und Ihre Produktivität nachhaltig zu transformieren.'}
                    </p>
                </div>

                <div className="relative w-full md:w-auto md:min-w-[280px] lg:min-w-[300px]">
                    <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                    <input
                        type="text"
                        placeholder={t.searchPlaceholder}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#822FD2] focus:border-transparent text-sm"
                    />
                </div>
            </div>

            <div className="w-full flex flex-wrap items-center gap-4 sm:gap-6 overflow-x-auto pb-2">
                {["Tout", "Banque et Assurances", "Gouvernance", "Service", "Support", "Veille et Analyse"].map((category) => {
                    let categoryName = category;
                    if (category === "Tout") categoryName = t.categories.tout;
                    else if (category === "Banque et Assurances") categoryName = t.categories.banqueAssurances;
                    else if (category === "Gouvernance") categoryName = t.categories.gouvernance;
                    else if (category === "Service") categoryName = t.categories.service;
                    else if (category === "Support") categoryName = t.categories.support;
                    else if (category === "Veille et Analyse") categoryName = t.categories.veille;

                    return (
                        <button
                            key={category}
                            onClick={() => setSelectedCategory(category)}
                            className={`text-sm font-medium transition-all whitespace-nowrap ${
                                selectedCategory === category
                                    ? "text-[#822FD2] border-b-2 border-[#822FD2]"
                                    : "text-gray-600 hover:text-[#822FD2]"
                            }`}
                        >
                            {categoryName}
                        </button>
                    );
                })}
            </div>

            {loading && <p className="text-center">{t.loading}</p>}
            {error && <p className="text-red-500 text-center">Erreur : {error}</p>}

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {selectedCategory === "Tout" && (
                    <div
                        className="w-full h-56 relative bg-[#F8F0FF] rounded-xl outline outline-2 outline-offset-[-1px] outline-[#E0C0FF] overflow-hidden cursor-pointer shadow-lg hover:shadow-xl transition-all duration-300 flex flex-col"
                        onClick={() => setIsCreateModalOpen(true)}
                    >
                        <div className="w-full h-full px-4 py-4 flex flex-col justify-between flex-grow">
                            <div className="flex flex-col gap-2">
                                <div className="flex justify-between items-start">
                                    <div className={`w-10 h-10 ${CREATE_AGENT_CONFIG.iconBgColor} rounded-full flex items-center justify-center`}>
                                        {CREATE_AGENT_CONFIG.icon}
                                    </div>
                                </div>
                                <div className="px-1 flex flex-col gap-1">
                                    <div className="justify-start text-gray-900 text-base font-semibold font-['Inter']">
                                        {t.createYourAgent}
                                    </div>
                                    <div className="justify-start text-gray-600 text-xs font-medium font-['Inter'] leading-4 line-clamp-2 min-h-[32px]">
                                        {t.configureAssistant}
                                    </div>
                                </div>
                            </div>

                            <div className="mt-2 flex justify-between items-center">
                                <button
                                    className={`px-4 py-2 ${CREATE_AGENT_CONFIG.buttonBg} rounded-xl outline outline-1 outline-offset-[-0.5px] outline-zinc-300 inline-flex justify-center items-center gap-2 overflow-hidden ${CREATE_AGENT_CONFIG.buttonHoverBg} transition-colors`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsCreateModalOpen(true);
                                    }}
                                >
                                    <span className={`justify-start text-[#822FD2] text-sm font-semibold font-['Inter']`}>
                                        {t.createAgent} →
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {filteredAgents.map((agent) => {
                    const idString = String(agent.id || "");
                    const isStatic = idString.startsWith("static-");
                    const config = getAgentConfig(agent.agentKey);
                    const subtitle = getAgentSubtitle(agent.agentKey);

                    return (
                        <div
                            key={agent.id || agent.name}
                            className="w-full h-56 relative bg-white rounded-xl outline outline-1 outline-offset-[-1px] outline-zinc-200 overflow-hidden cursor-pointer hover:shadow-lg transition-all duration-300 flex flex-col group"
                            onClick={() => handleAgentClick(agent)}
                        >
                            <div className="absolute top-3 right-3 w-8 h-8 bg-[#F5F5F5] rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                <FiArrowUpRight className="text-[#7A1ECB]" size={18} />
                            </div>

                            <div className="w-full h-full px-4 py-4 flex flex-col justify-between flex-grow">
                                <div className="flex flex-col gap-2">
                                    <div className="flex justify-between items-start">
                                        <div className={`w-10 h-10 ${config.iconBgColor} rounded-full flex items-center justify-center`}>
                                            {config.icon}
                                        </div>
                                    </div>
                                    <div className="px-1 flex flex-col gap-1">
                                        <div className="justify-start text-neutral-800 text-base font-semibold font-['Inter']">
                                            {subtitle}
                                        </div>
                                        <div className="justify-start text-zinc-600 text-xs font-medium font-['Inter'] leading-4 line-clamp-2 min-h-[32px]">
                                            {agent.description || t.noDescription}
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-2 flex justify-between items-center">
                                    <button
                                        className="px-4 py-2 bg-[#FCFCFC] rounded-xl outline outline-1 outline-offset-[-0.5px] outline-zinc-300 inline-flex justify-center items-center gap-2 overflow-hidden hover:bg-gray-100 transition-colors"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleAgentClick(agent);
                                        }}
                                    >
                                        <span className="justify-start text-[#595959] text-sm font-semibold font-['Inter'] truncate max-w-[100px] sm:max-w-[120px]">
                                            {agent.name}
                                        </span>
                                    </button>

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

            {/* MODAL DE CRÉATION D'AGENT INTÉGRÉ */}
            {isCreateModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-start justify-center bg-black/40 overflow-y-auto pt-4 sm:pt-10 px-4">
                    <div className="config-form-wrapper w-full max-w-md">
                        <div className="config-form-container">
                            <div className="form-header">
                                <h2 className="form-title">{t.createTitle}</h2>
                                <button
                                    type="button"
                                    className="close-button"
                                    onClick={handleCloseModal}
                                >
                                    ✕
                                </button>
                            </div>

                            <form className="form" onSubmit={handleSubmit}>
                                <div className="form-field">
                                    <label className="form-label">{t.agentNameLabel}</label>
                                    <input
                                        required
                                        className="input"
                                        type="text"
                                        name="name"
                                        value={agent.name}
                                        onChange={handleChange}
                                        placeholder={t.agentNamePlaceholder}
                                    />
                                </div>

                                <div className="form-field">
                                    <label className="form-label">{t.descriptionLabel}</label>
                                    <textarea
                                        className="input textarea"
                                        name="description"
                                        value={agent.description}
                                        onChange={handleChange}
                                        placeholder={t.descriptionPlaceholder}
                                        rows={2}
                                    />
                                </div>

                                <div className="form-field">
                                    <label className="form-label">{t.rulesLabel}</label>
                                    <textarea
                                        required
                                        className="input textarea"
                                        name="basePrompt"
                                        value={agent.basePrompt}
                                        onChange={handleChange}
                                        placeholder={t.rulesPlaceholder}
                                        rows={2}
                                    />
                                </div>

                                <div className="form-field">
                                    <label className="form-label">{t.workspaceLabel}</label>
                                    <select
                                        required
                                        name="workspaceId"
                                        className="input select"
                                        value={agent.workspaceId}
                                        onChange={handleChange}
                                        disabled={isLoadingWorkspaces || workspaces.length === 0}
                                    >
                                        {isLoadingWorkspaces && (
                                            <option value="">
                                                {t.workspaceLoading}
                                            </option>
                                        )}

                                        {!isLoadingWorkspaces && workspaces.length === 0 && (
                                            <option value="">
                                                {t.workspaceEmpty}
                                            </option>
                                        )}

                                        {!isLoadingWorkspaces &&
                                            workspaces.length > 0 &&
                                            workspaces.map(ws => (
                                                <option key={ws.id} value={ws.id}>
                                                    {ws.name}
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                <div className="form-field">
                                    <div className="temperature-header">
                                        <label className="form-label">{t.creativityLabel}</label>
                                        <span className="temperature-value">{agent.temperature.toFixed(2)}</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        name="temperature"
                                        value={agent.temperature}
                                        onChange={handleChange}
                                        className="slider"
                                    />
                                </div>

                                <div className="form-actions">
                                    <button
                                        className="btn-cancel"
                                        type="button"
                                        onClick={handleCloseModal}
                                    >
                                        {t.cancel}
                                    </button>
                                    <button
                                        className="btn-submit"
                                        type="submit"
                                        disabled={isSubmitting}
                                        style={{
                                            backgroundColor: agent.name && agent.basePrompt && agent.workspaceId
                                                ? '#7A1ECB'  // Primary-violet quand tous les champs sont remplis
                                                : '#9C49E4'   // Violet plus clair quand il manque des champs
                                        }}
                                    >
                                        {isSubmitting ? t.submitting : t.submit}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Styles du formulaire intégrés */}
            <style>{`
                .config-form-wrapper {
                    width: 100%;
                    display: flex;
                    align-items: flex-start;
                    justify-content: center;
                }

                .config-form-container {
                    width: 100%;
                    max-width: 440px;
                    max-height: calc(100dvh - 4rem);
                    background: var(--app-surface, white);
                    border-radius: 16px;
                    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05), 0 10px 15px rgba(0, 0, 0, 0.1);
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                }

                .form-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 1.25rem 1.5rem;
                    border-bottom: 1px solid var(--app-border, #f0f0f0);
                    flex-shrink: 0;
                }

                .form-title {
                    font-size: 1.125rem;
                    font-weight: 600;
                    color: var(--app-text, #111827);
                    margin: 0;
                }

                .close-button {
                    width: 28px;
                    height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: transparent;
                    border: none;
                    border-radius: 6px;
                    color: var(--app-text-secondary, #6b7280);
                    font-size: 1.125rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }

                .close-button:hover {
                    background: var(--app-hover, #f3f4f6);
                    color: var(--app-text, #111827);
                }

                .form {
                    padding: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                    overflow-y: auto;
                    flex: 1;
                }

                .form-field {
                    display: flex;
                    flex-direction: column;
                    gap: 0.375rem;
                }

                .temperature-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 0.5rem;
                }

                .form-label {
                    font-size: 0.8125rem;
                    font-weight: 500;
                    color: var(--app-text, #374151);
                }

                .temperature-value {
                    font-size: 0.75rem;
                    font-weight: 600;
                    color: #8b5cf6;
                    background: #f5f3ff;
                    padding: 0.2rem 0.5rem;
                    border-radius: 4px;
                }

                .input {
                    width: 100%;
                    padding: 0.625rem 0.875rem;
                    border: 1px solid var(--app-border, #e5e7eb);
                    border-radius: 8px;
                    font-family: inherit;
                    font-size: 0.8125rem;
                    color: var(--app-text, #111827);
                    background: var(--app-surface, white);
                    transition: all 0.2s ease;
                    box-sizing: border-box;
                }

                .input::placeholder {
                    color: var(--app-text-muted, #9ca3af);
                }

                .input:focus {
                    outline: none;
                    border-color: #8b5cf6;
                    box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.1);
                }

                .textarea {
                    resize: vertical;
                    min-height: 60px;
                    max-height: 120px;
                }

                .select {
                    cursor: pointer;
                    appearance: none;
                    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
                    background-repeat: no-repeat;
                    background-position: right 0.75rem center;
                    background-size: 1rem;
                    padding-right: 2.25rem;
                }

                .slider {
                    width: 100%;
                    height: 6px;
                    border-radius: 6px;
                    background: #8b5cf6;
                    outline: none;
                    appearance: none;
                    cursor: pointer;
                    position: relative;
                }

                .slider::before {
                    content: '';
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: #8b5cf6;
                    border-radius: 6px;
                }

                .slider::-webkit-slider-thumb {
                    appearance: none;
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    background: var(--app-surface, white);
                    border: 2px solid #8b5cf6;
                    cursor: pointer;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
                    transition: all 0.2s ease;
                    position: relative;
                    z-index: 2;
                }

                .slider::-webkit-slider-thumb:hover {
                    transform: scale(1.1);
                    box-shadow: 0 2px 4px rgba(139, 92, 246, 0.3);
                }

                .slider::-moz-range-thumb {
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    background: var(--app-surface, white);
                    border: 2px solid #8b5cf6;
                    cursor: pointer;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
                    transition: all 0.2s ease;
                    position: relative;
                    z-index: 2;
                }

                .slider::-moz-range-track {
                    background: #8b5cf6;
                    border-radius: 6px;
                    height: 6px;
                    border: none;
                }

                .form-actions {
                    display: flex;
                    gap: 0.75rem;
                    margin-top: 0.5rem;
                }

                .btn-cancel,
                .btn-submit {
                    flex: 1;
                    padding: 0.75rem 1.25rem;
                    border-radius: 9999px;  
                    font-family: inherit;
                    font-size: 0.8125rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    border: none;
                }

                .btn-cancel {
                    background: var(--app-surface, white);
                    color: var(--app-text-secondary, #6b7280);
                    border: 1px solid var(--app-border, #e5e7eb);
                }

                .btn-cancel:hover {
                    background: var(--app-hover, #f9fafb);
                    color: var(--app-text, #111827);
                }

                .btn-submit {
                    background: #8b5cf6;
                    color: white;
                }

                .btn-submit:hover:not(:disabled) {
                    background: #7c3aed;
                    box-shadow: 0 2px 4px rgba(139, 92, 246, 0.3);
                }

                .btn-submit:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }

                @media (max-width: 640px) {
                    .config-form-container {
                        margin-top: 1rem;
                    }
                    
                    .form-header {
                        padding: 1rem 1.25rem;
                    }

                    .form {
                        padding: 1.25rem;
                        gap: 1rem;
                    }

                    .form-actions {
                        flex-direction: column;
                    }
                }

                @media (max-width: 480px) {
                    .config-form-container {
                        max-width: 100%;
                        margin-top: 0.5rem;
                    }

                    .form-header {
                        padding: 0.875rem 1rem;
                    }

                    .form {
                        padding: 1rem;
                        gap: 0.875rem;
                    }
                }
            `}</style>
        </div>
    );
};

export default AgentsList;
