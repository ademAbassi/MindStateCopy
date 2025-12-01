import React from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";

import ConfigForm from "./components/Agent/ConfigForm";
import WorkspacesInterface from "./components/Workspace/WorkspaceInterface";
import TranslatorInterface from "./components/Translate/TranslateInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";
import AgentsList from "./components/Agent/AgentsList";
import AdminDashboard from "./components/Admin/AdminDashboard";
import ProfilePage from "./components/Profile/ProfilePage";
import Layout from "./components/Layout";

// AJOUT DE LA ROUTE FINANCE

import ClientsInterface from "./components/ClientsInterface";
import FinanceAgentInterface from "./components/Specialized/Finance/FinanceAgentInterface";
import SmartDocsChat from "./components/Specialized/SmartDocs/SmartDocsChat";
import LegalAgent from "./components/Specialized/LegalAgent/LegalAgent"; // Version démo (facultatif)


function App() {
    return (
        <Router>
            <div className="min-h-screen bg-gray-100">
                <Layout>
                    <Routes>
                        {/* Page d'accueil */}
                        <Route path="/" element={<Dashboard />} />

                        {/* Tes routes existantes */}
                        <Route path="/agent" element={<ConfigForm onCreated={() => {}} />} />
                        <Route path="/workspaces" element={<WorkspacesInterface />} />
                        <Route path="/translate" element={<TranslatorInterface />} />
                        <Route path="/convers" element={<ConversationsInterface />} />
                        <Route path="/agents" element={<AgentsList />} />
                        <Route path="/admin" element={<AdminDashboard />} />
                        <Route path="/profile" element={<ProfilePage userId="" />} />
                        <Route path="/superadmin" element={<ClientsInterface />} />
                        {/* NOUVELLE ROUTE FINANCE BOT */}
                        <Route path="/finance" element={<FinanceAgentInterface />} />
                        <Route path="/smartdocs" element={<SmartDocsChat />} />
                        <Route path="/legal-preview" element={<LegalAgent />} />
                        

                        {/* 404 (optionnel mais propre) */}
                        <Route path="*" element={
                            <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-900 to-black text-white">
                                <div className="text-center">
                                    <h1 className="text-9xl font-bold text-emerald-500">404</h1>
                                    <p className="text-2xl mt-6">Page non trouvée</p>
                                    <a href="/" className="mt-8 inline-block px-8 py-4 bg-emerald-600 rounded-xl hover:bg-emerald-500 transition">
                                        ← Retour à l'accueil
                                    </a>
                                </div>
                            </div>
                        } />
                    </Routes>
                </Layout>
            </div>
        </Router>
    );
}

export default App;