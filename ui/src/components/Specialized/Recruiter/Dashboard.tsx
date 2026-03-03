import React, { useMemo } from 'react';
import './Dashboard.css';
import { useRecruiterLanguage } from './recruiterI18n';

const dashboardTranslations = {
  Français: {
    title: "Bienvenue sur Recruiter AI",
    subtitle: "Votre assistant de recrutement intelligent propulsé par l'IA",
    heroTitle: "Intelligence de recrutement propulsée par l'IA",
    heroDescription:
      "Recruiter AI combine des algorithmes avancés de machine learning et un matching intelligent pour fluidifier votre processus de recrutement. " +
      "Notre plateforme analyse les CV et les descriptions de poste afin de fournir une correspondance précise candidat-poste, " +
      "vous faisant gagner du temps et améliorant la qualité des embauches.",
    featureCvTitle: "Gestion des CV",
    featureCvDescription: "Stockez, organisez et analysez les CV avec une catégorisation et une extraction des compétences automatiques",
    featureJdTitle: "Descriptions de poste",
    featureJdDescription: "Gérez les offres avec une analyse intelligente des exigences et des qualifications",
    featureMatchTitle: "Matching IA",
    featureMatchDescription: "Un algorithme intelligent associe les candidats aux postes selon les compétences, l'expérience et les exigences",
    featureFiltersTitle: "Filtres avancés",
    featureFiltersDescription: "Filtrez et recherchez dans votre base avec des critères puissants et des options de tri",
    statAi: "Propulsé par l'IA",
    statAiLabel: "Moteur d'analyse",
    statSmart: "Intelligent",
    statSmartLabel: "Algorithme de matching",
    statFast: "Rapide",
    statFastLabel: "Temps de traitement",
    gettingStarted: "Bien démarrer",
    stepOneTitle: "Importer des CV",
    stepOneDescription: "Accédez à \"Tous les CV\" pour consulter les CV existants ou \"Matcher un CV\" pour en téléverser de nouveaux",
    stepTwoTitle: "Ajouter des offres",
    stepTwoDescription: "Créez des descriptions de poste avec des exigences et qualifications détaillées",
    stepThreeTitle: "Obtenir des correspondances",
    stepThreeDescription: "Laissez notre IA analyser et associer les candidats aux meilleures opportunités",
  },
  English: {
    title: "Welcome to Recruiter AI",
    subtitle: "Your intelligent recruitment assistant powered by AI",
    heroTitle: "AI-Powered Recruitment Intelligence",
    heroDescription:
      "Recruiter AI combines advanced machine learning algorithms with intelligent matching to streamline your hiring process. " +
      "Our platform analyzes CVs and job descriptions to provide precise candidate-role matching, saving you time and improving hiring quality.",
    featureCvTitle: "CV Management",
    featureCvDescription: "Store, organize, and analyze candidate CVs with automatic categorization and skill extraction",
    featureJdTitle: "Job Descriptions",
    featureJdDescription: "Manage job openings with intelligent parsing and requirement analysis",
    featureMatchTitle: "AI Matching",
    featureMatchDescription: "Smart algorithm matches candidates to jobs based on skills, experience, and requirements",
    featureFiltersTitle: "Advanced Filters",
    featureFiltersDescription: "Filter and search through your database with powerful criteria and sorting options",
    statAi: "AI-Powered",
    statAiLabel: "Analysis Engine",
    statSmart: "Smart",
    statSmartLabel: "Matching Algorithm",
    statFast: "Fast",
    statFastLabel: "Processing Time",
    gettingStarted: "Getting Started",
    stepOneTitle: "Upload CVs",
    stepOneDescription: "Navigate to \"All CVs\" to view existing CVs or \"Match CV\" to upload new ones",
    stepTwoTitle: "Add Job Descriptions",
    stepTwoDescription: "Create job descriptions with detailed requirements and qualifications",
    stepThreeTitle: "Get Matches",
    stepThreeDescription: "Let our AI analyze and match candidates to the best opportunities",
  },
  Espagnol: {
    title: "Bienvenido a Recruiter AI",
    subtitle: "Tu asistente de reclutamiento inteligente impulsado por IA",
    heroTitle: "Inteligencia de reclutamiento impulsada por IA",
    heroDescription:
      "Recruiter AI combina algoritmos avanzados de aprendizaje automático con emparejamiento inteligente para agilizar tu proceso de contratación. " +
      "Nuestra plataforma analiza CVs y descripciones de puesto para ofrecer coincidencias precisas entre candidato y rol, " +
      "ahorrando tiempo y mejorando la calidad de contratación.",
    featureCvTitle: "Gestión de CV",
    featureCvDescription: "Guarda, organiza y analiza CVs con categorización automática y extracción de habilidades",
    featureJdTitle: "Descripciones de puesto",
    featureJdDescription: "Gestiona ofertas con análisis inteligente de requisitos y cualificaciones",
    featureMatchTitle: "Emparejamiento IA",
    featureMatchDescription: "Un algoritmo inteligente empareja candidatos con puestos según habilidades, experiencia y requisitos",
    featureFiltersTitle: "Filtros avanzados",
    featureFiltersDescription: "Filtra y busca en tu base con criterios potentes y opciones de ordenación",
    statAi: "Impulsado por IA",
    statAiLabel: "Motor de análisis",
    statSmart: "Inteligente",
    statSmartLabel: "Algoritmo de emparejamiento",
    statFast: "Rápido",
    statFastLabel: "Tiempo de procesamiento",
    gettingStarted: "Primeros pasos",
    stepOneTitle: "Subir CVs",
    stepOneDescription: "Ve a \"Todos los CV\" para ver los existentes o \"Emparejar CV\" para subir nuevos",
    stepTwoTitle: "Agregar ofertas",
    stepTwoDescription: "Crea descripciones de puesto con requisitos y cualificaciones detalladas",
    stepThreeTitle: "Obtener coincidencias",
    stepThreeDescription: "Deja que nuestra IA analice y empareje candidatos con las mejores oportunidades",
  },
  Deutsch: {
    title: "Willkommen bei Recruiter AI",
    subtitle: "Ihr intelligenter Recruiting-Assistent, angetrieben von KI",
    heroTitle: "KI-gestützte Recruiting-Intelligenz",
    heroDescription:
      "Recruiter AI kombiniert fortschrittliche Machine-Learning-Algorithmen mit intelligentem Matching, um Ihren Einstellungsprozess zu optimieren. " +
      "Unsere Plattform analysiert CVs und Stellenbeschreibungen, um präzise Kandidat-Rollen-Zuordnungen zu liefern, " +
      "Zeit zu sparen und die Einstellungsqualität zu verbessern.",
    featureCvTitle: "CV-Verwaltung",
    featureCvDescription: "Speichern, organisieren und analysieren Sie CVs mit automatischer Kategorisierung und Kompetenzextraktion",
    featureJdTitle: "Stellenbeschreibungen",
    featureJdDescription: "Verwalten Sie Stellenangebote mit intelligenter Analyse der Anforderungen und Qualifikationen",
    featureMatchTitle: "KI-Matching",
    featureMatchDescription: "Ein intelligenter Algorithmus ordnet Kandidaten nach Fähigkeiten, Erfahrung und Anforderungen zu",
    featureFiltersTitle: "Erweiterte Filter",
    featureFiltersDescription: "Filtern und durchsuchen Sie Ihre Datenbank mit leistungsstarken Kriterien und Sortieroptionen",
    statAi: "KI-gestützt",
    statAiLabel: "Analyse-Engine",
    statSmart: "Intelligent",
    statSmartLabel: "Matching-Algorithmus",
    statFast: "Schnell",
    statFastLabel: "Verarbeitungszeit",
    gettingStarted: "Erste Schritte",
    stepOneTitle: "CVs hochladen",
    stepOneDescription: "Gehen Sie zu \"Alle CVs\" für vorhandene CVs oder \"CV matchen\" zum Hochladen neuer",
    stepTwoTitle: "Stellenangebote hinzufügen",
    stepTwoDescription: "Erstellen Sie Stellenbeschreibungen mit detaillierten Anforderungen und Qualifikationen",
    stepThreeTitle: "Matches erhalten",
    stepThreeDescription: "Lassen Sie unsere KI Kandidaten den besten Möglichkeiten zuordnen",
  },
};

const getDashboardTranslations = (language: string) => {
  return dashboardTranslations[language as keyof typeof dashboardTranslations] || dashboardTranslations.Français;
};

const Dashboard: React.FC = () => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getDashboardTranslations(currentLanguage), [currentLanguage]);

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1 className="dashboard-title">{t.title}</h1>
        <p className="dashboard-subtitle">{t.subtitle}</p>
      </div>

      <div className="hero-card">
        <div className="hero-icon">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <rect width="64" height="64" rx="16" fill="url(#heroGradient)" />
            <path
              d="M32 16L42 24V40L32 48L22 40V24L32 16Z"
              stroke="white"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="32" r="6" stroke="white" strokeWidth="3" />
            <defs>
              <linearGradient id="heroGradient" x1="0" y1="0" x2="64" y2="64">
                <stop offset="0%" stopColor="#667eea" />
                <stop offset="100%" stopColor="#764ba2" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div className="hero-content">
          <h2 className="hero-title">{t.heroTitle}</h2>
          <p className="hero-description">{t.heroDescription}</p>
        </div>
      </div>

      <div className="features-grid">
        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 16H20M12 21.3333H20M22.6667 28H9.33333C7.49238 28 6 26.5076 6 24.6667V7.33333C6 5.49238 7.49238 4 9.33333 4H16.7808C17.1204 4 17.4462 4.13477 17.6837 4.37228L25.903 12.5916C26.1405 12.8291 26.2753 13.1549 26.2753 13.4945V24.6667C26.2753 26.5076 24.7829 28 22.9419 28H22.6667Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">{t.featureCvTitle}</h3>
          <p className="feature-description">{t.featureCvDescription}</p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 4C10.8954 4 10 4.89543 10 6V8H6C4.89543 8 4 8.89543 4 10V26C4 27.1046 4.89543 28 6 28H26C27.1046 28 28 27.1046 28 26V10C28 8.89543 27.1046 8 26 8H22V6C22 4.89543 21.1046 4 20 4H12Z"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </div>
          <h3 className="feature-title">{t.featureJdTitle}</h3>
          <p className="feature-description">{t.featureJdDescription}</p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 16L16 20L24 12M28 16C28 22.6274 22.6274 28 16 28C9.37258 28 4 22.6274 4 16C4 9.37258 9.37258 4 16 4C22.6274 4 28 9.37258 28 16Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">{t.featureMatchTitle}</h3>
          <p className="feature-description">{t.featureMatchDescription}</p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M4 8H28M4 16H28M4 24H28"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">{t.featureFiltersTitle}</h3>
          <p className="feature-description">{t.featureFiltersDescription}</p>
        </div>
      </div>

      <div className="stats-section">
        <div className="stat-box">
          <div className="stat-number">{t.statAi}</div>
          <div className="stat-label">{t.statAiLabel}</div>
        </div>
        <div className="stat-box">
          <div className="stat-number">{t.statSmart}</div>
          <div className="stat-label">{t.statSmartLabel}</div>
        </div>
        <div className="stat-box">
          <div className="stat-number">{t.statFast}</div>
          <div className="stat-label">{t.statFastLabel}</div>
        </div>
      </div>

      <div className="getting-started">
        <h2 className="section-title">{t.gettingStarted}</h2>
        <div className="steps-container">
          <div className="step">
            <div className="step-number">1</div>
            <h3 className="step-title">{t.stepOneTitle}</h3>
            <p className="step-description">{t.stepOneDescription}</p>
          </div>
          <div className="step">
            <div className="step-number">2</div>
            <h3 className="step-title">{t.stepTwoTitle}</h3>
            <p className="step-description">{t.stepTwoDescription}</p>
          </div>
          <div className="step">
            <div className="step-number">3</div>
            <h3 className="step-title">{t.stepThreeTitle}</h3>
            <p className="step-description">{t.stepThreeDescription}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
