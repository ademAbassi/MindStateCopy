import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { jsPDF } from "jspdf";
import { ComarOCR } from "./ComarOCR";
import {
    ArrowLeft,
    CheckCircle,
    AlertCircle,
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
    Check,
} from "lucide-react";
import {
    ocrService,
    OCRResponseData,
    UploadResponse,
    combineFrontAndBackData,
    getDataInLanguage,
} from "../../../api/ocrService";
import { BankBhFormData } from "../BankChat/bankForm.types";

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
    scanIdTitle: string;
    scanIdSubtitle: string;
    scanSideTitle: (sideLabel: string) => string;
    analyzing: string;
    checkingConnection: string;
    clickOrDrop: string;
    addOtherSide: string;
    dragDropBrowse: string;
    waitingApi: string;
    maxSize: string;
    supportedFormats: string;
    processing: string;
    browseFiles: string;
    dropHere: string;
    processingInProgress: string;
    rectoShort: string;
    versoShort: string;
    rectoFaceLabel: string;
    versoFaceLabel: string;
    rectoPreviewAlt: string;
    versoPreviewAlt: string;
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
    backInfoTitle: string;
    backInfoSubtitle: string;
    lastNameLabel: string;
    firstNameLabel: string;
    birthDateLabel: string;
    birthPlaceLabel: string;
    cardNumberLabel: string;
    addressLabel: string;
    professionLabel: string;
    motherNameLabel: string;
    nationalityLabel: string;
    datePlaceholder: string;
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
    backToFrontNav: string;
    verifyInfoTitle: string;
    step2Subtitle: string;
    step2Badge: string;
    step3Badge: string;
    ocrDataTitle: string;
    ocrDataSubtitle: string;
    labelLastName: string;
    labelFirstName: string;
    labelCardNumber: string;
    labelBirthDate: string;
    issueDateLabel: string;
    fingerprintNumberLabel: string;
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
    // Nouveaux libellés
    comarFormTitle: string;
    comarFormSubtitle: string;
    continueToComar: string;
    cinFrontTitle: string;
    cinBackTitle: string;
    carteGriseTitle: string;
    uploadCINFront: string;
    uploadCINBack: string;
    uploadCarteGrise: string;
    processingFile: string;
    fileUploaded: string;
    allDocumentsUploaded: string;
    nextStep: string;
    uploadSuccess: string;
    uploadError: string;
};

const ocrTranslations: Record<string, OCRTranslations> = {
    Français: {
        secureService: "Service OCR sécurisé",
        scanIdTitle: "Scan de vos documents",
        scanIdSubtitle: "Téléchargez des photos claires de vos documents",
        scanSideTitle: (sideLabel: string) => `Scan du ${sideLabel}`,
        analyzing: "Analyse en cours...",
        checkingConnection: "Vérification de la connexion...",
        clickOrDrop: "Cliquez ou déposez votre fichier",
        addOtherSide: "Ajouter l'autre face",
        dragDropBrowse: "Glissez-déposez votre fichier ici ou cliquez pour parcourir",
        waitingApi: "Attente de la connexion API...",
        maxSize: "Max 20MB",
        supportedFormats: "JPG, PNG, PDF",
        processing: "Traitement...",
        browseFiles: "Parcourir les fichiers",
        dropHere: "Déposez votre fichier ici",
        processingInProgress: "Traitement en cours...",
        rectoShort: "recto",
        versoShort: "verso",
        rectoFaceLabel: "Recto (face avant)",
        versoFaceLabel: "Verso (face arrière)",
        rectoPreviewAlt: "Aperçu recto",
        versoPreviewAlt: "Aperçu verso",
        quickFixTitle: "Solution rapide :",
        corsInstall: 'Installez l\'extension "Allow CORS" sur Chrome/Firefox',
        corsStartServer: "Démarrez le serveur FastAPI :",
        corsCheckUrl: "Vérifiez l'URL : http://localhost:8000",
        goToForm: "Passer directement au formulaire",
        ocrFailure: "Échec de l'extraction OCR",
        unexpectedError: "Une erreur inattendue s'est produite",
        manualModeActivated: "Mode manuel activé",
        frontInfoTitle: "Informations recto CIN",
        frontInfoSubtitle: "Données extraites de la face avant",
        backInfoTitle: "Informations verso",
        backInfoSubtitle: "Données extraites du verso",
        lastNameLabel: "Nom",
        firstNameLabel: "Prénom",
        birthDateLabel: "Date de naissance",
        birthPlaceLabel: "Lieu de naissance",
        cardNumberLabel: "Numéro de carte",
        addressLabel: "Adresse",
        professionLabel: "Profession",
        motherNameLabel: "Nom et prénom de la mère",
        nationalityLabel: "Nationalité",
        datePlaceholder: "JJ/MM/AAAA",
        cancel: "Annuler",
        downloadPdfTitle: "Télécharger en PDF",
        downloadPdf: "Télécharger PDF",
        extractedInfoTitle: "Informations extraites",
        generatedBy: "© Extrait généré par MindState AI - OCR Scanner",
        pdfFileName: "Identity_Card_Data.pdf",
        backToChat: "Retour au chat",
        scanDocumentTitle: "Scanner vos documents",
        step1Subtitle: "Étape 1 - Capture de vos documents",
        step1Badge: "Étape 1/2",
        backToScanner: "Retour au scanner",
        backToScannerNav: "Retour au scanner",
        backToChatNav: "Retour au chat",
        backToFrontNav: "Retour à la face recto",
        verifyInfoTitle: "Vérification des informations",
        step2Subtitle: "Étape 2 - Finalisez et validez vos informations",
        step2Badge: "Étape 2/2",
        step3Badge: "Étape 3/3",
        ocrDataTitle: "Données extraites par OCR",
        ocrDataSubtitle: "Vérifiez et complétez si nécessaire",
        labelLastName: "Nom",
        labelFirstName: "Prénom",
        labelCardNumber: "N° Carte",
        labelBirthDate: "Naissance",
        issueDateLabel: "Date d'établissement",
        fingerprintNumberLabel: "Numéro d'empreinte",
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

        // Nouveaux libellés
        comarFormTitle: "FORMULAIRE COMAR",
        comarFormSubtitle: "Formulaire d'assurance automobile Comar",
        continueToComar: "Continuer vers COMAR",
        cinFrontTitle: "Recto de la CIN",
        cinBackTitle: "Verso de la CIN",
        carteGriseTitle: "Carte Grise",
        uploadCINFront: "Télécharger le recto de la CIN",
        uploadCINBack: "Télécharger le verso de la CIN",
        uploadCarteGrise: "Télécharger la carte grise",
        processingFile: "Traitement du fichier en cours...",
        fileUploaded: "Fichier téléchargé avec succès",
        allDocumentsUploaded: "Tous les documents ont été téléchargés",
        nextStep: "Étape suivante",
        uploadSuccess: "Téléchargement réussi",
        uploadError: "Erreur de téléchargement",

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
        scanIdTitle: "Scan your documents",
        scanIdSubtitle: "Upload clear photos of your documents",
        scanSideTitle: (sideLabel: string) => `Scan ${sideLabel}`,
        analyzing: "Analyzing...",
        checkingConnection: "Checking connection...",
        clickOrDrop: "Click or drop your file",
        addOtherSide: "Add the other side",
        dragDropBrowse: "Drag and drop your file here or click to browse",
        waitingApi: "Waiting for API connection...",
        maxSize: "Max 20MB",
        supportedFormats: "JPG, PNG, PDF",
        processing: "Processing...",
        browseFiles: "Browse files",
        dropHere: "Drop your file here",
        processingInProgress: "Processing...",
        rectoShort: "front",
        versoShort: "back",
        rectoFaceLabel: "Front side",
        versoFaceLabel: "Back side",
        rectoPreviewAlt: "Front preview",
        versoPreviewAlt: "Back preview",
        quickFixTitle: "Quick fix:",
        corsInstall: 'Install the "Allow CORS" extension on Chrome/Firefox',
        corsStartServer: "Start the FastAPI server:",
        corsCheckUrl: "Check the URL: http://localhost:8000",
        goToForm: "Go directly to the form",
        ocrFailure: "OCR extraction failed",
        unexpectedError: "An unexpected error occurred",
        manualModeActivated: "Manual mode enabled",
        frontInfoTitle: "Front side information",
        frontInfoSubtitle: "Data extracted from the front",
        backInfoTitle: "Back side information",
        backInfoSubtitle: "Data extracted from the back",
        lastNameLabel: "Last name",
        firstNameLabel: "First name",
        birthDateLabel: "Date of birth",
        birthPlaceLabel: "Place of birth",
        cardNumberLabel: "Card number",
        addressLabel: "Address",
        professionLabel: "Profession",
        motherNameLabel: "Mother's full name",
        nationalityLabel: "Nationality",
        datePlaceholder: "DD/MM/YYYY",
        cancel: "Cancel",
        downloadPdfTitle: "Download PDF",
        downloadPdf: "Download PDF",
        extractedInfoTitle: "Extracted information",
        generatedBy: "© Extract generated by MindState AI - OCR Scanner",
        pdfFileName: "Identity_Card_Data.pdf",
        backToChat: "Back to chat",
        scanDocumentTitle: "Scan your documents",
        step1Subtitle: "Step 1 - Capture your documents",
        step1Badge: "Step 1/2",
        backToScanner: "Back to scanner",
        backToScannerNav: "Back to scanner",
        backToChatNav: "Back to chat",
        backToFrontNav: "Back to the front side",
        verifyInfoTitle: "Verify information",
        step2Subtitle: "Step 2 - Finalize and confirm your information",
        step2Badge: "Step 2/2",
        step3Badge: "Step 3/3",
        ocrDataTitle: "OCR extracted data",
        ocrDataSubtitle: "Review and complete if needed",
        labelLastName: "Last name",
        labelFirstName: "First name",
        labelCardNumber: "Card No.",
        labelBirthDate: "Birth",
        issueDateLabel: "Issue date",
        fingerprintNumberLabel: "Fingerprint number",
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

        // New labels
        comarFormTitle: "COMAR FORM",
        comarFormSubtitle: "Comar automobile insurance form",
        continueToComar: "Continue to COMAR",
        cinFrontTitle: "ID Card Front",
        cinBackTitle: "ID Card Back",
        carteGriseTitle: "Registration Certificate",
        uploadCINFront: "Upload ID Card Front",
        uploadCINBack: "Upload ID Card Back",
        uploadCarteGrise: "Upload Registration Certificate",
        processingFile: "Processing file...",
        fileUploaded: "File uploaded successfully",
        allDocumentsUploaded: "All documents have been uploaded",
        nextStep: "Next step",
        uploadSuccess: "Upload successful",
        uploadError: "Upload error",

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

// Fonction pour transformer les données combinées (CIN + carte grise) au format BankBhFormData
const transformCombinedToComar = (
    cinData: OCRResponseData | null,
    carteGrise: CarteGriseData | null
): Partial<BankBhFormData> => {
    const result: Partial<BankBhFormData> = {};

    // Données de la CIN (prioritaires pour les infos personnelles)
    if (cinData) {
        result.nameOrCompanyName = cinData.nom || "";
        result.firstName = cinData.prenom || "";
        result.address = cinData.adresse || "";
        result.idNumber = cinData.cin || cinData.numeroCarte || "";
        result.profession = cinData.profession || "";
        result.dateOfBirth = cinData.dateNaissance ? new Date(cinData.dateNaissance) : undefined;
        result.placeOfBirth = cinData.lieuNaissance || "";
        result.nationality = cinData.nationalite || "";
        result.idIssueDate = cinData.dateEtablissement ? new Date(cinData.dateEtablissement) : undefined;
        result.nom = cinData.nom || "";
        result.prenom = cinData.prenom || "";
        result.cin = cinData.cin || cinData.numeroCarte || "";
    }

    // Données de la carte grise (pour les infos véhicule)
    if (carteGrise) {
        const fullName = carteGrise["Nom et Prénom / الإسم واللقب"] || "";
        const nameParts = fullName.split(' ');

        // Ne remplacer les infos personnelles que si elles ne sont pas déjà dans la CIN
        if (!cinData) {
            result.nameOrCompanyName = nameParts[0] || "";
            result.firstName = nameParts.slice(1).join(' ') || "";
            result.address = carteGrise["Adresse / العنوان"] || "";
            result.idNumber = carteGrise["CIN (ou MF) / ب ت و (أو م ج)"] || "";
            result.profession = carteGrise["Activité / النشاط"] || "";
            result.nom = nameParts[0] || "";
            result.prenom = nameParts.slice(1).join(' ') || "";
            result.cin = carteGrise["CIN (ou MF) / ب ت و (أو م ج)"] || "";
        }

        // Données véhicule (toujours de la carte grise)
        result.vehicleBrand = carteGrise["Constructeur / الصانع"] || "";
        result.vehicleModel = carteGrise["Type constructeur / نوع الصنع"] || "";
        result.registrationNumber = carteGrise["N° d'immatriculation"] || "";
        result.vehicleType = carteGrise["Genre / الصنف"] || "";
        result.firstRegistrationDate = carteGrise["DPMC / تاريخ أول إذن بالجولان"] || "";
        result.numeroCarte = carteGrise["N° d'immatriculation"] || "";
    }

    return result;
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
const Insurance: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = getOCRTranslations(currentLanguage);

    // États pour les données OCR
    const [cinFrontData, setCinFrontData] = useState<OCRResponseData | null>(null);
    const [cinBackData, setCinBackData] = useState<OCRResponseData | null>(null);
    const [carteGriseRawData, setCarteGriseRawData] = useState<OCRResponseData | null>(null);

    // États pour les fichiers et prévisualisations
    const [cinFrontFile, setCinFrontFile] = useState<File | null>(null);
    const [cinFrontPreview, setCinFrontPreview] = useState<string | null>(null);
    const [cinBackFile, setCinBackFile] = useState<File | null>(null);
    const [cinBackPreview, setCinBackPreview] = useState<string | null>(null);
    const [carteGriseFile, setCarteGriseFile] = useState<File | null>(null);
    const [carteGrisePreview, setCarteGrisePreview] = useState<string | null>(null);

    // États pour les données transformées
    const [combinedCinData, setCombinedCinData] = useState<OCRResponseData | null>(null);
    const [carteGriseData, setCarteGriseData] = useState<Partial<CarteGriseData> | null>(null);

    const [uploadMessage, setUploadMessage] = useState<string | null>(null);
    const [apiStatus, setApiStatus] = useState<"checking" | "connected" | "error">("checking");
    const [apiMessage, setApiMessage] = useState<string>("");
    const [showForm, setShowForm] = useState(false);
    const [showComarForm, setShowComarForm] = useState(false);
    const [comarFormData, setComarFormData] = useState<Partial<BankBhFormData> | null>(null);

    // États pour gérer le flux d'upload
    const [currentUploadStep, setCurrentUploadStep] = useState<"cinFront" | "cinBack" | "carteGrise">("cinFront");
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState<string | null>(null);

    // Référence pour l'input file
    const fileInputRef = React.useRef<HTMLInputElement>(null);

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
                console.warn(`⚠️ API OCR non accessible.\nMessage: ${result.message}\n\n`);
            }
        };

        testApi();
        const interval = setInterval(testApi, 30000);

        return () => clearInterval(interval);
    }, []);

    // Combiner les données CIN quand les deux faces sont disponibles
    useEffect(() => {
        if (cinFrontData && cinBackData) {
            const combined = combineFrontAndBackData(cinFrontData, cinBackData);
            setCombinedCinData(combined);
            console.log("Données CIN combinées:", combined);
        }
    }, [cinFrontData, cinBackData]);

    // Nettoyer les URLs des prévisualisations
    useEffect(() => {
        return () => {
            if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
            if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
            if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);
        };
    }, []);

    // Fonction pour transformer les données OCR carte grise en format CarteGriseData
    const transformOCRToCarteGrise = (ocrData: OCRResponseData): Partial<CarteGriseData> => {
        return {
            "N° d'immatriculation": ocrData.numeroCarte || "",
            "Nom et Prénom / الإسم واللقب": `${ocrData.prenom} ${ocrData.nom}`.trim() || "",
            "Adresse / العنوان": ocrData.adresse || "",
            "CIN (ou MF) / ب ت و (أو م ج)": ocrData.cin || "",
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

    const handleFileSelect = async (file: File) => {
        setIsUploading(true);
        setUploadError(null);
        setUploadProgress(0);

        // Simulation de progression
        const interval = setInterval(() => {
            setUploadProgress(prev => Math.min(prev + 10, 90));
        }, 200);

        try {
            // Créer la prévisualisation
            if (file.type.startsWith("image/")) {
                const url = URL.createObjectURL(file);

                if (currentUploadStep === "cinFront") {
                    setCinFrontFile(file);
                    setCinFrontPreview(url);
                } else if (currentUploadStep === "cinBack") {
                    setCinBackFile(file);
                    setCinBackPreview(url);
                } else if (currentUploadStep === "carteGrise") {
                    setCarteGriseFile(file);
                    setCarteGrisePreview(url);
                }
            }

            // Upload du fichier
            const result = await ocrService.uploadDocument(file);
            clearInterval(interval);
            setUploadProgress(100);

            if (!result.success || !result.data) {
                throw new Error(result.message || t.ocrFailure);
            }

            const data = result.data;
            setUploadMessage(t.uploadSuccess);

            // Stocker les données selon l'étape courante
            if (currentUploadStep === "cinFront") {
                setCinFrontData(data);
                setTimeout(() => {
                    setCurrentUploadStep("cinBack");
                    setIsUploading(false);
                    setUploadProgress(0);
                }, 1000);
            } else if (currentUploadStep === "cinBack") {
                setCinBackData(data);
                setTimeout(() => {
                    setCurrentUploadStep("carteGrise");
                    setIsUploading(false);
                    setUploadProgress(0);
                }, 1000);
            } else if (currentUploadStep === "carteGrise") {
                setCarteGriseRawData(data);
                const transformed = transformOCRToCarteGrise(data);
                setCarteGriseData(transformed);
                setUploadMessage(t.allDocumentsUploaded);
                setTimeout(() => {
                    setShowForm(true);
                    setIsUploading(false);
                    setUploadProgress(0);
                }, 1000);
            }
        } catch (error: any) {
            clearInterval(interval);
            setUploadError(error.message || t.uploadError);
            setIsUploading(false);

            // Nettoyer la prévisualisation en cas d'erreur
            if (currentUploadStep === "cinFront") {
                if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
                setCinFrontFile(null);
                setCinFrontPreview(null);
            } else if (currentUploadStep === "cinBack") {
                if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
                setCinBackFile(null);
                setCinBackPreview(null);
            } else if (currentUploadStep === "carteGrise") {
                if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);
                setCarteGriseFile(null);
                setCarteGrisePreview(null);
            }
        }
    };

    const handleRemoveFile = (step: "cinFront" | "cinBack" | "carteGrise") => {
        if (step === "cinFront") {
            if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
            setCinFrontFile(null);
            setCinFrontPreview(null);
            setCinFrontData(null);
        } else if (step === "cinBack") {
            if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
            setCinBackFile(null);
            setCinBackPreview(null);
            setCinBackData(null);
        } else if (step === "carteGrise") {
            if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);
            setCarteGriseFile(null);
            setCarteGrisePreview(null);
            setCarteGriseRawData(null);
            setCarteGriseData(null);
        }
    };

    const handleFormSubmit = (formData: CarteGriseData) => {
        console.log("Formulaire soumis:", formData);
        // Retourner à la page précédente avec les données
        navigate(-1, { state: { carteGriseData: formData } });
    };

    // Fonction pour continuer vers le formulaire COMAR
    const handleContinueToComar = (formData: CarteGriseData) => {
        console.log("Continuer vers COMAR avec les données:", formData);
        console.log("Données CIN combinées:", combinedCinData);

        // Transformer les données combinées (CIN + carte grise) au format attendu par ComarOCR
        const transformedData = transformCombinedToComar(combinedCinData, formData);
        setComarFormData(transformedData);
        setShowComarForm(true);
    };

    const resetScan = () => {
        // Nettoyer les prévisualisations
        if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
        if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
        if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);

        setCinFrontData(null);
        setCinBackData(null);
        setCarteGriseRawData(null);
        setCombinedCinData(null);
        setCarteGriseData(null);
        setCinFrontFile(null);
        setCinBackFile(null);
        setCarteGriseFile(null);
        setCinFrontPreview(null);
        setCinBackPreview(null);
        setCarteGrisePreview(null);
        setCurrentUploadStep("cinFront");
        setShowForm(false);
        setShowComarForm(false);
        setComarFormData(null);
        setUploadMessage(null);
        setUploadError(null);
        setIsUploading(false);
        setUploadProgress(0);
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

    // Déterminer l'étape actuelle (1, 2, ou 3)
    const getCurrentStep = () => {
        if (currentUploadStep === "cinFront") return 1;
        if (currentUploadStep === "cinBack") return 2;
        if (currentUploadStep === "carteGrise") return 3;
        return 3;
    };

    // Obtenir le fichier et la prévisualisation pour l'étape courante
    const getCurrentFileAndPreview = () => {
        if (currentUploadStep === "cinFront") {
            return { file: cinFrontFile, preview: cinFrontPreview };
        } else if (currentUploadStep === "cinBack") {
            return { file: cinBackFile, preview: cinBackPreview };
        } else {
            return { file: carteGriseFile, preview: carteGrisePreview };
        }
    };

    const { file: currentFile, preview: currentPreview } = getCurrentFileAndPreview();

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <div className="w-full px-4 py-4 bg-white border-b border-gray-200">
                <div className="flex items-center justify-between max-w-7xl mx-auto">
                    <button
                        onClick={() => {
                            if (showComarForm) {
                                setShowComarForm(false);
                                setComarFormData(null);
                            } else if (showForm) {
                                resetScan();
                            } else if (currentUploadStep === "cinFront") {
                                navigate(-1);
                            } else if (currentUploadStep === "cinBack") {
                                setCurrentUploadStep("cinFront");
                                handleRemoveFile("cinFront");
                            } else if (currentUploadStep === "carteGrise") {
                                setCurrentUploadStep("cinBack");
                                handleRemoveFile("cinBack");
                            }
                        }}
                        className="group flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                        <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
                        <span className="font-medium text-gray-700 group-hover:text-gray-900">
                            {showComarForm
                                ? "Retour à la vérification"
                                : showForm
                                    ? t.backToScannerNav
                                    : currentUploadStep === "cinFront"
                                        ? t.backToChatNav
                                        : currentUploadStep === "cinBack"
                                            ? "Retour au recto CIN"
                                            : "Retour au verso CIN"}
                        </span>
                    </button>
                    <ApiStatusIndicator />
                </div>
            </div>

            <main className="w-full px-4 py-8 max-w-7xl mx-auto">
                {showComarForm && comarFormData ? (
                    <div className="animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-2xl font-bold text-gray-900">
                                        {t.comarFormTitle}
                                    </h2>
                                    <p className="text-gray-600">{t.comarFormSubtitle}</p>
                                </div>
                                <div className="px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 text-purple-800 rounded-full text-sm font-medium border border-purple-200">
                                    Formulaire COMAR
                                </div>
                            </div>

                            <ComarOCR
                                initialData={comarFormData}
                                translations={
                                    combinedCinData
                                        ? {
                                            french: getDataInLanguage(combinedCinData, 'french') as any,
                                            arabic: getDataInLanguage(combinedCinData, 'arabic') as any,
                                        }
                                        : carteGriseRawData
                                            ? {
                                                french: getDataInLanguage(carteGriseRawData, 'french') as any,
                                                arabic: getDataInLanguage(carteGriseRawData, 'arabic') as any,
                                            }
                                            : undefined
                                }
                                autoFilledFields={[
                                    'nameOrCompanyName',
                                    'firstName',
                                    'address',
                                    'idNumber',
                                    'profession',
                                    'vehicleBrand',
                                    'vehicleModel',
                                    'registrationNumber',
                                    'vehicleType',
                                    'firstRegistrationDate',
                                    'cin',
                                    'numeroCarte',
                                    'nom',
                                    'prenom',
                                    'dateOfBirth',
                                    'placeOfBirth',
                                    'nationality',
                                    'idIssueDate'
                                ]}
                            />
                        </div>
                    </div>
                ) : !showForm ? (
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
                                    {t.stepProgressLabel(getCurrentStep(), 3)}
                                </div>
                            </div>

                            {/* Indicateur de progression des uploads */}
                            <div className="mb-8">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-4">
                                        <div className={`flex items-center gap-2 ${cinFrontData ? 'text-green-600' : 'text-gray-400'}`}>
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${cinFrontData ? 'bg-green-100' : 'bg-gray-100'}`}>
                                                {cinFrontData ? <Check className="w-4 h-4" /> : <span className="text-xs">1</span>}
                                            </div>
                                            <span className="text-sm">{t.cinFrontTitle}</span>
                                        </div>
                                        <div className={`flex items-center gap-2 ${cinBackData ? 'text-green-600' : 'text-gray-400'}`}>
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${cinBackData ? 'bg-green-100' : 'bg-gray-100'}`}>
                                                {cinBackData ? <Check className="w-4 h-4" /> : <span className="text-xs">2</span>}
                                            </div>
                                            <span className="text-sm">{t.cinBackTitle}</span>
                                        </div>
                                        <div className={`flex items-center gap-2 ${carteGriseData ? 'text-green-600' : 'text-gray-400'}`}>
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${carteGriseData ? 'bg-green-100' : 'bg-gray-100'}`}>
                                                {carteGriseData ? <Check className="w-4 h-4" /> : <span className="text-xs">3</span>}
                                            </div>
                                            <span className="text-sm">{t.carteGriseTitle}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-2.5">
                                    <div
                                        className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                                        style={{
                                            width: `${
                                                (cinFrontData ? 33.33 : 0) +
                                                (cinBackData ? 33.33 : 0) +
                                                (carteGriseData ? 33.33 : 0)
                                            }%`
                                        }}
                                    ></div>
                                </div>
                                {uploadMessage && (
                                    <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                                        <p className="text-sm text-green-700 flex items-center gap-2">
                                            <CheckCircle className="w-4 h-4" />
                                            {uploadMessage}
                                        </p>
                                    </div>
                                )}
                                {uploadError && (
                                    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                                        <p className="text-sm text-red-700 flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4" />
                                            {uploadError}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Zone d'upload simplifiée - uniquement le bouton */}
                            <div className="bg-gradient-to-br from-white to-blue-50 rounded-2xl p-8">
                                <div className="flex flex-col items-center justify-center gap-6">
                                    <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center">
                                        {isUploading ? (
                                            <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
                                        ) : currentUploadStep === "carteGrise" ? (
                                            <Car className="w-12 h-12 text-blue-600" />
                                        ) : (
                                            <Camera className="w-12 h-12 text-blue-600" />
                                        )}
                                    </div>

                                    <div className="text-center">
                                        <h4 className="font-semibold text-xl text-gray-800 mb-2">
                                            {currentUploadStep === "cinFront" && t.cinFrontTitle}
                                            {currentUploadStep === "cinBack" && t.cinBackTitle}
                                            {currentUploadStep === "carteGrise" && t.carteGriseTitle}
                                        </h4>
                                        <p className="text-gray-600 mb-3">
                                            {t.scanIdSubtitle}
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

                                    {/* Barre de progression pendant l'upload */}
                                    {isUploading && (
                                        <div className="w-full max-w-md">
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm font-medium text-blue-600">
                                                    {t.processingFile}
                                                </span>
                                                <span className="text-sm text-gray-500">{uploadProgress}%</span>
                                            </div>
                                            <div className="w-full bg-gray-200 rounded-full h-2.5">
                                                <div
                                                    className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                                                    style={{ width: `${uploadProgress}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Prévisualisation du fichier si présent */}
                                    {currentFile && currentPreview && !isUploading && (
                                        <div className="w-full max-w-md bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-4">
                                            <div className="w-20 h-16 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
                                                <img
                                                    src={currentPreview}
                                                    alt="Preview"
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                            <div className="flex-1">
                                                <div className="font-medium text-gray-800 truncate">
                                                    {currentFile.name}
                                                </div>
                                                <div className="text-sm text-gray-500">
                                                    {(currentFile.size / 1024).toFixed(2)} KB
                                                </div>
                                                <div className="mt-1 inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                                    <Check className="w-3 h-3" />
                                                    <span>{t.fileUploaded}</span>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleRemoveFile(currentUploadStep)}
                                                className="p-2 hover:bg-gray-100 rounded-lg transition"
                                            >
                                                <X className="w-5 h-5 text-gray-500" />
                                            </button>
                                        </div>
                                    )}

                                    {/* Bouton d'upload */}
                                    {!isUploading && !currentFile && (
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 shadow-lg hover:shadow-xl transition-all duration-300 font-medium flex items-center gap-3 text-lg"
                                            disabled={apiStatus !== "connected"}
                                        >
                                            <Upload className="w-6 h-6" />
                                            {currentUploadStep === "cinFront" && t.uploadCINFront}
                                            {currentUploadStep === "cinBack" && t.uploadCINBack}
                                            {currentUploadStep === "carteGrise" && t.uploadCarteGrise}
                                        </button>
                                    )}

                                    {/* Message si API non connectée */}
                                    {apiStatus !== "connected" && !isUploading && (
                                        <p className="text-sm text-yellow-600 bg-yellow-50 px-4 py-2 rounded-lg">
                                            {t.waitingApi}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Input file caché */}
                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                accept=".jpg,.jpeg,.png,.pdf,.heic"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        handleFileSelect(file);
                                        // Réinitialiser l'input pour permettre de sélectionner le même fichier à nouveau
                                        e.target.value = '';
                                    }
                                }}
                                disabled={isUploading || apiStatus !== "connected"}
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

                            {/* Résumé des données CIN si disponibles */}
                            {combinedCinData && (
                                <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-6 mb-6">
                                    <div className="flex items-center gap-3 mb-4">
                                        <User className="w-6 h-6 text-blue-600 flex-shrink-0" />
                                        <div className="flex-1">
                                            <h4 className="font-semibold text-blue-800">
                                                Données CIN
                                            </h4>
                                            <p className="text-sm text-blue-700">
                                                Informations extraites de votre carte d'identité
                                            </p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 text-sm">
                                        {combinedCinData.nom && (
                                            <div className="bg-white/70 p-2 rounded border border-blue-100">
                                                <span className="text-gray-600">Nom:</span> {combinedCinData.nom}
                                            </div>
                                        )}
                                        {combinedCinData.prenom && (
                                            <div className="bg-white/70 p-2 rounded border border-blue-100">
                                                <span className="text-gray-600">Prénom:</span> {combinedCinData.prenom}
                                            </div>
                                        )}
                                        {combinedCinData.numeroCarte && (
                                            <div className="bg-white/70 p-2 rounded border border-blue-100">
                                                <span className="text-gray-600">N° Carte:</span> {combinedCinData.numeroCarte}
                                            </div>
                                        )}
                                        {combinedCinData.dateNaissance && (
                                            <div className="bg-white/70 p-2 rounded border border-blue-100">
                                                <span className="text-gray-600">Naissance:</span> {combinedCinData.dateNaissance}
                                            </div>
                                        )}
                                        {combinedCinData.adresse && (
                                            <div className="bg-white/70 p-2 rounded border border-blue-100 col-span-2">
                                                <span className="text-gray-600">Adresse:</span> {combinedCinData.adresse}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Résumé des données carte grise */}
                            {carteGriseData && (
                                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6">
                                    <div className="flex items-center gap-3 mb-4">
                                        <Car className="w-6 h-6 text-green-600 flex-shrink-0" />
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
                                            {carteGriseData["CIN (ou MF) / ب ت و (أو م ج)"] && (
                                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                                    <span className="text-gray-600 font-medium">{t.cinLabel}:</span>{" "}
                                                    {carteGriseData["CIN (ou MF) / ب ت و (أو م ج)"]}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {uploadMessage && (
                                <div className="mb-6 p-3 bg-white/80 rounded-lg border border-green-100">
                                    <p className="text-sm text-gray-700">{uploadMessage}</p>
                                </div>
                            )}

                            <CarteGriseForm
                                initialData={carteGriseData || undefined}
                                onSubmit={handleFormSubmit}
                                onBack={resetScan}
                                t={t}
                            />

                            {/* Bouton pour continuer vers COMAR (après le formulaire) */}
                            <div className="mt-4 flex justify-end">
                                <button
                                    onClick={() => carteGriseData && handleContinueToComar(carteGriseData as CarteGriseData)}
                                    className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 shadow-md hover:shadow-lg transition-all duration-300 font-medium flex items-center gap-2"
                                    disabled={!carteGriseData}
                                >
                                    <Car className="w-5 h-5" />
                                    <span>{t.continueToComar}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};

export default Insurance;