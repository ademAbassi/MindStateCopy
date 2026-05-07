import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Check, Search, Code, Globe, Mail, FileText, MessageSquare, Settings, User } from 'lucide-react';
import { ActivityStep } from '../../api/agents';
import mindstateIcon from "../../assets/lastfav.png";

interface ThinkingStepsProps {
    steps: ActivityStep[];
    isVisible: boolean;
}

const ThinkingSteps: React.FC<ThinkingStepsProps> = ({ steps, isVisible }) => {
    const activityMessages = useMemo(() => [
        "Compréhension de votre demande…",
        "Sélection des meilleurs outils…",
        "Recherche des informations pertinentes…",
        "Analyse des sources disponibles…",
        "Croisement des données…",
        "Vérification de la cohérence…",
        "Préparation de la réponse finale…",
        "Génération de la synthèse…",
    ], []);
    const [messageIndex, setMessageIndex] = useState(0);

    useEffect(() => {
        if (!isVisible || steps.length === 0) return;
        const timer = window.setInterval(() => {
            setMessageIndex((index) => (index + 1) % activityMessages.length);
        }, 1750);
        return () => window.clearInterval(timer);
    }, [activityMessages.length, isVisible, steps.length]);

    if (!isVisible || steps.length === 0) return null;

    const getIcon = (name: string, status: string) => {
        if (status === 'running') {
            return <Loader2 size={14} className="animate-spin text-orange-500" />;
        }

        const icons: Record<string, React.ReactNode> = {
            'web_search': <Globe size={14} className="text-blue-500" />,
            'tavily_search': <Globe size={14} className="text-blue-500" />,
            'tavily_search_results_json': <Globe size={14} className="text-blue-500" />,
            'send_email': <Mail size={14} className="text-purple-500" />,
            'email_tool': <Mail size={14} className="text-purple-500" />,
            'generate_document': <FileText size={14} className="text-green-500" />,
            'code_interpreter': <Code size={14} className="text-yellow-500" />,
            'teams_tool': <MessageSquare size={14} className="text-blue-600" />,
            'slack_tool': <MessageSquare size={14} className="text-orange-600" />,
            'file_search': <Search size={14} className="text-indigo-500" />,
            'retriever': <Search size={14} className="text-indigo-500" />,
            'intent_analysis': <User size={14} className="text-pink-500" />,
            'user_intent': <User size={14} className="text-pink-500" />,
        };

        return icons[name] || <Settings size={14} className="text-gray-400" />;
    };

    const doneCount = steps.filter((step) => step.status === 'done').length;
    const progress = Math.max(18, Math.round((doneCount / Math.max(steps.length, 1)) * 100));
    const dynamicMessage = activityMessages[messageIndex];
    const sourceLabel = (url: string, title?: string) => {
        if (title) return title;
        try {
            return new URL(url).hostname;
        } catch {
            return url;
        }
    };

    return (
        <motion.div
            className="thinking-steps-container my-2"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
        >
            <div className="thinking-steps-header">
                <div className="thinking-steps-orb">
                    <img src={mindstateIcon} alt="MindState" className="thinking-steps-brand-icon" />
                </div>
                <div className="thinking-steps-copy">
                    <span className="thinking-steps-title">
                        Analyse intelligente en cours
                    </span>
                    <div className="thinking-steps-live-line" aria-live="polite">
                        <span className="thinking-steps-live-pulse" aria-hidden="true" />
                        <AnimatePresence mode="wait">
                            <motion.span
                                key={dynamicMessage}
                                className="thinking-steps-subtitle"
                                initial={{ opacity: 0, y: 7 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -7 }}
                                transition={{ duration: 0.22, ease: "easeOut" }}
                            >
                                {dynamicMessage}
                            </motion.span>
                        </AnimatePresence>
                    </div>
                </div>
                <span className="thinking-steps-count">{doneCount}/{steps.length}</span>
            </div>

            <div className="thinking-steps-progress" aria-hidden="true">
                <motion.span
                    initial={{ width: "12%" }}
                    animate={{ width: `${progress}%` }}
                    transition={{ type: "spring", stiffness: 180, damping: 24 }}
                />
            </div>

            <div className="thinking-steps-list">
                <AnimatePresence mode="popLayout">
                    {steps.map((step, index) => (
                        <motion.div
                            key={step.id || index}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            transition={{ 
                                type: "spring", 
                                stiffness: 500, 
                                damping: 30,
                                delay: index * 0.05 
                            }}
                            className={`thinking-step-card ${step.status}`}
                        >
                            <div className="thinking-step-icon">
                                {getIcon(step.name, step.status)}
                            </div>
                            
                            <div className="thinking-step-body">
                                <div className="thinking-step-line">
                                    <span className="thinking-step-label">
                                        {step.label}
                                    </span>
                                    {step.status === 'done' && (
                                        <motion.div
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            className="thinking-step-check"
                                        >
                                            <Check size={10} />
                                        </motion.div>
                                    )}
                                </div>
                                
                                {step.detail && (
                                    <span className="thinking-step-detail">
                                        {step.detail}
                                    </span>
                                )}

                                {step.sources && step.sources.length > 0 && (
                                    <div className="thinking-step-sources">
                                        {step.sources.slice(0, 3).map((source, sourceIndex) => (
                                            <a
                                                key={`${step.id}-source-${sourceIndex}`}
                                                href={source.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="thinking-step-source"
                                            >
                                                {sourceLabel(source.url, source.title)}
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {step.duration_ms != null && step.status === 'done' && (
                                <span className="thinking-step-duration">
                                    {(step.duration_ms / 1000).toFixed(1)}s
                                </span>
                            )}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </motion.div>
    );
};

export default ThinkingSteps;
