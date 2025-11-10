import React from "react";
import {BrowserRouter as Router, Route, Routes ,Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import AgentConfigForm from "./components/AgentConfigForm";

import WorkspacesInterface from "./components/Workspace/WorkspaceInterface";
import TranslatorInterface from "./components/Translate/TranslateInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";

function App() {
    return (
        <Router>
            <div className="min-h-screen bg-gray-100">
                <Routes>
                    {/* Redirige toute URL vide vers le Dashboard */}
                    <Route path="/" element={<Dashboard/>}/>
                    {/* Page pour créer/configurer un agent */}
                    <Route path="/agent" element={<AgentConfigForm onCreated={() => {
                    }}/>}/>
                    <Route path="/workspaces" element={<WorkspacesInterface/>}/>
                    <Route path="/translate" element={<TranslatorInterface/>}/>
                    <Route path="/convers" element={<ConversationsInterface/>}/>

                </Routes>
            </div>
        </Router>
    );
}

export default App;

