// src/layouts/GovFlowLayout.tsx
import React, { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Building2, ShoppingCart, MessageSquare, CreditCard } from "lucide-react";

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const govFlowLayoutTranslations = {
    Français: {
        companies: "Entreprises",
        companiesDescription: "Gestion des entreprises et IU",
        achats: "Achats",
        achatsDescription: "Factures et achats fiscaux",
        ventes: "Ventes",
        ventesDescription: "Factures et ventes fiscaux",
        chat: "Conversation",
        chatDescription: "Discussion avec l’agent GovFlow"
    },
    English: {
        companies: "Companies",
        companiesDescription: "Company and IU management",
        achats: "Purchases",
        achatsDescription: "Invoices and tax purchases",
        ventes: "Sales",
        ventesDescription: "Invoices and tax sales",
        chat: "Conversation",
        chatDescription: "Chat with the GovFlow agent"
    },
    Espagnol: {
        companies: "Empresas",
        companiesDescription: "Gestion de empresas e IU",
        achats: "Compras",
        achatsDescription: "Facturas y compras fiscales",
        ventes: "Ventas",
        ventesDescription: "Facturas y ventas fiscales",
        chat: "Conversación",
        chatDescription: "Conversación con el agente GovFlow"
    },
    Deutsch: {
        companies: "Unternehmen",
        companiesDescription: "Unternehmens- und IU-Verwaltung",
        achats: "Einkäufe",
        achatsDescription: "Rechnungen und steuerliche Einkäufe",
        ventes: "Verkäufe",
        ventesDescription: "Rechnungen und steuerliche Verkäufe",
        chat: "Konversation",
        chatDescription: "Chat mit dem GovFlow-Agenten"
    }
};

const GovFlowLayout: React.FC = () => {
    const location = useLocation();
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = useMemo(
        () => govFlowLayoutTranslations[currentLanguage as keyof typeof govFlowLayoutTranslations] || govFlowLayoutTranslations.Français,
        [currentLanguage]
    );

    useEffect(() => {
        const syncLanguage = () => {
            const lang = getSelectedLanguage();
            if (lang !== currentLanguage) setCurrentLanguage(lang);
        };
        window.addEventListener("storage", syncLanguage);
        const intervalId = window.setInterval(syncLanguage, 500);
        return () => {
            window.removeEventListener("storage", syncLanguage);
            window.clearInterval(intervalId);
        };
    }, [currentLanguage]);

    const navLinks = [
        {
            path: "/govflow/companies",
            label: t.companies,
            icon: Building2,
            description: t.companiesDescription
        },
        {
            path: "/govflow/achats",
            label: t.achats,
            icon: ShoppingCart,
            description: t.achatsDescription
        },
        {
            path: "/govflow/ventes",
            label: t.ventes,
            icon: CreditCard,
            description: t.ventesDescription
        },
        {
            path: "/govflow/chat",
            label: t.chat,
            icon: MessageSquare,
            description: t.chatDescription
        }
    ];

    return (
        <div className="min-h-screen ">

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
