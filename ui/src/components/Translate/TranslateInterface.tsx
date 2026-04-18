import React, {
    useState,
    useRef,
    useEffect,
    ChangeEvent,
    DragEvent,
} from "react";
import {translateText, translateFiles} from "../../api/translate";
import type {TranslatePayload} from "../../api/translate";
import {jsPDF} from "jspdf";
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

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalDragOver, setModalDragOver] = useState(false);

    const modalFileInputRef = useRef<HTMLInputElement>(null);
    const directFileInputRef = useRef<HTMLInputElement>(null);
    const leftPanelRef = useRef<HTMLDivElement>(null);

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
            charCounter: "/5000",
            addText: "Ajouter du texte à traduire ou"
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
            charCounter: "/5000",
            addText: "Add text to translate or"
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
            charCounter: "/5000",
            addText: "Añadir texto para traducir o"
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
            charCounter: "/5000",
            addText: "Text zum Übersetzen hinzufügen oder"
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
            setUploadedFiles([file]);
            setSourceText("");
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
        setUploadedFiles([]);
    };

    const swapLanguages = () => {
        if (sourceLang === "auto") {
            setSourceLang(targetLang);
            setTargetLang("auto");
        } else {
            setSourceLang(targetLang);
            setTargetLang(sourceLang);
        }
    };

    // === TRADUCTION AUTOMATIQUE ===
    useEffect(() => {
        const translateAutomatically = async () => {
            if (!sourceText.trim() && uploadedFiles.length === 0) {
                setTranslatedText("");
                return;
            }

            if (loading) return;

            setLoading(true);

            try {
                let result;
                if (uploadedFiles.length > 0 && !sourceText.trim()) {
                    result = await translateFiles(uploadedFiles, {
                        source_lang: sourceLang === "auto" ? undefined : sourceLang,
                        target_lang: targetLang,
                    });
                } else {
                    const payload: TranslatePayload = {
                        text: sourceText,
                        source_lang: sourceLang === "auto" ? undefined : sourceLang,
                        target_lang: targetLang,
                    };
                    result = await translateText(payload);
                }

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

    // === BOUTON PDF SIMPLIFIÉ ET JOLI ===
    const downloadPDF = async () => {
        if (!translatedText) return;

        const isArabic = /[\u0600-\u06FF]/.test(translatedText);

        try {
            const doc = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: "a4",
            });

            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const margin = 20;
            const contentWidth = pageWidth - margin * 2;

            // En-tête simple
            doc.setFontSize(16);
            doc.setTextColor(100, 70, 200);
            doc.text("Traduction", margin, 25);

            doc.setDrawColor(200, 200, 200);
            doc.line(margin, 30, pageWidth - margin, 30);

            let startY = 40;

            if (isArabic) {
                // Version simplifiée pour l'arabe
                const tempDiv = document.createElement("div");
                tempDiv.style.cssText = `
          position: absolute;
          left: -9999px;
          width: ${contentWidth * 3.78}px;
          font-family: 'Arial', 'Tahoma', sans-serif;
          font-size: 14px;
          line-height: 1.8;
          direction: rtl;
          text-align: right;
          padding: 20px;
          background: white;
        `;
                tempDiv.innerHTML = translatedText
                    .split("\n")
                    .map((line) => `<p style="margin: 0 0 10px 0;">${line || "&nbsp;"}</p>`)
                    .join("");
                document.body.appendChild(tempDiv);

                const html2canvas = (await import("html2canvas")).default;
                const canvas = await html2canvas(tempDiv, {
                    scale: 2,
                    backgroundColor: "#ffffff",
                });

                document.body.removeChild(tempDiv);

                const imgData = canvas.toDataURL("image/png");
                const imgWidth = contentWidth;
                const imgHeight = (canvas.height * imgWidth) / canvas.width;

                const availableHeight = pageHeight - startY - margin;

                if (imgHeight <= availableHeight) {
                    doc.addImage(imgData, "PNG", margin, startY, imgWidth, imgHeight);
                } else {
                    let remainingHeight = imgHeight;
                    let sourceY = 0;
                    let currentPage = 1;

                    while (remainingHeight > 0) {
                        if (currentPage > 1) {
                            doc.addPage();
                            startY = margin;
                        }

                        const sliceHeight = Math.min(remainingHeight, availableHeight);
                        const sliceCanvas = document.createElement("canvas");
                        sliceCanvas.width = canvas.width;
                        sliceCanvas.height = (sliceHeight / imgWidth) * canvas.width;

                        const ctx = sliceCanvas.getContext("2d");
                        if (ctx) {
                            ctx.fillStyle = "#ffffff";
                            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
                            ctx.drawImage(
                                canvas,
                                0,
                                sourceY * (canvas.width / imgWidth),
                                canvas.width,
                                sliceCanvas.height,
                                0,
                                0,
                                sliceCanvas.width,
                                sliceCanvas.height
                            );

                            const sliceData = sliceCanvas.toDataURL("image/png");
                            doc.addImage(sliceData, "PNG", margin, startY, imgWidth, sliceHeight);
                        }

                        sourceY += sliceHeight;
                        remainingHeight -= sliceHeight;
                        currentPage++;
                    }
                }
            } else {
                // Version simplifiée pour le texte latin
                doc.setFontSize(12);
                doc.setTextColor(50, 50, 50);

                const lines = doc.splitTextToSize(translatedText, contentWidth);
                const lineHeight = 7;
                let y = startY;

                for (let i = 0; i < lines.length; i++) {
                    if (y + lineHeight > pageHeight - margin) {
                        doc.addPage();
                        y = margin;
                    }
                    doc.text(lines[i], margin, y);
                    y += lineHeight;
                }
            }

            // Pied de page simple
            const pageCount = doc.getNumberOfPages();
            for (let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.setFontSize(8);
                doc.setTextColor(150, 150, 150);
                doc.text(`Page ${i}`, pageWidth - margin - 10, pageHeight - 10);
            }

            // Nom de fichier avec date
            const date = new Date();
            const timestamp = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
            doc.save(`traduction-${timestamp}.pdf`);

        } catch (error) {
            console.error("Erreur PDF:", error);
            alert("Erreur lors de la génération du PDF");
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
                    <h1 className="main-title">{t.title}</h1>
                    <h2 className="subtitle">{t.subtitle}</h2>

                    <div className="language-bar">
                        <CustomSelect
                            value={sourceLang}
                            onChange={setSourceLang}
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
                            onChange={setTargetLang}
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
                        onChange={(e) => setSourceText(e.target.value)}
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
                                                className="download-pdf-btn"
                                                onClick={downloadPDF}
                                                title={t.downloadPDF}
                                            >
                                                <svg className="pdf-icon" width="18" height="18" viewBox="0 0 24 24"
                                                     fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <path
                                                        d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .8-.7 1.5-1.5 1.5H9v2H7.5V7H10c.8 0 1.5.7 1.5 1.5v1zm5 2c0 .8-.7 1.5-1.5 1.5h-2.5V7H15c.8 0 1.5.7 1.5 1.5v3zm4-3H17v1h1.5V11H17v2h-1.5V7h3v1.5z"
                                                        fill="currentColor"/>
                                                    <path d="M3 6H1v12c0 1.1.9 2 2 2h14v-2H3V6z" fill="currentColor"
                                                          fillOpacity="0.5"/>
                                                </svg>
                                                <span>{t.downloadPDF}</span>
                                            </button>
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
                                        fill="#EF4D7A"/>
                                    <path d="M38 14H30L29.998 5.99805L38 14Z" fill="#EF4D7A"/>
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
        </>
    );
};

export default TranslatorInterface;