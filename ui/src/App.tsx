
import React, { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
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
          <Route path="/" element={<Dashboard />} />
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

