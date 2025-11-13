import React from "react";
import {BrowserRouter as Router, Route, Routes ,Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";

import ConfigForm from "./components/Agent/ConfigForm";

import WorkspacesInterface from "./components/Workspace/WorkspaceInterface";
import TranslatorInterface from "./components/Translate/TranslateInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";
import AgentsList from "./components/Agent/AgentsList";
import AdminDashboard from "./components/Admin/AdminDashboard";
import ProfilePage from "./components/Profile/ProfilePage";
import Layout from "./components/Layout";

function App() {
    return (
        <Router>
            <div className="min-h-screen bg-gray-100">
                <Layout>
                <Routes>
                    {/* Redirige toute URL vide vers le Dashboard */}
                    <Route path="/" element={<Dashboard/>}/>
                    {/* Page pour créer/configurer un agent */}
                    <Route path="/agent" element={<ConfigForm onCreated={() => {
                    }}/>}/>
                    <Route path="/workspaces" element={<WorkspacesInterface/>}/>
                    <Route path="/translate" element={<TranslatorInterface/>}/>
                    <Route path="/convers" element={<ConversationsInterface/>}/>
                    <Route path="/agents" element={<AgentsList/>}/>
                    <Route path="/admin" element={<AdminDashboard/>}/>
                    <Route path="/profile" element={<ProfilePage userId={""}/>}/>

                </Routes>
                </Layout>
            </div>
        </Router>
    );
}

export default App;
