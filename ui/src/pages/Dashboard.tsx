
import { useState, useEffect } from "react";
import { getAgents } from "../agents/api";
import AgentConfigForm from "../components/AgentConfigForm";
import ChatInterface from "../components/ChatInterface";

export default function Dashboard() {
  const [agents, setAgents] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  // Fonction pour rafraîchir la liste des agents
  const refresh = async () => {
    const data = await getAgents();
    setAgents(data);

    // Si aucun agent n'est sélectionné, on sélectionne le premier agent par défaut
    if (!selectedAgent && data.length > 0) {
      setSelectedAgent(data[0].id);
    }
  };

  // Utiliser useEffect pour récupérer les agents au premier chargement
  useEffect(() => {
    refresh();
  }, []); // S'assurer que cela ne s'exécute qu'une seule fois au montage du composant

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-3xl font-bold text-primary">AI Agents Dashboard</h1>

      {/* Afficher ChatInterface immédiatement si un agent est sélectionné */}
      {selectedAgent ? (
        <ChatInterface agentId={selectedAgent} />
      ) : (
        <>
          {/* Affichage du formulaire pour configurer un agent */}
          <AgentConfigForm
            onCreated={() => {
              refresh(); // Rafraîchir après la création de l'agent
            }}
          />

          {/* Affichage des agents disponibles dans une grille */}
          <div className="grid grid-cols-3 gap-4">
            {agents.map((agent) => (
              <div
                key={agent.id}
                onClick={() => setSelectedAgent(agent.id)} // Sélectionner un agent au clic
                className={`p-3 border rounded-md cursor-pointer hover:bg-blue-50 ${
                  selectedAgent === agent.id ? "border-blue-600" : ""
                }`}
              >
                <h3 className="font-semibold">{agent.name}</h3>
                <p className="text-sm text-gray-500">{agent.description}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}



// import { useState, useEffect } from "react";
// import { getAgents } from "../agents/api";
// import AgentConfigForm from "../components/AgentConfigForm";
// import ChatInterface from "../components/ChatInterface";

// export default function Dashboard() {
//   const [agents, setAgents] = useState<any[]>([]);
//   const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

//   const refresh = async () => {
//     const data = await getAgents();
//     setAgents(data);
//   };

//   useEffect(() => {
//     refresh();
//   }, []);



  
//   return (
//     <div className="p-6 space-y-6">
//       <h1 className="text-3xl font-bold text-primary">AI Agents Dashboard</h1>

//       {!selectedAgent ? (
//         <>
//           <AgentConfigForm
//             onCreated={(newAgentId) => {
//               console.log("Redirection vers ChatInterface pour l’agent :", newAgentId);
//               refresh();
//               setSelectedAgent(newAgentId);
//             }}
//           />

//           <div className="grid grid-cols-3 gap-4">
//             {agents.map((agent) => (
//               <div
//                 key={agent.id}
//                 onClick={() => setSelectedAgent(agent.id)}
//                 className={`p-3 border rounded-md cursor-pointer hover:bg-blue-50 ${
//                   selectedAgent === agent.id ? "border-blue-600" : ""
//                 }`}
//               >
//                 <h3 className="font-semibold">{agent.name}</h3>
//                 <p className="text-sm text-gray-500">{agent.description}</p>
//               </div>
//             ))}
//           </div>
//         </>
//       ) : (
//         <ChatInterface agentId={selectedAgent} />
//       )}
//     </div>
//   );
// }
