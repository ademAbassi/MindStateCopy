import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { jsPDF } from "jspdf";
import {
    ArrowLeft,
    CheckCircle,
    AlertCircle,
    FileText,
    Camera,
    User,
    CreditCard,
    Shield,
    X,
    Upload,
    Loader2,
    Server,
    Car,
    MapPin,
    Calendar,
    Hash,
    Building,
    Phone,
} from "lucide-react";
import {
    ocrService,
    OCRResponseData,
    IdentityFormData,
    UploadResponse,
    getDataInLanguage,
} from "../../../api/ocrService";

// ============= TYPES POUR CARTE GRISE =============
interface CarteGriseData {
    "N° d'immatriculation": string;
    "RÉPUBLIQUE TUNISIENNE": string;
    "CERTIFICAT D'IMMATRICULATION": string;
    "Nom et Prénom / الإسم واللقب": string;
    "Adresse / العنوان": string;
    "CIN (ou MF) / ب ت و (أو م ج)": string;
    "Activité / النشاط": string;
    "Genre / الصنف": string;
    "N° Serie du type / العدد الرتبي في النوع": string;
    "Constructeur / الصانع": string;
    "Type constructeur / نوع الصنع": string;
    "Type commercial / النوع التجاري": string;
    "DPMC / تاريخ أول إذن بالجولان": string;
    "Transfert / إحالة ملكية": string | null;
}

type OCRTranslations = {
    secureService: string;
    scanTitle: string;
    scanSubtitle: string;
    scanSideTitle: (sideLabel: string) => string;
    analyzing: string;
    checkingConnection: string;
    clickOrDrop: string;
    dragDropBrowse: string;
    waitingApi: string;
    maxSize: string;
    supportedFormats: string;
    processing: string;
    browseFiles: string;
    dropHere: string;
    processingInProgress: string;
    quickFixTitle: string;
    corsInstall: string;
    corsStartServer: string;
    corsCheckUrl: string;
    goToForm: string;
    ocrFailure: string;
    unexpectedError: string;
    manualModeActivated: string;
    frontInfoTitle: string;
    frontInfoSubtitle: string;
    cancel: string;
    downloadPdfTitle: string;
    downloadPdf: string;
    extractedInfoTitle: string;
    generatedBy: string;
    pdfFileName: string;
    backToChat: string;
    scanDocumentTitle: string;
    step1Subtitle: string;
    step1Badge: string;
    backToScanner: string;
    backToScannerNav: string;
    backToChatNav: string;
    verifyInfoTitle: string;
    step2Subtitle: string;
    step2Badge: string;
    step3Badge: string;
    ocrDataTitle: string;
    ocrDataSubtitle: string;
    manualModeTitle: string;
    manualModeSubtitle: string;
    apiConnected: string;
    apiLocalCors: string;
    apiConnecting: string;
    stepProgressLabel: (current: number, total: number) => string;
    showInArabic: string;
    showInFrench: string;
    dataLanguage: string;
    // Champs spécifiques carte grise
    immatriculationLabel: string;
    nomPrenomLabel: string;
    adresseLabel: string;
    cinLabel: string;
    activiteLabel: string;
    genreLabel: string;
    serieLabel: string;
    constructeurLabel: string;
    typeConstructeurLabel: string;
    typeCommercialLabel: string;
    dpmcLabel: string;
    transfertLabel: string;
    pdfLabels: Record<string, string>;
};

const ocrTranslations: Record<string, OCRTranslations> = {
    Français: {
        secureService: "Service OCR sécurisé",
        scanTitle: "Scan de votre carte grise",
        scanSubtitle: "Téléchargez une photo claire de votre carte grise",
        scanSideTitle: (sideLabel: string) => `Scan de votre carte grise`,
        analyzing: "Analyse en cours...",
        checkingConnection: "Vérification de la connexion...",
        clickOrDrop: "Cliquez ou déposez votre fichier",
        dragDropBrowse: "Glissez-déposez votre fichier ici ou cliquez pour parcourir",
        waitingApi: "Attente de la connexion API...",
        maxSize: "Max 20MB",
        supportedFormats: "JPG, PNG, PDF",
        processing: "Traitement...",
        browseFiles: "Parcourir les fichiers",
        dropHere: "Déposez votre fichier ici",
        processingInProgress: "Traitement en cours...",
        quickFixTitle: "Solution rapide :",
        corsInstall: 'Installez l\'extension "Allow CORS" sur Chrome/Firefox',
        corsStartServer: "Démarrez le serveur FastAPI :",
        corsCheckUrl: "Vérifiez l'URL : http://localhost:8000",
        goToForm: "Passer directement au formulaire",
        ocrFailure: "Échec de l'extraction OCR",
        unexpectedError: "Une erreur inattendue s'est produite",
        manualModeActivated: "Mode manuel activé",
        frontInfoTitle: "Informations carte grise",
        frontInfoSubtitle: "Données extraites de votre carte grise",
        cancel: "Annuler",
        downloadPdfTitle: "Télécharger en PDF",
        downloadPdf: "Télécharger PDF",
        extractedInfoTitle: "Informations extraites",
        generatedBy: "© Extrait généré par MindState AI - OCR Scanner",
        pdfFileName: "Carte_Grise_Data.pdf",
        backToChat: "Retour",
        scanDocumentTitle: "Scanner votre carte grise",
        step1Subtitle: "Étape 1 - Capture de votre carte grise",
        step1Badge: "Étape 1/2",
        backToScanner: "Retour au scanner",
        backToScannerNav: "Retour au scanner",
        backToChatNav: "Retour",
        verifyInfoTitle: "Vérification des informations",
        step2Subtitle: "Étape 2 - Finalisez et validez vos informations",
        step2Badge: "Étape 2/2",
        step3Badge: "Étape 3/3",
        ocrDataTitle: "Données extraites par OCR",
        ocrDataSubtitle: "Vérifiez et complétez si nécessaire",
        manualModeTitle: "Mode manuel",
        manualModeSubtitle: "Veuillez remplir les champs ci-dessous",
        apiConnected: "API Connectée",
        apiLocalCors: "Mode Local (CORS)",
        apiConnecting: "Connexion...",
        stepProgressLabel: (current: number, total: number) => `Étape ${current}/${total}`,
        showInArabic: "Afficher en arabe",
        showInFrench: "Afficher en français",
        dataLanguage: "Langue des données",

        // Champs spécifiques carte grise
        immatriculationLabel: "N° d'immatriculation",
        nomPrenomLabel: "Nom et Prénom",
        adresseLabel: "Adresse",
        cinLabel: "CIN (ou MF)",
        activiteLabel: "Activité",
        genreLabel: "Genre",
        serieLabel: "N° Série du type",
        constructeurLabel: "Constructeur",
        typeConstructeurLabel: "Type constructeur",
        typeCommercialLabel: "Type commercial",
        dpmcLabel: "DPMC",
        transfertLabel: "Transfert",

        pdfLabels: {
            "N° d'immatriculation": "N° d'immatriculation",
            "RÉPUBLIQUE TUNISIENNE": "RÉPUBLIQUE TUNISIENNE",
            "CERTIFICAT D'IMMATRICULATION": "CERTIFICAT D'IMMATRICULATION",
            "Nom et Prénom / الإسم واللقب": "Nom et Prénom",
            "Adresse / العنوان": "Adresse",
            "CIN (ou MF) / ب ت و (أو م ج)": "CIN",
            "Activité / النشاط": "Activité",
            "Genre / الصنف": "Genre",
            "N° Serie du type / العدد الرتبي في النوع": "N° Série",
            "Constructeur / الصانع": "Constructeur",
            "Type constructeur / نوع الصنع": "Type constructeur",
            "Type commercial / النوع التجاري": "Type commercial",
            "DPMC / تاريخ أول إذن بالجولان": "DPMC",
            "Transfert / إحالة ملكية": "Transfert",
        },
    },
    English: {
        secureService: "Secure OCR service",
        scanTitle: "Scan your registration certificate",
        scanSubtitle: "Upload a clear photo of your registration certificate",
        scanSideTitle: (sideLabel: string) => `Scan your registration certificate`,
        analyzing: "Analyzing...",
        checkingConnection: "Checking connection...",
        clickOrDrop: "Click or drop your file",
        dragDropBrowse: "Drag and drop your file here or click to browse",
        waitingApi: "Waiting for API connection...",
        maxSize: "Max 20MB",
        supportedFormats: "JPG, PNG, PDF",
        processing: "Processing...",
        browseFiles: "Browse files",
        dropHere: "Drop your file here",
        processingInProgress: "Processing...",
        quickFixTitle: "Quick fix:",
        corsInstall: 'Install the "Allow CORS" extension on Chrome/Firefox',
        corsStartServer: "Start the FastAPI server:",
        corsCheckUrl: "Check the URL: http://localhost:8000",
        goToForm: "Go directly to the form",
        ocrFailure: "OCR extraction failed",
        unexpectedError: "An unexpected error occurred",
        manualModeActivated: "Manual mode enabled",
        frontInfoTitle: "Registration certificate information",
        frontInfoSubtitle: "Data extracted from your registration certificate",
        cancel: "Cancel",
        downloadPdfTitle: "Download PDF",
        downloadPdf: "Download PDF",
        extractedInfoTitle: "Extracted information",
        generatedBy: "© Extract generated by MindState AI - OCR Scanner",
        pdfFileName: "Registration_Certificate_Data.pdf",
        backToChat: "Back",
        scanDocumentTitle: "Scan your registration certificate",
        step1Subtitle: "Step 1 - Capture your registration certificate",
        step1Badge: "Step 1/2",
        backToScanner: "Back to scanner",
        backToScannerNav: "Back to scanner",
        backToChatNav: "Back",
        verifyInfoTitle: "Verify information",
        step2Subtitle: "Step 2 - Finalize and confirm your information",
        step2Badge: "Step 2/2",
        step3Badge: "Step 3/3",
        ocrDataTitle: "OCR extracted data",
        ocrDataSubtitle: "Review and complete if needed",
        manualModeTitle: "Manual mode",
        manualModeSubtitle: "Please fill in the fields below",
        apiConnected: "API Connected",
        apiLocalCors: "Local mode (CORS)",
        apiConnecting: "Connecting...",
        stepProgressLabel: (current: number, total: number) => `Step ${current}/${total}`,
        showInArabic: "Show in Arabic",
        showInFrench: "Show in French",
        dataLanguage: "Data Language",

        // Registration certificate specific fields
        immatriculationLabel: "Registration number",
        nomPrenomLabel: "Name and Surname",
        adresseLabel: "Address",
        cinLabel: "ID (or VAT)",
        activiteLabel: "Activity",
        genreLabel: "Type",
        serieLabel: "Series number",
        constructeurLabel: "Manufacturer",
        typeConstructeurLabel: "Manufacturer type",
        typeCommercialLabel: "Commercial type",
        dpmcLabel: "First registration date",
        transfertLabel: "Transfer",

        pdfLabels: {
            "N° d'immatriculation": "Registration number",
            "RÉPUBLIQUE TUNISIENNE": "REPUBLIC OF TUNISIA",
            "CERTIFICAT D'IMMATRICULATION": "REGISTRATION CERTIFICATE",
            "Nom et Prénom / الإسم واللقب": "Name and Surname",
            "Adresse / العنوان": "Address",
            "CIN (ou MF) / ب ت و (أو م ج)": "ID",
            "Activité / النشاط": "Activity",
            "Genre / الصنف": "Type",
            "N° Serie du type / العدد الرتبي في النوع": "Series number",
            "Constructeur / الصانع": "Manufacturer",
            "Type constructeur / نوع الصنع": "Manufacturer type",
            "Type commercial / النوع التجاري": "Commercial type",
            "DPMC / تاريخ أول إذن بالجولان": "First registration date",
            "Transfert / إحالة ملكية": "Transfer",
        },
    },
};

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const getOCRTranslations = (language: string) => {
    return (
        ocrTranslations[language as keyof typeof ocrTranslations] ||
        ocrTranslations.Français
    );
};

// ─── OCRScanner Component (simplifié pour un seul fichier) ──────────────────
const OCRScanner: React.FC<{
    onUploadComplete: (response: UploadResponse) => void;
    apiStatus: "checking" | "connected" | "error";
    t: OCRTranslations;
}> = ({ onUploadComplete, apiStatus, t }) => {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const processFileUpload = async (file: File) => {
        setUploading(true);
        setError(null);
        setProgress(0);

        const progressInterval = setInterval(() => {
            setProgress((prev) => Math.min(prev + 15, 85));
        }, 300);

        try {
            const result: UploadResponse = await ocrService.uploadDocument(file);
            setProgress(100);

            if (!result.success || !result.data) {
                setError(result.message || t.ocrFailure);
            }

            onUploadComplete(result);
        } catch (err: any) {
            setError(err.message || t.unexpectedError);
        } finally {
            clearInterval(progressInterval);
            setTimeout(() => {
                setUploading(false);
                setProgress(0);
            }, 400);
        }
    };

    const handleFileSelect = async (file: File) => {
        const validation = ocrService.validateFile(file);
        if (!validation.isValid) {
            setError(validation.error);
            return;
        }

        setUploadedFile(file);
        setError(null);

        if (file.type.startsWith("image/")) {
            const url = URL.createObjectURL(file);
            setPreview(url);
        }

        await processFileUpload(file);
    };

    const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) await handleFileSelect(file);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(true);
    };

    const handleDragLeave = () => setDragOver(false);

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files[0];
        if (file) await handleFileSelect(file);
    };

    const handleRemoveFile = () => {
        if (preview) {
            try {
                URL.revokeObjectURL(preview);
            } catch {}
        }
        setUploadedFile(null);
        setPreview(null);
        setError(null);
        setProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const isDisabled = uploading || apiStatus === "checking";

    return (
        <div className="space-y-6">
            <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 mb-4 px-4 py-2 rounded-full bg-gradient-to-r from-blue-50 to-cyan-50 text-blue-700 border border-blue-200">
                    <Shield className="w-4 h-4" />
                    <span className="text-sm font-medium">{t.secureService}</span>
                </div>
                <h3 className="text-2xl font-semibold text-gray-900 mb-2">
                    {t.scanTitle}
                </h3>
                <p className="text-gray-600 max-w-md mx-auto">{t.scanSubtitle}</p>
            </div>

            {/* Show existing preview */}
            {uploadedFile && preview && (
                <div className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
                    <div className="w-28 h-20 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
                        <img
                            src={preview}
                            alt="Preview"
                            className="w-full h-full object-contain"
                            onLoad={() => {
                                try {
                                    URL.revokeObjectURL(preview);
                                } catch {}
                            }}
                        />
                    </div>
                    <div className="flex-1">
                        <div className="font-medium text-gray-800 truncate">
                            {uploadedFile.name}
                        </div>
                        <div className="text-sm text-gray-500">
                            {(uploadedFile.size / 1024).toFixed(2)} KB
                        </div>
                    </div>
                    <button
                        onClick={handleRemoveFile}
                        className="p-2 hover:bg-gray-100 rounded-lg transition"
                    >
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>
            )}

            {/* Upload area - caché si un fichier est déjà uploadé */}
            {!uploadedFile && (
                <div
                    className={`relative p-8 bg-gradient-to-br from-white to-blue-50 border-2 border-dashed rounded-2xl transition-all duration-300 ${
                        dragOver
                            ? "border-blue-500 bg-blue-50 scale-[1.02] shadow-lg"
                            : "border-gray-300 hover:border-blue-400 hover:shadow-md"
                    } ${isDisabled ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}
                    onClick={() => !isDisabled && fileInputRef.current?.click()}
                    onDragOver={!isDisabled ? handleDragOver : undefined}
                    onDragLeave={!isDisabled ? handleDragLeave : undefined}
                    onDrop={!isDisabled ? handleDrop : undefined}
                >
                    <div className="flex flex-col items-center justify-center gap-6">
                        <div
                            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${dragOver ? "bg-blue-100 scale-110" : "bg-blue-50"}`}
                        >
                            {uploading ? (
                                <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
                            ) : apiStatus === "checking" ? (
                                <Server className="w-12 h-12 text-blue-600" />
                            ) : (
                                <Camera className="w-12 h-12 text-blue-600" />
                            )}
                        </div>

                        <div className="text-center">
                            <h4 className="font-semibold text-xl text-gray-800 mb-2">
                                {t.clickOrDrop}
                            </h4>
                            <p className="text-gray-600 mb-3">
                                {apiStatus === "connected" ? t.dragDropBrowse : t.waitingApi}
                            </p>
                            <div className="flex flex-wrap justify-center gap-2 text-sm text-gray-500">
                <span className="px-2 py-1 bg-gray-100 rounded-full">
                  {t.maxSize}
                </span>
                                <span className="px-2 py-1 bg-gray-100 rounded-full">
                  {t.supportedFormats}
                </span>
                            </div>
                        </div>

                        <button
                            className={`px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2 ${
                                isDisabled
                                    ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                                    : "bg-gradient-to-r from-blue-600 to-blue-600 text-white hover:shadow-md"
                            }`}
                            disabled={isDisabled}
                        >
                            {uploading ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    {t.processing}
                                </>
                            ) : (
                                <>
                                    <Upload className="w-5 h-5" />
                                    {t.browseFiles}
                                </>
                            )}
                        </button>
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,.heic"
                        className="hidden"
                        onChange={handleFileInput}
                        disabled={isDisabled}
                    />

                    {dragOver && (
                        <div className="absolute inset-0 bg-blue-500/5 rounded-2xl flex items-center justify-center">
                            <div className="bg-white/90 backdrop-blur-sm p-4 rounded-lg shadow-lg animate-pulse">
                                <p className="text-blue-600 font-medium">{t.dropHere}</p>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-center animate-fadeIn">
                    <div className="flex flex-col gap-2">
                        <p className="font-medium">{error}</p>
                    </div>
                </div>
            )}
        </div>
    );
};

// ─── Formulaire Carte Grise ─────────────────────────────────────
const CarteGriseForm: React.FC<{
    initialData?: Partial<CarteGriseData>;
    onSubmit: (data: CarteGriseData) => void;
    onBack?: () => void;
    t: OCRTranslations;
}> = ({ initialData, onSubmit, onBack, t }) => {
    const [formData, setFormData] = useState<CarteGriseData>({
        "N° d'immatriculation": "",
        "RÉPUBLIQUE TUNISIENNE": "الجمهورية التونسية",
        "CERTIFICAT D'IMMATRICULATION": "شهادة تسجيل",
        "Nom et Prénom / الإسم واللقب": "",
        "Adresse / العنوان": "",
        "CIN (ou MF) / ب ت و (أو م ج)": "",
        "Activité / النشاط": "",
        "Genre / الصنف": "",
        "N° Serie du type / العدد الرتبي في النوع": "",
        "Constructeur / الصانع": "",
        "Type constructeur / نوع الصنع": "",
        "Type commercial / النوع التجاري": "",
        "DPMC / تاريخ أول إذن بالجولان": "",
        "Transfert / إحالة ملكية": null,
    });

    useEffect(() => {
        if (initialData) {
            console.log("Initial data reçu:", initialData);
            setFormData((prev) => ({ ...prev, ...initialData }));
        }
    }, [initialData]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(formData);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const downloadPDF = async () => {
        if (!formData) return;

        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4",
        });

        const pageWidth = doc.internal.pageSize.getWidth();
        const margin = 20;
        const contentWidth = pageWidth - margin * 2;

        try {
            const logoImg = new Image();
            logoImg.crossOrigin = "anonymous";
            logoImg.src = "/MSAI.png";

            await new Promise<void>((resolve) => {
                logoImg.onload = () => {
                    try {
                        const logoHeightMM = 6;
                        const aspect =
                            (logoImg.naturalWidth || logoImg.width) /
                            (logoImg.naturalHeight || logoImg.height || 1);
                        const logoWidthMM = logoHeightMM * aspect;
                        const scale = 3;

                        const canvas = document.createElement("canvas");
                        canvas.width = Math.round((logoImg.naturalWidth || 300) * scale);
                        canvas.height = Math.round((logoImg.naturalHeight || 150) * scale);
                        const ctx = canvas.getContext("2d");
                        if (ctx) ctx.drawImage(logoImg, 0, 0, canvas.width, canvas.height);

                        const pngDataUrl = canvas.toDataURL("image/png");

                        doc.setFontSize(9);
                        doc.setTextColor(107, 114, 128);

                        const copyrightText = t.generatedBy;
                        const textWidth = doc.getTextWidth(copyrightText);
                        const spacing = 2;
                        const totalWidth = logoWidthMM + spacing + textWidth;

                        const groupX = (pageWidth - totalWidth) / 2;
                        const groupYTop = 18;

                        doc.addImage(
                            pngDataUrl,
                            "PNG",
                            groupX,
                            groupYTop,
                            logoWidthMM,
                            logoHeightMM,
                        );
                        doc.text(
                            copyrightText,
                            groupX + logoWidthMM + spacing,
                            groupYTop + logoHeightMM * 0.7,
                        );
                    } catch (e) {
                        console.error("Logo error", e);
                    }
                    resolve();
                };
                logoImg.onerror = () => resolve();
            });
        } catch (e) {
            /* fallback */
        }

        doc.setDrawColor(229, 231, 235);
        doc.line(margin, 35, pageWidth - margin, 35);

        const fieldLabels = t.pdfLabels;

        const htmlContent = Object.entries(formData)
            .map(([key, value]) => {
                if (!value) return "";
                const label = fieldLabels[key] || key;
                return `
          <div style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
            <span style="font-weight: bold; color: #333; font-size: 14px;">${label} :</span>
            <span style="font-size: 16px; margin-left: 10px; color: #000;">${value}</span>
          </div>
        `;
            })
            .join("");

        const tempDiv = document.createElement("div");
        tempDiv.style.cssText = `
      position: absolute;
      left: -9999px;
      width: ${contentWidth * 3.78}px;
      font-family: 'Arial', sans-serif;
      padding: 40px;
      background: white;
      direction: ltr;
    `;
        tempDiv.innerHTML = `
      <h2 style="text-align:center; color: #9C49E4; margin-bottom: 30px;">${t.extractedInfoTitle}</h2>
      <div style="font-size: 14px; line-height: 1.6;">
        ${htmlContent}
      </div>
    `;

        document.body.appendChild(tempDiv);

        const html2canvas = (await import("html2canvas")).default;
        const canvas = await html2canvas(tempDiv, {
            scale: 2,
            useCORS: true,
            logging: false,
            backgroundColor: "#ffffff",
        });

        document.body.removeChild(tempDiv);

        const imgData = canvas.toDataURL("image/png");
        const imgWidth = contentWidth;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        doc.addImage(imgData, "PNG", margin, 45, imgWidth, imgHeight);
        doc.save(t.pdfFileName);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-8">
            <div className="space-y-6">
                {/* Informations carte grise */}
                <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-cyan-100 rounded-lg flex items-center justify-center">
                            <Car className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-xl text-gray-800">
                                {t.frontInfoTitle}
                            </h3>
                            <p className="text-gray-600 text-sm">{t.frontInfoSubtitle}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* N° d'immatriculation */}
                        <div className="space-y-2 md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.immatriculationLabel} *
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Hash className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    type="text"
                                    name="N° d'immatriculation"
                                    value={formData["N° d'immatriculation"]}
                                    onChange={handleChange}
                                    className="w-full pl-10 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="160 تونس 4523"
                                    required
                                />
                            </div>
                        </div>

                        {/* Nom et Prénom */}
                        <div className="space-y-2 md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.nomPrenomLabel} *
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <User className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    type="text"
                                    name="Nom et Prénom / الإسم واللقب"
                                    value={formData["Nom et Prénom / الإسم واللقب"]}
                                    onChange={handleChange}
                                    className="w-full pl-10 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="علي بن سالم"
                                    required
                                />
                            </div>
                        </div>

                        {/* Adresse */}
                        <div className="space-y-2 md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.adresseLabel} *
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <MapPin className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    type="text"
                                    name="Adresse / العنوان"
                                    value={formData["Adresse / العنوان"]}
                                    onChange={handleChange}
                                    className="w-full pl-10 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="شارع الحبيب بورقيبة، سوسة"
                                    required
                                />
                            </div>
                        </div>

                        {/* CIN */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.cinLabel} *
                            </label>
                            <input
                                type="text"
                                name="CIN (ou MF) / ب ت و (أو م ج)"
                                value={formData["CIN (ou MF) / ب ت و (أو م ج)"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="09123456"
                                required
                            />
                        </div>

                        {/* Activité */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.activiteLabel}
                            </label>
                            <input
                                type="text"
                                name="Activité / النشاط"
                                value={formData["Activité / النشاط"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="خاصة"
                            />
                        </div>

                        {/* Genre */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.genreLabel}
                            </label>
                            <input
                                type="text"
                                name="Genre / الصنف"
                                value={formData["Genre / الصنف"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="سيارة سياحية"
                            />
                        </div>

                        {/* N° Série */}
                        <div className="space-y-2 md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.serieLabel}
                            </label>
                            <input
                                type="text"
                                name="N° Serie du type / العدد الرتبي في النوع"
                                value={formData["N° Serie du type / العدد الرتبي في النوع"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="VF7X200000A123456"
                            />
                        </div>

                        {/* Constructeur */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.constructeurLabel}
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Building className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    type="text"
                                    name="Constructeur / الصانع"
                                    value={formData["Constructeur / الصانع"]}
                                    onChange={handleChange}
                                    className="w-full pl-10 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="PEUGEOT"
                                />
                            </div>
                        </div>

                        {/* Type constructeur */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.typeConstructeurLabel}
                            </label>
                            <input
                                type="text"
                                name="Type constructeur / نوع الصنع"
                                value={formData["Type constructeur / نوع الصنع"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="208"
                            />
                        </div>

                        {/* Type commercial */}
                        <div className="space-y-2 md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.typeCommercialLabel}
                            </label>
                            <input
                                type="text"
                                name="Type commercial / النوع التجاري"
                                value={formData["Type commercial / النوع التجاري"]}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="PEUGEOT 208 ACTIVE"
                            />
                        </div>

                        {/* DPMC */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.dpmcLabel}
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Calendar className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    type="text"
                                    name="DPMC / تاريخ أول إذن بالجولان"
                                    value={formData["DPMC / تاريخ أول إذن بالجولان"]}
                                    onChange={handleChange}
                                    className="w-full pl-10 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="2019/03/15"
                                />
                            </div>
                        </div>

                        {/* Transfert */}
                        <div className="space-y-2">
                            <label className="block text-sm font-medium text-gray-700">
                                {t.transfertLabel}
                            </label>
                            <input
                                type="text"
                                name="Transfert / إحالة ملكية"
                                value={formData["Transfert / إحالة ملكية"] || ""}
                                onChange={handleChange}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                placeholder="(optionnel)"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between gap-4 pt-8 border-t border-gray-200">
                <button
                    type="button"
                    onClick={onBack}
                    className="px-8 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium transition-colors hover:border-gray-400"
                >
                    {t.cancel}
                </button>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={downloadPDF}
                        className="px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-600 shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-3 font-medium group"
                        title={t.downloadPdfTitle}
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="group-hover:scale-110 transition-transform"
                        >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        <span>{t.downloadPdf}</span>
                    </button>
                    <button
                        type="submit"
                        className="px-8 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 shadow-md hover:shadow-lg transition-all duration-300 font-medium"
                    >
                        Valider
                    </button>
                </div>
            </div>
        </form>
    );
};

// ─── Main Page Component ───────────────────────────────────────────────────
const Cartegrise: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = getOCRTranslations(currentLanguage);

    const [scannedData, setScannedData] = useState<OCRResponseData | null>(null);
    const [carteGriseData, setCarteGriseData] = useState<Partial<CarteGriseData> | null>(null);
    const [uploadMessage, setUploadMessage] = useState<string | null>(null);
    const [apiStatus, setApiStatus] = useState<
        "checking" | "connected" | "error"
    >("checking");
    const [apiMessage, setApiMessage] = useState<string>("");
    const [showForm, setShowForm] = useState(false);

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = getSelectedLanguage();
            setCurrentLanguage((prev) => (prev === lang ? prev : lang));
        };

        window.addEventListener("storage", handleStorageChange);
        const interval = setInterval(() => {
            const lang = getSelectedLanguage();
            setCurrentLanguage((prev) => (prev === lang ? prev : lang));
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, []);

    useEffect(() => {
        const testApi = async () => {
            setApiStatus("checking");
            const result = await ocrService.testConnection();

            if (result.connected) {
                setApiStatus("connected");
                setApiMessage(result.message);
                console.log("✅ API OCR connectée avec succès");
            } else {
                setApiStatus("error");
                setApiMessage(result.message);
                console.warn(
                    `⚠️ API OCR non accessible.\nMessage: ${result.message}\n\n`,
                );
            }
        };

        testApi();
        const interval = setInterval(testApi, 30000);

        return () => clearInterval(interval);
    }, []);

    // Fonction pour transformer les données OCR en format carte grise
    const transformOCRToCarteGrise = (ocrData: OCRResponseData): Partial<CarteGriseData> => {
        // Cette fonction tente de mapper les données OCR génériques
        // vers le format spécifique de la carte grise
        return {
            "N° d'immatriculation": ocrData.numeroCarte || "",
            "Nom et Prénom / الإسم واللقب": `${ocrData.prenom} ${ocrData.nom}`.trim() || "",
            "Adresse / العنوان": ocrData.adresse || "",
            "CIN (ou MF) / ب ت و (أو م ج)": "", // Pas dans les données OCR standard
            "Activité / النشاط": ocrData.profession || "",
            "Genre / الصنف": "",
            "N° Serie du type / العدد الرتبي في النوع": "",
            "Constructeur / الصانع": "",
            "Type constructeur / نوع الصنع": "",
            "Type commercial / النوع التجاري": "",
            "DPMC / تاريخ أول إذن بالجولان": ocrData.dateEtablissement || "",
            "Transfert / إحالة ملكية": null,
        };
    };

    const handleUploadComplete = (response: UploadResponse) => {
        if (!response.success || !response.data) return;

        const data = response.data;
        setScannedData(data);
        setUploadMessage(response.message || null);

        // Transformer les données OCR en format carte grise
        const transformed = transformOCRToCarteGrise(data);
        setCarteGriseData(transformed);
        setShowForm(true);
    };

    const handleFormSubmit = (formData: CarteGriseData) => {
        console.log("Formulaire soumis:", formData);
        // Retourner à la page précédente avec les données
        navigate(-1, { state: { carteGriseData: formData } });
    };

    const ApiStatusIndicator = () => {
        return (
            <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
                    apiStatus === "connected"
                        ? "bg-green-100 text-green-700 border border-green-200"
                        : apiStatus === "error"
                            ? "bg-yellow-100 text-yellow-700 border border-yellow-200"
                            : "bg-blue-100 text-blue-700 border border-blue-200"
                }`}
            >
                <div
                    className={`w-2 h-2 rounded-full ${
                        apiStatus === "connected"
                            ? "bg-green-500"
                            : apiStatus === "error"
                                ? "bg-yellow-500"
                                : "bg-blue-500 animate-pulse"
                    }`}
                ></div>
                <span className="font-medium">
          {apiStatus === "connected"
              ? t.apiConnected
              : apiStatus === "error"
                  ? t.apiLocalCors
                  : t.apiConnecting}
        </span>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <div className="w-full px-4 py-4 bg-white border-b border-gray-200">
                <div className="flex items-center justify-between max-w-7xl mx-auto">
                    <button
                        onClick={() => {
                            if (showForm) {
                                setShowForm(false);
                                setScannedData(null);
                                setCarteGriseData(null);
                                setUploadMessage(null);
                            } else {
                                navigate(-1);
                            }
                        }}
                        className="group flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                        <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
                        <span className="font-medium text-gray-700 group-hover:text-gray-900">
              {showForm ? t.backToScannerNav : t.backToChatNav}
            </span>
                    </button>
                    <ApiStatusIndicator />
                </div>
            </div>

            <main className="w-full px-4 py-8 max-w-7xl mx-auto">
                {!showForm ? (
                    <div className="space-y-8 animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-2xl font-bold text-gray-900">
                                        {t.scanDocumentTitle}
                                    </h2>
                                    <p className="text-gray-600">{t.step1Subtitle}</p>
                                </div>
                                <div className="px-4 py-2 bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-800 rounded-full text-sm font-medium border border-blue-200">
                                    {t.stepProgressLabel(1, 2)}
                                </div>
                            </div>

                            <OCRScanner
                                onUploadComplete={handleUploadComplete}
                                apiStatus={apiStatus}
                                t={t}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-2xl font-bold text-gray-900">
                                        {t.verifyInfoTitle}
                                    </h2>
                                    <p className="text-gray-600">{t.step2Subtitle}</p>
                                </div>
                                <div className="px-4 py-2 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 rounded-full text-sm font-medium border border-green-200">
                                    {t.step3Badge}
                                </div>
                            </div>

                            {carteGriseData ? (
                                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6">
                                    <div className="flex items-center gap-3 mb-4">
                                        <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
                                        <div className="flex-1">
                                            <h4 className="font-semibold text-green-800">
                                                {t.ocrDataTitle}
                                            </h4>
                                            <p className="text-sm text-green-700">
                                                {t.ocrDataSubtitle}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-1 gap-3 text-sm">
                                            {carteGriseData["N° d'immatriculation"] && (
                                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                                    <span className="text-gray-600 font-medium">{t.immatriculationLabel}:</span>{" "}
                                                    {carteGriseData["N° d'immatriculation"]}
                                                </div>
                                            )}
                                            {carteGriseData["Nom et Prénom / الإسم واللقب"] && (
                                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                                    <span className="text-gray-600 font-medium">{t.nomPrenomLabel}:</span>{" "}
                                                    {carteGriseData["Nom et Prénom / الإسم واللقب"]}
                                                </div>
                                            )}
                                            {carteGriseData["Adresse / العنوان"] && (
                                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                                    <span className="text-gray-600 font-medium">{t.adresseLabel}:</span>{" "}
                                                    {carteGriseData["Adresse / العنوان"]}
                                                </div>
                                            )}
                                        </div>
                                        {uploadMessage && (
                                            <div className="mt-4 p-3 bg-white/80 rounded-lg border border-green-100">
                                                <p className="text-sm text-gray-700">{uploadMessage}</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-6 mb-6">
                                    <div className="flex items-center gap-3">
                                        <AlertCircle className="w-6 h-6 text-blue-600 flex-shrink-0" />
                                        <div>
                                            <p className="text-blue-800 font-medium">
                                                {t.manualModeTitle}
                                            </p>
                                            <p className="text-sm text-blue-700">
                                                {t.manualModeSubtitle}
                                            </p>
                                        </div>
                                    </div>
                                    {uploadMessage && (
                                        <div className="mt-4 p-3 bg-white/80 rounded-lg border border-blue-100">
                                            <p className="text-sm text-gray-700">{uploadMessage}</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            <CarteGriseForm
                                initialData={carteGriseData || undefined}
                                onSubmit={handleFormSubmit}
                                onBack={() => {
                                    setShowForm(false);
                                    setScannedData(null);
                                    setCarteGriseData(null);
                                    setUploadMessage(null);
                                }}
                                t={t}
                            />
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};

export default Cartegrise;