// src/layouts/GovFlowLayout.tsx
import React from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Building2, ShoppingCart, MessageSquare, CreditCard } from "lucide-react";

const GovFlowLayout: React.FC = () => {
    const location = useLocation();

    const navLinks = [
        {
            path: "/govflow/companies",
            label: "Entreprises",
            icon: Building2,
            description: "Gestion des entreprises et IU"
        },
        {
            path: "/govflow/achats",
            label: "Achats",
            icon: ShoppingCart,
            description: "Factures et achats fiscaux"
        },
        {
            path: "/govflow/ventes",
            label: "Ventes",
            icon: CreditCard,
            description: "Factures et ventes fiscaux"
        },
        {
            path: "/govflow/chat",
            label: "Conversation",
            icon: MessageSquare,
            description: "Discussion avec l’agent GovFlow"
        }
    ];

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/30">

            {/* MENU TRANSPARENT */}
            <div className="max-w-7xl mx-auto px-8 py-10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                    {navLinks.map((link) => {
                        const Icon = link.icon;
                        const isActive = location.pathname === link.path;

                        return (
                            <Link
                                key={link.path}
                                to={link.path}
                                className={`group relative p-5 rounded-2xl border-2 transition-all duration-300 ${
                                    isActive
                                        ? "bg-gradient-to-br from-blue-50/60 to-indigo-50/60 border-blue-400/60 shadow-lg"
                                        : "bg-white/40 backdrop-blur-sm border-slate-200/50 hover:border-blue-300 hover:shadow-md hover:-translate-y-1"
                                }`}
                            >
                                {/* Active indicator */}
                                {isActive && (
                                    <div className="absolute top-3 right-3">
                                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                                    </div>
                                )}

                                <div className="flex items-start gap-4">

                                    {/* Icon */}
                                    <div
                                        className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-md transition-all duration-300 ${
                                            isActive
                                                ? "bg-gradient-to-br from-blue-500 to-indigo-600 scale-110"
                                                : "bg-slate-100 group-hover:bg-gradient-to-br group-hover:from-blue-500 group-hover:to-indigo-600"
                                        }`}
                                    >
                                        <Icon
                                            className={`w-6 h-6 transition-colors duration-300 ${
                                                isActive
                                                    ? "text-white"
                                                    : "text-slate-600 group-hover:text-white"
                                            }`}
                                        />
                                    </div>

                                    {/* Text */}
                                    <div className="flex-1 min-w-0">
                                        <h3
                                            className={`text-base font-bold mb-1 transition-colors duration-300 ${
                                                isActive
                                                    ? "text-blue-700"
                                                    : "text-slate-800 group-hover:text-blue-600"
                                            }`}
                                        >
                                            {link.label}
                                        </h3>
                                        <p className="text-sm text-slate-600 leading-relaxed">
                                            {link.description}
                                        </p>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}

                </div>
            </div>

            {/* CONTENU PRINCIPAL */}
            <main className="relative">
                <Outlet />
            </main>
        </div>
    );
};

export default GovFlowLayout;
