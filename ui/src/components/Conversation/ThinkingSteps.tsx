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
            return <Loader2 size={16} className="animate-spin text-orange-500" />;
        }

        const icons: Record<string, React.ReactNode> = {
            'web_search': <Globe size={16} className="text-blue-500" />,
            'tavily_search': <Globe size={16} className="text-blue-500" />,
            'tavily_search_results_json': <Globe size={16} className="text-blue-500" />,
            'send_email': <Mail size={16} className="text-purple-500" />,
            'email_tool': <Mail size={16} className="text-purple-500" />,
            'generate_document': <FileText size={16} className="text-green-500" />,
            'code_interpreter': <Code size={16} className="text-yellow-500" />,
            'teams_tool': <MessageSquare size={16} className="text-blue-600" />,
            'slack_tool': <MessageSquare size={16} className="text-orange-600" />,
            'file_search': <Search size={16} className="text-indigo-500" />,
            'retriever': <Search size={16} className="text-indigo-500" />,
            'intent_analysis': <User size={16} className="text-pink-500" />,
            'user_intent': <User size={16} className="text-pink-500" />,
        };

        return icons[name] || <Settings size={16} className="text-gray-500" />;
    };

    return (
        <div className="thinking-steps-container my-4 ml-10">
            <div className="flex flex-col gap-3">
                <AnimatePresence mode="popLayout">
                    {steps.map((step, index) => (
                        <motion.div
                            key={step.id || index}
                            initial={{ opacity: 0, x: -20, y: 10 }}
                            animate={{ opacity: 1, x: 0, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            transition={{ 
                                type: "spring", 
                                stiffness: 500, 
                                damping: 30,
                                delay: index * 0.05 
                            }}
                            className={`flex items-center gap-3 p-3 rounded-xl border transition-all duration-300 ${
                                step.status === 'running' 
                                    ? 'bg-orange-50/50 border-orange-100 shadow-sm' 
                                    : 'bg-white border-gray-100 shadow-none'
                            }`}
                        >
                            <div className={`flex items-center justify-center w-8 h-8 rounded-lg ${
                                step.status === 'running' ? 'bg-orange-100' : 'bg-gray-50'
                            }`}>
                                {getIcon(step.name, step.status)}
                            </div>
                            
                            <div className="flex flex-col flex-1 min-width-0">
                                <div className="flex items-center justify-between gap-2">
                                    <span className={`text-sm font-semibold truncate ${
                                        step.status === 'running' ? 'text-orange-700' : 'text-gray-700'
                                    }`}>
                                        {step.label}
                                    </span>
                                    {step.status === 'done' && (
                                        <motion.div
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            className="flex items-center justify-center w-4 h-4 rounded-full bg-green-100"
                                        >
                                            <Check size={10} className="text-green-600" />
                                        </motion.div>
                                    )}
                                </div>
                                
                                {step.detail && (
                                    <motion.span 
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        className="text-xs text-gray-500 truncate"
                                    >
                                        {step.detail}
                                    </motion.span>
                                )}
                            </div>

                            {step.duration_ms != null && step.status === 'done' && (
                                <span className="text-[10px] font-medium text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded">
                                    {(step.duration_ms / 1000).toFixed(1)}s
                                </span>
                            )}
                            
                            {step.status === 'running' && (
                                <motion.div 
                                    animate={{ 
                                        scale: [1, 1.2, 1],
                                        opacity: [0.5, 1, 0.5]
                                    }}
                                    transition={{ 
                                        repeat: Infinity, 
                                        duration: 2 
                                    }}
                                    className="w-2 h-2 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(245,130,46,0.5)]"
                                />
                            )}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default ThinkingSteps;
