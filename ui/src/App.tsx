

// export default App;
import React, { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import AgentConfigForm from "./components/AgentConfigForm";

function App() {
  useEffect(() => {
    console.log("App mounted !");
  }, []);

  return (
    <Router>
      <div className="min-h-screen bg-gray-100">
        <Routes>
          {/* Redirige toute URL vide vers le Dashboard */}
          <Route path="/" element={<Dashboard />} />
          {/* Page pour créer/configurer un agent */}
          <Route path="/agent" element={<AgentConfigForm onCreated={() => {}} />} />
         
        </Routes>
      </div>
    </Router>
  );
}

export default App;




// import Dashboard from "./pages/Dashboard";
// import React, { useEffect } from "react";

// function App() {

//   return (
//     <div className="min-h-screen bg-gray-100">
//       <Dashboard />
//     </div>
//   );
// }

// export default App;

