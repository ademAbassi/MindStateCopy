import React, { JSX, useEffect, useMemo, useState } from "react";
import "../styles.css";
import {
    deleteAgent,
    getAgentShares,
    getAgentShareTargets,
    getAgentsByUser,
    replaceAgentShares,
    updateAgent,
    createAgent,
} from "../../api/agents";
import type { AgentShareTarget } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate, useLocation } from "react-router-dom";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiEdit3, FiShare2, FiTrash2, FiSearch, FiArrowUpRight } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Bot, Building2, Rocket, X, Sparkles, BarChart3, PenLine, Compass, Code2, Lightbulb, Check, Loader2, Eye } from "lucide-react";
import { STATIC_AGENTS_BASE } from "../../constants/staticAgents";
import toast from "react-hot-toast";
import { listWorkspaces } from "../../api/workspaces";
import { usePlatformAccess } from "../../contexts/PlatformAccessContext";

export interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

type AgentKey = NonNullable<AgentConfig["agentKey"]>;

interface AgentsListProps {
    onlyDynamic?: boolean;
    pageTitle?: string;
    pageDescription?: string;
    showMyAgentsButton?: boolean;
}

const AgentsList: React.FC<AgentsListProps> = ({
    onlyDynamic = false,
    pageTitle,
    pageDescription,
    showMyAgentsButton = true,
}) => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string>("Tout");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
    const [selectedAgentIds, setSelectedAgentIds] = useState<Set<string>>(new Set());
    const [folderNameInput, setFolderNameInput] = useState("");
    const [agentFolders, setAgentFolders] = useState<Record<string, string>>({});
    const [createdFolders, setCreatedFolders] = useState<string[]>([]);
    const [selectedFolderNames, setSelectedFolderNames] = useState<Set<string>>(new Set());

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
    const location = useLocation();
    const { userId, isAuthenticated, roles } = useKeycloakUser();
    const { hasFeature, canUseCatalogueAgent } = usePlatformAccess();
    const canCreateAgent = hasFeature("agent_creation");
    const isAgentShareAdmin = roles.includes("super_admin") || roles.includes("admin");
    const [shareAgent, setShareAgent] = useState<AgentConfig | null>(null);
    const [shareTargets, setShareTargets] = useState<AgentShareTarget[]>([]);
    const [selectedShareTargetIds, setSelectedShareTargetIds] = useState<Set<string>>(new Set());
    const [shareSearch, setShareSearch] = useState("");
    const [isShareLoading, setIsShareLoading] = useState(false);
    const [isShareSaving, setIsShareSaving] = useState(false);
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    // Auto-open the Create Agent modal when URL has ?create=1 (e.g. from sidebar shortcut)
    const shareText = {
        title: currentLanguage === "English" ? "Share agent" : "Partager l'agent",
        subtitle: currentLanguage === "English"
            ? "Give selected users access without duplicating this agent."
            : "Donnez accès aux utilisateurs sélectionnés sans dupliquer cet agent.",
        button: currentLanguage === "English" ? "Share" : "Partager",
        readOnly: currentLanguage === "English" ? "Shared agent" : "Agent partagé",
        sharedBy: currentLanguage === "English" ? "Shared by" : "Partagé par",
        search: currentLanguage === "English" ? "Search users..." : "Rechercher des utilisateurs...",
        noUsers: currentLanguage === "English" ? "No users found." : "Aucun utilisateur trouvé.",
        save: currentLanguage === "English" ? "Save sharing" : "Enregistrer le partage",
        saving: currentLanguage === "English" ? "Saving..." : "Enregistrement...",
        saved: currentLanguage === "English" ? "Sharing updated." : "Partage mis à jour.",
        error: currentLanguage === "English" ? "Unable to update sharing." : "Impossible de mettre à jour le partage.",
        cancel: currentLanguage === "English" ? "Cancel" : "Annuler",
    };

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        if (params.get("create") === "1") {
            if (canCreateAgent) {
                setIsCreateModalOpen(true);
            } else {
                toast.error("Vous n'avez pas l'accès à la création d'agents.");
            }
            params.delete("create");
            const qs = params.toString();
            navigate({ pathname: location.pathname, search: qs ? `?${qs}` : "" }, { replace: true });
        }
    }, [location.search, location.pathname, navigate, canCreateAgent]);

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
            searchPlaceholder: "Rechercher un agent ou dossier (ex: contrat...)",
            folderLabel: "Dossier",
            selected: "sélectionné(s)",
            clearSelection: "Effacer la sélection",
            folderPlaceholder: "Nom du dossier use case",
            createFolder: "Créer un dossier",
            moveToFolder: "Déplacer vers le dossier",
            removeFromFolder: "Retirer du dossier",
            deleteFolders: "Supprimer le(s) dossier(s)",
            deleteFolderConfirmation: "Supprimer le(s) dossier(s) sélectionné(s) ?",
            noAgentsInFolder: "Aucun agent dans ce dossier.",
            viewCreatedAgentsPage: "Voir mes agents créés",
            myCreatedAgentsPageTitle: "Mes agents créés",
            myCreatedAgentsPageDescription: "Gérez vos agents créés, dossiers et recherches sur une page dédiée.",
            createYourAgent: "Créer votre propre agent IA",
            configureAssistant: "Configurez un assistant sur mesure adapté à vos besoins uniques et vos propres bases de données.",
            createAgent: "Créer un agent",
            myAgentsGroup: "Mes agents",
            myAgentsGroupDescription: "Organisez vos agents créés par contexte et cas d'usage.",
            noWorkspaceGroup: "Agents créées par vous même",
            agent: "agent",
            agents: "agents",
            categories: {
                tout: "Tout",
                banqueAssurances: "Banque et Assurances",
                gouvernance: "Gouvernance",
                service: "Service",
                support: "Support",
                veille: "Veille et Analyse", // NOUVELLE CATÉGORIE
                productivite: "Productivité"
            },
            Recruiter: "Recruteur",
            BankChat: "Agent Bancaire",
            AmennetBeta: "Amennet (Beta)",
            InsuranceChat: "Assurance",
            QaTester: "QA Testeur",
            Travel: "Agent de voyage",
            SmartDocs: "Agent Contractuel",
            LegalAgent: "Agent Légal",
            FinanceBot: "Agent Financier",
            GovFlow: "GovFlow",
            Scrapper: "Agent Scrapper", // NOUVEAU
            SalleMarches: "Salle des Marchés",
            Slides: "Slides AI",
            CodeBuilder: "Code Builder",
            legalDescription: "Analyser instantanément vos contrats, identifier les risques juridiques cachés et obtenir des conseils d'expert.",
            recruiterDescription: "Analyser les CV et les descriptions des offres pour assurer une adéquation précise entre les candidats et les postes.",
            financeDescription: "Analyser vos bilans complexes, suivre vos KPIs stratégiques et automatiser vos rapports d'audit et de risques en un clic.",
            smartDocsDescription: "Créer vos contrats et documents officiels en quelques secondes et gérer les cycles de signature de manière intelligente et sécurisée.",
            govFlowDescription: "Automatiser vos obligations TVA et IS, analyser vos documents fiscaux et audits en toute sérénité.",
            qaTesterDescription: "Générer vos suites de tests unitaires, d'intégration et E2E tout en maximisant votre couverture de code automatiquement.",
            bankChatDescription: "Analyser vos flux bancaires et simuler vos emprunts via une assistance intelligente.",
            amennetBetaDescription: "Espace client @mennet d'Amen Bank avec assistant IA conversationnel : virements, soldes, RIB, cartes — conforme BCT 2021-05.",
            insuranceChatDescription: "Gérer vos contrats d'assurance, obtenir des devis personnalisés et simuler vos garanties.",
            travelDescription: "Réserver vos transports et trouver les meilleurs logements pour vos clients en quelques clics.",
            scrapperDescription: "Scraper et analyser automatiquement les appels d'offres publics, suivre les opportunités et recevoir des alertes personnalisées.", // NOUVEAU
            salleMarchesDescription: "Piloter la salle des marchés : cotations FX live, simulateur de couverture, conseil corporate et veille BCT / Fed / BCE en temps réel.",
            slidesDescription: "Générer des présentations professionnelles à partir d'un simple prompt : structure, design, visuels et export prêt à présenter.",
            codeBuilderDescription: "Générer un projet complet (site, composant React, script, API) à partir d'un prompt : code prêt à copier, télécharger ou exporter en .zip.",
            recruiterSubtitle: "Matcher vos opportunités et talents",
            qaTesterSubtitle: "Optimiser votre code et qualité",
            bankChatSubtitle: "Gérer vos flux bancaires",
            amennetBetaSubtitle: "Espace client @mennet — Amen Bank",
            insuranceChatSubtitle: "Gestion de vos assurances",
            smartDocsSubtitle: "Automatiser vos documents et signatures",
            legalSubtitle: "Valider votre conformité et contrats",
            financeSubtitle: "Maîtriser votre performance financière",
            govFlowSubtitle: "Optimiser votre conformité fiscale",
            travelSubtitle: "Planifier vos déplacements et logements",
            scrapperSubtitle: "Veille automatisée des appels d'offres",
            salleMarchesSubtitle: "FX, couverture et trésorerie bancaire",
            slidesSubtitle: "Créer des présentations par IA",
            codeBuilderSubtitle: "Coder à partir d'un prompt",
            Fatoora: "Fatoora AI",
            fatooraDescription: "Émettre, valider et soumettre vos factures électroniques tunisiennes (TTN) en quelques clics, avec contrôles fiscaux automatiques.",
            StrategicBlueprint: "Strategic Blueprint",
            strategicBlueprintDescription: "Construisez le playbook stratégique de votre entreprise : objectifs, KPIs, initiatives et roadmap, le tout assisté par l'IA.",
            fatooraSubtitle: "E-facturation Tunisie (TTN)",
            strategicBlueprintSubtitle: "Strategic Blueprint",
            customAgentSubtitle: "Agent IA personnalisé",
            openAction: "Ouvrir",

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
            creativityHelp: "Plus la valeur est basse, plus les réponses sont factuelles. Élevée, elles sont plus inventives.",
            templatesLabel: "Démarrer à partir d'un modèle",
            tipsTitle: "Pour un agent efficace",
            tip1: "Donnez-lui un nom clair et un objectif unique",
            tip2: "Décrivez précisément le ton et les limites",
            tip3: "Rattachez-le à l'espace de travail adapté",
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
            searchPlaceholder: "Search for an agent or folder (e.g: contract, tender...)",
            folderLabel: "Folder",
            selected: "selected",
            clearSelection: "Clear selection",
            folderPlaceholder: "Use case folder name",
            createFolder: "Create folder",
            moveToFolder: "Move to folder",
            removeFromFolder: "Remove from folder",
            deleteFolders: "Delete selected folder(s)",
            deleteFolderConfirmation: "Delete selected folder(s)?",
            noAgentsInFolder: "No agents in this folder.",
            viewCreatedAgentsPage: "View my created agents",
            myCreatedAgentsPageTitle: "My created agents",
            myCreatedAgentsPageDescription: "Manage your created agents, folders and searches on a dedicated page.",
            createYourAgent: "Create your own AI agent",
            configureAssistant: "Configure a custom assistant tailored to your unique needs and your own databases.",
            createAgent: "Create an agent",
            myAgentsGroup: "My agents",
            myAgentsGroupDescription: "Organize your created agents by context and use case.",
            noWorkspaceGroup: "Unassigned context",
            agent: "agent",
            agents: "agents",
            categories: {
                tout: "All",
                banqueAssurances: "Banking and Insurance",
                gouvernance: "Governance",
                service: "Service",
                support: "Support",
                veille: "Monitoring and Analysis", // NEW CATEGORY
                productivite: "Productivity"
            },
            Recruiter: "Recruiter",
            BankChat: "Bank Agent",
            AmennetBeta: "Amennet (Beta)",
            InsuranceChat: "Insurance",
            QaTester: "QA Tester",
            Travel: "Travel Agent",
            SmartDocs: "Contract Agent",
            LegalAgent: "Legal Agent",
            FinanceBot: "Financial Agent",
            GovFlow: "GovFlow",
            Scrapper: "Scrapper Agent", // NEW
            SalleMarches: "Trading Floor",
            Slides: "Slides AI",
            CodeBuilder: "Code Builder",
            legalDescription: "Instantly analyze your contracts, identify hidden legal risks and get expert advice.",
            recruiterDescription: "Analyze CVs and job descriptions to ensure accurate matching between candidates and positions.",
            financeDescription: "Analyze your complex financial statements, track your strategic KPIs and automate your audit and risk reports with one click.",
            smartDocsDescription: "Create your contracts and official documents in seconds and manage signature cycles intelligently and securely.",
            govFlowDescription: "Automate your VAT and IS obligations, analyze your tax documents and audits with peace of mind.",
            qaTesterDescription: "Generate your unit, integration and E2E test suites while maximizing your code coverage automatically.",
            bankChatDescription: "Analyze your banking flows and simulate your loans with intelligent assistance.",
            amennetBetaDescription: "Amen Bank's @mennet customer portal with conversational AI assistant: transfers, balances, IBAN, cards — BCT 2021-05 compliant.",
            insuranceChatDescription: "Manage your insurance contracts, get personalized quotes and simulate your coverage.",
            travelDescription: "Book your transport and find the best accommodation for your clients in a few clicks.",
            scrapperDescription: "Automatically scrape and analyze public tenders, track opportunities and receive personalized alerts.", // NEW
            salleMarchesDescription: "Run the trading floor: live FX quotes, hedging simulator, corporate advisory and real-time BCT / Fed / ECB market watch.",
            slidesDescription: "Generate professional presentations from a single prompt: outline, design, visuals and ready-to-present export.",
            codeBuilderDescription: "Generate a complete project (website, React component, script, API) from a prompt: code ready to copy, download or export as .zip.",
            recruiterSubtitle: "Match opportunities and talents",
            qaTesterSubtitle: "Optimize your code and quality",
            bankChatSubtitle: "Manage your banking flows",
            amennetBetaSubtitle: "@mennet customer portal — Amen Bank",
            insuranceChatSubtitle: "Insurance management",
            smartDocsSubtitle: "Automate your documents and signatures",
            legalSubtitle: "Validate your compliance and contracts",
            financeSubtitle: "Master your financial performance",
            govFlowSubtitle: "Optimize your tax compliance",
            travelSubtitle: "Plan your travel and accommodation",
            scrapperSubtitle: "Automated tender monitoring",
            salleMarchesSubtitle: "FX, hedging and bank treasury",
            slidesSubtitle: "AI-built presentations",
            codeBuilderSubtitle: "Ship code from a prompt",
            Fatoora: "Fatoora AI",
            fatooraDescription: "Issue, validate and submit your Tunisian e-invoices (TTN) in a few clicks, with automated fiscal checks.",
            StrategicBlueprint: "Strategic Blueprint",
            strategicBlueprintDescription: "Build your company's strategic playbook: objectives, KPIs, initiatives and roadmap — all assisted by AI.",
            fatooraSubtitle: "Tunisia e-invoicing (TTN)",
            strategicBlueprintSubtitle: "Strategic Blueprint",
            customAgentSubtitle: "Custom AI Agent",
            openAction: "Open",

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
            searchPlaceholder: "Buscar un agente o carpeta (ej: contrato, licitación...)",
            folderLabel: "Carpeta",
            selected: "seleccionado(s)",
            clearSelection: "Borrar selección",
            folderPlaceholder: "Nombre de carpeta de caso de uso",
            createFolder: "Crear carpeta",
            moveToFolder: "Mover a carpeta",
            removeFromFolder: "Eliminar de carpeta",
            deleteFolders: "Eliminar carpeta(s) seleccionada(s)",
            deleteFolderConfirmation: "¿Eliminar carpeta(s) seleccionada(s)?",
            noAgentsInFolder: "Ningún agente en esta carpeta.",
            viewCreatedAgentsPage: "Ver mis agentes creados",
            myCreatedAgentsPageTitle: "Mis agentes creados",
            myCreatedAgentsPageDescription: "Administra tus agentes creados, carpetas y búsquedas en una página dedicada.",
            createYourAgent: "Crea tu propio agente IA",
            configureAssistant: "Configura un asistente personalizado adaptado a tus necesidades únicas y tus propias bases de datos.",
            createAgent: "Crear un agente",
            myAgentsGroup: "Mis agentes",
            myAgentsGroupDescription: "Organiza tus agentes creados por contexto y caso de uso.",
            noWorkspaceGroup: "Sin contexto",
            agent: "agente",
            agents: "agentes",
            categories: {
                tout: "Todo",
                banqueAssurances: "Banca y Seguros",
                gouvernance: "Gobernanza",
                service: "Servicio",
                support: "Soporte",
                veille: "Monitoreo y Análisis",
                productivite: "Productividad"
            },
            Recruiter: "Reclutador",
            BankChat: "Agente Bancario",
            AmennetBeta: "Amennet (Beta)",
            InsuranceChat: "Seguros",
            QaTester: "Probador QA",
            Travel: "Agente de viajes",
            SmartDocs: "Agente Contractual",
            LegalAgent: "Agente Legal",
            FinanceBot: "Agente Financiero",
            GovFlow: "GovFlow",
            Scrapper: "Agente Scrapper",
            SalleMarches: "Sala de Mercados",
            Slides: "Slides IA",
            CodeBuilder: "Code Builder",
            legalDescription: "Analice instantáneamente sus contratos, identifique riesgos legales ocultos y obtenga asesoramiento experto.",
            recruiterDescription: "Analice CVs y descripciones de puestos para asegurar una coincidencia precisa entre candidatos y posiciones.",
            financeDescription: "Analice sus balances complejos, siga sus KPIs estratégicos y automatice sus informes de auditoría y riesgos con un clic.",
            smartDocsDescription: "Cree sus contratos y documentos oficiales en segundos y gestione los ciclos de firma de manera inteligente y segura.",
            govFlowDescription: "Automatice sus obligaciones de IVA e IS, analice sus documentos fiscales y auditorías con tranquilidad.",
            qaTesterDescription: "Genere sus suites de pruebas unitarias, de integración y E2E mientras maximiza su cobertura de código automáticamente.",
            bankChatDescription: "Analice sus flujos bancarios y simule sus préstamos con asistencia inteligente.",
            amennetBetaDescription: "Portal de cliente @mennet de Amen Bank con asistente IA conversacional: transferencias, saldos, IBAN, tarjetas — conforme BCT 2021-05.",
            insuranceChatDescription: "Gestione sus contratos de seguro, obtenga presupuestos personalizados y simule sus coberturas.",
            travelDescription: "Reserve sus transportes y encuentre los mejores alojamientos para sus clientes en pocos clics.",
            scrapperDescription: "Scrapear y analizar automáticamente licitaciones públicas, rastrear oportunidades y recibir alertas personalizadas.",
            salleMarchesDescription: "Opere la sala de mercados: cotizaciones FX en vivo, simulador de cobertura, asesoría corporativa y monitoreo BCT / Fed / BCE en tiempo real.",
            slidesDescription: "Genere presentaciones profesionales a partir de un simple prompt: estructura, diseño, visuales y exportación lista para presentar.",
            codeBuilderDescription: "Genere un proyecto completo (sitio web, componente React, script, API) desde un prompt: código listo para copiar, descargar o exportar en .zip.",
            recruiterSubtitle: "Emparejar oportunidades y talentos",
            qaTesterSubtitle: "Optimizar su código y calidad",
            bankChatSubtitle: "Gestionar sus flujos bancarios",
            amennetBetaSubtitle: "Portal de cliente @mennet — Amen Bank",
            insuranceChatSubtitle: "Gestión de sus seguros",
            smartDocsSubtitle: "Automatizar sus documentos y firmas",
            legalSubtitle: "Validar su cumplimiento y contratos",
            financeSubtitle: "Dominar su rendimiento financiero",
            govFlowSubtitle: "Optimizar su cumplimiento fiscal",
            travelSubtitle: "Planificar sus viajes y alojamientos",
            scrapperSubtitle: "Monitoreo automatizado de licitaciones",
            salleMarchesSubtitle: "FX, cobertura y tesorería bancaria",
            slidesSubtitle: "Presentaciones creadas por IA",
            codeBuilderSubtitle: "Codifica desde un prompt",
            Fatoora: "Fatoora AI",
            fatooraDescription: "Emite, valida y envía tus facturas electrónicas tunecinas (TTN) en pocos clics, con controles fiscales automáticos.",
            StrategicBlueprint: "Strategic Blueprint",
            strategicBlueprintDescription: "Construye el playbook estratégico de tu empresa: objetivos, KPIs, iniciativas y roadmap, todo asistido por IA.",
            fatooraSubtitle: "Facturación electrónica Túnez (TTN)",
            strategicBlueprintSubtitle: "Strategic Blueprint",
            customAgentSubtitle: "Agente IA personalizado",
            openAction: "Abrir",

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
            searchPlaceholder: "Agenten oder Ordner suchen (z.B: Vertrag, Ausschreibung...)",
            folderLabel: "Ordner",
            selected: "ausgewählt",
            clearSelection: "Auswahl löschen",
            folderPlaceholder: "Use-Case-Ordnername",
            createFolder: "Ordner erstellen",
            moveToFolder: "In Ordner verschieben",
            removeFromFolder: "Aus Ordner entfernen",
            deleteFolders: "Ausgewählte Ordner löschen",
            deleteFolderConfirmation: "Ausgewählte Ordner löschen?",
            noAgentsInFolder: "Keine Agenten in diesem Ordner.",
            viewCreatedAgentsPage: "Meine erstellten Agenten anzeigen",
            myCreatedAgentsPageTitle: "Meine erstellten Agenten",
            myCreatedAgentsPageDescription: "Verwalten Sie Ihre erstellten Agenten, Ordner und Suchen auf einer dedizierten Seite.",
            createYourAgent: "Erstellen Sie Ihren eigenen KI-Agenten",
            configureAssistant: "Konfigurieren Sie einen maßgeschneiderten Assistenten, der auf Ihre individuellen Bedürfnisse und Ihre eigenen Datenbanken zugeschnitten ist.",
            createAgent: "Agent erstellen",
            myAgentsGroup: "Meine Agenten",
            myAgentsGroupDescription: "Organisiere deine erstellten Agenten nach Kontext und Anwendungsfall.",
            noWorkspaceGroup: "Ohne Kontext",
            agent: "Agent",
            agents: "Agenten",
            categories: {
                tout: "Alle",
                banqueAssurances: "Banken und Versicherungen",
                gouvernance: "Governance",
                service: "Service",
                support: "Support",
                veille: "Überwachung und Analyse",
                productivite: "Produktivität"
            },
            Recruiter: "Personalvermittler",
            BankChat: "Bankagent",
            AmennetBeta: "Amennet (Beta)",
            InsuranceChat: "Versicherung",
            QaTester: "QA-Tester",
            Travel: "Reiseagent",
            SmartDocs: "Vertragsagent",
            LegalAgent: "Rechtsagent",
            FinanceBot: "Finanzagent",
            GovFlow: "GovFlow",
            Scrapper: "Scrapper-Agent",
            SalleMarches: "Handelsraum",
            Slides: "Slides KI",
            CodeBuilder: "Code Builder",
            legalDescription: "Analysieren Sie sofort Ihre Verträge, identifizieren Sie versteckte rechtliche Risiken und erhalten Sie Expertenrat.",
            recruiterDescription: "Analysieren Sie Lebensläufe und Stellenbeschreibungen, um eine genaue Übereinstimmung zwischen Kandidaten und Positionen sicherzustellen.",
            financeDescription: "Analysieren Sie Ihre komplexen Bilanzen, verfolgen Sie Ihre strategischen KPIs und automatisieren Sie Ihre Prüfungs- und Risikoberichte mit einem Klick.",
            smartDocsDescription: "Erstellen Sie Ihre Verträge und offiziellen Dokumente in Sekunden und verwalten Sie Signaturzyklen intelligent und sicher.",
            govFlowDescription: "Automatisieren Sie Ihre Mehrwertsteuer- und IS-Pflichten, analysieren Sie Ihre Steuerdokumente und Prüfungen mit Gelassenheit.",
            qaTesterDescription: "Generieren Sie Ihre Unit-, Integrations- und E2E-Testsuiten und maximieren Sie automatisch Ihre Codeabdeckung.",
            bankChatDescription: "Analysieren Sie Ihre Bankbewegungen und simulieren Sie Ihre Kredite mit intelligenter Unterstützung.",
            amennetBetaDescription: "Amen Bank @mennet Kundenportal mit konversationellem KI-Assistenten: Überweisungen, Salden, IBAN, Karten — BCT 2021-05 konform.",
            insuranceChatDescription: "Verwalten Sie Ihre Versicherungsverträge, erhalten Sie personalisierte Angebote und simulieren Sie Ihre Deckungen.",
            travelDescription: "Buchen Sie Ihre Transportmittel und finden Sie die besten Unterkünfte für Ihre Kunden mit wenigen Klicks.",
            scrapperDescription: "Automatisches Scrapen und Analysieren öffentlicher Ausschreibungen, Verfolgen von Chancen und Erhalten personalisierter Benachrichtigungen.",
            salleMarchesDescription: "Steuern Sie den Handelsraum: Live-FX-Kurse, Hedging-Simulator, Firmenkundenberatung und Echtzeit-Marktbeobachtung BCT / Fed / EZB.",
            slidesDescription: "Erstellen Sie professionelle Präsentationen aus einem einfachen Prompt: Struktur, Design, Visuals und präsentationsfertiger Export.",
            codeBuilderDescription: "Generieren Sie ein komplettes Projekt (Website, React-Komponente, Skript, API) aus einem Prompt: Code zum Kopieren, Herunterladen oder als .zip exportieren.",
            recruiterSubtitle: "Chancen und Talente zusammenbringen",
            qaTesterSubtitle: "Optimieren Sie Ihren Code und Ihre Qualität",
            bankChatSubtitle: "Verwalten Sie Ihre Bankbewegungen",
            amennetBetaSubtitle: "@mennet Kundenportal — Amen Bank",
            insuranceChatSubtitle: "Verwaltung Ihrer Versicherungen",
            smartDocsSubtitle: "Automatisieren Sie Ihre Dokumente und Signaturen",
            legalSubtitle: "Validieren Sie Ihre Compliance und Verträge",
            financeSubtitle: "Meistern Sie Ihre finanzielle Leistung",
            govFlowSubtitle: "Optimieren Sie Ihre Steuerkonformität",
            travelSubtitle: "Planen Sie Ihre Reisen und Unterkünfte",
            scrapperSubtitle: "Automatisierte Ausschreibungsüberwachung",
            salleMarchesSubtitle: "FX, Hedging und Bank-Treasury",
            slidesSubtitle: "KI-generierte Präsentationen",
            codeBuilderSubtitle: "Code aus einem Prompt",
            Fatoora: "Fatoora AI",
            fatooraDescription: "Erstelle, validiere und übermittle deine tunesischen E-Rechnungen (TTN) mit wenigen Klicks und automatisierten Fiskalprüfungen.",
            StrategicBlueprint: "Strategic Blueprint",
            strategicBlueprintDescription: "Erstelle den strategischen Playbook deines Unternehmens: Ziele, KPIs, Initiativen und Roadmap – KI-unterstützt.",
            fatooraSubtitle: "E-Rechnung Tunesien (TTN)",
            strategicBlueprintSubtitle: "Strategic Blueprint",
            customAgentSubtitle: "Benutzerdefinierter KI-Agent",
            openAction: "Öffnen",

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
        const storedFolders = localStorage.getItem("agentFolders");
        const storedCreated = localStorage.getItem("createdAgentFolders");
        if (storedFolders) {
            try {
                const parsed = JSON.parse(storedFolders) as Record<string, string>;
                setAgentFolders(parsed);
            } catch {
                setAgentFolders({});
            }
        }
        if (storedCreated) {
            try {
                const parsed = JSON.parse(storedCreated) as string[];
                setCreatedFolders(Array.isArray(parsed) ? parsed : []);
            } catch {
                setCreatedFolders([]);
            }
        }
    }, []);

    useEffect(() => {
        localStorage.setItem("agentFolders", JSON.stringify(agentFolders));
    }, [agentFolders]);

    useEffect(() => {
        localStorage.setItem("createdAgentFolders", JSON.stringify(createdFolders));
    }, [createdFolders]);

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
        "Banque et Assurances": ["bankChat", "amennetBeta", "insuranceChat", "finance", "salleMarches"],
        "Gouvernance": ["govFlow", "legal", "smartDocs", "fatoora"],
        "Service": ["recruiter", "travel"],
        "Support": ["qaTester"],
        "Veille et Analyse": ["scrapper"], // NOUVELLE CATÉGORIE
        "Productivité": ["slides", "codeBuilder", "playbook"],
    };

    // STATIC_AGENTS_BASE imported from ../../constants/staticAgents

    const translateAgent = (agent: AgentConfig): AgentConfig => {
        switch (agent.agentKey) {
            case "recruiter":
                return { ...agent, name: t.Recruiter, description: t.recruiterDescription };
            case "qaTester":
                return { ...agent, name: t.QaTester, description: t.qaTesterDescription };
            case "bankChat":
                return { ...agent, name: t.BankChat, description: t.bankChatDescription };
            case "amennetBeta":
                return { ...agent, name: t.AmennetBeta, description: t.amennetBetaDescription };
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
            case "salleMarches":
                return { ...agent, name: t.SalleMarches, description: t.salleMarchesDescription };
            case "slides":
                return { ...agent, name: t.Slides, description: t.slidesDescription };
            case "codeBuilder":
                return { ...agent, name: t.CodeBuilder, description: t.codeBuilderDescription };
            case "fatoora":
                return { ...agent, name: t.Fatoora, description: t.fatooraDescription };
            case "playbook":
                return { ...agent, name: (t as any).StrategicBlueprint || "Strategic Blueprint", description: (t as any).strategicBlueprintDescription || "" };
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

    const canManageAgentSharing = (agent: AgentConfig) => {
        const idString = String(agent.id || "");
        const isStatic = idString.startsWith("static-");
        const isShared = Boolean(agent.isShared || agent.is_shared);
        return isAgentShareAdmin && !isStatic && !isShared;
    };

    const canEditAgent = (agent: AgentConfig) => {
        const idString = String(agent.id || "");
        const isStatic = idString.startsWith("static-");
        const isShared = Boolean(agent.isShared || agent.is_shared);
        const canEdit = agent.canEdit ?? agent.can_edit ?? true;
        return !isStatic && !isShared && canEdit;
    };

    const openShareModal = async (agent: AgentConfig) => {
        const numericId = Number(agent.id);
        if (!canManageAgentSharing(agent) || Number.isNaN(numericId)) return;
        setShareAgent(agent);
        setShareSearch("");
        setIsShareLoading(true);
        try {
            const [targets, shares] = await Promise.all([
                getAgentShareTargets(),
                getAgentShares(numericId),
            ]);
            setShareTargets(targets);
            setSelectedShareTargetIds(new Set(shares.map((share) => share.targetUserId)));
        } catch (err) {
            toast.error(shareText.error);
            setShareTargets([]);
            setSelectedShareTargetIds(new Set());
        } finally {
            setIsShareLoading(false);
        }
    };

    const toggleShareTarget = (targetUserId: string) => {
        setSelectedShareTargetIds(prev => {
            const next = new Set(prev);
            if (next.has(targetUserId)) {
                next.delete(targetUserId);
            } else {
                next.add(targetUserId);
            }
            return next;
        });
    };

    const saveAgentShares = async () => {
        if (!shareAgent?.id) return;
        const numericId = Number(shareAgent.id);
        if (Number.isNaN(numericId)) return;
        setIsShareSaving(true);
        try {
            await replaceAgentShares(numericId, Array.from(selectedShareTargetIds));
            toast.success(shareText.saved);
            setShareAgent(null);
            fetchAgents();
        } catch (err) {
            toast.error(shareText.error);
        } finally {
            setIsShareSaving(false);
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
            iconBgColor: "bg-[#FFF0F5]",
            iconColor: "text-[var(--brand-primary)]",
            buttonBg: "bg-[#FFF7F0]",
            buttonHoverBg: "hover:bg-[#FFF0F5]",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 38 38" fill="none" className="text-[var(--brand-primary)]">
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
        amennetBeta: {
            iconBgColor: "bg-emerald-50",
            iconColor: "text-emerald-700",
            buttonBg: "bg-emerald-50",
            buttonHoverBg: "hover:bg-emerald-100",
            icon: (
                <img
                    src="/amen_bank_logo.png"
                    alt="Amen Bank"
                    width={28}
                    height={28}
                    style={{ objectFit: "contain" }}
                />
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
        },
        salleMarches: {
            iconBgColor: "bg-emerald-50",
            iconColor: "text-emerald-700",
            buttonBg: "bg-emerald-50",
            buttonHoverBg: "hover:bg-emerald-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-700">
                    <path d="M3 3v18h18" />
                    <path d="M7 14l4-4 4 4 5-5" />
                    <path d="M15 9h5v5" />
                </svg>
            )
        },
        slides: {
            iconBgColor: "bg-pink-50",
            iconColor: "text-pink-600",
            buttonBg: "bg-pink-50",
            buttonHoverBg: "hover:bg-pink-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-pink-600">
                    <rect x="2" y="4" width="20" height="14" rx="2.5" />
                    <line x1="8" y1="22" x2="16" y2="22" />
                    <line x1="12" y1="18" x2="12" y2="22" />
                    <circle cx="9" cy="10" r="2" />
                    <path d="M13 13l3-4 3 4" />
                </svg>
            )
        },
        codeBuilder: {
            iconBgColor: "bg-violet-50",
            iconColor: "text-violet-700",
            buttonBg: "bg-violet-50",
            buttonHoverBg: "hover:bg-violet-100",
            icon: (
                <Code2 size={24} strokeWidth={1.8} className="text-violet-700" />
            )
        },
        fatoora: {
            iconBgColor: "bg-amber-50",
            iconColor: "text-amber-700",
            buttonBg: "bg-amber-50",
            buttonHoverBg: "hover:bg-amber-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-amber-700">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                </svg>
            )
        },
        playbook: {
            iconBgColor: "bg-fuchsia-50",
            iconColor: "text-fuchsia-700",
            buttonBg: "bg-fuchsia-50",
            buttonHoverBg: "hover:bg-fuchsia-100",
            icon: (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-fuchsia-700">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="5" />
                    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                    <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
                </svg>
            )
        },
    };

    const CREATE_AGENT_CONFIG = {
        iconBgColor: "bg-[#822FD2]",
        iconColor: "text-white",
        buttonBg: "bg-[#FFF7F0]",
        buttonHoverBg: "hover:bg-[#FFF0F5]",
        icon: <Rocket size={24} className="text-white" />
    };

    const getAgentConfig = (agentKey?: AgentKey) =>
        (agentKey ? AGENT_CONFIGS[agentKey] : undefined) ?? {
            iconBgColor: "bg-[#FFF0F5]",
            iconColor: "text-[var(--brand-accent)]",
            buttonBg: "bg-[#FFF7F0]",
            buttonHoverBg: "hover:bg-[#FFF0F5]",
            icon: <Bot size={24} className="text-[var(--brand-accent)]" />,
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
            case "amennetBeta":
                navigate("/amennet");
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
            case "salleMarches":
                navigate("/salle-des-marches");
                break;
            case "slides":
                navigate("/slides");
                break;
            case "codeBuilder":
                navigate("/code-builder");
                break;
            case "fatoora":
                navigate("/fatoora");
                break;
            case "playbook":
                navigate("/playbook");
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
            setSelectedAgentIds(prev => {
                const next = new Set(prev);
                next.delete(String(agentId));
                return next;
            });
            setAgentFolders(prev => {
                const next = { ...prev };
                delete next[String(agentId)];
                return next;
            });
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
        if (!canCreateAgent) {
            toast.error("Vous n'avez pas l'accès à la création d'agents.");
            return;
        }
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

    const toggleSelectedAgent = (agentId: string) => {
        setSelectedAgentIds(prev => {
            const next = new Set(prev);
            if (next.has(agentId)) {
                next.delete(agentId);
            } else {
                next.add(agentId);
            }
            return next;
        });
    };

    const assignSelectedAgentsToFolder = () => {
        const folderName = folderNameInput.trim();
        if (!folderName) return;

        if (selectedAgentIds.size === 0) {
            setCreatedFolders(prev => {
                if (prev.includes(folderName)) return prev;
                return [...prev, folderName];
            });
        } else {
            setAgentFolders(prev => {
                const next = { ...prev };
                selectedAgentIds.forEach(agentId => {
                    next[agentId] = folderName;
                });
                return next;
            });
            setSelectedAgentIds(new Set());
        }

        setFolderNameInput("");
    };

    const clearSelectedFolderAssignment = () => {
        if (selectedAgentIds.size === 0) return;
        setAgentFolders(prev => {
            const next = { ...prev };
            selectedAgentIds.forEach(agentId => {
                delete next[agentId];
            });
            return next;
        });
        setSelectedAgentIds(new Set());
    };

    const clearAgentSelection = () => {
        setSelectedAgentIds(new Set());
    };

    const toggleSelectedFolder = (folderName: string) => {
        setSelectedFolderNames(prev => {
            const next = new Set(prev);
            if (next.has(folderName)) {
                next.delete(folderName);
            } else {
                next.add(folderName);
            }
            return next;
        });
    };

    const handleDeleteSelectedFolders = () => {
        if (selectedFolderNames.size === 0) return;
        if (!window.confirm(t.deleteFolderConfirmation)) return;

        setAgentFolders(prev => {
            const next = { ...prev };
            Object.entries(prev).forEach(([agentId, folderName]) => {
                if (selectedFolderNames.has(folderName)) {
                    delete next[agentId];
                }
            });
            return next;
        });

        setCreatedFolders(prev => prev.filter(folderName => !selectedFolderNames.has(folderName)));
        setSelectedFolderNames(new Set());
    };

    const staticAgents = useMemo(
        () => agents.filter(agent => String(agent.id).startsWith("static-")),
        [agents]
    );
    const dynamicAgents = useMemo(
        () => agents.filter(agent => !String(agent.id).startsWith("static-")),
        [agents]
    );

    const getFilteredStaticAgents = () => {
        let filtered = staticAgents.filter(agent => canUseCatalogueAgent(agent.agentKey || agent.id));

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

    const getFilteredDynamicAgents = () => {
        let filtered = dynamicAgents.filter(agent =>
            Boolean(agent.isShared || agent.is_shared) || canUseCatalogueAgent(agent.id || agent.agentKey)
        );

        if (searchQuery.trim() !== "") {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(agent => {
                const folderName = agentFolders[String(agent.id)]?.toLowerCase() || "";
                const workspaceName = workspaces.find(ws => ws.id === agent.workspaceId)?.name.toLowerCase() || "";
                return (
                    agent.name.toLowerCase().includes(query) ||
                    (agent.description && agent.description.toLowerCase().includes(query)) ||
                    (agent.agentKey && agent.agentKey.toLowerCase().includes(query)) ||
                    folderName.includes(query) ||
                    workspaceName.includes(query)
                );
            });
        }

        return filtered;
    };

    const toggleFolder = (groupName: string) => {
        setExpandedFolders(prev => {
            const next = new Set(prev);
            if (next.has(groupName)) {
                next.delete(groupName);
            } else {
                next.add(groupName);
            }
            return next;
        });
    };

    const filteredStaticAgents = getFilteredStaticAgents();
    const filteredDynamicAgents = getFilteredDynamicAgents();
    const filteredShareTargets = shareTargets.filter(target => {
        const query = shareSearch.trim().toLowerCase();
        if (!query) return true;
        const label = `${target.first_name || ""} ${target.last_name || ""} ${target.email || ""} ${target.role || ""}`.toLowerCase();
        return label.includes(query);
    });

    const dynamicAgentGroups = useMemo(() => {
        type AgentGroup = { groupName: string; groupAgents: AgentConfig[]; groupType: "folder" | "workspace" | "none" };
        const groups: Record<string, { agents: AgentConfig[]; type: "folder" | "workspace" | "none" }> = {};

        filteredDynamicAgents.forEach(agent => {
            const agentId = String(agent.id || "");
            const folderName = agentFolders[agentId]?.trim();
            const workspace = workspaces.find(ws => ws.id === agent.workspaceId);
            const groupName = folderName || workspace?.name || t.noWorkspaceGroup;
            const groupType = folderName ? "folder" : workspace ? "workspace" : "none";

            if (!groups[groupName]) {
                groups[groupName] = { agents: [], type: groupType };
            }
            groups[groupName].agents.push(agent);
        });

        createdFolders.forEach(folderName => {
            if (!groups[folderName]) {
                groups[folderName] = { agents: [], type: "folder" };
            }
        });

        return Object.entries(groups)
            .filter(([groupName, group]) => {
                if (group.agents.length > 0) return true;
                if (searchQuery.trim() === "") return true;
                return groupName.toLowerCase().includes(searchQuery.toLowerCase());
            })
            .map(([groupName, group]) => ({
                groupName,
                groupAgents: group.agents,
                groupType: group.type,
            }));
    }, [filteredDynamicAgents, workspaces, agentFolders, createdFolders, searchQuery, t.noWorkspaceGroup]);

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
            case "amennetBeta":
                return t.amennetBetaSubtitle;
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
            case "salleMarches":
                return t.salleMarchesSubtitle;
            case "slides":
                return t.slidesSubtitle;
            case "codeBuilder":
                return t.codeBuilderSubtitle;
            case "fatoora":
                return t.fatooraSubtitle;
            case "playbook":
                return (t as any).strategicBlueprintSubtitle || "Strategic Blueprint";
            default:
                return t.customAgentSubtitle || "Custom AI Agent";
        }
    };

    return (
        <div className="w-full p-4 sm:p-6 rounded-2xl inline-flex flex-col justify-start items-center gap-4 sm:gap-6 overflow-x-hidden" style={{ background: "transparent" }}>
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
                        {pageTitle || (onlyDynamic ? t.myCreatedAgentsPageTitle :
                            currentLanguage === 'Français' ? 'Catalogue des Agents' :
                                currentLanguage === 'English' ? 'Agents Catalog' :
                                    currentLanguage === 'Espagnol' ? 'Catálogo de Agentes' :
                                        currentLanguage === 'Deutsch' ? 'Agentenkatalog' : 'Catalogue des Agents')}
                    </h1>
                    <p className="text-sm sm:text-base text-gray-600 max-w-2xl">
                        {pageDescription || (onlyDynamic ? t.myCreatedAgentsPageDescription :
                            (currentLanguage === 'Français'
                                ? 'Exploitez la puissance de nos agents experts pour automatiser vos flux métiers et transformer durablement votre productivité.'
                                : currentLanguage === 'English'
                                    ? 'Harness the power of our expert agents to automate your business workflows and sustainably transform your productivity.'
                                    : currentLanguage === 'Espagnol'
                                        ? 'Aproveche el poder de nuestros agentes expertos para automatizar sus flujos de trabajo y transformar su productividad de manera sostenible.'
                                        : 'Nutzen Sie die Leistungsfähigkeit unserer Expertenagenten, um Ihre Geschäftsabläufe zu automatisieren und Ihre Produktivität nachhaltig zu transformieren.'))}
                    </p>
                    {showMyAgentsButton && !onlyDynamic && (
                        <button
                            type="button"
                            onClick={() => navigate("/agents/my")}
                            className="mt-3 inline-flex items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ad2a7a] transition"
                        >
                            {t.viewCreatedAgentsPage}
                        </button>
                    )}
                </div>

                <div className="relative w-full md:w-auto md:min-w-[280px] lg:min-w-[300px]">
                    <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                    <input
                        type="text"
                        placeholder={t.searchPlaceholder}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#822FD2] focus:border-transparent text-sm"
                        style={{ background: "transparent" }}
                    />
                </div>
            </div>

            {!onlyDynamic && (
                <div className="w-full flex flex-wrap items-center gap-4 sm:gap-6 overflow-x-auto pb-2">
                    {["Tout", "Banque et Assurances", "Gouvernance", "Service", "Support", "Veille et Analyse", "Productivité"].map((category) => {
                        let categoryName = category;
                        if (category === "Tout") categoryName = t.categories.tout;
                        else if (category === "Banque et Assurances") categoryName = t.categories.banqueAssurances;
                        else if (category === "Gouvernance") categoryName = t.categories.gouvernance;
                        else if (category === "Service") categoryName = t.categories.service;
                        else if (category === "Support") categoryName = t.categories.support;
                        else if (category === "Veille et Analyse") categoryName = t.categories.veille;
                        else if (category === "Productivité") categoryName = (t.categories as any).productivite || "Productivité";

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
            )}

            {loading && <p className="text-center">{t.loading}</p>}
            {error && <p className="text-red-500 text-center">Erreur : {error}</p>}

            {onlyDynamic && dynamicAgentGroups.length > 0 && (
                <div className="w-full flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h2 className="text-xl font-semibold text-gray-900">{t.myAgentsGroup}</h2>
                            <p className="text-sm text-gray-600">{t.myAgentsGroupDescription}</p>
                        </div>
                    </div>

                    <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-4 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <span className="text-sm font-medium text-gray-900">
                                    {selectedAgentIds.size} {selectedAgentIds.size === 1 ? t.agent : t.agents} {t.selected}
                                </span>
                                <button
                                    type="button"
                                    onClick={clearAgentSelection}
                                    className="text-sm text-gray-500 hover:text-gray-700 transition"
                                >
                                    {t.clearSelection}
                                </button>
                                {selectedFolderNames.size > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleDeleteSelectedFolders}
                                        className="text-sm px-3 py-2 rounded-xl bg-red-600 text-white transition"
                                    >
                                        {t.deleteFolders}
                                    </button>
                                )}
                            </div>

                            <div className="flex flex-col sm:flex-row items-stretch gap-2 w-full sm:w-auto">
                                <input
                                    type="text"
                                    placeholder={t.folderPlaceholder}
                                    value={folderNameInput}
                                    onChange={(e) => setFolderNameInput(e.target.value)}
                                    className="w-full sm:w-[240px] px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#822FD2] focus:border-transparent text-sm"
                                />
                                <button
                                    type="button"
                                    disabled={!folderNameInput.trim()}
                                    onClick={assignSelectedAgentsToFolder}
                                    className="px-4 py-2 bg-[var(--brand-primary)] text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {selectedAgentIds.size > 0 ? t.moveToFolder : t.createFolder}
                                </button>
                                <button
                                    type="button"
                                    disabled={selectedAgentIds.size === 0}
                                    onClick={clearSelectedFolderAssignment}
                                    className="px-4 py-2 bg-[#F3F4F6] text-gray-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {t.removeFromFolder}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                        {dynamicAgentGroups.map(({ groupName, groupAgents, groupType }) => {
                            const isExpanded = expandedFolders.has(groupName);
                            return (
                                <div key={groupName} className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => toggleFolder(groupName)}
                                        className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-zinc-50 transition-colors"
                                    >
                                        <div className="flex items-center justify-between w-full pr-4">
                                            <div className="flex items-center gap-3">
                                                <div>
                                                    <div className="text-base font-semibold text-gray-900">
                                                        {groupType === "folder" ? `${t.folderLabel}: ${groupName}` : groupName}
                                                    </div>
                                                    <div className="text-sm text-gray-500">
                                                        {groupAgents.length} {groupAgents.length === 1 ? t.agent : t.agents}
                                                    </div>
                                                </div>
                                            </div>
                                            {groupType === "folder" && (
                                                <label className="flex items-center gap-2 text-sm text-gray-500">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedFolderNames.has(groupName)}
                                                        onClick={(e) => e.stopPropagation()}
                                                        onChange={(e) => {
                                                            e.stopPropagation();
                                                            toggleSelectedFolder(groupName);
                                                        }}
                                                        className="h-4 w-4 accent-[#822FD2]"
                                                    />
                                                </label>
                                            )}
                                        </div>
                                        <span className={`text-gray-500 transition-transform ${isExpanded ? "rotate-180" : ""}`}>
                                            ▼
                                        </span>
                                    </button>

                                    {isExpanded && (
                                        <div className="border-t border-zinc-200 bg-[#FAFAFA] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {groupAgents.length === 0 ? (
                                                <div className="col-span-full rounded-xl border border-dashed border-gray-300 bg-white p-6 text-sm text-gray-500 text-center">
                                                    {t.noAgentsInFolder || "Aucun agent dans ce dossier."}
                                                </div>
                                            ) : groupAgents.map(agent => {
                                                const idString = String(agent.id || "");
                                                const assignedFolder = agentFolders[idString]?.trim();
                                                const isStatic = idString.startsWith("static-");
                                                const isShared = Boolean(agent.isShared || agent.is_shared);
                                                const showEditActions = canEditAgent(agent);
                                                const config = getAgentConfig(agent.agentKey);
                                                const subtitle = getAgentSubtitle(agent.agentKey);

                                                return (
                                                    <div
                                                        key={agent.id || agent.name}
                                                        className="relative rounded-xl outline outline-1 outline-offset-[-1px] outline-zinc-200 overflow-hidden cursor-pointer hover:shadow-lg hover:bg-white/40 transition-all duration-300 flex flex-col group"
                                                        style={{ background: "transparent" }}
                                                        onClick={() => handleAgentClick(agent)}
                                                    >
                                                        <div className="absolute top-3 right-3">
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedAgentIds.has(idString)}
                                                                onClick={(e) => e.stopPropagation()}
                                                                onChange={(e) => {
                                                                    e.stopPropagation();
                                                                    toggleSelectedAgent(idString);
                                                                }}
                                                                className="h-4 w-4 accent-[#822FD2]"
                                                            />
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
                                                                        {agent.name || subtitle}
                                                                    </div>
                                                                    {assignedFolder && (
                                                                        <div className="inline-flex items-center rounded-full bg-[#F5F3FF] px-2 py-1 text-[11px] font-semibold text-[#5B21B6]">
                                                                            {t.folderLabel}: {assignedFolder}
                                                                        </div>
                                                                    )}
                                                                    {isShared && (
                                                                        <div className="inline-flex w-fit items-center rounded-full bg-[color-mix(in_srgb,var(--brand-primary)_10%,white)] px-2 py-1 text-[11px] font-semibold text-[var(--brand-primary)]">
                                                                            {shareText.readOnly}{agent.ownerName || agent.owner_name ? ` · ${shareText.sharedBy} ${agent.ownerName || agent.owner_name}` : ""}
                                                                        </div>
                                                                    )}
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
                                                                        {t.openAction}
                                                                    </span>
                                                                </button>

                                                                {(showEditActions || canManageAgentSharing(agent)) && (
                                                                    <div className="flex gap-1.5">
                                                                        {canManageAgentSharing(agent) && (
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    openShareModal(agent);
                                                                                }}
                                                                                title={shareText.button}
                                                                                className="text-gray-500 hover:text-[var(--brand-primary)] transition-colors p-1"
                                                                            >
                                                                                <FiShare2 size={16} />
                                                                            </button>
                                                                        )}
                                                                        {showEditActions && (
                                                                            <>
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
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {!onlyDynamic && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {selectedCategory === "Tout" && canCreateAgent && (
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

                    {filteredStaticAgents.map((agent) => {
                    const idString = String(agent.id || "");
                    const isStatic = idString.startsWith("static-");
                    const config = getAgentConfig(agent.agentKey);
                    const subtitle = getAgentSubtitle(agent.agentKey);

                    return (
                        <div
                            key={agent.id || agent.name}
                            className="w-full h-56 relative rounded-xl outline outline-1 outline-offset-[-1px] outline-zinc-200 overflow-hidden cursor-pointer hover:shadow-lg hover:bg-white/40 transition-all duration-300 flex flex-col group"
                            style={{ background: "transparent" }}
                            onClick={() => handleAgentClick(agent)}
                        >
                            <div className="absolute top-3 right-3 w-8 h-8 bg-[#F5F5F5] rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                <FiArrowUpRight className="text-[var(--brand-primary)]" size={18} />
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
            )}

            {shareAgent && (
                <div
                    className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/35 px-4 backdrop-blur-sm"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) setShareAgent(null);
                    }}
                >
                    <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
                        <div className="border-b border-zinc-100 px-6 py-5">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <div className="inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--brand-primary)_10%,white)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary)]">
                                        <FiShare2 size={14} />
                                        {shareText.button}
                                    </div>
                                    <h2 className="mt-3 text-xl font-bold text-gray-950">{shareText.title}</h2>
                                    <p className="mt-1 text-sm text-gray-600">{shareText.subtitle}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShareAgent(null)}
                                    className="rounded-xl border border-zinc-200 p-2 text-gray-500 transition hover:bg-zinc-50 hover:text-gray-900"
                                    aria-label={shareText.cancel}
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3">
                                <div className="text-sm font-semibold text-gray-950">{shareAgent.name}</div>
                                <div className="mt-1 line-clamp-2 text-xs text-gray-500">{shareAgent.description || t.noDescription}</div>
                            </div>
                        </div>

                        <div className="px-6 py-5">
                            <div className="relative">
                                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="text"
                                    value={shareSearch}
                                    onChange={(e) => setShareSearch(e.target.value)}
                                    placeholder={shareText.search}
                                    className="w-full rounded-xl border border-zinc-200 bg-white py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-primary)_16%,transparent)]"
                                />
                            </div>

                            <div className="mt-4 max-h-[360px] space-y-2 overflow-y-auto pr-1">
                                {isShareLoading ? (
                                    <div className="flex items-center justify-center rounded-xl border border-dashed border-zinc-200 py-10 text-sm text-gray-500">
                                        <Loader2 className="mr-2 animate-spin" size={18} />
                                        {t.loading}
                                    </div>
                                ) : filteredShareTargets.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-sm text-gray-500">
                                        {shareText.noUsers}
                                    </div>
                                ) : filteredShareTargets.map(target => {
                                    const isChecked = selectedShareTargetIds.has(target.id);
                                    const fullName = `${target.first_name || ""} ${target.last_name || ""}`.trim() || target.email || target.id;
                                    const initials = fullName
                                        .split(/\s+/)
                                        .map(part => part[0])
                                        .join("")
                                        .slice(0, 2)
                                        .toUpperCase();
                                    return (
                                        <button
                                            key={target.id}
                                            type="button"
                                            onClick={() => toggleShareTarget(target.id)}
                                            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                                                isChecked
                                                    ? "border-[var(--brand-primary)] bg-[color-mix(in_srgb,var(--brand-primary)_8%,white)]"
                                                    : "border-zinc-200 bg-white hover:bg-zinc-50"
                                            }`}
                                        >
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-bold text-gray-700">
                                                {initials}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-gray-950">{fullName}</span>
                                                <span className="block truncate text-xs text-gray-500">{target.email || target.role || target.id}</span>
                                            </span>
                                            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                                isChecked
                                                    ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                                                    : "border-zinc-300 bg-white"
                                            }`}>
                                                {isChecked && <Check size={13} strokeWidth={3} />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 border-t border-zinc-100 bg-zinc-50 px-6 py-4">
                            <button
                                type="button"
                                onClick={() => setShareAgent(null)}
                                className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-zinc-100"
                            >
                                {shareText.cancel}
                            </button>
                            <button
                                type="button"
                                onClick={saveAgentShares}
                                disabled={isShareSaving}
                                className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                {isShareSaving ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                                {isShareSaving ? shareText.saving : shareText.save}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE CRÉATION D'AGENT — redesign MindState */}
            {isCreateModalOpen && (() => {
                type TplIconId = 'analyst' | 'writer' | 'coach' | 'coder';
                const TPL_ICONS: Record<TplIconId, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
                    analyst: BarChart3,
                    writer: PenLine,
                    coach: Compass,
                    coder: Code2,
                };
                const templatesByLang: Record<string, Array<{ id: TplIconId; label: string; description: string; prompt: string; temperature: number }>> = {
                    'Français': [
                        { id: 'analyst', label: 'Analyste', description: 'Analyse de données et synthèse de rapports', prompt: 'Tu es un analyste senior. Tu produis des synthèses structurées (contexte, constats, recommandations) à partir de données ou documents. Sois concis, factuel et chiffré.', temperature: 0.35 },
                        { id: 'writer', label: 'Rédacteur', description: 'Rédaction de contenus clairs et engageants', prompt: 'Tu es un rédacteur professionnel. Tu écris des contenus clairs, engageants et adaptés à l\'audience. Propose toujours un plan avant de rédiger, puis des variantes de ton.', temperature: 0.75 },
                        { id: 'coach', label: 'Coach', description: 'Accompagnement et questions puissantes', prompt: 'Tu es un coach professionnel. Tu poses des questions ouvertes et puissantes pour faire émerger la réflexion. Reformule, synthétise et propose des pistes d\'action concrètes.', temperature: 0.6 },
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
                const templates = templatesByLang[currentLanguage] || templatesByLang['Français'];
                const applyTemplate = (tpl: typeof templates[number]) => {
                    setAgent(prev => ({
                        ...prev,
                        description: prev.description || tpl.description,
                        basePrompt: tpl.prompt,
                        temperature: tpl.temperature,
                    }));
                };
                const temp = agent.temperature;
                const creativityTier = temp < 0.34 ? t.creativityPrecise : temp < 0.67 ? t.creativityBalanced : t.creativityCreative;
                const initials = (agent.name || t.previewEmptyName).trim().split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'A';
                const selectedWs = workspaces.find(w => w.id === agent.workspaceId);
                const isReady = Boolean(agent.name && agent.basePrompt && agent.workspaceId);

                return (
                <div className="ms-createagent-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) handleCloseModal(); }}>
                    <div className="ms-createagent-modal" role="dialog" aria-modal="true">
                        {/* Thin brand accent bar on top */}
                        <div className="ms-ca-accent" aria-hidden="true" />

                        {/* HEADER — ChatInterface style */}
                        <div className="ms-ca-header">
                            <div className="ms-ca-header-left">
                                <div className="ms-ca-brand">
                                    <span className="ms-ca-brand-dot" />
                                    <span className="ms-ca-brand-text">MindState AI</span>
                                </div>
                            </div>
                            <div className="ms-ca-header-center">
                                <h2 className="ms-ca-header-title">{t.createTitle}</h2>
                            </div>
                            <div className="ms-ca-header-right">
                                <button type="button" className="ms-ca-close" onClick={handleCloseModal} aria-label={t.cancel}>
                                    <X size={18} strokeWidth={2} />
                                </button>
                            </div>
                        </div>

                        {/* SUBHEADER — subtitle */}
                        <div className="ms-ca-subheader">
                            <p className="ms-ca-subtitle">{t.createSubtitle}</p>
                        </div>

                        {/* BODY — 2 cols */}
                        <div className="ms-ca-body">
                            <form className="ms-ca-form" onSubmit={handleSubmit}>
                                {/* Templates */}
                                <div className="ms-ca-templates-head">
                                    <span className="ms-ca-section-chip"><Sparkles size={13} strokeWidth={2.2} /></span>
                                    <span className="ms-ca-section-label">{t.templatesLabel}</span>
                                </div>
                                <div className="ms-ca-templates">
                                    {templates.map(tpl => {
                                        const Icon = TPL_ICONS[tpl.id];
                                        return (
                                            <button key={tpl.id} type="button" className="ms-ca-template" onClick={() => applyTemplate(tpl)}>
                                                <span className="ms-ca-template-icon"><Icon size={18} strokeWidth={1.8} /></span>
                                                <span className="ms-ca-template-copy">
                                                    <span className="ms-ca-template-label">{tpl.label}</span>
                                                    <span className="ms-ca-template-desc">{tpl.description}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Section 1 — Identity */}
                                <div className="ms-ca-section">
                                    <div className="ms-ca-section-head">
                                        <span className="ms-ca-step">1</span>
                                        <span className="ms-ca-section-title">{t.sectionIdentity}</span>
                                    </div>

                                    <div className="ms-ca-field">
                                        <div className="ms-ca-field-head">
                                            <label className="ms-ca-label">{t.agentNameLabel}</label>
                                            <span className="ms-ca-counter">{agent.name.length}/60</span>
                                        </div>
                                        <input
                                            required
                                            className="ms-ca-input"
                                            type="text"
                                            name="name"
                                            maxLength={60}
                                            value={agent.name}
                                            onChange={handleChange}
                                            placeholder={t.agentNamePlaceholder}
                                        />
                                    </div>

                                    <div className="ms-ca-field">
                                        <div className="ms-ca-field-head">
                                            <label className="ms-ca-label">{t.descriptionLabel}</label>
                                            <span className="ms-ca-counter">{(agent.description || '').length}/140</span>
                                        </div>
                                        <textarea
                                            className="ms-ca-input ms-ca-textarea"
                                            name="description"
                                            maxLength={140}
                                            value={agent.description}
                                            onChange={handleChange}
                                            placeholder={t.descriptionPlaceholder}
                                            rows={2}
                                        />
                                    </div>
                                </div>

                                {/* Section 2 — Behavior */}
                                <div className="ms-ca-section">
                                    <div className="ms-ca-section-head">
                                        <span className="ms-ca-step">2</span>
                                        <span className="ms-ca-section-title">{t.sectionBehavior}</span>
                                    </div>
                                    <div className="ms-ca-field">
                                        <label className="ms-ca-label">{t.rulesLabel}</label>
                                        <textarea
                                            required
                                            className="ms-ca-input ms-ca-textarea ms-ca-textarea-lg"
                                            name="basePrompt"
                                            value={agent.basePrompt}
                                            onChange={handleChange}
                                            placeholder={t.rulesPlaceholder}
                                            rows={5}
                                        />
                                    </div>
                                </div>

                                {/* Section 3 — Tuning */}
                                <div className="ms-ca-section">
                                    <div className="ms-ca-section-head">
                                        <span className="ms-ca-step">3</span>
                                        <span className="ms-ca-section-title">{t.sectionTuning}</span>
                                    </div>

                                    <div className="ms-ca-field">
                                        <label className="ms-ca-label">{t.workspaceLabel}</label>
                                        <select
                                            required
                                            name="workspaceId"
                                            className="ms-ca-input ms-ca-select"
                                            value={agent.workspaceId}
                                            onChange={handleChange}
                                            disabled={isLoadingWorkspaces || workspaces.length === 0}
                                        >
                                            {isLoadingWorkspaces && (<option value="">{t.workspaceLoading}</option>)}
                                            {!isLoadingWorkspaces && workspaces.length === 0 && (<option value="">{t.workspaceEmpty}</option>)}
                                            {!isLoadingWorkspaces && workspaces.length > 0 && (
                                                <>
                                                    <option value="" disabled>{t.workspaceLabel}</option>
                                                    {workspaces.map(ws => (
                                                        <option key={ws.id} value={ws.id}>{ws.name}</option>
                                                    ))}
                                                </>
                                            )}
                                        </select>
                                    </div>

                                    <div className="ms-ca-field">
                                        <div className="ms-ca-field-head">
                                            <label className="ms-ca-label">{t.creativityLabel}</label>
                                            <span className="ms-ca-temp-pill">
                                                <span className="ms-ca-temp-tier">{creativityTier}</span>
                                                <span className="ms-ca-temp-value">{temp.toFixed(2)}</span>
                                            </span>
                                        </div>
                                        <input
                                            type="range"
                                            min="0"
                                            max="1"
                                            step="0.01"
                                            name="temperature"
                                            value={agent.temperature}
                                            onChange={handleChange}
                                            className="ms-ca-slider"
                                            style={{ ['--pct' as any]: `${temp * 100}%` }}
                                        />
                                        <div className="ms-ca-slider-marks">
                                            <span>{t.creativityPrecise}</span>
                                            <span>{t.creativityBalanced}</span>
                                            <span>{t.creativityCreative}</span>
                                        </div>
                                        <p className="ms-ca-help">{t.creativityHelp}</p>
                                    </div>
                                </div>

                                <div className="ms-ca-actions">
                                    <button className="ms-ca-btn-cancel" type="button" onClick={handleCloseModal}>{t.cancel}</button>
                                    <button className={`ms-ca-btn-submit ${isReady ? 'is-ready' : ''}`} type="submit" disabled={isSubmitting}>
                                        {isSubmitting ? (
                                            <>
                                                <Loader2 size={15} className="ms-ca-spin" />
                                                {t.submitting}
                                            </>
                                        ) : (
                                            <>
                                                <Check size={15} strokeWidth={2.4} />
                                                {t.submit}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>

                            {/* ASIDE — Preview + tips */}
                            <aside className="ms-ca-aside">
                                <div className="ms-ca-preview-head">
                                    <Eye size={13} strokeWidth={2} />
                                    <span>{t.previewTitle}</span>
                                </div>

                                <div className="ms-ca-preview-card">
                                    <div className="ms-ca-preview-avatar">{initials}</div>
                                    <div className="ms-ca-preview-name">
                                        {agent.name.trim() || <span className="ms-ca-muted">{t.previewEmptyName}</span>}
                                    </div>
                                    <div className="ms-ca-preview-desc">
                                        {agent.description.trim() || <span className="ms-ca-muted">{t.previewEmptyDesc}</span>}
                                    </div>
                                    <div className="ms-ca-preview-meta">
                                        <div className="ms-ca-meta-row">
                                            <span className="ms-ca-meta-label">{t.creativityLabel}</span>
                                            <span className="ms-ca-meta-value">{creativityTier} · {temp.toFixed(2)}</span>
                                        </div>
                                        <div className="ms-ca-meta-row">
                                            <span className="ms-ca-meta-label">{t.workspaceLabel.split(' ').slice(-1)[0]}</span>
                                            <span className="ms-ca-meta-value">{selectedWs?.name || '—'}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="ms-ca-tips">
                                    <div className="ms-ca-tips-title">
                                        <Lightbulb size={13} strokeWidth={2} />
                                        <span>{t.tipsTitle}</span>
                                    </div>
                                    <ul className="ms-ca-tips-list">
                                        <li>{t.tip1}</li>
                                        <li>{t.tip2}</li>
                                        <li>{t.tip3}</li>
                                    </ul>
                                </div>
                            </aside>
                        </div>
                    </div>
                </div>
                );
            })()}

            {/* Styles du formulaire — aligné ChatInterface */}
            <style>{`
                /* ===== Create Agent Modal — ChatInterface-aligned ===== */
                .ms-createagent-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    background:
                        radial-gradient(circle at 18% 10%, color-mix(in srgb, var(--brand-primary, #C43A92) 18%, transparent) 0, transparent 34%),
                        radial-gradient(circle at 88% 0%, color-mix(in srgb, var(--brand-gradient-from, #F5822E) 15%, transparent) 0, transparent 30%),
                        rgba(15, 23, 42, 0.48);
                    backdrop-filter: blur(10px);
                    -webkit-backdrop-filter: blur(10px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow-y: auto;
                    padding: 1.5rem;
                    animation: ms-ca-fade 180ms ease-out;
                    font-family: 'Inter', sans-serif;
                }
                @keyframes ms-ca-fade {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                .ms-createagent-modal {
                    width: 100%;
                    max-width: 1060px;
                    max-height: min(880px, calc(100dvh - 48px));
                    background: color-mix(in srgb, var(--app-bg, #F7F4EF) 34%, #fff);
                    border-radius: 22px;
                    overflow: hidden;
                    box-shadow: 0 30px 80px rgba(15, 23, 42, 0.2), 0 12px 30px rgba(15, 23, 42, 0.1);
                    animation: ms-ca-pop 220ms cubic-bezier(.2,.8,.2,1);
                    border: 1px solid rgba(255, 255, 255, 0.72);
                    position: relative;
                }
                @keyframes ms-ca-pop {
                    from { transform: translateY(8px) scale(.99); opacity: 0; }
                    to { transform: translateY(0) scale(1); opacity: 1; }
                }

                /* Thin brand accent on top */
                .ms-ca-accent {
                    height: 4px;
                    background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
                }

                /* HEADER — ChatInterface grid header */
                .ms-ca-header {
                    display: grid;
                    grid-template-columns: 1fr auto 1fr;
                    align-items: center;
                    padding: 16px 26px;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.08);
                    background: rgba(255, 255, 255, 0.86);
                    backdrop-filter: blur(18px);
                }
                .ms-ca-header-left { justify-self: start; display: flex; align-items: center; }
                .ms-ca-header-center { justify-self: center; }
                .ms-ca-header-right { justify-self: end; }

                .ms-ca-brand {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    padding: 6px 13px 6px 10px;
                    border-radius: 999px;
                    background: color-mix(in srgb, var(--brand-primary, #C43A92) 8%, #fff);
                    border: 1px solid color-mix(in srgb, var(--brand-primary, #C43A92) 16%, transparent);
                    font-size: 11px;
                    font-weight: 700;
                    letter-spacing: 0.04em;
                    color: color-mix(in srgb, var(--brand-primary, #C43A92) 80%, #1f2937);
                }
                .ms-ca-brand-dot {
                    width: 7px; height: 7px;
                    border-radius: 999px;
                    background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E), var(--brand-primary, #C43A92));
                    box-shadow: 0 0 0 3px rgba(196, 58, 146, 0.08);
                    animation: ms-ca-pulse 2s ease-in-out infinite;
                }
                @keyframes ms-ca-pulse {
                    0%, 100% { box-shadow: 0 0 0 3px rgba(196, 58, 146, 0.08); }
                    50%      { box-shadow: 0 0 0 6px rgba(196, 58, 146, 0.02); }
                }
                .ms-ca-brand-text { font-family: 'Inter', sans-serif; }

                .ms-ca-header-title {
                    margin: 0;
                    color: #111827;
                    font-size: 17px;
                    font-family: 'Inter', sans-serif;
                    font-weight: 750;
                    line-height: 1.3;
                }
                .ms-ca-close {
                    width: 36px;
                    height: 36px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 12px;
                    background: transparent;
                    border: 1px solid transparent;
                    color: #595959;
                    cursor: pointer;
                    transition: background .15s ease, color .15s ease, border-color .15s ease;
                }
                .ms-ca-close:hover { background: #F5F5F5; color: #111827; border-color: rgba(229, 229, 229, 0.85); }

                /* SUBHEADER */
                .ms-ca-subheader {
                    padding: 14px 28px 16px;
                    background: rgba(255, 255, 255, 0.64);
                    border-bottom: 1px solid rgba(15, 23, 42, 0.07);
                }
                .ms-ca-subtitle {
                    margin: 0;
                    font-size: 14px;
                    line-height: 1.5;
                    color: #5b6472;
                    max-width: 760px;
                }

                /* BODY */
                .ms-ca-body {
                    display: grid;
                    grid-template-columns: minmax(0, 1.52fr) minmax(300px, 0.88fr);
                    gap: 20px;
                    padding: 22px;
                    background:
                        linear-gradient(135deg, rgba(255, 255, 255, 0.48), rgba(255, 255, 255, 0.86)),
                        color-mix(in srgb, var(--app-bg, #F7F4EF) 72%, #fff);
                    overflow: auto;
                    max-height: calc(min(880px, 100dvh - 48px) - 114px);
                }
                .ms-ca-form {
                    padding: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    background: transparent;
                    min-width: 0;
                }
                .ms-ca-aside {
                    position: sticky;
                    top: 0;
                    padding: 0;
                    background: transparent;
                    border-left: none;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    align-self: start;
                }

                /* Templates */
                .ms-ca-templates-head {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    padding: 0 2px;
                }
                .ms-ca-section-chip {
                    width: 24px; height: 24px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 9px;
                    background: color-mix(in srgb, var(--brand-primary, #C43A92) 10%, #fff);
                    border: 1px solid color-mix(in srgb, var(--brand-primary, #C43A92) 14%, transparent);
                    color: var(--brand-primary, #C43A92);
                }
                .ms-ca-section-label {
                    font-size: 11px;
                    font-weight: 600;
                    color: #8C8C8C;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-templates {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 10px;
                }
                .ms-ca-template {
                    display: flex;
                    flex-direction: row;
                    align-items: center;
                    gap: 10px;
                    min-height: 78px;
                    padding: 12px;
                    border-radius: 16px;
                    border: 1px solid rgba(226, 232, 240, 0.9);
                    background: rgba(255, 255, 255, 0.92);
                    cursor: pointer;
                    transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease, background .15s ease;
                    font-family: 'Inter', sans-serif;
                    color: #595959;
                    text-align: left;
                }
                .ms-ca-template:hover {
                    transform: translateY(-1px);
                    border-color: color-mix(in srgb, var(--brand-primary, #C43A92) 44%, #e5e7eb);
                    box-shadow: 0 14px 28px -20px rgba(15, 23, 42, 0.45), 0 0 0 4px color-mix(in srgb, var(--brand-primary, #C43A92) 8%, transparent);
                    color: #111827;
                    background: #fff;
                }
                .ms-ca-template-icon {
                    width: 36px; height: 36px;
                    flex: 0 0 36px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 12px;
                    background: color-mix(in srgb, var(--brand-primary, #C43A92) 10%, #fff);
                    color: var(--brand-primary, #C43A92);
                }
                .ms-ca-template:hover .ms-ca-template-icon {
                    background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E), var(--brand-primary, #C43A92));
                    color: #fff;
                }
                .ms-ca-template-copy {
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                }
                .ms-ca-template-desc {
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                    font-size: 11px;
                    line-height: 1.3;
                    color: #6b7280;
                }
                .ms-ca-template:hover .ms-ca-template-desc {
                    color: var(--brand-primary, #C43A92);
                }
                .ms-ca-template-label {
                    font-size: 13px;
                    font-weight: 750;
                    color: #111827;
                    font-family: 'Inter', sans-serif;
                }

                /* Sections */
                .ms-ca-section {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    padding: 18px;
                    background: rgba(255, 255, 255, 0.95);
                    border: 1px solid rgba(226, 232, 240, 0.95);
                    border-radius: 18px;
                    box-shadow: 0 16px 32px -28px rgba(15, 23, 42, 0.45);
                }
                .ms-ca-section-head {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                }
                .ms-ca-step {
                    width: 24px; height: 24px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 999px;
                    background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E), var(--brand-primary, #C43A92));
                    color: #fff;
                    font-size: 12px;
                    font-weight: 700;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-section-title {
                    font-size: 14.5px;
                    font-weight: 750;
                    color: #111827;
                    font-family: 'Inter', sans-serif;
                }

                /* Fields */
                .ms-ca-field { display: flex; flex-direction: column; gap: 6px; }
                .ms-ca-field-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .ms-ca-label {
                    font-size: 12.5px;
                    font-weight: 650;
                    color: #374151;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-counter {
                    font-size: 11px;
                    font-weight: 500;
                    color: #8C8C8C;
                    font-variant-numeric: tabular-nums;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-input {
                    width: 100%;
                    padding: 11px 13px;
                    border: 1px solid #e1e7ef;
                    border-radius: 13px;
                    font-family: 'Inter', sans-serif;
                    font-size: 14px;
                    color: #111827;
                    background: rgba(255, 255, 255, 0.96);
                    transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
                    box-sizing: border-box;
                    line-height: 1.45;
                }
                .ms-ca-input::placeholder { color: #9aa4b2; }
                .ms-ca-input:focus {
                    outline: none;
                    border-color: var(--brand-primary, #C43A92);
                    background: #fff;
                    box-shadow: 0 0 0 4px color-mix(in srgb, var(--brand-primary, #C43A92) 13%, transparent);
                }
                .ms-ca-textarea { resize: vertical; min-height: 64px; max-height: 160px; }
                .ms-ca-textarea-lg { min-height: 110px; max-height: 220px; }
                .ms-ca-select {
                    cursor: pointer;
                    appearance: none;
                    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
                    background-repeat: no-repeat;
                    background-position: right 12px center;
                    background-size: 16px;
                    padding-right: 38px;
                }

                /* Temp pill */
                .ms-ca-temp-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    padding: 3px 4px 3px 10px;
                    background: color-mix(in srgb, var(--brand-primary, #C43A92) 7%, #fff);
                    border: 1px solid color-mix(in srgb, var(--brand-primary, #C43A92) 14%, #e5e7eb);
                    border-radius: 999px;
                    font-size: 11.5px;
                    font-weight: 600;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-temp-tier { color: var(--brand-primary, #C43A92); }
                .ms-ca-temp-value {
                    padding: 2px 8px;
                    background: #fff;
                    border: 1px solid #E5E5E5;
                    border-radius: 999px;
                    color: #111827;
                    font-variant-numeric: tabular-nums;
                }

                /* Slider */
                .ms-ca-slider {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 100%;
                    height: 6px;
                    border-radius: 999px;
                    background: linear-gradient(90deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%) 0/var(--pct, 70%) 100% no-repeat, #F0F0F0;
                    outline: none;
                    cursor: pointer;
                    margin-top: 4px;
                }
                .ms-ca-slider::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 20px;
                    height: 20px;
                    border-radius: 50%;
                    background: #fff;
                    border: 2px solid var(--brand-primary, #C43A92);
                    cursor: pointer;
                    box-shadow: 0 3px 8px rgba(196, 58, 146, 0.35);
                    transition: transform .15s ease;
                }
                .ms-ca-slider::-webkit-slider-thumb:hover { transform: scale(1.12); }
                .ms-ca-slider::-moz-range-thumb {
                    width: 20px;
                    height: 20px;
                    border-radius: 50%;
                    background: #fff;
                    border: 2px solid var(--brand-primary, #C43A92);
                    cursor: pointer;
                    box-shadow: 0 3px 8px rgba(196, 58, 146, 0.35);
                }
                .ms-ca-slider-marks {
                    display: flex;
                    justify-content: space-between;
                    margin-top: 6px;
                    font-size: 10.5px;
                    font-weight: 500;
                    color: #8C8C8C;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-help {
                    margin: 4px 0 0;
                    font-size: 12px;
                    color: #8C8C8C;
                    line-height: 1.45;
                    font-family: 'Inter', sans-serif;
                }

                /* Actions */
                .ms-ca-actions {
                    display: flex;
                    gap: 10px;
                    margin-top: 2px;
                }
                .ms-ca-btn-cancel, .ms-ca-btn-submit {
                    flex: 1;
                    min-height: 46px;
                    padding: 12px 18px;
                    border-radius: 14px;
                    font-family: 'Inter', sans-serif;
                    font-size: 13.5px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all .18s ease;
                    border: none;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                }
                .ms-ca-btn-cancel {
                    background: #fff;
                    color: #595959;
                    border: 1px solid #E5E5E5;
                }
                .ms-ca-btn-cancel:hover { background: #FAFAFA; color: #262626; border-color: #D9D9D9; }
                .ms-ca-btn-submit {
                    background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
                    color: #fff;
                    box-shadow: 0 6px 16px -6px rgba(196, 58, 146, 0.4);
                }
                .ms-ca-btn-submit:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -8px rgba(196, 58, 146, 0.55);
                }
                .ms-ca-btn-submit.is-ready { box-shadow: 0 8px 20px -6px rgba(196, 58, 146, 0.5); }
                .ms-ca-btn-submit:disabled { opacity: 0.7; cursor: not-allowed; transform: none; }
                .ms-ca-spin { animation: ms-ca-spin .7s linear infinite; }
                @keyframes ms-ca-spin { to { transform: rotate(360deg); } }

                /* ASIDE — preview */
                .ms-ca-preview-head {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 11px;
                    font-weight: 600;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    color: #8C8C8C;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-preview-card {
                    position: relative;
                    padding: 20px;
                    background:
                        linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0.72)),
                        radial-gradient(circle at top right, color-mix(in srgb, var(--brand-primary, #C43A92) 13%, transparent), transparent 42%);
                    border-radius: 20px;
                    border: 1px solid rgba(226, 232, 240, 0.95);
                    box-shadow: 0 18px 36px -30px rgba(15, 23, 42, 0.55);
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                    overflow: hidden;
                }
                .ms-ca-preview-card::after {
                    content: "";
                    position: absolute;
                    inset: auto 16px 16px auto;
                    width: 72px;
                    height: 72px;
                    border-radius: 50%;
                    background: color-mix(in srgb, var(--brand-primary, #C43A92) 8%, transparent);
                    pointer-events: none;
                }
                .ms-ca-preview-avatar {
                    width: 48px; height: 48px;
                    border-radius: 16px;
                    background: linear-gradient(135deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
                    color: #fff;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    font-family: 'Inter', sans-serif;
                    font-size: 16px;
                    font-weight: 800;
                    letter-spacing: 0.3px;
                }
                .ms-ca-preview-name {
                    font-size: 15px;
                    font-weight: 600;
                    color: #111827;
                    line-height: 1.3;
                    word-break: break-word;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-preview-desc {
                    font-size: 13px;
                    color: #595959;
                    line-height: 1.5;
                    min-height: 38px;
                    word-break: break-word;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-muted { color: #8C8C8C; font-weight: 400; font-style: italic; }
                .ms-ca-preview-meta {
                    margin-top: 4px;
                    padding-top: 12px;
                    border-top: 1px solid rgba(226, 232, 240, 0.9);
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .ms-ca-meta-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    font-size: 12px;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-meta-label { color: #8C8C8C; text-transform: capitalize; }
                .ms-ca-meta-value { color: #111827; font-weight: 700; text-align: right; }

                /* Tips */
                .ms-ca-tips {
                    padding: 16px 18px;
                    background: rgba(255, 255, 255, 0.86);
                    border-radius: 18px;
                    border: 1px solid rgba(226, 232, 240, 0.95);
                    box-shadow: 0 16px 32px -30px rgba(15, 23, 42, 0.45);
                }
                .ms-ca-tips-title {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 11px;
                    font-weight: 700;
                    color: var(--brand-primary, #C43A92);
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    margin-bottom: 8px;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-tips-list {
                    margin: 0;
                    padding-left: 18px;
                    font-size: 12.5px;
                    color: #595959;
                    line-height: 1.6;
                    font-family: 'Inter', sans-serif;
                }
                .ms-ca-tips-list li + li { margin-top: 3px; }
                .ms-ca-tips-list li::marker { color: var(--brand-primary, #C43A92); }

                /* Responsive */
                @media (max-width: 860px) {
                    .ms-ca-body { grid-template-columns: 1fr; }
                    .ms-ca-aside { position: static; border-left: none; border-top: none; }
                    .ms-ca-templates { grid-template-columns: repeat(2, 1fr); }
                }
                @media (max-width: 560px) {
                    .ms-createagent-overlay { padding: 0.8rem; align-items: flex-start; }
                    .ms-createagent-modal { border-radius: 18px; max-height: none; }
                    .ms-ca-body { padding: 16px; max-height: none; overflow: visible; }
                    .ms-ca-header { padding: 12px 16px; grid-template-columns: auto 1fr auto; }
                    .ms-ca-header-left .ms-ca-brand { display: none; }
                    .ms-ca-header-title { font-size: 15px; }
                    .ms-ca-subheader { padding: 12px 16px 14px; }
                    .ms-ca-actions { flex-direction: column-reverse; }
                    .ms-ca-template { min-height: 68px; }
                }

            `}</style>
        </div>
    );
};

export default AgentsList;
