import React, {
    useState,
    useRef,
    useEffect,
    ChangeEvent,
    DragEvent,
} from "react";
import {translateText, translateFiles, translateDocxFile} from "../../api/translate";
import type {TranslatePayload} from "../../api/translate";
import html2pdf from "html2pdf.js";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import GlossaryModal from "./GlossaryModal";
import HistoryModal from "./HistoryModal";
import { BookOpen, FileDown, History, PlusCircle } from "lucide-react";
import "./translate.css";

type Option = { value: string; label: string; disabled?: boolean };

type CustomSelectProps = {
    value: string;
    onChange: (val: string) => void;
    options: Option[];
    className?: string;
    placeholder?: string;
};

const CustomSelect: React.FC<CustomSelectProps> = ({
                                                       value,
                                                       onChange,
                                                       options,
                                                       className,
                                                       placeholder,
                                                   }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selectRef = useRef<HTMLDivElement | null>(null);

    const selectedOption = options.find((opt) => opt.value === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsOpen(false);
            if ((e.key === "Enter" || e.key === " ") && document.activeElement && selectRef.current?.contains(document.activeElement)) {
                setIsOpen((s) => !s);
                e.preventDefault();
            }
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && isOpen) {
                e.preventDefault();
                const enabled = options.filter((o) => !o.disabled);
                const idx = enabled.findIndex((o) => o.value === value);
                let nextIdx = idx;
                if (e.key === "ArrowDown") nextIdx = idx < enabled.length - 1 ? idx + 1 : 0;
                if (e.key === "ArrowUp") nextIdx = idx > 0 ? idx - 1 : enabled.length - 1;
                if (enabled[nextIdx]) {
                    onChange(enabled[nextIdx].value);
                }
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, options, value, onChange]);

    const handleSelect = (optionValue: string, disabled?: boolean) => {
        if (disabled) return;
        onChange(optionValue);
        setIsOpen(false);
    };

    return (
        <div
            ref={selectRef}
            className={`modern-select-wrapper2 ${className || ""} ${isOpen ? "open" : ""}`}
            tabIndex={0}
            role="combobox"
            aria-expanded={isOpen}
            aria-haspopup="listbox"
        >
            <div
                className="modern-select-display"
                onClick={() => setIsOpen((s) => !s)}
                role="button"
                aria-label="Open language selector"
            >
        <span className={selectedOption?.value ? "modern-select-text" : "modern-select-placeholder"}>
          {selectedOption?.label || placeholder || "Select..."}
        </span>
            </div>

            {isOpen && (
                <div className="modern-select-dropdown2" role="listbox">
                    {options.map((option) => (
                        <div
                            key={option.value}
                            className={`modern-select-option ${option.value === value ? "selected" : ""} ${
                                option.disabled ? "disabled" : ""
                            }`}
                            onClick={() => handleSelect(option.value, option.disabled)}
                            role="option"
                            aria-selected={option.value === value}
                        >
                            {option.label}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const TranslatorInterface: React.FC = () => {
    const [sourceLang, setSourceLang] = useState("auto");
    const [targetLang, setTargetLang] = useState("fr");
    const [sourceText, setSourceText] = useState("");
    const [translatedText, setTranslatedText] = useState("");
    const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalDragOver, setModalDragOver] = useState(false);

    // Glossary + history + DOCX export state
    const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [docxLoading, setDocxLoading] = useState(false);
    const [glossaryAppliedCount, setGlossaryAppliedCount] = useState<number | null>(null);
    const [restoredFromHistory, setRestoredFromHistory] = useState(false);
    // Use the shared Keycloak context — it resolves user_id (custom claim
    // first, sub fallback) the same way the rest of the app does, and stays
    // in sync once Keycloak finishes hydrating after navigation.
    const { userId: ctxUserId } = useKeycloakUser();
    const userId: string = ctxUserId || "";
    const getUserId = (): string => userId;

    const modalFileInputRef = useRef<HTMLInputElement>(null);
    const directFileInputRef = useRef<HTMLInputElement>(null);
    const leftPanelRef = useRef<HTMLDivElement>(null);
    const skipNextAutoTranslateRef = useRef(false);

    // === GESTION DE LA LANGUE ===
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    // Traductions globales
    const translations = {
        Français: {
            title: "Traducteur IA",
            subtitle: "Traduction texte",
            detectLang: "Détecter la langue",
            selectLang: "Sélectionner la langue",
            translateBtn: "Traduire",
            translating: "Traduction...",
            placeholderInput: "Entrez votre texte ici...",
            placeholderOutput: "La traduction apparaîtra ici...",
            uploadLink: "charger un fichier",
            modalTitle: "Télécharger un fichier à traduire",
            modalDropText: "Glissez un fichier ici ou",
            modalClickLink: "Cliquez pour parcourir",
            modalHint: "Formats supportés : PDF, Word, Excel, PPT, TXT",
            cancelBtn: "Annuler",
            continueBtn: "Continuer",
            downloadPDF: "PDF",
            copyBtn: "Copier",
            copiedMsg: "Copié !",
            charCounter: "/5000",
            addText: "Ajouter du texte à traduire ou",
            disclaimerTitle: "Traductions générées par IA",
            disclaimer: "Les traductions sont produites par intelligence artificielle et visent à restituer au mieux le sens du texte original. Certaines nuances linguistiques, culturelles ou contextuelles peuvent ne pas être parfaitement interprétées. Une relecture humaine est recommandée pour les contenus sensibles ou à fort enjeu."
        },
        English: {
            title: "AI Translator",
            subtitle: "Text translation",
            detectLang: "Detect language",
            selectLang: "Select language",
            translateBtn: "Translate",
            translating: "Translating...",
            placeholderInput: "Enter your text here...",
            placeholderOutput: "The translation will appear here...",
            uploadLink: "upload a file",
            modalTitle: "Upload a file to translate",
            modalDropText: "Drag a file here or",
            modalClickLink: "Click to browse",
            modalHint: "Supported formats: PDF, Word, Excel, PPT, TXT",
            cancelBtn: "Cancel",
            continueBtn: "Continue",
            downloadPDF: "PDF",
            copyBtn: "Copy",
            copiedMsg: "Copied!",
            charCounter: "/5000",
            addText: "Add text to translate or",
            disclaimerTitle: "AI-generated translations",
            disclaimer: "Translations are produced by artificial intelligence and aim to convey the meaning of the original text as accurately as possible. Some linguistic, cultural or contextual nuances may not be perfectly captured. A human review is recommended for sensitive or high-stakes content."
        },
        Espagnol: {
            title: "Traductor IA",
            subtitle: "Traducción de texto",
            detectLang: "Detectar idioma",
            selectLang: "Seleccionar idioma",
            translateBtn: "Traducir",
            translating: "Traduciendo...",
            placeholderInput: "Ingrese su texto aquí...",
            placeholderOutput: "La traducción aparecerá aquí...",
            uploadLink: "cargar un archivo",
            modalTitle: "Subir un archivo para traducir",
            modalDropText: "Arrastra un archivo aquí o",
            modalClickLink: "Haz clic para buscar",
            modalHint: "Formatos soportados: PDF, Word, Excel, PPT, TXT",
            cancelBtn: "Cancelar",
            continueBtn: "Continuar",
            downloadPDF: "PDF",
            copyBtn: "Copiar",
            copiedMsg: "¡Copiado!",
            charCounter: "/5000",
            addText: "Añadir texto para traducir o",
            disclaimerTitle: "Traducciones generadas por IA",
            disclaimer: "Las traducciones son producidas por inteligencia artificial y pretenden reflejar lo más fielmente posible el sentido del texto original. Ciertos matices lingüísticos, culturales o contextuales pueden no interpretarse con total precisión. Se recomienda una revisión humana para contenidos sensibles o de alta importancia."
        },
        Deutsch: {
            title: "KI-Übersetzer",
            subtitle: "Textübersetzung",
            detectLang: "Sprache erkennen",
            selectLang: "Sprache auswählen",
            translateBtn: "Übersetzen",
            translating: "Übersetze...",
            placeholderInput: "Geben Sie Ihren Text hier ein...",
            placeholderOutput: "Die Übersetzung erscheint hier...",
            uploadLink: "eine Datei hochladen",
            modalTitle: "Datei zum Übersetzen hochladen",
            modalDropText: "Datei hierher ziehen oder",
            modalClickLink: "Klicken zum Durchsuchen",
            modalHint: "Unterstützte Formate: PDF, Word, Excel, PPT, TXT",
            cancelBtn: "Abbrechen",
            continueBtn: "Weiter",
            downloadPDF: "PDF",
            copyBtn: "Kopieren",
            copiedMsg: "Kopiert!",
            charCounter: "/5000",
            addText: "Text zum Übersetzen hinzufügen oder",
            disclaimerTitle: "KI-generierte Übersetzungen",
            disclaimer: "Die Übersetzungen werden durch künstliche Intelligenz erstellt und sollen den Sinn des Originaltexts möglichst genau wiedergeben. Bestimmte sprachliche, kulturelle oder kontextbezogene Nuancen können nicht immer perfekt erfasst werden. Für sensible oder besonders wichtige Inhalte wird eine menschliche Überprüfung empfohlen."
        },
    };

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    // Écoute du changement de langue
    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    // === NOMS DES LANGUES DANS LES SELECTS (traduits) ===
    const languageNames = {
        Français: {
            auto: "Détecter la langue",
            fr: "Français",
            en: "Anglais",
            ar: "Arabe",
            es: "Espagnol",
            de: "Allemand",
            it: "Italien",
            zh: "Chinois",
            ja: "Japonais",
        },
        English: {
            auto: "Detect language",
            fr: "French",
            en: "English",
            ar: "Arabic",
            es: "Spanish",
            de: "German",
            it: "Italian",
            zh: "Chinese",
            ja: "Japanese",
        },
        Espagnol: {
            auto: "Detectar idioma",
            fr: "Francés",
            en: "Inglés",
            ar: "Árabe",
            es: "Español",
            de: "Alemán",
            it: "Italiano",
            zh: "Chino",
            ja: "Japonés",
        },
        Deutsch: {
            auto: "Sprache erkennen",
            fr: "Französisch",
            en: "Englisch",
            ar: "Arabisch",
            es: "Spanisch",
            de: "Deutsch",
            it: "Italienisch",
            zh: "Chinesisch",
            ja: "Japanisch",
        },
    };

    const langNames = languageNames[currentLanguage as keyof typeof languageNames] || languageNames.Français;

    const sourceOptions: Option[] = [
        {value: "auto", label: langNames.auto},
        {value: "fr", label: langNames.fr},
        {value: "en", label: langNames.en},
        {value: "ar", label: langNames.ar},
        {value: "es", label: langNames.es},
        {value: "de", label: langNames.de},
        {value: "it", label: langNames.it},
        {value: "zh", label: langNames.zh},
        {value: "ja", label: langNames.ja},
    ];

    const targetOptions: Option[] = [
        {value: "fr", label: langNames.fr},
        {value: "en", label: langNames.en},
        {value: "ar", label: langNames.ar},
        {value: "es", label: langNames.es},
        {value: "de", label: langNames.de},
        {value: "it", label: langNames.it},
        {value: "zh", label: langNames.zh},
        {value: "ja", label: langNames.ja},
    ];

    // === GESTION DES FICHIERS ET TRADUCTION ===
    const openModal = (e: React.MouseEvent | React.KeyboardEvent) => {
        e.stopPropagation();
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setModalDragOver(false);
    };

    const handleFileSelect = (file: File | null) => {
        if (file) {
            setRestoredFromHistory(false);
            skipNextAutoTranslateRef.current = false;
            setUploadedFiles([file]);
            setSourceText("");
            setTranslatedText("");
            setGlossaryAppliedCount(null);
            closeModal();
        }
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        handleFileSelect(file || null);
    };

    const handlePanelDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        leftPanelRef.current?.classList.add("drag-over");
    };
    const handlePanelDragLeave = () => leftPanelRef.current?.classList.remove("drag-over");
    const handlePanelDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        leftPanelRef.current?.classList.remove("drag-over");
        const file = e.dataTransfer.files?.[0];
        handleFileSelect(file || null);
    };

    const handleModalDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setModalDragOver(true);
    };
    const handleModalDragLeave = () => setModalDragOver(false);
    const handleModalDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setModalDragOver(false);
        const file = e.dataTransfer.files?.[0];
        handleFileSelect(file || null);
    };

    const removeFile = (e: React.MouseEvent) => {
        e.stopPropagation();
        setRestoredFromHistory(false);
        setUploadedFiles([]);
        setTranslatedText("");
        setGlossaryAppliedCount(null);
    };

    const swapLanguages = () => {
        setRestoredFromHistory(false);
        skipNextAutoTranslateRef.current = false;
        if (sourceLang === "auto") {
            setSourceLang(targetLang);
            setTargetLang("auto");
        } else {
            setSourceLang(targetLang);
            setTargetLang(sourceLang);
        }
    };

    const handleSourceTextChange = (value: string) => {
        setRestoredFromHistory(false);
        skipNextAutoTranslateRef.current = false;
        setSourceText(value);
    };

    const handleSourceLangChange = (value: string) => {
        setRestoredFromHistory(false);
        skipNextAutoTranslateRef.current = false;
        setSourceLang(value);
    };

    const handleTargetLangChange = (value: string) => {
        setRestoredFromHistory(false);
        skipNextAutoTranslateRef.current = false;
        setTargetLang(value);
    };

    const resetTranslation = () => {
        skipNextAutoTranslateRef.current = false;
        setRestoredFromHistory(false);
        setSourceText("");
        setTranslatedText("");
        setUploadedFiles([]);
        setGlossaryAppliedCount(null);
        setCopied(false);
        setDocxLoading(false);
        if (directFileInputRef.current) directFileInputRef.current.value = "";
        if (modalFileInputRef.current) modalFileInputRef.current.value = "";
    };

    // === COPIER LE TEXTE TRADUIT ===
    const copyToClipboard = async () => {
        if (!translatedText) return;
        
        try {
            await navigator.clipboard.writeText(translatedText);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error("Erreur lors de la copie:", err);
        }
    };

    // === TRADUCTION AUTOMATIQUE ===
    useEffect(() => {
        const translateAutomatically = async () => {
            if (skipNextAutoTranslateRef.current) {
                skipNextAutoTranslateRef.current = false;
                return;
            }

            if (!sourceText.trim() && uploadedFiles.length === 0) {
                setTranslatedText("");
                setGlossaryAppliedCount(null);
                return;
            }

            if (loading) return;

            setLoading(true);

            try {
                let result;
                const uid = getUserId() || userId || undefined;
                if (uploadedFiles.length > 0 && !sourceText.trim()) {
                    result = await translateFiles(uploadedFiles, {
                        source_lang: sourceLang === "auto" ? undefined : sourceLang,
                        target_lang: targetLang,
                        workspace_id: null,
                        user_id: uid,
                    });
                } else {
                    const payload: TranslatePayload = {
                        text: sourceText,
                        source_lang: sourceLang === "auto" ? undefined : sourceLang,
                        target_lang: targetLang,
                        workspace_id: null,
                        user_id: uid,
                    };
                    result = await translateText(payload);
                }
                setGlossaryAppliedCount((result as any)?.glossary_applied ?? null);

                const clean = (result.translated || "")
                    .replace(/(\*\*|__)(.*?)\1/g, "$2")
                    .replace(/(\*|_)(.*?)\1/g, "$2")
                    .replace(/`{1,3}([^`]+)`{1,3}/g, "$1")
                    .replace(/^#+\s*(.*)$/gm, "$1")
                    .replace(/^\s*[-*+]\s+/gm, "")
                    .replace(/^\s*\d+\.\s+/gm, "")
                    .replace(/!\[.*?\]\(.*?\)/g, "")
                    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1")
                    .trim();

                setTranslatedText(clean);
            } catch (err: any) {
                console.error("Erreur de traduction automatique:", err);
            } finally {
                setLoading(false);
            }
        };

        const timeoutId = setTimeout(() => {
            translateAutomatically();
        }, 500);

        return () => clearTimeout(timeoutId);
    }, [sourceText, uploadedFiles, sourceLang, targetLang]);

    // Bouton Traduire conservé mais pas nécessaire (on peut le cacher si voulu)
    const handleTranslate = async () => {
        // Déjà géré par l'auto-traduction
        // Cette fonction existe juste pour garder le bouton
    };

    // === DOCX → DOCX (mise en page préservée) ===
    const docxFile = uploadedFiles.find(f => /\.docx$/i.test(f.name)) || null;

    const handleDownloadDocx = async () => {
        if (!docxFile) return;
        setDocxLoading(true);
        try {
            const { blob, filename, glossaryApplied } = await translateDocxFile(docxFile, {
                source_lang: sourceLang === "auto" ? undefined : sourceLang,
                target_lang: targetLang,
                workspace_id: null,
                user_id: getUserId() || userId || undefined,
            });
            setGlossaryAppliedCount(glossaryApplied);
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (err: any) {
            console.error("DOCX translate failed:", err);
            alert(err?.message || "Échec de la traduction DOCX");
        } finally {
            setDocxLoading(false);
        }
    };

    // === PDF TRADUCTEUR — template Intelligo! (aligné chat interface) ===
    const downloadPDF = async () => {
        if (!translatedText) return;

        const isArabic = /[\u0600-\u06FF]/.test(translatedText);

        // Force light theme for clean PDF rendering
        const htmlEl = document.documentElement;
        const savedTheme = htmlEl.getAttribute("data-theme");
        const savedBodyClass = document.body.className;
        htmlEl.setAttribute("data-theme", "light");
        document.body.classList.remove("dark");

        // Load Syne font for Intelligo! branding (matches chat PDF)
        const fontLink = document.createElement("link");
        fontLink.href = "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&display=swap";
        fontLink.rel = "stylesheet";
        document.head.appendChild(fontLink);
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Hidden clone container
        let cloneContainer = document.getElementById("translate-pdf-clone") as HTMLElement | null;
        if (!cloneContainer) {
            cloneContainer = document.createElement("div");
            cloneContainer.id = "translate-pdf-clone";
            cloneContainer.style.position = "absolute";
            cloneContainer.style.left = "-99999px";
            cloneContainer.style.top = "0";
            cloneContainer.style.width = "800px";
            cloneContainer.style.background = "white";
            document.body.appendChild(cloneContainer);
        }
        cloneContainer.innerHTML = "";
        cloneContainer.setAttribute("data-theme", "light");
        cloneContainer.style.background = "white";
        cloneContainer.style.color = "#1a1a1a";

        // Root clone
        const clone = document.createElement("div");
        clone.style.background = "white";
        clone.style.color = "#1a1a1a";
        clone.style.fontFamily = "'DM Sans', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";
        clone.style.padding = "0";
        clone.style.width = "100%";
        clone.style.boxSizing = "border-box";

        // --- HEADER : Intelligo! by MindState AI + date ---
        const header = document.createElement("div");
        header.setAttribute("aria-hidden", "true");
        header.style.display = "flex";
        header.style.alignItems = "center";
        header.style.justifyContent = "space-between";
        header.style.marginBottom = "18px";
        header.style.paddingBottom = "14px";
        header.style.borderBottom = "2px solid var(--brand-primary, #C43A92)";
        header.style.pageBreakInside = "avoid";
        header.style.breakInside = "avoid";
        header.style.width = "100%";

        const brandContainer = document.createElement("div");
        brandContainer.style.display = "flex";
        brandContainer.style.alignItems = "baseline";
        brandContainer.style.gap = "10px";

        const brandName = document.createElement("span");
        brandName.textContent = "Intelligo!";
        brandName.style.fontFamily = "'Syne', sans-serif";
        brandName.style.fontSize = "26px";
        brandName.style.fontWeight = "800";
        brandName.style.color = "var(--brand-primary, #C43A92)";
        brandName.style.letterSpacing = "-0.5px";

        const brandSub = document.createElement("span");
        brandSub.textContent = "by MindState AI";
        brandSub.style.fontFamily = "'DM Sans', sans-serif";
        brandSub.style.fontSize = "12px";
        brandSub.style.fontWeight = "400";
        brandSub.style.color = "#9ca3af";

        brandContainer.appendChild(brandName);
        brandContainer.appendChild(brandSub);

        const dateEl = document.createElement("span");
        const now = new Date();
        dateEl.textContent = now.toLocaleDateString("fr-FR", {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
        dateEl.style.fontSize = "11px";
        dateEl.style.color = "#9ca3af";

        header.appendChild(brandContainer);
        header.appendChild(dateEl);
        clone.appendChild(header);

        // --- TITRE (div, pas h1, pour éviter tout style global hérité) ---
        const titleEl = document.createElement("div");
        titleEl.textContent = "Traduction";
        titleEl.style.fontSize = "20px";
        titleEl.style.fontWeight = "700";
        titleEl.style.color = "#111827";
        titleEl.style.margin = "0 0 10px 0";
        titleEl.style.background = "none";
        titleEl.style.backgroundImage = "none";
        titleEl.style.backgroundColor = "transparent";
        titleEl.style.setProperty("-webkit-text-fill-color", "#111827");
        titleEl.style.setProperty("background-clip", "border-box");
        titleEl.style.setProperty("-webkit-background-clip", "border-box");
        titleEl.style.pageBreakInside = "avoid";
        titleEl.style.breakInside = "avoid";
        clone.appendChild(titleEl);

        // --- META ROW : source → target (pills magenta) ---
        const srcLabel = sourceOptions.find((o) => o.value === sourceLang)?.label ?? sourceLang;
        const tgtLabel = targetOptions.find((o) => o.value === targetLang)?.label ?? targetLang;

        const metaRow = document.createElement("div");
        metaRow.style.display = "flex";
        metaRow.style.alignItems = "center";
        metaRow.style.gap = "10px";
        metaRow.style.marginBottom = "20px";
        metaRow.style.pageBreakInside = "avoid";
        metaRow.style.breakInside = "avoid";

        const makeChip = (text: string) => {
            const chip = document.createElement("span");
            chip.textContent = text;
            chip.style.padding = "3px 12px";
            chip.style.background = "#F0ECFF";
            chip.style.color = "var(--brand-primary, #C43A92)";
            chip.style.fontSize = "11px";
            chip.style.fontWeight = "600";
            chip.style.borderRadius = "999px";
            chip.style.letterSpacing = "0.2px";
            return chip;
        };

        const arrow = document.createElement("span");
        arrow.textContent = "→";
        arrow.style.color = "#9ca3af";
        arrow.style.fontSize = "14px";
        arrow.style.fontWeight = "600";

        metaRow.appendChild(makeChip(srcLabel));
        metaRow.appendChild(arrow);
        metaRow.appendChild(makeChip(tgtLabel));
        clone.appendChild(metaRow);

        // --- CONTENU traduit ---
        const content = document.createElement("div");
        content.style.fontSize = "13px";
        content.style.lineHeight = "1.7";
        content.style.color = "#1a1a1a";
        content.style.wordWrap = "break-word";
        content.style.overflowWrap = "anywhere";
        content.style.pageBreakInside = "auto";
        content.style.breakInside = "auto";

        if (isArabic) {
            content.style.direction = "rtl";
            content.style.textAlign = "right";
            content.style.fontFamily = "'Arial', 'Tahoma', sans-serif";
            content.style.fontSize = "14px";
            content.style.lineHeight = "1.9";
        }

        // Split on double newlines for paragraph grouping, protect each
        const paragraphs = translatedText.split(/\n{2,}/);
        paragraphs.forEach((para) => {
            const p = document.createElement("p");
            // Preserve internal single newlines
            para.split("\n").forEach((line, idx, arr) => {
                p.appendChild(document.createTextNode(line));
                if (idx < arr.length - 1) p.appendChild(document.createElement("br"));
            });
            p.style.margin = "0 0 12px 0";
            p.style.pageBreakInside = "avoid";
            p.style.breakInside = "avoid";
            p.style.whiteSpace = "normal";
            content.appendChild(p);
        });
        clone.appendChild(content);

        // --- FOOTER copyright ---
        const footer = document.createElement("div");
        footer.setAttribute("aria-hidden", "true");
        footer.style.marginTop = "24px";
        footer.style.paddingTop = "12px";
        footer.style.borderTop = "1px solid #e5e7eb";
        footer.style.textAlign = "center";
        footer.style.pageBreakInside = "avoid";
        footer.style.breakInside = "avoid";

        const footerText = document.createElement("span");
        footerText.textContent = "© " + now.getFullYear() + " MindState AI — Intelligo! The Agentic AI Platform";
        footerText.style.fontSize = "10px";
        footerText.style.color = "#9ca3af";

        footer.appendChild(footerText);
        clone.appendChild(footer);

        cloneContainer.appendChild(clone);

        // Filename avec timestamp
        const pad = (n: number) => n.toString().padStart(2, "0");
        const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

        const opt: any = {
            margin: [15, 12, 20, 12],
            filename: `intelligo-traduction-${ts}.pdf`,
            image: {type: "jpeg", quality: 0.98},
            html2canvas: {
                scale: 2,
                useCORS: true,
                logging: false,
                letterRendering: true,
                allowTaint: false,
                backgroundColor: "#ffffff",
                windowWidth: 800,
            },
            jsPDF: {
                unit: "mm",
                format: "a4",
                orientation: "portrait" as const,
            },
            pagebreak: {
                mode: ["css", "legacy"],
                avoid: ["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "img", "svg"],
            },
        };

        try {
            const worker = html2pdf().set(opt).from(clone);
            await worker
                .toPdf()
                .get("pdf")
                .then((pdf: any) => {
                    const totalPages = pdf.internal.getNumberOfPages();
                    const pageWidth = pdf.internal.pageSize.getWidth();
                    for (let i = 1; i <= totalPages; i++) {
                        pdf.setPage(i);
                        pdf.setFontSize(9);
                        pdf.setTextColor(156, 163, 175); // #9ca3af

                        // Numéro de page centré
                        pdf.text(
                            `${i} / ${totalPages}`,
                            pageWidth / 2,
                            pdf.internal.pageSize.getHeight() - 8,
                            {align: "center"}
                        );

                        // Brand bottom-left
                        pdf.setFontSize(8);
                        pdf.text(
                            "Intelligo! by MindState AI",
                            12,
                            pdf.internal.pageSize.getHeight() - 8
                        );
                    }
                })
                .save();
        } catch (error) {
            console.error("Erreur PDF:", error);
            alert("Erreur lors de la génération du PDF");
        } finally {
            cloneContainer.innerHTML = "";
            fontLink.remove();
            if (savedTheme) {
                htmlEl.setAttribute("data-theme", savedTheme);
            } else {
                htmlEl.removeAttribute("data-theme");
            }
            document.body.className = savedBodyClass;
        }
    };

    const getFileTypeIcon = (name: string) => {
        const ext = name.split(".").pop()?.toLowerCase();
        switch (ext) {
            case "pdf":
                return "📄";
            case "doc":
            case "docx":
                return "📄";
            case "txt":
                return "📄";
            case "xls":
            case "xlsx":
                return "📄";
            case "ppt":
            case "pptx":
                return "📄";
            default:
                return "📄";
        }
    };

    const formatFileSize = (bytes: number) => {
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = bytes === 0 ? 0 : Math.floor(Math.log(bytes) / Math.log(1024));
        return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
    };

    return (
        <>
            <div className="translator-page">
                <div className="translator-card">
                    <div className="translator-title-row">
                        <div>
                            <h1 className="main-title">{t.title}</h1>
                            <h2 className="subtitle">{t.subtitle}</h2>
                            {restoredFromHistory && (
                                <div className="translator-restored-badge">
                                    <History size={13} />
                                    <span>Restauré depuis l'historique</span>
                                </div>
                            )}
                        </div>
                        <div className="translator-header-actions">
                            {(sourceText || translatedText || uploadedFiles.length > 0 || restoredFromHistory) && (
                                <button
                                    type="button"
                                    className="translator-glossary-btn translator-new-btn"
                                    onClick={resetTranslation}
                                    title="Nouvelle traduction"
                                >
                                    <PlusCircle size={16} />
                                    <span>Nouvelle traduction</span>
                                </button>
                            )}
                            <button
                                type="button"
                                className="translator-glossary-btn"
                                onClick={() => setIsHistoryOpen(true)}
                                title="Voir l'historique des traductions"
                            >
                                <History size={16} />
                                <span>Historique</span>
                            </button>
                            <button
                                type="button"
                                className="translator-glossary-btn"
                                onClick={() => setIsGlossaryOpen(true)}
                                title="Gérer le glossaire d'entreprise"
                            >
                                <BookOpen size={16} />
                                <span>Glossaire</span>
                                {glossaryAppliedCount !== null && glossaryAppliedCount > 0 && (
                                    <span className="translator-glossary-badge">{glossaryAppliedCount}</span>
                                )}
                            </button>
                        </div>
                    </div>

                    <div className="language-bar">
                        <CustomSelect
                            value={sourceLang}
                            onChange={handleSourceLangChange}
                            options={sourceOptions}
                            className="lang-select"
                            placeholder={t.detectLang}
                        />

                        <button className="swap-btn" onClick={swapLanguages}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"
                                 fill="none">
                                <g clipPath="url(#clip0_219_1187)">
                                    <path d="M24.5 19.834H3.5" stroke="#595959" strokeWidth="1.7" strokeLinecap="round"
                                          strokeLinejoin="round"/>
                                    <path d="M7 11.666L3.5 8.16602L7 4.66602" stroke="#595959" strokeWidth="1.7"
                                          strokeLinecap="round" strokeLinejoin="round"/>
                                    <path d="M3.5 8.16602H24.5" stroke="#595959" strokeWidth="1.7" strokeLinecap="round"
                                          strokeLinejoin="round"/>
                                    <path d="M21 23.334L24.5 19.834L21 16.334" stroke="#595959" strokeWidth="1.7"
                                          strokeLinecap="round" strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_219_1187">
                                        <rect width="28" height="28" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                        </button>

                        <CustomSelect
                            value={targetLang}
                            onChange={handleTargetLangChange}
                            options={targetOptions}
                            className="lang-select"
                            placeholder={t.selectLang}
                        />

                        <button
                            className="translate-btn"
                            onClick={handleTranslate}
                            disabled={loading || (!sourceText.trim() && uploadedFiles.length === 0)}
                        >
                            {loading ? t.translating : t.translateBtn}
                        </button>
                    </div>

                    <div className="panels-container">
                        <div
                            className="panel left-panel"
                            ref={leftPanelRef}
                            onDragOver={handlePanelDragOver}
                            onDragLeave={handlePanelDragLeave}
                            onDrop={handlePanelDrop}
                        >
                            <input
                                type="file"
                                ref={directFileInputRef}
                                className="hidden-input"
                                accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx"
                                onChange={handleFileChange}
                            />

                            {uploadedFiles.length > 0 && (
                                <div className="uploaded-file-elegant">
                                    <div className="file-icon-elegant">{getFileTypeIcon(uploadedFiles[0].name)}</div>
                                    <div className="file-info-elegant">
                                        <div className="file-name-elegant">{uploadedFiles[0].name}</div>
                                        <div className="file-size-elegant">{formatFileSize(uploadedFiles[0].size)}</div>
                                    </div>
                                    <button className="remove-file-elegant" onClick={removeFile}>
                                        ×
                                    </button>
                                </div>
                            )}

                            <div className="panel-content-wrapper">
                                <div className="placeholder-text-area">
                                    <div className="placeholder-text">
                                        {t.addText}
                                        <span className="upload-link" style={{marginLeft: 4}} onClick={openModal}
                                              role="button" tabIndex={0}>
                      {t.uploadLink}
                    </span>
                                    </div>

                                    <div className="textarea-container">
                    <textarea
                        className="source-textarea aligned-textarea"
                        placeholder={t.placeholderInput}
                        value={sourceText}
                        onChange={(e) => handleSourceTextChange(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        disabled={uploadedFiles.length > 0}
                        style={{
                            opacity: uploadedFiles.length > 0 ? 0.5 : 1,
                            cursor: uploadedFiles.length > 0 ? "not-allowed" : "text",
                        }}
                    />
                                    </div>
                                </div>
                            </div>

                            <div className="char-counter">
                                {sourceText.length}
                                {t.charCounter}
                            </div>
                        </div>

                        <div className="panel right-panel">
                            <div className="panel-content-wrapper">
                                {loading && !translatedText ? (
                                    <div className="loading-indicator">
                                        <div className="spinner"></div>
                                        <div>{t.translating}</div>
                                    </div>
                                ) : translatedText ? (
                                    <>
                                        <div className="output-header">
                                            <button
                                                className={`copy-btn copy-btn-icon ${copied ? 'copied' : ''}`}
                                                onClick={copyToClipboard}
                                                aria-label={copied ? t.copiedMsg : t.copyBtn}
                                                title={copied ? t.copiedMsg : t.copyBtn}
                                            >
                                                <span className="tooltip">{copied ? t.copiedMsg : t.copyBtn}</span>
                                                <span className="btn-icon">
                                                    {copied ? (
                                                        <svg className="check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
                                                            <path d="M20 6L9 17l-5-5"/>
                                                        </svg>
                                                    ) : (
                                                        <svg className="copy-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
                                                            <rect x="9" y="9" width="13" height="13" rx="2.5" ry="2.5"/>
                                                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                                                        </svg>
                                                    )}
                                                </span>
                                            </button>
                                            <button
                                                className="download-pdf-btn"
                                                onClick={downloadPDF}
                                                title={t.downloadPDF}
                                            >
                                                <svg className="pdf-icon" width="18" height="18" viewBox="-4 0 40 40"
                                                     fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <path d="M25.6686 26.0962C25.1812 26.2401 24.4656 26.2563 23.6984 26.145C22.875 26.0256 22.0351 25.7739 21.2096 25.403C22.6817 25.1888 23.8237 25.2548 24.8005 25.6009C25.0319 25.6829 25.412 25.9021 25.6686 26.0962ZM17.4552 24.7459C17.3953 24.7622 17.3363 24.7776 17.2776 24.7939C16.8815 24.9017 16.4961 25.0069 16.1247 25.1005L15.6239 25.2275C14.6165 25.4824 13.5865 25.7428 12.5692 26.0529C12.9558 25.1206 13.315 24.178 13.6667 23.2564C13.9271 22.5742 14.193 21.8773 14.468 21.1894C14.6075 21.4198 14.7531 21.6503 14.9046 21.8814C15.5948 22.9326 16.4624 23.9045 17.4552 24.7459ZM14.8927 14.2326C14.958 15.383 14.7098 16.4897 14.3457 17.5514C13.8972 16.2386 13.6882 14.7889 14.2489 13.6185C14.3927 13.3185 14.5105 13.1581 14.5869 13.0744C14.7049 13.2566 14.8601 13.6642 14.8927 14.2326ZM9.63347 28.8054C9.38148 29.2562 9.12426 29.6782 8.86063 30.0767C8.22442 31.0355 7.18393 32.0621 6.64941 32.0621C6.59681 32.0621 6.53316 32.0536 6.44015 31.9554C6.38028 31.8926 6.37069 31.8476 6.37359 31.7862C6.39161 31.4337 6.85867 30.8059 7.53527 30.2238C8.14939 29.6957 8.84352 29.2262 9.63347 28.8054ZM27.3706 26.1461C27.2889 24.9719 25.3123 24.2186 25.2928 24.2116C24.5287 23.9407 23.6986 23.8091 22.7552 23.8091C21.7453 23.8091 20.6565 23.9552 19.2582 24.2819C18.014 23.3999 16.9392 22.2957 16.1362 21.0733C15.7816 20.5332 15.4628 19.9941 15.1849 19.4675C15.8633 17.8454 16.4742 16.1013 16.3632 14.1479C16.2737 12.5816 15.5674 11.5295 14.6069 11.5295C13.948 11.5295 13.3807 12.0175 12.9194 12.9813C12.0965 14.6987 12.3128 16.8962 13.562 19.5184C13.1121 20.5751 12.6941 21.6706 12.2895 22.7311C11.7861 24.0498 11.2674 25.4103 10.6828 26.7045C9.04334 27.3532 7.69648 28.1399 6.57402 29.1057C5.8387 29.7373 4.95223 30.7028 4.90163 31.7107C4.87693 32.1854 5.03969 32.6207 5.37044 32.9695C5.72183 33.3398 6.16329 33.5348 6.6487 33.5354C8.25189 33.5354 9.79489 31.3327 10.0876 30.8909C10.6767 30.0029 11.2281 29.0124 11.7684 27.8699C13.1292 27.3781 14.5794 27.011 15.985 26.6562L16.4884 26.5283C16.8668 26.4321 17.2601 26.3257 17.6635 26.2153C18.0904 26.0999 18.5296 25.9802 18.976 25.8665C20.4193 26.7844 21.9714 27.3831 23.4851 27.6028C24.7601 27.7883 25.8924 27.6807 26.6589 27.2811C27.3486 26.9219 27.3866 26.3676 27.3706 26.1461ZM30.4755 36.2428C30.4755 38.3932 28.5802 38.5258 28.1978 38.5301H3.74486C1.60224 38.5301 1.47322 36.6218 1.46913 36.2428L1.46884 3.75642C1.46884 1.6039 3.36763 1.4734 3.74457 1.46908H20.263L20.2718 1.4778V7.92396C20.2718 9.21763 26.0539 11.6669 24.0158 11.6669H30.4203L30.4753 11.7218L30.4755 36.2428ZM28.9572 10.1976H24.0169C21.8749 10.1976 21.7453 8.29969 21.7424 7.92417V2.95307L28.9572 10.1976ZM31.9447 36.2428V11.1157L21.7424 0.871022V0.823357H21.6936L20.8742 0H3.74491C2.44954 0 0 0.785336 0 3.75711V36.2435C0 37.5427 0.782956 40 3.74491 40H28.2001C29.4952 39.9997 31.9447 39.2143 31.9447 36.2428Z" fill="currentColor"/>
                                                </svg>
                                                <span>{t.downloadPDF}</span>
                                            </button>
                                            {docxFile && (
                                                <button
                                                    className="download-pdf-btn"
                                                    onClick={handleDownloadDocx}
                                                    disabled={docxLoading}
                                                    title="Télécharger en DOCX (mise en page préservée)"
                                                >
                                                    <FileDown size={18} />
                                                    <span>{docxLoading ? "DOCX…" : "DOCX"}</span>
                                                </button>
                                            )}
                                        </div>
                                        <div className="textarea-container output-textarea-container">
                                            <div
                                                className="translated-text aligned-textarea"
                                                style={{
                                                    direction: /[\u0600-\u06FF]/.test(translatedText) ? "rtl" : "ltr",
                                                    textAlign: /[\u0600-\u06FF]/.test(translatedText) ? "right" : "left",
                                                    overflowY: "auto",
                                                    maxHeight: "400px"
                                                }}
                                            >
                                                {translatedText}
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="empty-output aligned-textarea">
                                        <div className="empty-placeholder">{t.placeholderOutput}</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Mention IA — fiabilité des traductions */}
                    <div className="translate-disclaimer" role="note">
                        <svg className="translate-disclaimer-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
                            <circle cx="12" cy="12" r="10"/>
                            <line x1="12" y1="8" x2="12" y2="12"/>
                            <line x1="12" y1="16" x2="12.01" y2="16"/>
                        </svg>
                        <div className="translate-disclaimer-body">
                            <span className="translate-disclaimer-title">{t.disclaimerTitle}</span>
                            <span className="translate-disclaimer-text">{t.disclaimer}</span>
                        </div>
                    </div>
                </div>
            </div>

            {isModalOpen && (
                <div className="modal-overlay" onClick={closeModal}>
                    <div className="upload-modal-pixel" onClick={(e) => e.stopPropagation()}>
                        <button className="modal-close-pixel" onClick={closeModal}>
                            ×
                        </button>

                        <h3 className="modal-title-pixel">{t.modalTitle}</h3>

                        <div
                            className={`modal-drop-zone-pixel ${modalDragOver ? "drag-over" : ""}`}
                            onDragOver={handleModalDragOver}
                            onDragLeave={handleModalDragLeave}
                            onDrop={handleModalDrop}
                            onClick={() => modalFileInputRef.current?.click()}
                        >
                            <input
                                type="file"
                                ref={modalFileInputRef}
                                className="hidden-input"
                                accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx"
                                onChange={handleFileChange}
                            />

                            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"
                                 fill="none">
                                <g clipPath="url(#clip0_219_883)">
                                    <path
                                        d="M24 4L24.234 4.014C24.6804 4.06665 25.0961 4.26816 25.414 4.58602C25.7318 4.90389 25.9334 5.31957 25.986 5.766L26 6V14L26.01 14.3C26.0816 15.2523 26.4915 16.1477 27.1657 16.8241C27.8399 17.5005 28.7339 17.9133 29.686 17.988L30 18H38L38.234 18.014C38.6804 18.0666 39.0961 18.2682 39.414 18.586C39.7318 18.9039 39.9334 19.3196 39.986 19.766L40 20V38C40.0001 39.5304 39.4153 41.003 38.3654 42.1165C37.3155 43.23 35.8798 43.9002 34.352 43.99L34 44H14C12.4696 44.0001 10.997 43.4153 9.88348 42.3654C8.76999 41.3155 8.09978 39.8798 8.01 38.352L8 38V10C7.99991 8.46958 8.58465 6.99697 9.63457 5.88348C10.6845 4.76999 12.1202 4.09978 13.648 4.01L14 4H24ZM24 22L23.82 22.008L23.704 22.022L23.468 22.072L23.258 22.142L23.032 22.25L22.81 22.392C22.7306 22.451 22.6558 22.5159 22.586 22.586L17.586 27.586C17.2111 27.9611 17.0004 28.4697 17.0004 29C17.0004 29.5303 17.2111 30.0389 17.586 30.414L17.774 30.58C18.1588 30.8785 18.6393 31.0263 19.1254 30.9958C19.6114 30.9652 20.0696 30.7584 20.414 30.414L22 28.828V36C22 36.5304 22.2107 37.0391 22.5858 37.4142C22.9609 37.7893 23.4696 38 24 38C24.5304 38 25.0391 37.7893 25.4142 37.4142C25.7893 37.0391 26 36.5304 26 36V28.83L27.586 30.414C27.9632 30.7783 28.4684 30.9799 28.9928 30.9753C29.5172 30.9708 30.0188 30.7605 30.3896 30.3896C30.7605 30.0188 30.9708 29.5172 30.9753 28.9928C30.9799 28.4684 30.7783 27.9632 30.414 27.586L25.414 22.586L25.25 22.44L25.042 22.292L24.846 22.188L24.626 22.1L24.402 22.04L24.15 22.006L24 22Z"
                                        fill="var(--brand-accent, #EF4D7A)"/>
                                    <path d="M38 14H30L29.998 5.99805L38 14Z" fill="var(--brand-accent, #EF4D7A)"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_219_883">
                                        <rect width="48" height="48" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>

                            <div className="upload-text-pixel">
                                {t.modalDropText} <span className="click-link-pixel">{t.modalClickLink}</span>
                            </div>
                            <div className="upload-hint-pixel">{t.modalHint}</div>
                        </div>

                        <div className="modal-actions-pixel">
                            <button className="cancel-btn-pixel" onClick={closeModal}>
                                {t.cancelBtn}
                            </button>
                            <button className="continue-btn-pixel" onClick={closeModal}
                                    disabled={uploadedFiles.length === 0}>
                                {t.continueBtn}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <GlossaryModal
                open={isGlossaryOpen}
                onClose={() => setIsGlossaryOpen(false)}
                userId={userId || getUserId()}
                workspaceId={null}
            />
            <HistoryModal
                open={isHistoryOpen}
                onClose={() => setIsHistoryOpen(false)}
                userId={userId || getUserId()}
                workspaceId={null}
                onRestore={(it) => {
                    const full: any = it as any;
                    const src = full.source_text || it.source_preview || "";
                    const tgt = full.target_text || it.target_preview || "";
                    skipNextAutoTranslateRef.current = Boolean(src && tgt);
                    setUploadedFiles([]);
                    setGlossaryAppliedCount(null);
                    setCopied(false);
                    if (src) setSourceText(src);
                    if (tgt) setTranslatedText(tgt);
                    if (it.source_lang && it.source_lang !== "auto") setSourceLang(it.source_lang);
                    if (it.target_lang) setTargetLang(it.target_lang);
                    setRestoredFromHistory(true);
                    if (directFileInputRef.current) directFileInputRef.current.value = "";
                    if (modalFileInputRef.current) modalFileInputRef.current.value = "";
                }}
            />
        </>
    );
};

export default TranslatorInterface;
