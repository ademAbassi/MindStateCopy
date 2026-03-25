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
import WorkspaceDashboard from "./components/Workspace/WorkspaceDashboard";
import ConfigForm from "./components/Agent/ConfigForm";
import WorkspacesInterface from "./components/Workspace/WorkspaceInterface";
import TranslatorInterface from "./components/Translate/TranslateInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";
import AgentsList from "./components/Agent/AgentsList";
import AdminDashboard from "./components/Admin/AdminDashboard";
import RegistrationsDashboard from "./components/Admin/RegistrationsDashboard";
import ProfilePage from "./components/Profile/ProfilePage";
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
import { getKeycloak } from "./auth/keycloak-singleton.ts";
const keycloak = getKeycloak();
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
import { useKeycloakUser } from "./auth/KeycloakProvider";
import OCRScannerPage from "./components/Specialized/OCRCardScanner";
import ScrapperAgentInterface from "./components/Specialized/Scrapper/ScrapperAgentInterface";
import AgentTeamBuilder from "./components/AgentTeam/AgentTeamBuilder";
const PageTransition: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  return (
    <motion.div
      className="page-transition-wrapper"
      initial={{ opacity: 0, y: 16, scale: 0.985, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      // make the exiting node non-selectable & non-interactive
      exit={{
        opacity: 0,
        y: -10,
        scale: 0.985,
        filter: "blur(8px)",
        pointerEvents: "none",
        userSelect: "none",
      }}
      transition={{ duration: 0.18, ease: "easeOut" }}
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

  return hasRequiredRole ? <>{children}</> : <Navigate to="/home" replace />;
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
    // Admins always pass
    if (roles.includes("admin") || roles.includes("super_admin")) {
      setAllowed(true);
      return;
    }
    const userPlan = parsed?.plan;
    // Legacy users (no plan attribute) get full access — they predate SaaS
    if (!userPlan) {
      setAllowed(true);
      return;
    }
    setAllowed(allowedPlans.includes(userPlan));
  }, [allowedPlans]);

  if (allowed === null) return null;
  return allowed ? <>{children}</> : <Navigate to="/home" replace />;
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
              element={
                <PageTransition>
                  <Home />
                </PageTransition>
              }
            />

            <Route
              path="/agent"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <ConfigForm onCreated={() => { }} />
                </PageTransition>
                </PlanProtectedRoute>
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
                      <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                      <PageTransition>
                          <ScrapperAgentInterface />
                      </PageTransition>
                      </PlanProtectedRoute>
                  }
              />
            <Route
              path="/workspaces"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <WorkspacesInterface />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />
            <Route
              path="/home"
              element={
                <PageTransition>
                  <Home />
                </PageTransition>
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
                <PageTransition>
                  <AgentsList />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />

            <Route
              path="/agent-teams"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <AgentTeamBuilder />
                </PageTransition>
                </PlanProtectedRoute>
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
              path="/profile"
              element={
                <PageTransition>
                  <ProfilePage />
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
                <PageTransition>
                  <InsightAgentChat />
                </PageTransition>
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
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <SmartDocsChat />
                </PageTransition>
                </PlanProtectedRoute>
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
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <GovFlowLayout />
                </PageTransition>
                </PlanProtectedRoute>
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
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <WorkspaceDashboard />
                </PageTransition>
                </PlanProtectedRoute>
              }
            />
            <Route
              path="/qatester"
              element={
                <PlanProtectedRoute allowedPlans={["pro", "enterprise"]}>
                <PageTransition>
                  <QATester />
                </PageTransition>
                </PlanProtectedRoute>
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

            <Route
              path="*"
              element={
                <PageTransition>
                  <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-900 to-black text-white">
                    <div className="text-center">
                      <h1 className="text-9xl font-bold text-emerald-500">
                        404
                      </h1>
                      <p className="text-2xl mt-6">Page non trouvée</p>
                      <a
                        href="/"
                        className="mt-8 inline-block px-8 py-4 bg-emerald-600 rounded-xl hover:bg-emerald-500 transition"
                      >
                        ← Retour à l'accueil
                      </a>
                    </div>
                  </div>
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
  console.log("App component rendered");

  const { isAuthenticated, login } = useKeycloakUser(); // assuming you expose login from context
  console.log(
    "[APP] Render at " + new Date().toISOString() +
    " – isAuthenticated:", isAuthenticated
  );
  if (!isAuthenticated) {
    console.log("[APP] Showing login screen (isAuthenticated=false)");
    return (
      <div 
        style={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "#f8f9fa",
          padding: "20px",
          textAlign: "center"
        }}
      >
        <h1 style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>
          Welcome to Mindstate
        </h1>
        <p style={{ fontSize: "1.2rem", marginBottom: "2rem", maxWidth: "400px" }}>
          You need to log in to access the application.
        </p>
        <button
          onClick={() => login()} // ← this calls your mobile-safe login()
          style={{
            padding: "16px 40px",
            fontSize: "1.2rem",
            backgroundColor: "#4f46e5",
            color: "white",
            borderRadius: "8px",
            border: "none",
            cursor: "pointer"
          }}
        >
          Login with Keycloak
        </button>
      </div>
    );
  }

  console.log("[APP] Showing real app (isAuthenticated=true)");
  return (
    <ThemeProvider>
      <Router>
        <RequireDefaultWorkspace>
          <AnimatedRoutes />
        </RequireDefaultWorkspace>
      </Router>
    </ThemeProvider>
  );
}

export default App;
