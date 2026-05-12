import React, { useEffect, useState } from "react";
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ThemeProvider } from "./hooks/ThemeContext";
import { DesignModeProvider } from "./hooks/DesignModeContext";
import { BrandingProvider } from "./contexts/BrandingContext";
import { PlatformAccessProvider, usePlatformAccess } from "./contexts/PlatformAccessContext";
import WorkspaceDashboard from "./components/Workspace/WorkspaceDashboard";
import ConfigForm from "./components/Agent/ConfigForm";
import WorkspacesInterface from "./components/Workspace/WorkspaceInterface";
import TranslatorInterface from "./components/Translate/TranslateInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";
import AgentsList from "./components/Agent/AgentsList";
import AdminDashboard from "./components/Admin/AdminDashboard";
import AccessControlPage from "./components/Admin/AccessControlPage";
import RegistrationsDashboard from "./components/Admin/RegistrationsDashboard";
import BrandingEditor from "./components/Admin/BrandingEditor";
import FeedbackDashboard from "./components/Admin/FeedbackDashboard";
import AuditTrail from "./components/Admin/AuditTrail";
import AutomationsPage from "./components/Automations/AutomationsPage";
import { WorkflowsPage } from "./components/Workflows";
import ProfilePage from "./components/Profile/ProfilePage";
import MemoryPage from "./components/Profile/MemoryPage";
import Layout from "./components/Layout";
import ClientsInterface from "./components/ClientsInterface";
import FinanceAgentInterface from "./components/Specialized/Finance/FinanceAgentInterface";
import SmartDocsChat from "./components/Specialized/SmartDocs/SmartDocsChat";
import Recruiter from "./components/Specialized/Recruiter/Recruiter";
import LegalAgent from "./components/Specialized/LegalAgent/LegalAgent";
import TravelAgent from "./components/Specialized/TravelAgent/TravelAgent";
import QATester from "./components/Specialized/QATester/QATester";
import BankAgentLayout from "./components/Specialized/BankChat/Bankagentlayout";
import BankAgentChat from "./components/Specialized/BankChat/Bankagentchat";
import BankAgentWorkspace from "./components/Specialized/BankChat/Bankagentworkspace";
import AmennetAgent from "./components/Specialized/Amennet/AmennetAgent";
import keycloak from "./auth/keycloak";
import Home from "./components/home/home";
import WorkspaceDefault from "./components/Workspace/WorkspaceDefault";
import RequireDefaultWorkspace from "./components/Workspace/RequireDefaultWorkspace";
import GovFlowLayout from "./components/Specialized/GovFlow/GovFlowLayout";
import GovFlowCompanies from "./components/Specialized/GovFlow/GovFlowCompanies";
import GovFlowAchats from "./components/Specialized/GovFlow/GovFlowAchats";
import GovFlowChat from "./components/Specialized/GovFlow/GovFlowChat";
import GovFlowVentes from "./components/Specialized/GovFlow/GovFlowVentes";
import InsuranceAgentLayout from "./components/Specialized/InsuranceAgent/InsuranceAgentLayout";
import InsuranceAgentChat from "./components/Specialized/InsuranceAgent/InsuranceAgentChat";
import Insurance from "./components/Specialized/InsuranceAgent/insurance";
import InsightAgentChat from "./components/Specialized/Insight/InsightAgentChat";
import OCRScannerPage from "./components/Specialized/OCRCardScanner";
import ScrapperAgentInterface from "./components/Specialized/Scrapper/ScrapperAgentInterface";
import SalleDesMarches from "./components/Specialized/SalleDesMarches/SalleDesMarches";
import FatooraAgent from "./components/Fatoora/FatooraAgent";
import CalendarPage from "./components/Calendar/CalendarPage";
import PlaybookAgent from "./components/Playbook/PlaybookAgent";
import SlidesInterface from "./components/Slides/SlidesInterface";
import CodeBuilderInterface from "./components/CodeBuilder/CodeBuilderInterface";
import AgentTeamBuilder from "./components/AgentTeam/AgentTeamBuilder";
import ComingSoon from "./components/ComingSoon";
import SapDemoPage from "./components/SapDemo/SapDemoPage";
import { Home as HomeIcon, ArrowLeft, Compass } from "lucide-react";

const NotFoundPage: React.FC = () => {
  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px",
        background:
          "radial-gradient(circle at 20% 10%, rgba(var(--brand-primary-rgb, 196, 58, 146), 0.10), transparent 55%), radial-gradient(circle at 80% 90%, rgba(var(--brand-accent-rgb, 239, 77, 122), 0.10), transparent 55%), var(--app-bg, #0B0B0F)",
        color: "var(--app-text, #E5E7EB)",
        fontFamily: "inherit",
      }}
    >
      <div
        style={{
          maxWidth: 520,
          width: "100%",
          textAlign: "center",
          background:
            "color-mix(in srgb, var(--app-surface, #14141A) 92%, transparent)",
          border: "1px solid color-mix(in srgb, var(--brand-primary, #C43A92) 22%, transparent)",
          borderRadius: 24,
          padding: "48px 32px",
          boxShadow:
            "0 24px 60px -20px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.02) inset",
          backdropFilter: "blur(16px)",
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 18,
            margin: "0 auto 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "var(--brand-gradient, linear-gradient(100deg, #F97316 0%, #EF4D7A 55%, #C43A92 100%))",
            color: "#FFFFFF",
            boxShadow: "0 10px 30px -8px rgba(196,58,146,0.55)",
          }}
        >
          <Compass size={30} strokeWidth={2} />
        </div>
        <h1
          style={{
            fontSize: 96,
            lineHeight: 1,
            fontWeight: 800,
            margin: 0,
            letterSpacing: "-0.04em",
            backgroundImage:
              "var(--brand-gradient, linear-gradient(100deg, #F97316 0%, #EF4D7A 55%, #C43A92 100%))",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
          }}
        >
          404
        </h1>
        <p
          style={{
            fontSize: 20,
            fontWeight: 600,
            margin: "16px 0 8px",
            color: "var(--app-text, #E5E7EB)",
          }}
        >
          Page introuvable
        </p>
        <p
          style={{
            fontSize: 14,
            margin: "0 0 32px",
            color: "var(--app-text-muted, #9CA3AF)",
            lineHeight: 1.5,
          }}
        >
          La page que vous cherchez a été déplacée, supprimée, ou n'a jamais existé.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <a
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "12px 22px",
              borderRadius: 12,
              fontSize: 14,
              fontWeight: 600,
              color: "#FFFFFF",
              background: "var(--brand-gradient, linear-gradient(100deg, #F97316 0%, #EF4D7A 55%, #C43A92 100%))",
              textDecoration: "none",
              boxShadow: "0 8px 24px -8px rgba(196,58,146,0.6)",
              transition: "transform 0.15s ease, box-shadow 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-1px)";
              e.currentTarget.style.boxShadow = "0 12px 28px -8px rgba(196,58,146,0.7)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 8px 24px -8px rgba(196,58,146,0.6)";
            }}
          >
            <HomeIcon size={16} strokeWidth={2.2} />
            Retour à l'accueil
          </a>
          <button
            type="button"
            onClick={() => window.history.back()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "12px 22px",
              borderRadius: 12,
              fontSize: 14,
              fontWeight: 600,
              color: "var(--app-text, #E5E7EB)",
              background: "transparent",
              border: "1px solid color-mix(in srgb, var(--app-text, #E5E7EB) 18%, transparent)",
              cursor: "pointer",
              transition: "background 0.15s ease, border-color 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "color-mix(in srgb, var(--brand-primary, #C43A92) 10%, transparent)";
              e.currentTarget.style.borderColor = "color-mix(in srgb, var(--brand-primary, #C43A92) 35%, transparent)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.borderColor = "color-mix(in srgb, var(--app-text, #E5E7EB) 18%, transparent)";
            }}
          >
            <ArrowLeft size={16} strokeWidth={2.2} />
            Page précédente
          </button>
        </div>
      </div>
    </div>
  );
};

const PageTransition: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  return (
    <motion.div
      className="page-transition-wrapper"
      initial={{ opacity: 0, y: 8 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] }, // easeOutQuint — premium enter
      }}
      exit={{
        opacity: 0,
        y: -4,
        pointerEvents: "none",
        userSelect: "none",
        transition: { duration: 0.12, ease: "easeIn" }, // quick exit
      }}
      style={{ height: "100%" }}
    >
      {children}
    </motion.div>
  );
};

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles: string[];
}> = ({ children, allowedRoles }) => {
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (keycloak.tokenParsed && keycloak.tokenParsed.realm_access) {
      setRoles(keycloak.tokenParsed.realm_access.roles || []);
    }
    setLoading(false);
  }, []);

  if (loading) {
    return null; // Ou un <div>Chargement...</div> si tu veux afficher un loader
  }

  const hasRequiredRole = allowedRoles.some((role) => roles.includes(role));
  const userEmail = keycloak.tokenParsed?.email || "";
  const isMindstateTeam = userEmail.endsWith("@mindstate.tech");

  return (hasRequiredRole || isMindstateTeam) ? <>{children}</> : <Navigate to="/home" replace />;
};

// Plan-based route protection: blocks users whose plan is not in allowedPlans
const PlanProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedPlans: string[];
}> = ({ children, allowedPlans }) => {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    const parsed = keycloak.tokenParsed as any;
    const roles: string[] = parsed?.realm_access?.roles || [];
    // Admins and @mindstate.tech team always pass
    const userEmail = parsed?.email || "";
    if (roles.includes("admin") || roles.includes("super_admin") || userEmail.endsWith("@mindstate.tech")) {
      setAllowed(true);
      return;
    }
    // Default to 'starter' if no plan attribute — new users are Starter
    // Trial users get same access as pro (except playbook/fatoora handled separately)
    const userPlan = parsed?.plan || 'starter';
    const effectivePlan = userPlan === 'trial' ? 'pro' : userPlan;
    setAllowed(allowedPlans.includes(effectivePlan));
  }, [allowedPlans]);

  if (allowed === null) return null;
  return allowed ? <>{children}</> : <Navigate to="/convers" replace />;
};

const FeatureProtectedRoute: React.FC<{
  children: React.ReactNode;
  feature: string;
}> = ({ children, feature }) => {
  const { hasFeature, loading } = usePlatformAccess();
  if (loading) return null;
  return hasFeature(feature) ? <>{children}</> : <Navigate to="/home" replace />;
};

// 🔁 Séparation des routes pour pouvoir utiliser useLocation
const AnimatedRoutes: React.FC = () => {
  const location = useLocation();

  return (
    <div className="min-h-screen" style={{ background: 'var(--app-bg)', color: 'var(--app-text)' }}>
      <Layout>
        <AnimatePresence
          mode="wait"
          onExitComplete={() => {
            // ensure no stray selection remains after transitions
            const sel = window.getSelection?.();
            sel?.removeAllRanges();
          }}
        >
          <Routes location={location} key={location.pathname}>
            <Route
              path="/"
              element={<Navigate to="/convers" replace />}
            />

            <Route
              path="/agent"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <ConfigForm onCreated={() => { }} />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/workspacesDefault"
              element={
                <PageTransition>
                  <WorkspaceDefault />
                </PageTransition>
              }
            />
            <Route
              path="/ocr-scanner"
              element={
                <PageTransition>
                  <OCRScannerPage />
                </PageTransition>
              }
            />
              <Route
                  path="/scrapper"
                  element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                      <PageTransition>
                          <ScrapperAgentInterface />
                      </PageTransition>
                      </ProtectedRoute>
                  }
              />
              <Route
                  path="/salle-des-marches"
                  element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "user"]}>
                      <FeatureProtectedRoute feature="salle_des_marches">
                      <PageTransition>
                          <SalleDesMarches />
                      </PageTransition>
                      </FeatureProtectedRoute>
                      </ProtectedRoute>
                  }
              />
            <Route
              path="/workspaces"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <WorkspacesInterface />
                </PageTransition>
                </ProtectedRoute>
              }
            />
            <Route
              path="/home"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <Home />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />

            <Route
              path="/translate"
              element={
                <PageTransition>
                  <TranslatorInterface />
                </PageTransition>
              }
            />

            <Route
              path="/slides"
              element={
                <PageTransition>
                  <SlidesInterface />
                </PageTransition>
              }
            />

            <Route
              path="/code-builder"
              element={
                <PageTransition>
                  <CodeBuilderInterface />
                </PageTransition>
              }
            />

            <Route
              path="/convers"
              element={
                <PageTransition>
                  <ConversationsInterface />
                </PageTransition>
              }
            />

            {/* Shared conversation deep-link: /chat/:conversationId */}
            <Route
              path="/chat/:conversationId"
              element={
                <PageTransition>
                  <ConversationsInterface />
                </PageTransition>
              }
            />

            <Route
              path="/agents"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <FeatureProtectedRoute feature="catalogue">
                <PageTransition>
                  <AgentsList />
                </PageTransition>
                </FeatureProtectedRoute>
                </PlanProtectedRoute>
              }
            />

            <Route
              path="/agents/my"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <FeatureProtectedRoute feature="catalogue">
                <PageTransition>
                  <AgentsList onlyDynamic />
                </PageTransition>
                </FeatureProtectedRoute>
                </PlanProtectedRoute>
              }
            />

            <Route
              path="/agent-teams"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin", "user", "starter", "pro", "enterprise", "trial"]}>
                <PageTransition>
                  <AgentTeamBuilder />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <AdminDashboard />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/registrations"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <RegistrationsDashboard />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/access"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <AccessControlPage />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/branding"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <BrandingEditor />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/audit"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <AuditTrail />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/feedback"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                  <PageTransition>
                    <FeedbackDashboard />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/automations"
              element={
                <FeatureProtectedRoute feature="automations">
                <PageTransition>
                  <AutomationsPage />
                </PageTransition>
                </FeatureProtectedRoute>
              }
            />

            <Route
              path="/sap-demo"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <SapDemoPage />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/workflows"
              element={
                <FeatureProtectedRoute feature="automations">
                <PageTransition>
                  <WorkflowsPage />
                </PageTransition>
                </FeatureProtectedRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <PageTransition>
                  <ProfilePage />
                </PageTransition>
              }
            />

            <Route
              path="/profile/memory"
              element={
                <PageTransition>
                  <MemoryPage />
                </PageTransition>
              }
            />

            <Route
              path="/superadmin"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <PageTransition>
                    <ClientsInterface />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/insurance-agent"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <InsuranceAgentLayout />
                </PageTransition>
                </ProtectedRoute>
              }
            >
              <Route index element={<InsuranceAgentChat />} />
              <Route path="chat" element={<InsuranceAgentChat />} />
              <Route path="scan" element={<Insurance />} />
            </Route>


            <Route
              path="/finance"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <FinanceAgentInterface />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />
            <Route
              path="/market-analysis"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <FeatureProtectedRoute feature="market_analysis">
                <PageTransition>
                  <InsightAgentChat />
                </PageTransition>
                </FeatureProtectedRoute>
                </PlanProtectedRoute>
              }
            />

            {/* ✅ NEW: Recruiter route */}
            <Route
              path="/recruiter"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <Recruiter />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />

            <Route
              path="/smartdocs"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <SmartDocsChat />
                </PageTransition>
                </ProtectedRoute>
              }
            />
            <Route
              path="/legal"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <LegalAgent />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />
            <Route
              path="/govflow"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <GovFlowLayout />
                </PageTransition>
                </ProtectedRoute>
              }
            >
              {/* default route: /govflow → companies */}
              <Route index element={<GovFlowCompanies />} />

              {/* /govflow/companies */}
              <Route path="companies" element={<GovFlowCompanies />} />

              {/* /govflow/achats */}
              <Route path="achats" element={<GovFlowAchats />} />

              {/* /govflow/ventes */}
              <Route path="ventes" element={<GovFlowVentes />} />

              {/* /govflow/chat */}
              <Route path="chat" element={<GovFlowChat />} />
            </Route>
            <Route
              path="/workspaces/:workspaceId"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <WorkspaceDashboard />
                </PageTransition>
                </ProtectedRoute>
              }
            />
            <Route
              path="/qatester"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <QATester />
                </PageTransition>
                </ProtectedRoute>
              }
            />
            {/* Coming Soon page — shown to trial users for locked features */}
            <Route
              path="/coming-soon"
              element={
                <PageTransition>
                  <ComingSoon />
                </PageTransition>
              }
            />

            {/* Fatoora AI — Tunisia e-invoicing (BETA, MindState internal only) */}
            <Route
              path="/fatoora"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <FatooraAgent />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            {/* Calendar — Microsoft 365 events (any authenticated user; falls back to a
                connect CTA if M365 isn't linked from /profile yet) */}
            <Route
              path="/calendar"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin", "user", "starter", "pro", "enterprise", "trial"]}>
                  <PageTransition>
                    <CalendarPage />
                  </PageTransition>
                </ProtectedRoute>
              }
            />

            {/* Playbook AI — Strategic playbook generator (BETA, MindState internal only) */}
            <Route
              path="/playbook"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <PlaybookAgent />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            {/* Travel, Bank, Insurance: admin-only (excluded from starter & pro) */}
            <Route
              path="/travel"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <TravelAgent />
                </PageTransition>
                </ProtectedRoute>
              }
            />
            <Route
              path="/bank-agent"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <BankAgentLayout />
                </PageTransition>
                </ProtectedRoute>
              }
            >
              {/* route par défaut : /bank-agent → chat */}
              <Route index element={<BankAgentChat />} />

              {/* /bank-agent/chat */}
              <Route path="chat" element={<BankAgentChat />} />

              {/* /bank-agent/workspace */}
              <Route path="workspace" element={<BankAgentWorkspace />} />
            </Route>

            {/* Amennet (Version Beta) — Amen Bank online banking AI assistant */}
            <Route
              path="/amennet"
              element={
                <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <PageTransition>
                  <AmennetAgent />
                </PageTransition>
                </ProtectedRoute>
              }
            />

            <Route
              path="/demo/sap"
              element={
                <PageTransition>
                  <SapDemoPage />
                </PageTransition>
              }
            />

            <Route
              path="*"
              element={
                <PageTransition>
                  <NotFoundPage />
                </PageTransition>
              }
            />
          </Routes>
        </AnimatePresence>
      </Layout>
    </div>
  );
};

function App() {
  return (
    <DesignModeProvider>
      <ThemeProvider>
        <BrandingProvider>
          <PlatformAccessProvider>
            <Router>
              <RequireDefaultWorkspace>
                <AnimatedRoutes />
              </RequireDefaultWorkspace>
            </Router>
          </PlatformAccessProvider>
        </BrandingProvider>
      </ThemeProvider>
    </DesignModeProvider>
  );
}

export default App;
