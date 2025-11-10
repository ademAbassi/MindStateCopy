import React from "react";
import {BrowserRouter as Router, Route, Routes ,Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import AgentConfigForm from "./components/AgentConfigForm";
import TranslatorInterface from "./components/TranslatorInterface";
import WorkspacesInterface from "./components/WorkspacesInterface";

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

                    <Route path="/trasnlate" element={<TranslatorInterface/>}/>
                    <Route path="/workspace" element={<WorkspacesInterface/>}/>
                </Routes>
            </div>
        </Router>
    );
}

export default App;

