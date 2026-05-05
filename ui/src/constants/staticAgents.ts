import type { AgentConfig } from "../types";

export const STATIC_AGENTS_BASE: Omit<AgentConfig, "name" | "description">[] = [
    { id: "static-recruiter", agentKey: "recruiter", basePrompt: "", temperature: 0 },
    { id: "static-qatester", agentKey: "qaTester", basePrompt: "", temperature: 0 },
    { id: "static-bankchat", agentKey: "bankChat", basePrompt: "", temperature: 0 },
    { id: "static-amennet-beta", agentKey: "amennetBeta", basePrompt: "", temperature: 0 },
    { id: "static-insurancechat", agentKey: "insuranceChat", basePrompt: "", temperature: 0 },
    { id: "static-smartdocs", agentKey: "smartDocs", basePrompt: "", temperature: 0 },
    { id: "static-legal", agentKey: "legal", basePrompt: "", temperature: 0 },
    { id: "static-finance", agentKey: "finance", basePrompt: "", temperature: 0 },
    { id: "static-govflow", agentKey: "govFlow", basePrompt: "", temperature: 0 },
    { id: "static-travel", agentKey: "travel", basePrompt: "", temperature: 0 },
    { id: "static-scrapper", agentKey: "scrapper", basePrompt: "", temperature: 0 },
    { id: "static-salle-marches", agentKey: "salleMarches", basePrompt: "", temperature: 0 },
    { id: "static-slides", agentKey: "slides", basePrompt: "", temperature: 0 },
    { id: "static-codebuilder", agentKey: "codeBuilder", basePrompt: "", temperature: 0 },
    { id: "static-fatoora", agentKey: "fatoora", basePrompt: "", temperature: 0 },
    { id: "static-playbook", agentKey: "playbook", basePrompt: "", temperature: 0 },
];

/**
 * Translate a static agent's name/description based on agentKey.
 * Pass the translations object from the component that has the i18n context.
 */
export type AgentTranslations = Record<string, string>;

export const translateStaticAgent = (
    agent: Omit<AgentConfig, "name" | "description">,
    t: AgentTranslations
): AgentConfig => {
    const keyMap: Record<string, { nameKey: string; descKey: string }> = {
        recruiter: { nameKey: "Recruiter", descKey: "recruiterDescription" },
        qaTester: { nameKey: "QaTester", descKey: "qaTesterDescription" },
        bankChat: { nameKey: "BankChat", descKey: "bankChatDescription" },
        amennetBeta: { nameKey: "AmennetBeta", descKey: "amennetBetaDescription" },
        insuranceChat: { nameKey: "InsuranceChat", descKey: "insuranceChatDescription" },
        smartDocs: { nameKey: "SmartDocs", descKey: "smartDocsDescription" },
        legal: { nameKey: "LegalAgent", descKey: "legalDescription" },
        finance: { nameKey: "FinanceBot", descKey: "financeDescription" },
        govFlow: { nameKey: "GovFlow", descKey: "govFlowDescription" },
        travel: { nameKey: "Travel", descKey: "travelDescription" },
        scrapper: { nameKey: "Scrapper", descKey: "scrapperDescription" },
        salleMarches: { nameKey: "SalleMarches", descKey: "salleMarchesDescription" },
        slides: { nameKey: "Slides", descKey: "slidesDescription" },
        codeBuilder: { nameKey: "CodeBuilder", descKey: "codeBuilderDescription" },
        fatoora: { nameKey: "Fatoora", descKey: "fatooraDescription" },
        playbook: { nameKey: "StrategicBlueprint", descKey: "strategicBlueprintDescription" },
    };

    const mapping = agent.agentKey ? keyMap[agent.agentKey] : undefined;
    if (mapping) {
        return {
            ...agent,
            name: t[mapping.nameKey] || agent.agentKey || "Agent",
            description: t[mapping.descKey] || "",
        } as AgentConfig;
    }
    return { ...agent, name: "Agent", description: "" } as AgentConfig;
};
