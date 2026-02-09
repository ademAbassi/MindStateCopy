import React, {useCallback, useEffect, useRef, useState} from "react";
import {
    Clock,
    Download,
    File,
    FileIcon,
    FileSpreadsheet,
    FileText,
    Loader2,
    Plus,
    Send,
    Trash2,
    X,
} from "lucide-react";
import {useKeycloakUser} from "../../../auth/KeycloakProvider";
import {
    cleanMessageContent,
    Client,
    clientService,
    ConversationResponse,
    extractFilesFromResponse,
    LegalMessage,
    travelAgentService,
} from "../../../api/travel";

import TravelMap from "./TravelMap";
import {extractLocationCandidates} from "./extractLocationCandidates";
import {geocodeCity} from "./geocodeCity";


// ============================================
// Helper Functions
// ============================================

const getFileIcon = (filename: string, type?: string) => {
    const ext = type || filename.toLowerCase().split(".").pop();
    const iconClass = "w-4 h-4 text-black";
    switch (ext) {
        case "docx":
        case "doc":
            return <FileText className={iconClass}/>;
        case "pdf":
            return <File className={iconClass}/>;
        case "xlsx":
        case "xls":
        case "csv":
            return <FileSpreadsheet className={iconClass}/>;
        case "txt":
        case "rtf":
            return <FileIcon className={iconClass}/>;
        default:
            return <File className={iconClass}/>;
    }
};

const getFileTypeLabel = (type: string): string => {
    switch (type) {
        case "docx":
        case "doc":
            return "Document Word";
        case "pdf":
            return "PDF";
        case "xlsx":
        case "xls":
        case "csv":
            return "Tableur";
        case "txt":
            return "Texte";
        case "rtf":
            return "Texte enrichi";
        default:
            return "Document";
    }
};

const formatFileSize = (bytes: number): string => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatDateShort = (dateString: string) => {
    return new Intl.DateTimeFormat("fr-FR", {
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(dateString));
};

// ============================================
// Main Component
// ============================================

export default function TravelAgentChat() {
    // Auth
    const {userId, isAuthenticated} = useKeycloakUser();

    const [clients, setClients] = useState<Client[]>([]);

    const [selectedClient, setSelectedClient] = useState<Client | null>(null);

    const welcome_msg =
        `Bonjour, je suis votre **Assistant de voyage**.\n\nJe peux vous aider à réserver des billets d'avion, de train ... pour votre client **${selectedClient?.first_name ? selectedClient.first_name : "?"} ${selectedClient?.last_name ? selectedClient.last_name : "?"}** et vous fournir des conseils pour le logement.\n\nQue souhaitez-vous faire aujourd'hui ?`;

    // State
    const [messages, setMessages] = useState<LegalMessage[]>([
        {
            role: "assistant",
            content: welcome_msg,
            timestamp: new Date(),
        },
    ]);

    const [input, setInput] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [bookingId, setBookingId] = useState<string | null>(null);
    const [bookings, setBookings] = useState<ConversationResponse[]>([]);
    const [selectedBooking, setSelectedBooking] = useState<string>("new");
    const [file, setFile] = useState<File | null>(null);
    const [isDownloading, setIsDownloading] = useState<{ [key: string]: boolean }>({});
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [deleteCustomer, setDeleteCustomer] = useState<string | null>(null);
    const [isTyping, setIsTyping] = useState(false);
    const [isStreaming, setIsStreaming] = useState(false);
    const [streamingText, setStreamingText] = useState("");

    // Refs
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [mapLocations, setMapLocations] = useState<
        { city: string; lat: number; lng: number }[]
    >([]);

    const [openNewClientModal, setOpenNewClientModal] = useState(false);

    const [newClient, setNewClient] = useState({
        firstName: "",
        lastName: "",
        phone: "",
        email: "",
    });

    const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
    const [clientToEdit, setClientToEdit] = useState<Client | null>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [clientApiError, setClientApiError] = useState<string | null>(null);
    const [isSavingClient, setIsSavingClient] = useState(false);

    const validateClient = () => {
        const errors: Record<string, string> = {};

        if (!newClient.firstName.trim()) errors.firstName = "Prénom obligatoire";
        if (!newClient.lastName.trim()) errors.lastName = "Nom obligatoire";

        if (!newClient.phone) {
            errors.phone = "Téléphone obligatoire";
        } else if (newClient.phone.length < 6) {
            errors.phone = "Téléphone invalide";
        }

        if (!newClient.email) {
            errors.email = "Email obligatoire";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newClient.email)) {
            errors.email = "Email invalide";
        }

        setClientErrors(errors);
        return Object.keys(errors).length === 0;
    };

    useEffect(() => {
        if (clientToEdit) {
            setNewClient({
                firstName: clientToEdit.first_name,
                lastName: clientToEdit.last_name,
                phone: clientToEdit.phone || "",
                email: clientToEdit.email || "",
            });
            setOpenNewClientModal(true);
        }
    }, [clientToEdit]);

    useEffect(() => {
        clientService.list(userId).then(setClients);
    }, [userId]);

    function isValidCity(city: string) {
        return city.length >= 3 && /^[a-zA-Z\s-]+$/.test(city);
    }

    const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

    useEffect(() => {
        if (isStreaming) return; // ⛔ wait for final text

        let cancelled = false;

        async function resolveCities() {

            console.log("Geocode msg :", messages);

            // ✅ only assistant messages
            const text = messages
                .filter(m => m.role === "user") // "assistant")
                .map(m => m.content)              // ✅ FIX
                .join(" ");

            if (!text.trim()) return;

            console.log("Geocode text :", text);

            const candidates = extractLocationCandidates(text)
                .filter(isValidCity);             // ✅ validate HERE

            console.log("Geocode candidates :", candidates);

            if (!candidates.length) {
                setMapLocations([]);
                return;
            }

            const resolved: { city: string; lat: number; lng: number }[] = [];

            for (const name of [...new Set(candidates)]) {
                if (cancelled) return;

                try {
                    await delay(30000); // ✅ Nominatim-safe
                    const geo = await geocodeCity(name);
                    if (geo) {
                        resolved.push(geo);
                        console.log("Geocode succeeded for : ", geo);
                    }
                } catch {
                    console.warn("Geocode failed for:", name);
                }
            }

            if (!cancelled) {
                setMapLocations(resolved);
            }
        }

        resolveCities();

        return () => {
            cancelled = true;
        };
    }, [messages, isStreaming]); // ✅ FIX dependency

    // Scroll to bottom on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({behavior: "smooth"});

        console.log("mapLocations : ", mapLocations);
    }, [messages, isTyping]);

    // Load bookings on mount
    useEffect(() => {
        if (isAuthenticated && userId) {
            loadAllConversations();
        }
    }, [isAuthenticated, userId]);

    // ============================================
    // API Functions
    // ============================================

    const loadAllConversations = useCallback(async () => {
        if (!userId) return;
        try {
            const response = await travelAgentService.listConversations(userId);
            setBookings(response.conversations);
        } catch (error) {
            console.error("Failed to load bookings : ", error);
        }
    }, [userId]);

    const loadConversation = async (id: string) => {
        if (id === "new") {
            resetToNewConversation();
            return;
        }

        setSelectedBooking(id);
        setIsLoading(true);

        try {
            const history = await travelAgentService.getMessages(id, userId!);
            const formatted: LegalMessage[] = history.messages.map((m) => ({
                role: m.role,
                content: cleanMessageContent(m.content),
                timestamp: new Date(),
                files: extractFilesFromResponse(m.content),
            }));

            setMessages(
                formatted.length > 0
                    ? formatted
                    : [{role: "assistant", content: "Session chargée", timestamp: new Date()}]
            );
            setBookingId(id);
        } catch (error) {
            console.error("Failed to load conversation:", error);
            setMessages([
                {role: "assistant", content: "Session introuvable.", timestamp: new Date()},
            ]);
            setSelectedBooking("new");
        } finally {
            setIsLoading(false);
        }
    };

    const extractResponseText = (raw: string): string => {
        try {
            const parsed = JSON.parse(raw);
            if (typeof parsed === "object" && parsed.response) {
                return parsed.response;
            }
        } catch {
            // not JSON → normal text chunk
        }
        return raw;
    };

    const sendMessage = async () => {
        if (!input.trim() || isLoading || !userId) return;

        const text = input.trim();
        setInput("");
        setIsTyping(true);
        setIsStreaming(false);
        setStreamingText("");

        // Add user message immediately
        const userMsg: LegalMessage = {role: "user", content: text, timestamp: new Date()};
        setMessages((prev) => [...prev, userMsg]);

        // Add placeholder message for streaming
        const placeholderMsg: LegalMessage = {
            role: "assistant",
            content: "",
            timestamp: new Date()
        };
        setMessages((prev) => [...prev, placeholderMsg]);

        let streamedText = "";
        let receivedAnyChunk = false;

        try {
            let response;

            // Streaming callback that updates the last message progressively
            const onStreamChunk = (chunk: string) => {
                const cleanChunk = extractResponseText(chunk);
                streamedText += cleanChunk;

                if (!receivedAnyChunk) {
                    receivedAnyChunk = true;
                    setIsStreaming(true);
                }

                setMessages((prev) => {
                    const updated = [...prev];
                    if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
                        updated[updated.length - 1] = {
                            role: "assistant",
                            content: streamedText,
                            timestamp: new Date(),
                        };
                    }
                    return updated;
                });
            };

            if (!bookingId) {

                // Start new conversation with streaming
                response = await travelAgentService.startChat(text, userId, true, onStreamChunk, selectedClient?.id);

                console.log(response);

                // 🔴 response.response is a STRING → parse it
                const parsed = typeof response.response === "string"
                    ? JSON.parse(response.response)
                    : response.response;

                console.log(parsed);

                if (parsed.conversation_id) {
                    setBookingId(parsed.conversation_id);
                    setSelectedBooking(parsed.conversation_id);
                }

                // Reload bookings to show new one in sidebar
                await loadAllConversations();

            } else {
                // Continue existing conversation with streaming
                response = await travelAgentService.continueChat(bookingId, text, userId, true, onStreamChunk, selectedClient?.id);
            }

            // Extract files from final response
            const finalText =
                streamedText ||
                extractResponseText(
                    typeof response === "string" ? response : JSON.stringify(response)
                );

            const files = extractFilesFromResponse(finalText);

            // Update final message with files if any
            if (files.length > 0) {
                setMessages((prev) => {
                    const updated = [...prev];
                    if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
                        updated[updated.length - 1] = {
                            role: "assistant",
                            content: cleanMessageContent(finalText),
                            timestamp: new Date(),
                            files: files,
                        };
                    }
                    return updated;
                });
            }
        } catch (error) {
            console.error("Failed to send message:", error);
            // Replace placeholder with error message
            setMessages((prev) => {
                const updated = [...prev];
                if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
                    updated[updated.length - 1] = {
                        role: "assistant",
                        content: "Désolé, je rencontre un problème temporaire. Veuillez réessayer.",
                        timestamp: new Date(),
                    };
                }
                return updated;
            });
        } finally {
            setIsTyping(false);
            setIsStreaming(false);
        }
    };

    const deleteConversation = async () => {
        if (!deleteCustomer) return;

        try {
            await travelAgentService.deleteConversation(deleteCustomer, userId!);
            setBookings((prev) => prev.filter((c) => c.id !== deleteCustomer));

            if (selectedBooking === deleteCustomer) {
                resetToNewConversation();
            }
        } catch (error) {
            console.error("Failed to delete booking:", error);
        } finally {
            setDeleteCustomer(null);
        }
    };

    const downloadDocument = async (filename: string) => {
        try {
            setIsDownloading((prev) => ({...prev, [filename]: true}));
            await travelAgentService.downloadDocument(filename);
        } catch (error) {
            console.error("Download failed:", error);
            alert("Le fichier n'est plus disponible. Veuillez le régénérer.");
        } finally {
            setIsDownloading((prev) => ({...prev, [filename]: false}));
        }
    };

    // ============================================
    // UI Helpers
    // ============================================

    const resetToNewConversation = () => {
        setBookingId(null);
        setSelectedBooking("new");
        setMessages([
            {
                role: "assistant",
                content: welcome_msg,
                timestamp: new Date(),
            },
        ]);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            e.target.value = "";
        }
    };

    const resetFileInput = () => {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const adjustTextareaHeight = () => {
        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const confirmDelete = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setDeleteCustomer(id);
    };

    // ============================================
    // Render
    // ============================================

    if (!isAuthenticated) {
        return (
            <div className="h-screen bg-gray-100 flex items-center justify-center">
                <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
                    <FileText className="w-16 h-16 text-indigo-600 mx-auto mb-4"/>
                    <h2 className="text-xl font-semibold text-gray-900 mb-2">
                        Assistant de voyage
                    </h2>
                    <p className="text-gray-600">Veuillez vous connecter pour continuer.</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <style>{`
        * {
          scrollbar-width: thin;
          scrollbar-color: rgba(0, 0, 0, 0.4) transparent;
        }
        *::-webkit-scrollbar {
          width: 8px;
        }
        *::-webkit-scrollbar-track {
          background: transparent;
        }
        *::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.4);
          border-radius: 4px;
        }
        .break-words {
          overflow-wrap: break-word;
          word-wrap: break-word;
          word-break: break-word;
        }
        .truncate-text {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>

            <div className="h-screen p-6 flex gap-8">
                {/* SIDEBAR */}
                <div
                    className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
                    }`}
                >
                    <div className="p-5 border-gray-200">
                        <button
                            onClick={resetToNewConversation}
                            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md"
                        >
                            <Plus size={18}/> Nouvelle réservation
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {bookings.map((conv) => (
                            <div
                                key={conv.id}
                                onClick={() => loadConversation(conv.id)}
                                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${selectedBooking === conv.id
                                    ? "bg-indigo-50 border-indigo-300"
                                    : "bg-gray-50 hover:bg-gray-100"
                                }`}
                            >
                                <button
                                    onClick={(e) => confirmDelete(conv.id, e)}
                                    className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-200 rounded-lg"
                                >
                                    <Trash2 size={15} className="text-gray-500"/>
                                </button>
                                <div className="flex items-start gap-3 pr-10">
                                    <FileText className="text-indigo-600 mt-1" size={18}/>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-gray-900 truncate break-words">
                                            {conv.title}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1 truncate">
                                            {conv.document_type || conv.stage}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                                            <Clock size={11}/> {formatDateShort(conv.updated_at)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {bookings.length === 0 && (
                            <p className="text-center text-gray-400 py-10 text-sm">
                                Aucune réservation
                            </p>
                        )}
                    </div>

                    <div className="p-5 border-t border-gray-200">
                        <button
                            onClick={() => {
                                setOpenNewClientModal(true);
                                // 👉 action à définir
                                console.log("Nouveau client");
                            }}
                            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md">
                            <Plus size={18}/> Nouveau client
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3">{
                        clients.map(client => (
                            <div
                                key={client.id}
                                onClick={() => {
                                    setSelectedClient(client);
                                    resetToNewConversation();
                                }}
                                className={`relative group p-3 rounded-xl cursor-pointer border transition ${
                                    selectedClient?.id === client.id
                                        ? "bg-indigo-50 border-indigo-400"
                                        : "bg-gray-50 hover:bg-gray-100"
                                }`}
                            >
                                {/* ACTIONS */}
                                <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover:opacity-100">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setClientToEdit(client);
                                        }}
                                        className="p-1.5 rounded-lg hover:bg-gray-200"
                                    >
                                        ✏️
                                    </button>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setClientToDelete(client);
                                        }}
                                        className="p-1.5 rounded-lg hover:bg-red-100"
                                    >
                                        <Trash2 size={14} className="text-red-500"/>
                                    </button>
                                </div>

                                <p className="text-sm font-medium text-gray-900 truncate">
                                    {client.first_name} {client.last_name}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                    {client.phone || client.email}
                                </p>
                            </div>
                        ))}

                    </div>
                </div>

                {sidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/40 z-20 lg:hidden"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}

                {openNewClientModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-3xl shadow-2xl p-6 max-w-md w-full mx-4">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                {clientToEdit ? "Mettre à jour" : "Créer"} client
                            </h3>

                            <div className="space-y-4">
                                <input
                                    type="text"
                                    placeholder="Prénom"
                                    value={newClient.firstName}
                                    onChange={(e) =>
                                        setNewClient({...newClient, firstName: e.target.value})
                                    }
                                    className="w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {clientErrors.firstName && (
                                    <p className="text-xs text-red-600 mt-1">{clientErrors.firstName}</p>
                                )}

                                <input
                                    type="text"
                                    placeholder="Nom"
                                    value={newClient.lastName}
                                    onChange={(e) =>
                                        setNewClient({...newClient, lastName: e.target.value})
                                    }
                                    className="w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {clientErrors.lastName && (
                                    <p className="text-xs text-red-600 mt-1">{clientErrors.lastName}</p>
                                )}

                                <input
                                    type="tel"
                                    placeholder="Téléphone"
                                    value={newClient.phone}
                                    onChange={(e) =>
                                        setNewClient({...newClient, phone: e.target.value})
                                    }
                                    className="w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {clientErrors.phone && (
                                    <p className="text-xs text-red-600 mt-1">{clientErrors.phone}</p>
                                )}

                                <input
                                    type="email"
                                    placeholder="Email"
                                    value={newClient.email}
                                    onChange={(e) =>
                                        setNewClient({...newClient, email: e.target.value})
                                    }
                                    className="w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {clientErrors.email && (
                                    <p className="text-xs text-red-600 mt-1">{clientErrors.email}</p>
                                )}
                            </div>

                            {clientApiError && (
                                <div
                                    className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                                    {clientApiError}
                                </div>
                            )}

                            <div className="flex justify-end gap-3 mt-6">
                                <button
                                    onClick={() => {
                                        setOpenNewClientModal(false);
                                        setClientErrors({});
                                    }}
                                    className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                                >
                                    Annuler
                                </button>
                                <button
                                    disabled={isSavingClient}
                                    onClick={async () => {
                                        setClientApiError(null);

                                        if (!validateClient()) return;

                                        setIsSavingClient(true);

                                        const payload : Partial<Client> = {
                                            first_name: newClient.firstName.trim(),
                                            last_name: newClient.lastName.trim(),
                                            phone: newClient.phone,
                                            email: newClient.email,
                                            user_id: userId!,
                                        };

                                        try {
                                            const saved = clientToEdit
                                                ? await clientService.update(clientToEdit.id, payload)
                                                : await clientService.create(payload);

                                            setClients(prev =>
                                                clientToEdit
                                                    ? prev.map(c => (c.id === saved.id ? saved : c))
                                                    : [saved, ...prev]
                                            );

                                            setSelectedClient(saved);
                                            setOpenNewClientModal(false);
                                            setClientToEdit(null);
                                            setNewClient({firstName: "", lastName: "", phone: "", email: ""});
                                            setClientErrors({});
                                        } catch (err: any) {
                                            console.error(err);
                                            setClientApiError(
                                                err?.response?.data?.message || "Erreur lors de l'enregistrement du client"
                                            );
                                        } finally {
                                            setIsSavingClient(false);
                                        }
                                    }}
                                    className={`px-5 py-2.5 rounded-lg transition text-white ${
                                        isSavingClient
                                            ? "bg-gray-400 cursor-not-allowed"
                                            : "bg-indigo-600 hover:bg-indigo-700"
                                    }`}
                                >
                                    {isSavingClient ? "Enregistrement..." : "Sauvegarder"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {clientToDelete && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
                            <h3 className="text-lg font-semibold mb-4">
                                Supprimer le client ?
                            </h3>
                            <p className="text-sm text-gray-600 mb-6">
                                {clientToDelete.first_name} {clientToDelete.last_name}
                            </p>
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setClientToDelete(null)}
                                    className="px-4 py-2 bg-gray-100 rounded-lg"
                                >
                                    Annuler
                                </button>
                                <button
                                    onClick={() => {
                                        clientService.delete(clientToDelete.id).then(() => {
                                            setClients(prev =>
                                                prev.filter(c => c.id !== clientToDelete.id)
                                            );
                                            if (selectedClient?.id === clientToDelete.id) {
                                                setSelectedClient(null);
                                            }
                                            setClientToDelete(null);
                                        });
                                    }}
                                    className="px-4 py-2 bg-red-600 text-white rounded-lg"
                                >
                                    Supprimer
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* CHAT */}
                <div
                    className="flex-1 max-w-5xl bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-8">
                        <div className="max-w-3xl mx-auto space-y-6">
                            {messages.map((msg, i) => (
                                <div
                                    key={i}
                                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                                >
                                    <div
                                        className={`max-w-2xl px-6 py-4 rounded-2xl shadow-md break-words ${msg.role === "user"
                                            ? "bg-indigo-600 text-white"
                                            : "bg-gray-50 border border-gray-200 text-gray-800"
                                        }`}
                                    >
                                        <div
                                            className="text-sm leading-relaxed whitespace-pre-wrap break-words"
                                            dangerouslySetInnerHTML={{
                                                __html: msg.content.replace(
                                                    /\*\*(.*?)\*\*/g,
                                                    "<strong class='font-semibold'>$1</strong>"
                                                ),
                                            }}
                                        />

                                        {msg.files && msg.files.length > 0 && (
                                            <div className="mt-4 pt-4 border-t border-gray-300">
                                                <div className="flex items-center gap-2 mb-3 text-gray-800">
                                                    <FileText className="w-4 h-4 text-black"/>
                                                    <span className="text-sm font-medium">
                            Documents générés ({msg.files.length})
                          </span>
                                                </div>
                                                <div className="space-y-3">
                                                    {msg.files.map((f, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="flex items-center justify-between p-3 bg-gray-100 rounded-xl border border-gray-300 hover:bg-gray-200 transition-all"
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                {getFileIcon(f.name, f.type)}
                                                                <div className="min-w-0 flex-1">
                                                                    <div
                                                                        className="font-medium text-black text-sm truncate break-words">
                                                                        {f.name}
                                                                    </div>
                                                                    <div className="text-xs text-gray-600">
                                                                        {getFileTypeLabel(f.type)}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <button
                                                                onClick={() => downloadDocument(f.name)}
                                                                className="p-2 text-gray-700 hover:bg-gray-300 rounded-lg transition flex-shrink-0 ml-2"
                                                            >
                                                                {isDownloading[f.name] ? (
                                                                    <Loader2 className="w-4 h-4 animate-spin"/>
                                                                ) : (
                                                                    <Download className="w-4 h-4"/>
                                                                )}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}

                            <div ref={messagesEndRef}/>
                        </div>

                    </div>

                    <div className="border-t border-gray-200 p-6 bg-gray-50/50">
                        <div className="max-w-3xl mx-auto">
                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                onChange={handleFileChange}
                                accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf"
                            />

                            {file && (
                                <div
                                    className="mb-4 p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        {getFileIcon(file.name)}
                                        <div className="min-w-0">
                                            <p className="font-medium text-gray-900 truncate break-words">
                                                {file.name}
                                            </p>
                                            <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={resetFileInput}
                                        className="p-2 hover:bg-red-50 rounded-lg transition flex-shrink-0 ml-2"
                                    >
                                        <X className="w-5 h-5 text-red-500"/>
                                    </button>
                                </div>
                            )}

                            <div
                                className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 transition-all flex items-center">
                <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => {
                        setInput(e.target.value);
                        adjustTextareaHeight();
                    }}
                    onKeyDown={handleKeyPress}
                    placeholder="Saisir les détails de votre voyage ..."
                    className="flex-1 py-5 pl-6 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 break-words"
                    rows={1}
                    style={{minHeight: "60px", maxHeight: "160px"}}
                />
                                <button
                                    onClick={sendMessage}
                                    disabled={!input.trim() || isLoading}
                                    className={`mx-4 p-3 rounded-xl transition-all ${input.trim() && !isLoading
                                        ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg"
                                        : "bg-gray-300 text-gray-500"
                                    }`}
                                >
                                    <Send size={22}/>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* MAP SECTION */}
                <div className="flex flex-col flex-1 min-h-0">
                    {/*
                    <div className="px-8 py-4">
                        <h3 className="text-sm font-semibold text-gray-700 mb-3">
                            🗺️ Itinéraire détecté
                        </h3>
                    </div>
                    */}
                    <div
                        className="flex-1 min-h-0 relative z-0 bg-white rounded-3xl shadow-xl border border-gray-200 overflow-hidden">
                        <TravelMap locations={mapLocations} autoFit/>
                    </div>
                </div>
            </div>

            {/* Delete Confirmation Modal */}
            {
                deleteCustomer && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
                            <div className="flex items-center gap-3 mb-4">
                                <Trash2 className="w-6 h-6 text-red-500"/>
                                <h3 className="text-lg font-semibold text-gray-900">
                                    Supprimer la réservation ?
                                </h3>
                            </div>
                            <p className="text-sm text-gray-600 mb-6">Cette action est irréversible.</p>
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setDeleteCustomer(null)}
                                    className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                                >
                                    Annuler
                                </button>
                                <button
                                    onClick={deleteConversation}
                                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
                                >
                                    Supprimer
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </>
    );
}