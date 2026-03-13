import React, {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {
    Clock,
    Download,
    File,
    FileIcon,
    FileSpreadsheet,
    FileText,
    Loader2,
    MapPinned,
    Pencil,
    Plus,
    Send,
    Trash2,
    UserRound,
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
import "./TravelAgentInterface.css";

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const getLocaleForLanguage = (language: string) => {
    switch (language) {
        case "English":
            return "en-US";
        case "Espagnol":
            return "es-ES";
        case "Deutsch":
            return "de-DE";
        case "Français":
        default:
            return "fr-FR";
    }
};

const travelAgentTranslations = {
    Français: {
        agentTitle: "Assistant de voyage",
        welcomeMessage: (firstName?: string, lastName?: string) =>
            `Bonjour, je suis votre **Assistant de voyage**.\n\nJe peux vous aider à réserver des billets d'avion, de train ... pour votre client **${firstName || "?"} ${lastName || "?"}** et vous fournir des conseils pour le logement.\n\nQue souhaitez-vous faire aujourd'hui ?`,
        requiredFirstName: "Prénom obligatoire",
        requiredLastName: "Nom obligatoire",
        requiredPhone: "Téléphone obligatoire",
        invalidPhone: "Téléphone invalide",
        requiredEmail: "Email obligatoire",
        invalidEmail: "Email invalide",
        sessionLoaded: "Session chargée",
        sessionNotFound: "Session introuvable.",
        sendError: "Désolé, je rencontre un problème temporaire. Veuillez réessayer.",
        fileNotAvailable: "Le fichier n'est plus disponible. Veuillez le régénérer.",
        loginPrompt: "Veuillez vous connecter pour continuer.",
        newBooking: "Nouvelle réservation",
        noBookings: "Aucune réservation",
        newClient: "Nouveau client",
        clearSelectedClient: "Retirer le client selectionne",
        clientModalTitle: (isEdit: boolean) => (isEdit ? "Mettre à jour le client" : "Créer un client"),
        firstNamePlaceholder: "Prénom",
        lastNamePlaceholder: "Nom",
        phonePlaceholder: "Téléphone",
        emailPlaceholder: "Email",
        cancel: "Annuler",
        save: "Sauvegarder",
        saving: "Enregistrement...",
        clientSaveError: "Erreur lors de l'enregistrement du client",
        deleteClientTitle: "Supprimer le client ?",
        deleteBookingTitle: "Supprimer la réservation ?",
        deleteBookingWarning: "Cette action est irréversible.",
        delete: "Supprimer",
        generatedDocuments: (count: number) => `Documents générés (${count})`,
        tripDetailsPlaceholder: "Saisir les détails de votre voyage ...",
        fileTypeWord: "Document Word",
        fileTypePdf: "PDF",
        fileTypeSpreadsheet: "Tableur",
        fileTypeText: "Texte",
        fileTypeRichText: "Texte enrichi",
        fileTypeDocument: "Document"
    },
    English: {
        agentTitle: "Travel assistant",
        welcomeMessage: (firstName?: string, lastName?: string) =>
            `Hello, I am your **travel assistant**.\n\nI can help you book flights, trains ... for your client **${firstName || "?"} ${lastName || "?"}** and provide accommodation advice.\n\nWhat would you like to do today?`,
        requiredFirstName: "First name is required",
        requiredLastName: "Last name is required",
        requiredPhone: "Phone number is required",
        invalidPhone: "Invalid phone number",
        requiredEmail: "Email is required",
        invalidEmail: "Invalid email",
        sessionLoaded: "Session loaded",
        sessionNotFound: "Session not found.",
        sendError: "Sorry, I'm experiencing a temporary issue. Please try again.",
        fileNotAvailable: "The file is no longer available. Please regenerate it.",
        loginPrompt: "Please log in to continue.",
        newBooking: "New booking",
        noBookings: "No bookings",
        newClient: "New client",
        clearSelectedClient: "Remove selected client",
        clientModalTitle: (isEdit: boolean) => (isEdit ? "Update client" : "Create client"),
        firstNamePlaceholder: "First name",
        lastNamePlaceholder: "Last name",
        phonePlaceholder: "Phone",
        emailPlaceholder: "Email",
        cancel: "Cancel",
        save: "Save",
        saving: "Saving...",
        clientSaveError: "Error while saving the client",
        deleteClientTitle: "Delete the client?",
        deleteBookingTitle: "Delete the booking?",
        deleteBookingWarning: "This action is irreversible.",
        delete: "Delete",
        generatedDocuments: (count: number) => `Generated documents (${count})`,
        tripDetailsPlaceholder: "Enter your trip details ...",
        fileTypeWord: "Word document",
        fileTypePdf: "PDF",
        fileTypeSpreadsheet: "Spreadsheet",
        fileTypeText: "Text",
        fileTypeRichText: "Rich text",
        fileTypeDocument: "Document"
    },
    Espagnol: {
        agentTitle: "Asistente de viajes",
        welcomeMessage: (firstName?: string, lastName?: string) =>
            `Hola, soy su **asistente de viajes**.\n\nPuedo ayudarle a reservar vuelos, trenes ... para su cliente **${firstName || "?"} ${lastName || "?"}** y darle consejos sobre alojamiento.\n\n¿Qué le gustaría hacer hoy?`,
        requiredFirstName: "El nombre es obligatorio",
        requiredLastName: "El apellido es obligatorio",
        requiredPhone: "El teléfono es obligatorio",
        invalidPhone: "Teléfono inválido",
        requiredEmail: "El email es obligatorio",
        invalidEmail: "Email inválido",
        sessionLoaded: "Sesión cargada",
        sessionNotFound: "Sesión no encontrada.",
        sendError: "Lo siento, tengo un problema temporal. Inténtelo de nuevo.",
        fileNotAvailable: "El archivo ya no está disponible. Vuelva a generarlo.",
        loginPrompt: "Por favor, inicie sesión para continuar.",
        newBooking: "Nueva reserva",
        noBookings: "Sin reservas",
        newClient: "Nuevo cliente",
        clearSelectedClient: "Quitar cliente seleccionado",
        clientModalTitle: (isEdit: boolean) => (isEdit ? "Actualizar cliente" : "Crear cliente"),
        firstNamePlaceholder: "Nombre",
        lastNamePlaceholder: "Apellido",
        phonePlaceholder: "Teléfono",
        emailPlaceholder: "Email",
        cancel: "Cancelar",
        save: "Guardar",
        saving: "Guardando...",
        clientSaveError: "Error al guardar el cliente",
        deleteClientTitle: "¿Eliminar al cliente?",
        deleteBookingTitle: "¿Eliminar la reserva?",
        deleteBookingWarning: "Esta acción es irreversible.",
        delete: "Eliminar",
        generatedDocuments: (count: number) => `Documentos generados (${count})`,
        tripDetailsPlaceholder: "Ingrese los detalles de su viaje ...",
        fileTypeWord: "Documento Word",
        fileTypePdf: "PDF",
        fileTypeSpreadsheet: "Hoja de cálculo",
        fileTypeText: "Texto",
        fileTypeRichText: "Texto enriquecido",
        fileTypeDocument: "Documento"
    },
    Deutsch: {
        agentTitle: "Reiseassistent",
        welcomeMessage: (firstName?: string, lastName?: string) =>
            `Hallo, ich bin Ihr **Reiseassistent**.\n\nIch kann Ihnen helfen, Flug- und Zugtickets ... für Ihren Kunden **${firstName || "?"} ${lastName || "?"}** zu buchen und Ihnen Unterkunftstipps geben.\n\nWas möchten Sie heute tun?`,
        requiredFirstName: "Vorname ist erforderlich",
        requiredLastName: "Nachname ist erforderlich",
        requiredPhone: "Telefonnummer ist erforderlich",
        invalidPhone: "Ungültige Telefonnummer",
        requiredEmail: "E-Mail ist erforderlich",
        invalidEmail: "Ungültige E-Mail",
        sessionLoaded: "Sitzung geladen",
        sessionNotFound: "Sitzung nicht gefunden.",
        sendError: "Entschuldigung, es gibt ein temporäres Problem. Bitte versuchen Sie es erneut.",
        fileNotAvailable: "Die Datei ist nicht mehr verfügbar. Bitte neu erstellen.",
        loginPrompt: "Bitte melden Sie sich an, um fortzufahren.",
        newBooking: "Neue Buchung",
        noBookings: "Keine Buchungen",
        newClient: "Neuer Kunde",
        clearSelectedClient: "Ausgewahlten Kunden entfernen",
        clientModalTitle: (isEdit: boolean) => (isEdit ? "Kunde aktualisieren" : "Kunden erstellen"),
        firstNamePlaceholder: "Vorname",
        lastNamePlaceholder: "Nachname",
        phonePlaceholder: "Telefon",
        emailPlaceholder: "E-Mail",
        cancel: "Abbrechen",
        save: "Speichern",
        saving: "Speichern...",
        clientSaveError: "Fehler beim Speichern des Kunden",
        deleteClientTitle: "Kunden löschen?",
        deleteBookingTitle: "Buchung löschen?",
        deleteBookingWarning: "Diese Aktion ist unwiderruflich.",
        delete: "Löschen",
        generatedDocuments: (count: number) => `Erstellte Dokumente (${count})`,
        tripDetailsPlaceholder: "Geben Sie die Reisedetails ein ...",
        fileTypeWord: "Word-Dokument",
        fileTypePdf: "PDF",
        fileTypeSpreadsheet: "Tabelle",
        fileTypeText: "Text",
        fileTypeRichText: "Rich Text",
        fileTypeDocument: "Dokument"
    }
};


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

const getFileTypeLabel = (type: string, t: (typeof travelAgentTranslations)["Français"]): string => {
    switch (type) {
        case "docx":
        case "doc":
            return t.fileTypeWord;
        case "pdf":
            return t.fileTypePdf;
        case "xlsx":
        case "xls":
        case "csv":
            return t.fileTypeSpreadsheet;
        case "txt":
            return t.fileTypeText;
        case "rtf":
            return t.fileTypeRichText;
        default:
            return t.fileTypeDocument;
    }
};

const formatFileSize = (bytes: number): string => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatDateShort = (dateString: string, locale: string) => {
    return new Intl.DateTimeFormat(locale, {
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
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = useMemo(
        () =>
            travelAgentTranslations[currentLanguage as keyof typeof travelAgentTranslations] ||
            travelAgentTranslations.Français,
        [currentLanguage]
    );
    const locale = useMemo(() => getLocaleForLanguage(currentLanguage), [currentLanguage]);

    const [clients, setClients] = useState<Client[]>([]);

    const [selectedClient, setSelectedClient] = useState<Client | null>(null);

    const welcome_msg = t.welcomeMessage(
        selectedClient?.first_name,
        selectedClient?.last_name
    );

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

        if (!newClient.firstName.trim()) errors.firstName = t.requiredFirstName;
        if (!newClient.lastName.trim()) errors.lastName = t.requiredLastName;

        if (!newClient.phone) {
            errors.phone = t.requiredPhone;
        } else if (newClient.phone.length < 6) {
            errors.phone = t.invalidPhone;
        }

        if (!newClient.email) {
            errors.email = t.requiredEmail;
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newClient.email)) {
            errors.email = t.invalidEmail;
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
                    : [{role: "assistant", content: t.sessionLoaded, timestamp: new Date()}]
            );
            setBookingId(id);
        } catch (error) {
            console.error("Failed to load conversation:", error);
            setMessages([
                {role: "assistant", content: t.sessionNotFound, timestamp: new Date()},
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
                        content: t.sendError,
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
            alert(t.fileNotAvailable);
        } finally {
            setIsDownloading((prev) => ({...prev, [filename]: false}));
        }
    };

    // ============================================
    // UI Helpers
    // ============================================

    const resetToNewConversation = (clientOverride?: Client | null) => {
        const activeClient = clientOverride !== undefined ? clientOverride : selectedClient;
        setBookingId(null);
        setSelectedBooking("new");
        setMessages([
            {
                role: "assistant",
                content: t.welcomeMessage(
                    activeClient?.first_name,
                    activeClient?.last_name
                ),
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

    const selectedBookingTitle = useMemo(() => {
        if (selectedBooking === "new") return t.newBooking;
        return bookings.find((conv) => conv.id === selectedBooking)?.title || t.newBooking;
    }, [bookings, selectedBooking, t]);

    // ============================================
    // Render
    // ============================================

    if (!isAuthenticated) {
        return (
            <div className="h-screen bg-gray-100 flex items-center justify-center">
                <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
                    <FileText className="w-16 h-16 text-indigo-600 mx-auto mb-4"/>
                    <h2 className="text-xl font-semibold text-gray-900 mb-2">
                        {t.agentTitle}
                    </h2>
                    <p className="text-gray-600">{t.loginPrompt}</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <div className="travel-root-frame">
                <div className="travel-dialog-orbit">
                    <aside className="travel-sidebar">
                        <div className="travel-sidebar-section">
                            <button
                                onClick={resetToNewConversation}
                                className="travel-primary-btn"
                            >
                                <Plus size={18}/> {t.newBooking}
                            </button>
                        </div>

                        <div className="travel-sidebar-scroll">
                            {bookings.map((conv) => (
                                <div
                                    key={conv.id}
                                    onClick={() => loadConversation(conv.id)}
                                    className={`travel-list-card ${selectedBooking === conv.id ? "is-active" : ""}`}
                                >
                                    <button
                                        onClick={(e) => confirmDelete(conv.id, e)}
                                        className="travel-list-card-delete"
                                    >
                                        <Trash2 size={15}/>
                                    </button>
                                    <div className="travel-list-card-row">
                                        <FileText className="travel-list-card-icon" size={16}/>
                                        <div className="travel-list-card-meta">
                                            <p className="travel-list-card-title">{conv.title}</p>
                                            <p className="travel-list-card-subtitle">
                                                {conv.document_type || conv.stage}
                                            </p>
                                            <p className="travel-list-card-time">
                                                <Clock size={11}/> {formatDateShort(conv.updated_at, locale)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {bookings.length === 0 && (
                                <p className="travel-empty-copy">{t.noBookings}</p>
                            )}
                        </div>

                        <div className="travel-sidebar-section travel-sidebar-section-divider">
                            <button
                                onClick={() => {
                                    setOpenNewClientModal(true);
                                    console.log("Nouveau client");
                                }}
                                className="travel-primary-btn"
                            >
                                <Plus size={18}/> {t.newClient}
                            </button>
                        </div>

                        <div className="travel-sidebar-scroll travel-sidebar-scroll-clients">
                            {clients.map((client) => (
                                <div
                                    key={client.id}
                                    onClick={() => {
                                        const nextSelectedClient =
                                            selectedClient?.id === client.id ? null : client;
                                        setSelectedClient(nextSelectedClient);
                                        resetToNewConversation(nextSelectedClient);
                                    }}
                                    className={`travel-client-card ${selectedClient?.id === client.id ? "is-active" : ""}`}
                                >
                                    <div className="travel-client-card-actions">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setClientToEdit(client);
                                            }}
                                            className="travel-client-action"
                                        >
                                            <Pencil size={14}/>
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setClientToDelete(client);
                                            }}
                                            className="travel-client-action travel-client-action-danger"
                                        >
                                            <Trash2 size={14}/>
                                        </button>
                                    </div>

                                    <p className="travel-client-name">
                                        {client.first_name} {client.last_name}
                                    </p>
                                    <p className="travel-client-contact">
                                        {client.phone || client.email}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </aside>

                    {openNewClientModal && (
                        <div className="travel-modal-backdrop">
                            <div className="travel-modal-card">
                                <h3 className="travel-modal-title">
                                    {t.clientModalTitle(!!clientToEdit)}
                                </h3>

                                <div className="travel-modal-fields">
                                    <input
                                        type="text"
                                        placeholder={t.firstNamePlaceholder}
                                        value={newClient.firstName}
                                        onChange={(e) =>
                                            setNewClient({...newClient, firstName: e.target.value})
                                        }
                                        className="travel-modal-input"
                                    />
                                    {clientErrors.firstName && (
                                        <p className="text-xs text-red-600 mt-1">{clientErrors.firstName}</p>
                                    )}

                                    <input
                                        type="text"
                                        placeholder={t.lastNamePlaceholder}
                                        value={newClient.lastName}
                                        onChange={(e) =>
                                            setNewClient({...newClient, lastName: e.target.value})
                                        }
                                        className="travel-modal-input"
                                    />
                                    {clientErrors.lastName && (
                                        <p className="text-xs text-red-600 mt-1">{clientErrors.lastName}</p>
                                    )}

                                    <input
                                        type="tel"
                                        placeholder={t.phonePlaceholder}
                                        value={newClient.phone}
                                        onChange={(e) =>
                                            setNewClient({...newClient, phone: e.target.value})
                                        }
                                        className="travel-modal-input"
                                    />
                                    {clientErrors.phone && (
                                        <p className="text-xs text-red-600 mt-1">{clientErrors.phone}</p>
                                    )}

                                    <input
                                        type="email"
                                        placeholder={t.emailPlaceholder}
                                        value={newClient.email}
                                        onChange={(e) =>
                                            setNewClient({...newClient, email: e.target.value})
                                        }
                                        className="travel-modal-input"
                                    />
                                    {clientErrors.email && (
                                        <p className="text-xs text-red-600 mt-1">{clientErrors.email}</p>
                                    )}
                                </div>

                                {clientApiError && (
                                    <div className="travel-modal-error">
                                        {clientApiError}
                                    </div>
                                )}

                                <div className="travel-modal-actions">
                                    <button
                                        onClick={() => {
                                            setOpenNewClientModal(false);
                                            setClientErrors({});
                                        }}
                                        className="travel-modal-btn travel-modal-btn-secondary"
                                    >
                                        {t.cancel}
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
                                                    err?.response?.data?.message || t.clientSaveError
                                                );
                                            } finally {
                                                setIsSavingClient(false);
                                            }
                                        }}
                                        className={`travel-modal-btn travel-modal-btn-primary ${
                                            isSavingClient
                                                ? "travel-modal-btn-disabled"
                                                : ""
                                        }`}
                                    >
                                        {isSavingClient ? t.saving : t.save}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {clientToDelete && (
                        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[2000]">
                            <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
                                <h3 className="text-lg font-semibold mb-4">
                                    {t.deleteClientTitle}
                                </h3>
                                <p className="text-sm text-gray-600 mb-6">
                                    {clientToDelete.first_name} {clientToDelete.last_name}
                                </p>
                                <div className="flex justify-end gap-3">
                                    <button
                                        onClick={() => setClientToDelete(null)}
                                        className="px-4 py-2 bg-gray-100 rounded-lg"
                                    >
                                        {t.cancel}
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
                                        {t.delete}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="travel-shell-hub">
                        <div className="travel-main-pane">
                            <div className="travel-topbar">
                                <div className="travel-topbar-grid">
                                    <div className="travel-topbar-left">
                                        <div className="travel-brand-title">{t.agentTitle}</div>
                                    </div>

                                    <div className="travel-topbar-center">
                                        <div className="travel-session-title">{selectedBookingTitle}</div>
                                    </div>

                                    <div className="travel-topbar-actions">
                                        <button
                                            className="travel-topbar-iconbtn"
                                            onClick={resetToNewConversation}
                                            type="button"
                                            title={t.newBooking}
                                        >
                                            <Plus size={18}/>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="travel-scroll-region">
                                <div className="travel-thread-stack">
                                    {messages.map((msg, i) => (
                                        <div
                                            key={i}
                                            className={`travel-message-lane ${msg.role === "user" ? "travel-message-lane-user" : "travel-message-lane-agent"}`}
                                        >
                                            <div className={`travel-message-payload ${msg.role === "user" ? "travel-message-payload-user" : ""}`}>
                                                <div className={`travel-avatar-shell ${msg.role === "user" ? "travel-avatar-shell-user" : "travel-avatar-shell-agent"}`}>
                                                    {msg.role === "user" ? <UserRound size={16}/> : <MapPinned size={16}/>}
                                                </div>

                                                <div className="travel-bubble-wrap">
                                                    <div className={`travel-bubble ${msg.role === "user" ? "travel-bubble-user" : "travel-bubble-agent"}`}>
                                                        <div
                                                            className="travel-bubble-content"
                                                            dangerouslySetInnerHTML={{
                                                                __html: msg.content.replace(
                                                                    /\*\*(.*?)\*\*/g,
                                                                    "<strong>$1</strong>"
                                                                ),
                                                            }}
                                                        />

                                                        {msg.files && msg.files.length > 0 && (
                                                            <div className="travel-files-block">
                                                                <div className="travel-files-title">
                                                                    <FileText className="w-4 h-4"/>
                                                                    <span>{t.generatedDocuments(msg.files.length)}</span>
                                                                </div>

                                                                <div className="travel-files-list">
                                                                    {msg.files.map((f, idx) => (
                                                                        <div key={idx} className="travel-file-row">
                                                                            <div className="travel-file-left">
                                                                                {getFileIcon(f.name, f.type)}
                                                                                <div className="travel-file-meta">
                                                                                    <div className="travel-file-name">{f.name}</div>
                                                                                    <div className="travel-file-type">
                                                                                        {getFileTypeLabel(f.type, t)}
                                                                                    </div>
                                                                                </div>
                                                                            </div>

                                                                            <button
                                                                                onClick={() => downloadDocument(f.name)}
                                                                                className="travel-file-download"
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
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div ref={messagesEndRef}/>
                            </div>

                            <div className="travel-input-shell">
                                {selectedClient && (
                                    <div className="travel-input-client-pill-row">
                                        <div className="travel-client-pill">
                                            <UserRound size={14}/>
                                            <span className="travel-client-pill-name">
                                                {selectedClient.first_name} {selectedClient.last_name}
                                            </span>
                                            <button
                                                type="button"
                                                className="travel-client-pill-remove"
                                                onClick={() => setSelectedClient(null)}
                                                aria-label={t.clearSelectedClient}
                                                title={t.clearSelectedClient}
                                            >
                                                <X size={12}/>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    className="hidden"
                                    onChange={handleFileChange}
                                    accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf"
                                />

                                {file && (
                                    <div className="travel-upload-card">
                                        <div className="travel-upload-left">
                                            {getFileIcon(file.name)}
                                            <div className="travel-upload-meta">
                                                <p className="travel-upload-name">{file.name}</p>
                                                <p className="travel-upload-size">{formatFileSize(file.size)}</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={resetFileInput}
                                            className="travel-upload-remove"
                                        >
                                            <X className="w-4 h-4"/>
                                        </button>
                                    </div>
                                )}

                                <div className="travel-input-row">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={(e) => {
                                            setInput(e.target.value);
                                            adjustTextareaHeight();
                                        }}
                                        onKeyDown={handleKeyPress}
                                        placeholder={t.tripDetailsPlaceholder}
                                        className="travel-input-textarea"
                                        rows={1}
                                        style={{minHeight: "56px", maxHeight: "160px"}}
                                    />
                                    <button
                                        onClick={sendMessage}
                                        disabled={!input.trim() || isLoading}
                                        className="travel-send-orb"
                                    >
                                        <Send size={18}/>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="travel-map-pane">
                        <div className="travel-map-pane-header">
                            <MapPinned size={16}/>
                            <span>{t.agentTitle}</span>
                        </div>
                        <div className="travel-map-card">
                            <TravelMap locations={mapLocations} autoFit/>
                        </div>
                    </div>
                </div>
            </div>
            {/* Delete Confirmation Modal */}
            {
                deleteCustomer && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[2000]">
                        <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
                            <div className="flex items-center gap-3 mb-4">
                                <Trash2 className="w-6 h-6 text-red-500"/>
                                <h3 className="text-lg font-semibold text-gray-900">
                                    {t.deleteBookingTitle}
                                </h3>
                            </div>
                            <p className="text-sm text-gray-600 mb-6">{t.deleteBookingWarning}</p>
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setDeleteCustomer(null)}
                                    className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                                >
                                    {t.cancel}
                                </button>
                                <button
                                    onClick={deleteConversation}
                                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
                                >
                                    {t.delete}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </>
    );
}
