import React from "react";
import {BrowserRouter as Router, Route, Routes} from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import AgentConfigForm from "./components/AgentConfigForm";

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

                </Routes>
            </div>
        </Router>
    );
}

export default App;

