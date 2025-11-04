// import Dashboard from "./pages/Dashboard";

// function App() {
//     return (
//         <div className="min-h-screen bg-gray-100">
//             <Dashboard />
//         </div>
//     );
// }

// export default App;


import Dashboard from "./pages/Dashboard";
import React, { useEffect } from "react";

function App() {

  useEffect(() => {
    console.log("App mounted !");
  }, []);

  return (
    <div className="min-h-screen bg-gray-100">
      <Dashboard />
    </div>
  );
}

export default App;
