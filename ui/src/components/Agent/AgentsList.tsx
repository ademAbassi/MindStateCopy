import React, { useEffect, useState } from "react";
import "../styles.css"; // already contains .agents-section, .agent-card, etc.
import { getAgents } from "../../api/agents";
import type { AgentConfig } from "../../types";
import Header from "../Header";

const AgentsList: React.FC = () => {
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
  setLoading(true);
  setError(null);
  try {
    const data = await getAgents();

    // Normalize the response to always be an array
    const agentsArray = Array.isArray(data)
	
      ? data.agents
      : [];

    setAgents(agentsArray);
  } catch (err: any) {
    setError(err.message || "Erreur lors du chargement des agents.");
  } finally {

    <div>
        <Header/>
    <div className="page-header">
    <h1 data-fr="Agents Neural AI" data-en="Neural AI Agents" data-ar="وكلاء الذكاء الاصطناعي العصبي">Agents Neural AI</h1>
    <p data-fr="Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier"
       data-en="Specialized AI assistants designed to automate and optimize your business processes"
       data-ar="مساعدو ذكاء اصطناعي متخصصون مصممون لأتمتة وتحسين عمليات عملك">
	
  );
};


export default AgentsList;