import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Check, Search, Code, Globe, Mail, FileText, MessageSquare, Settings, User } from 'lucide-react';
import { ActivityStep } from '../../api/agents';

interface ThinkingStepsProps {
    steps: ActivityStep[];
    isVisible: boolean;
}

const ThinkingSteps: React.FC<ThinkingStepsProps> = ({ steps, isVisible }) => {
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

    return (
        <div className="thinking-steps-container my-2" style={{ maxWidth: '100%' }}>
            <div className="flex flex-col gap-2">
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
                            className={`flex items-center gap-2.5 p-2 px-3 rounded-2xl border transition-all duration-300 ${
                                step.status === 'running' 
                                    ? 'bg-orange-50/40 border-orange-100/50 shadow-sm' 
                                    : 'bg-gray-50/50 border-gray-100 shadow-none'
                            }`}
                            style={{ width: 'fit-content', maxWidth: '100%' }}
                        >
                            <div className={`flex items-center justify-center w-6 h-6 rounded-full flex-shrink-0 ${
                                step.status === 'running' ? 'bg-orange-100' : 'bg-white border border-gray-100'
                            }`}>
                                {getIcon(step.name, step.status)}
                            </div>
                            
                            <div className="flex flex-col min-w-0 overflow-hidden">
                                <div className="flex items-center gap-2">
                                    <span className={`text-[13px] font-medium truncate ${
                                        step.status === 'running' ? 'text-orange-700' : 'text-gray-600'
                                    }`}>
                                        {step.label}
                                    </span>
                                    {step.status === 'done' && (
                                        <motion.div
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            className="flex items-center justify-center w-3.5 h-3.5 rounded-full bg-green-100 flex-shrink-0"
                                        >
                                            <Check size={10} className="text-green-600" />
                                        </motion.div>
                                    )}
                                </div>
                                
                                {step.detail && (
                                    <span className="text-[11px] text-gray-400 truncate">
                                        {step.detail}
                                    </span>
                                )}
                            </div>

                            {step.duration_ms != null && step.status === 'done' && (
                                <span className="text-[9px] font-bold text-gray-400 bg-white border border-gray-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
                                    {(step.duration_ms / 1000).toFixed(1)}s
                                </span>
                            )}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default ThinkingSteps;
