import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { jsPDF } from "jspdf";
import { ComarOCR } from "./InsuranceAgent/ComarOCR";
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
} from "lucide-react";
import {
  ocrService,
  OCRResponseData,
  IdentityFormData,
  UploadResponse,
  combineFrontAndBackData,
  getDataInLanguage,
} from "../../api/ocrService";
import STBForm from "./BankChat/STBForm";
import FormulaireATB from "./BankChat/FormulaireATB";
import { BHFormOcr } from "./BankChat/BHFormOcr";
import MAREForm from './BankChat/MAREForm';
import {
  mapOCRToBankForm,
  getAutoFilledFields,
  mapIdentityToBankForm,
} from "./BankChat/ocrFormMapper";
type IdentityCardData = OCRResponseData;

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
  partnersLabel: string;
  bankStbName: string;
  bankBhName: string;
  bankAtbName: string;
  bankZitounaName: string;
  bankGenericName: string;
  bankStbDescription: string;
  bankStandardDescription: string;
  changeBank: string;
  bankStbTitle: string;
  bankBhTitle: string;
  bankAtbTitle: string;
  bankZitounaTitle: string;
  bankComarName: string;
  bankComarTitle: string;
  bankFormTitleStb: string;
  bankFormTitleBh: string;
  bankFormTitleAtb: string;
  bankFormTitleZitouna: string;
  bankFormTitleComar: string;
  bankFormTitleGeneric: string;
  bankFormSubtitleStb: string;
  bankFormSubtitleComar: string;
  bankFormSubtitleStandard: string;
  genericBankLabel: string;
  genericBankTitle: string;
  pdfLabels: Record<string, string>;
  showInArabic: string;
  showInFrench: string;
  dataLanguage: string;
};

const ocrTranslations: Record<string, OCRTranslations> = {
  Français: {
    secureService: "Service OCR sécurisé",
    scanIdTitle: "Scan de votre carte d'identité",
    scanIdSubtitle: "Téléchargez une photo claire de votre carte d'identité",
    scanSideTitle: (sideLabel: string) =>
      `Scan du ${sideLabel} de votre carte d'identité`,
    analyzing: "Analyse en cours...",
    checkingConnection: "Vérification de la connexion...",
    clickOrDrop: "Cliquez ou déposez votre fichier",
    addOtherSide: "Ajouter l'autre face",
    dragDropBrowse:
      "Glissez-déposez votre fichier ici ou cliquez pour parcourir",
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
    scanDocumentTitle: "Scanner votre document",
    step1Subtitle: "Étape 1 - Capture de votre carte d'identité",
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
    bankComarName: "Comar Assurances",
    bankComarTitle: "Comar - Assurance Automobile",
    bankFormTitleComar: "FORMULAIRE COMAR",
    bankFormSubtitleComar: "Formulaire d'assurance automobile Comar",
    apiConnecting: "Connexion...",
    stepProgressLabel: (current: number, total: number) =>
      `Étape ${current}/${total}`,
    partnersLabel: "Partenaires :",
    bankStbName: "Société Tunisienne de Banque (STB)",
    bankBhName: "Banque de l'Habitat (BH)",
    bankAtbName: "Arab Tunisian Bank (ATB)",
    bankZitounaName: "Banque Zitouna",
    bankGenericName: "Banque générique",
    bankStbDescription: "Formulaire spécifique STB avec champs optimisés",
    bankStandardDescription: "Formulaire standard",
    changeBank: "Changer",
    bankStbTitle: "STB - Société Tunisienne de Banque",
    bankBhTitle: "BH - Banque de l'Habitat",
    bankAtbTitle: "ATB - Arab Tunisian Bank",
    bankZitounaTitle: "Banque Zitouna",
    bankFormTitleStb: "FORMULAIRE STB",
    bankFormTitleBh: "FORMULAIRE BH",
    bankFormTitleAtb: "FORMULAIRE ATB",
    bankFormTitleZitouna: "FORMULAIRE ZITOUNA",
    bankFormTitleGeneric: "FORMULAIRE GÉNÉRIQUE",
    bankFormSubtitleStb: "Formulaire spécifique Société Tunisienne de Banque",
    bankFormSubtitleStandard: "Formulaire standard",
    genericBankLabel: "Générique",
    genericBankTitle: "Formulaire générique",
    showInArabic: "Afficher en arabe",
    showInFrench: "Afficher en français",
    dataLanguage: "Langue des données",
    pdfLabels: {
      nom: "Nom",
      prenom: "Prénom",
      dateNaissance: "Date de naissance",
      lieuNaissance: "Lieu de naissance",
      numeroCarte: "Numéro de carte",
      adresse: "Adresse",
      profession: "Profession",
      nomMere: "Nom et prénom de la mère",
      nationalite: "Nationalité",
    },
  },
  English: {
    secureService: "Secure OCR service",
    scanIdTitle: "Scan your identity card",
    scanIdSubtitle: "Upload a clear photo of your identity card",
    scanSideTitle: (sideLabel: string) =>
      `Scan the ${sideLabel} side of your ID card`,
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
    rectoFaceLabel: "Front (front side)",
    versoFaceLabel: "Back (back side)",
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
    scanDocumentTitle: "Scan your document",
    step1Subtitle: "Step 1 - Capture your identity card",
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
    stepProgressLabel: (current: number, total: number) =>
      `Step ${current}/${total}`,
    partnersLabel: "Partners:",
    bankStbName: "Société Tunisienne de Banque (STB)",
    bankBhName: "Banque de l'Habitat (BH)",
    bankAtbName: "Arab Tunisian Bank (ATB)",
    bankZitounaName: "Banque Zitouna",
    bankGenericName: "Generic bank",
    bankStbDescription: "STB-specific form with optimized fields",
    bankStandardDescription: "Standard form",
    changeBank: "Change",
    bankStbTitle: "STB - Société Tunisienne de Banque",
    bankBhTitle: "BH - Banque de l'Habitat",
    bankAtbTitle: "ATB - Arab Tunisian Bank",
    bankZitounaTitle: "Zitouna Bank",
    bankComarName: "Comar Assurances",
    bankComarTitle: "Comar - Automobile Insurance",
    bankFormTitleStb: "STB FORM",
    bankFormTitleBh: "BH FORM",
    bankFormTitleAtb: "ATB FORM",
    bankFormTitleZitouna: "ZITOUNA FORM",
    bankFormTitleComar: "COMAR FORM",
    bankFormTitleGeneric: "GENERIC FORM",
    bankFormSubtitleStb: "STB-specific form",
    bankFormSubtitleComar: "Comar automobile insurance form",
    bankFormSubtitleStandard: "Standard form",
    genericBankLabel: "Generic",
    genericBankTitle: "Generic form",
    showInArabic: "Show in Arabic",
    showInFrench: "Show in French",
    dataLanguage: "Data Language",
    pdfLabels: {
      nom: "Last name",
      prenom: "First name",
      dateNaissance: "Date of birth",
      lieuNaissance: "Place of birth",
      numeroCarte: "Card number",
      adresse: "Address",
      profession: "Profession",
      nomMere: "Mother's full name",
      nationalite: "Nationality",
    },
  },
  Espagnol: {
    secureService: "Servicio OCR seguro",
    scanIdTitle: "Escanee su tarjeta de identidad",
    scanIdSubtitle: "Suba una foto clara de su tarjeta de identidad",
    scanSideTitle: (sideLabel: string) => `Escaneo del lado ${sideLabel} de su tarjeta de identidad`,
    analyzing: "Analizando...",
    checkingConnection: "Verificando conexión...",
    clickOrDrop: "Haga clic o suelte su archivo",
    addOtherSide: "Agregar la otra cara",
    dragDropBrowse: "Arrastre y suelte su archivo aquí o haga clic para buscar",
    waitingApi: "Esperando conexión con la API...",
    maxSize: "Máx 20MB",
    supportedFormats: "JPG, PNG, PDF",
    processing: "Procesando...",
    browseFiles: "Buscar archivos",
    dropHere: "Suelte su archivo aquí",
    processingInProgress: "Procesamiento en curso...",
    rectoShort: "frontal",
    versoShort: "posterior",
    rectoFaceLabel: "Frontal (cara delantera)",
    versoFaceLabel: "Posterior (cara trasera)",
    rectoPreviewAlt: "Vista previa frontal",
    versoPreviewAlt: "Vista previa posterior",
    quickFixTitle: "Solución rápida:",
    corsInstall: "Instale la extensión \"Allow CORS\" en Chrome/Firefox",
    corsStartServer: "Inicie el servidor FastAPI:",
    corsCheckUrl: "Verifique la URL: http://localhost:8000",
    goToForm: "Ir directamente al formulario",
    ocrFailure: "Fallo en la extracción OCR",
    unexpectedError: "Ocurrió un error inesperado",
    manualModeActivated: "Modo manual activado",
    frontInfoTitle: "Información del anverso",
    frontInfoSubtitle: "Datos extraídos del anverso",
    backInfoTitle: "Información del reverso",
    backInfoSubtitle: "Datos extraídos del reverso",
    lastNameLabel: "Apellido",
    firstNameLabel: "Nombre",
    birthDateLabel: "Fecha de nacimiento",
    birthPlaceLabel: "Lugar de nacimiento",
    cardNumberLabel: "Número de tarjeta",
    addressLabel: "Dirección",
    professionLabel: "Profesión",
    motherNameLabel: "Nombre completo de la madre",
    nationalityLabel: "Nacionalidad",
    datePlaceholder: "DD/MM/AAAA",
    cancel: "Cancelar",
    downloadPdfTitle: "Descargar PDF",
    downloadPdf: "Descargar PDF",
    extractedInfoTitle: "Información extraída",
    generatedBy: "© Extracto generado por MindState AI - OCR Scanner",
    pdfFileName: "Datos_Tarjeta_Identidad.pdf",
    backToChat: "Volver al chat",
    scanDocumentTitle: "Escanee su documento",
    step1Subtitle: "Paso 1 - Capture su tarjeta de identidad",
    step1Badge: "Paso 1/2",
    backToScanner: "Volver al escáner",
    backToScannerNav: "Volver al escáner",
    backToChatNav: "Volver al chat",
    backToFrontNav: "Volver al anverso",
    verifyInfoTitle: "Verificación de información",
    step2Subtitle: "Paso 2 - Finalice y confirme su información",
    step2Badge: "Paso 2/2",
    step3Badge: "Paso 3/3",
    ocrDataTitle: "Datos extraídos por OCR",
    ocrDataSubtitle: "Revise y complete si es necesario",
    labelLastName: "Apellido",
    labelFirstName: "Nombre",
    labelCardNumber: "Nº tarjeta",
    labelBirthDate: "Nacimiento",
    issueDateLabel: "Fecha de emisión",
    fingerprintNumberLabel: "Número de huella",
    manualModeTitle: "Modo manual",
    manualModeSubtitle: "Complete los campos a continuación",
    apiConnected: "API conectada",
    apiLocalCors: "Modo local (CORS)",
    apiConnecting: "Conectando...",
    stepProgressLabel: (current: number, total: number) => `Paso ${current}/${total}`,
    partnersLabel: "Socios:",
    bankStbName: "Société Tunisienne de Banque (STB)",
    bankBhName: "Banque de l'Habitat (BH)",
    bankAtbName: "Arab Tunisian Bank (ATB)",
    bankZitounaName: "Banque Zitouna",
    bankGenericName: "Banco genérico",
    bankStbDescription: "Formulario específico de STB con campos optimizados",
    bankStandardDescription: "Formulario estándar",
    changeBank: "Cambiar",
    bankStbTitle: "STB - Société Tunisienne de Banque",
    bankBhTitle: "BH - Banque de l'Habitat",
    bankAtbTitle: "ATB - Arab Tunisian Bank",
    bankZitounaTitle: "Banco Zitouna",
    bankComarName: "Comar Assurances",
    bankComarTitle: "Comar - Seguro Automóvil",
    bankFormTitleStb: "FORMULARIO STB",
    bankFormTitleBh: "FORMULARIO BH",
    bankFormTitleAtb: "FORMULARIO ATB",
    bankFormTitleZitouna: "FORMULARIO ZITOUNA",
    bankFormTitleComar: "FORMULARIO COMAR",
    bankFormTitleGeneric: "FORMULARIO GENÉRICO",
    bankFormSubtitleStb: "Formulario específico de STB",
    bankFormSubtitleComar: "Formulario de seguro automóvil Comar",
    bankFormSubtitleStandard: "Formulario estándar",
    genericBankLabel: "Genérico",
    genericBankTitle: "Formulario genérico",
    showInArabic: "Mostrar en árabe",
    showInFrench: "Mostrar en francés",
    dataLanguage: "Idioma de los datos",
    pdfLabels: {
      nom: "Apellido",
      prenom: "Nombre",
      dateNaissance: "Fecha de nacimiento",
      lieuNaissance: "Lugar de nacimiento",
      numeroCarte: "Número de tarjeta",
      adresse: "Dirección",
      profession: "Profesión",
      nomMere: "Nombre completo de la madre",
      nationalite: "Nacionalidad",
    },
  },
  Deutsch: {
    secureService: "Sicherer OCR‑Dienst",
    scanIdTitle: "Ausweis scannen",
    scanIdSubtitle: "Laden Sie ein klares Foto Ihres Ausweises hoch",
    scanSideTitle: (sideLabel: string) => `Scan der ${sideLabel}-Seite Ihres Ausweises`,
    analyzing: "Analyse läuft...",
    checkingConnection: "Verbindung wird geprüft...",
    clickOrDrop: "Klicken oder Datei ablegen",
    addOtherSide: "Andere Seite hinzufügen",
    dragDropBrowse: "Datei hier ablegen oder klicken, um auszuwählen",
    waitingApi: "Warten auf API‑Verbindung...",
    maxSize: "Max 20MB",
    supportedFormats: "JPG, PNG, PDF",
    processing: "Verarbeitung...",
    browseFiles: "Dateien durchsuchen",
    dropHere: "Datei hier ablegen",
    processingInProgress: "Verarbeitung läuft...",
    rectoShort: "Vorderseite",
    versoShort: "Rückseite",
    rectoFaceLabel: "Vorderseite",
    versoFaceLabel: "Rückseite",
    rectoPreviewAlt: "Vorschau Vorderseite",
    versoPreviewAlt: "Vorschau Rückseite",
    quickFixTitle: "Schnelllösung:",
    corsInstall: "Installieren Sie die Erweiterung \"Allow CORS\" in Chrome/Firefox",
    corsStartServer: "Starten Sie den FastAPI‑Server:",
    corsCheckUrl: "URL prüfen: http://localhost:8000",
    goToForm: "Direkt zum Formular",
    ocrFailure: "OCR‑Extraktion fehlgeschlagen",
    unexpectedError: "Ein unerwarteter Fehler ist aufgetreten",
    manualModeActivated: "Manueller Modus aktiviert",
    frontInfoTitle: "Informationen Vorderseite",
    frontInfoSubtitle: "Daten von der Vorderseite",
    backInfoTitle: "Informationen Rückseite",
    backInfoSubtitle: "Daten von der Rückseite",
    lastNameLabel: "Nachname",
    firstNameLabel: "Vorname",
    birthDateLabel: "Geburtsdatum",
    birthPlaceLabel: "Geburtsort",
    cardNumberLabel: "Kartennummer",
    addressLabel: "Adresse",
    professionLabel: "Beruf",
    motherNameLabel: "Vollständiger Name der Mutter",
    nationalityLabel: "Nationalität",
    datePlaceholder: "TT/MM/JJJJ",
    cancel: "Abbrechen",
    downloadPdfTitle: "PDF herunterladen",
    downloadPdf: "PDF herunterladen",
    extractedInfoTitle: "Extrahierte Informationen",
    generatedBy: "© Auszug generiert von MindState AI - OCR Scanner",
    pdfFileName: "Ausweis_Daten.pdf",
    backToChat: "Zurück zum Chat",
    scanDocumentTitle: "Dokument scannen",
    step1Subtitle: "Schritt 1 - Ausweis erfassen",
    step1Badge: "Schritt 1/2",
    backToScanner: "Zurück zum Scanner",
    backToScannerNav: "Zurück zum Scanner",
    backToChatNav: "Zurück zum Chat",
    backToFrontNav: "Zurück zur Vorderseite",
    verifyInfoTitle: "Informationen prüfen",
    step2Subtitle: "Schritt 2 - Angaben abschließen und bestätigen",
    step2Badge: "Schritt 2/2",
    step3Badge: "Schritt 3/3",
    ocrDataTitle: "OCR‑Daten",
    ocrDataSubtitle: "Bitte prüfen und ggf. ergänzen",
    labelLastName: "Nachname",
    labelFirstName: "Vorname",
    labelCardNumber: "Kartennr.",
    labelBirthDate: "Geburt",
    issueDateLabel: "Ausstellungsdatum",
    fingerprintNumberLabel: "Fingerabdruck‑Nummer",
    manualModeTitle: "Manueller Modus",
    manualModeSubtitle: "Bitte füllen Sie die Felder unten aus",
    apiConnected: "API verbunden",
    apiLocalCors: "Lokaler Modus (CORS)",
    apiConnecting: "Verbindung...",
    stepProgressLabel: (current: number, total: number) => `Schritt ${current}/${total}`,
    partnersLabel: "Partner:",
    bankStbName: "Société Tunisienne de Banque (STB)",
    bankBhName: "Banque de l'Habitat (BH)",
    bankAtbName: "Arab Tunisian Bank (ATB)",
    bankZitounaName: "Banque Zitouna",
    bankGenericName: "Generische Bank",
    bankStbDescription: "STB‑spezifisches Formular mit optimierten Feldern",
    bankStandardDescription: "Standardformular",
    changeBank: "Wechseln",
    bankStbTitle: "STB - Société Tunisienne de Banque",
    bankBhTitle: "BH - Banque de l'Habitat",
    bankAtbTitle: "ATB - Arab Tunisian Bank",
    bankZitounaTitle: "Zitouna Bank",
    bankComarName: "Comar Assurances",
    bankComarTitle: "Comar - Kfz‑Versicherung",
    bankFormTitleStb: "STB‑FORMULAR",
    bankFormTitleBh: "BH‑FORMULAR",
    bankFormTitleAtb: "ATB‑FORMULAR",
    bankFormTitleZitouna: "ZITOUNA‑FORMULAR",
    bankFormTitleComar: "COMAR‑FORMULAR",
    bankFormTitleGeneric: "GENERISCHES FORMULAR",
    bankFormSubtitleStb: "STB‑spezifisches Formular",
    bankFormSubtitleComar: "Comar‑Kfz‑Versicherungsformular",
    bankFormSubtitleStandard: "Standardformular",
    genericBankLabel: "Generisch",
    genericBankTitle: "Generisches Formular",
    showInArabic: "Auf Arabisch anzeigen",
    showInFrench: "Auf Französisch anzeigen",
    dataLanguage: "Datensprache",

    pdfLabels: {
      nom: "Nachname",
      prenom: "Vorname",
      dateNaissance: "Geburtsdatum",
      lieuNaissance: "Geburtsort",
      numeroCarte: "Kartennummer",
      adresse: "Adresse",
      profession: "Beruf",
      nomMere: "Vollständiger Name der Mutter",
      nationalite: "Nationalität",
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

// ─── OCRScanner Component ───────────────────────────────────────────────────
const OCRScanner: React.FC<{
  onUploadComplete: (response: UploadResponse) => void;
  onFileRemove: () => void;
  apiStatus: "checking" | "connected" | "error";
  side: "recto" | "verso";
  scanCompleted: boolean;
  hasImportedData?: boolean;
  t: OCRTranslations;
}> = ({
  onUploadComplete,
  onFileRemove,
  apiStatus,
  side,
  scanCompleted,
  hasImportedData = false,
  t,
}) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sideFiles, setSideFiles] = useState<{ recto?: File; verso?: File }>(
    {},
  );
  const [sidePreviews, setSidePreviews] = useState<{
    recto?: string;
    verso?: string;
  }>({});
  const [progress, setProgress] = useState(0);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const activeUploadControllerRef = React.useRef<AbortController | null>(null);

  const abortActiveUpload = () => {
    if (activeUploadControllerRef.current) {
      activeUploadControllerRef.current.abort();
      activeUploadControllerRef.current = null;
    }
  };

  const cancelActiveUpload = () => {
    abortActiveUpload();
    setUploading(false);
    setProgress(0);
  };

  useEffect(() => {
    return () => {
      abortActiveUpload();
    };
  }, []);

  const processFileUpload = async (file: File) => {
    cancelActiveUpload();
    const controller = new AbortController();
    activeUploadControllerRef.current = controller;

    setUploading(true);
    setError(null);
    setProgress(0);

    const progressInterval = setInterval(() => {
      setProgress((prev) => Math.min(prev + 15, 85));
    }, 300);

    try {
      const docType = side === "recto" ? "front_id_card" : "back_id_card";
      const result: UploadResponse = await ocrService.uploadDocument(file, docType, {
        signal: controller.signal,
      });

      if (controller.signal.aborted || result.message === "Traitement OCR annulé") {
        return;
      }

      setProgress(100);

      if (!result.success || !result.data) {
        setError(result.message || t.ocrFailure);
      }

      onUploadComplete(result);
    } catch (err: any) {
      setError(err.message || t.unexpectedError);
    } finally {
      clearInterval(progressInterval);
      if (activeUploadControllerRef.current === controller) {
        activeUploadControllerRef.current = null;
      }
      if (controller.signal.aborted) {
        setUploading(false);
        setProgress(0);
      } else {
        setTimeout(() => {
          setUploading(false);
          setProgress(0);
        }, 400);
      }
    }
  };

  const handleFileSelect = async (file: File) => {
    const validation = ocrService.validateFile(file);
    if (!validation.isValid) {
      setError(validation.error);
      return;
    }

    setSideFiles((prev) => ({ ...prev, [side]: file }));
    setError(null);

    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setSidePreviews((prev) => ({ ...prev, [side]: url }));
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

  const handleRetry = () => {
    cancelActiveUpload();
    setSideFiles((prev) => {
      const copy = { ...prev };
      delete copy[side];
      return copy;
    });
    if (sidePreviews[side]) {
      try {
        URL.revokeObjectURL(sidePreviews[side] as string);
      } catch { }
    }
    setSidePreviews((prev) => {
      const copy = { ...prev };
      delete copy[side];
      return copy;
    });
    setError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const isDisabled = uploading || apiStatus === "checking";
  const shouldHideScanHeader = scanCompleted || hasImportedData;

  return (
    <div className="space-y-6">
      {!shouldHideScanHeader && (
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4 px-4 py-2 rounded-full bg-gradient-to-r from-blue-50 to-cyan-50 text-blue-700 border border-blue-200">
            <Shield className="w-4 h-4" />
            <span className="text-sm font-medium">{t.secureService}</span>
          </div>
          <h3 className="text-2xl font-semibold text-gray-900 mb-2">
            {t.scanSideTitle(side === "recto" ? t.rectoShort : t.versoShort)}
          </h3>
          <p className="text-gray-600 max-w-md mx-auto">{t.scanIdSubtitle}</p>
        </div>
      )}

      {/* Show existing previews */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sideFiles.recto && (
          <div className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
            <div className="w-28 h-20 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
              {sidePreviews.recto ? (
                <img
                  src={sidePreviews.recto}
                  alt={t.rectoPreviewAlt}
                  className="w-full h-full object-contain"
                  onLoad={() => {
                    try {
                      URL.revokeObjectURL(sidePreviews.recto as string);
                    } catch { }
                  }}
                />
              ) : (
                <FileText className="w-8 h-8 text-blue-600" />
              )}
            </div>
            <div className="flex-1">
              <div className="font-medium text-gray-800 truncate">
                {sideFiles.recto.name}
              </div>
            </div>
            <button
              onClick={() => {
                cancelActiveUpload();
                setSideFiles((prev) => {
                  const c = { ...prev };
                  delete c.recto;
                  return c;
                });
                if (sidePreviews.recto) {
                  try {
                    URL.revokeObjectURL(sidePreviews.recto);
                  } catch { }
                }
                setSidePreviews((prev) => {
                  const c = { ...prev };
                  delete c.recto;
                  return c;
                });
                onFileRemove();
              }}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>
        )}
        {sideFiles.verso && (
          <div className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
            <div className="w-28 h-20 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
              {sidePreviews.verso ? (
                <img
                  src={sidePreviews.verso}
                  alt={t.versoPreviewAlt}
                  className="w-full h-full object-contain"
                  onLoad={() => {
                    try {
                      URL.revokeObjectURL(sidePreviews.verso as string);
                    } catch { }
                  }}
                />
              ) : (
                <FileText className="w-8 h-8 text-blue-600" />
              )}
            </div>
            <div className="flex-1">
              <div className="font-medium text-gray-800 truncate">
                {sideFiles.verso.name}
              </div>
            </div>
            <button
              onClick={() => {
                cancelActiveUpload();
                setSideFiles((prev) => {
                  const c = { ...prev };
                  delete c.verso;
                  return c;
                });
                if (sidePreviews.verso) {
                  try {
                    URL.revokeObjectURL(sidePreviews.verso);
                  } catch { }
                }
                setSidePreviews((prev) => {
                  const c = { ...prev };
                  delete c.verso;
                  return c;
                });
                onFileRemove();
              }}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>
        )}
      </div>

      {scanCompleted && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-center">
          <span className="font-medium">Données scannées et importées</span>
        </div>
      )}

      {/* Upload area */}
      {!scanCompleted && (
        <div
          className={`relative p-8 bg-gradient-to-br from-white to-blue-50 border-2 border-dashed rounded-2xl transition-all duration-300 ${dragOver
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
                {(sideFiles.recto || sideFiles.verso) &&
                  !(sideFiles.recto && sideFiles.verso)
                  ? t.addOtherSide
                  : t.clickOrDrop}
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
              className={`px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2 ${isDisabled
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

// ─── IdentityForm Component (unchanged) ─────────────────────────────────────
const IdentityForm: React.FC<{
  initialData?: Partial<IdentityFormData>;
  onSubmit: (data: IdentityFormData) => void;
  onBack?: () => void;
  t: OCRTranslations;
  ocrData?: OCRResponseData | null;
}> = ({ initialData, onSubmit, onBack, t, ocrData }) => {
  const [formData, setFormData] = useState<IdentityFormData>({
    nom: "",
    prenom: "",
    dateNaissance: "",
    lieuNaissance: "",
    nationalite: "تونس",
    numeroCarte: "",
    adresse: "",
    profession: "",
    nomMere: "",
    numeroEmpreinte: "",
    dateEtablissement: "",
  });

  const [dataLanguage, setDataLanguage] = useState<"arabic" | "french">(
    "french",
  );

  useEffect(() => {
    if (initialData) {
      console.log("Initial data reçu:", initialData);
      setFormData((prev) => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  // Update form when language changes
  useEffect(() => {
    if (ocrData) {
      const langData = getDataInLanguage(ocrData, dataLanguage);
      setFormData((prev) => ({ ...prev, ...langData }));
    }
  }, [dataLanguage, ocrData]);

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
      {/* Language Toggle */}
      {ocrData && ocrData.arabicData && ocrData.frenchData && (
        <div className="flex items-center justify-center gap-4 p-4 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-xl">
          <span className="text-sm font-medium text-gray-700">
            {t.dataLanguage}:
          </span>
          <div className="flex items-center gap-2 bg-white rounded-lg p-1 shadow-sm border border-gray-200">
            <button
              type="button"
              onClick={() => setDataLanguage("french")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${dataLanguage === "french"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
                }`}
            >
              {t.showInFrench}
            </button>
            <button
              type="button"
              onClick={() => setDataLanguage("arabic")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${dataLanguage === "arabic"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
                }`}
            >
              {t.showInArabic}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-6">
        {/* Front side info */}
        <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-cyan-100 rounded-lg flex items-center justify-center">
              <User className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h3 className="font-semibold text-xl text-gray-800">
                {t.frontInfoTitle}
              </h3>
              <p className="text-gray-600 text-sm">{t.frontInfoSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t.lastNameLabel} *
              </label>
              <input
                type="text"
                name="nom"
                value={formData.nom}
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t.firstNameLabel} *
              </label>
              <input
                type="text"
                name="prenom"
                value={formData.prenom}
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t.birthDateLabel} *
              </label>
              <input
                type="text"
                name="dateNaissance"
                value={formData.dateNaissance}
                onChange={handleChange}
                placeholder={t.datePlaceholder}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t.birthPlaceLabel}
              </label>
              <input
                type="text"
                name="lieuNaissance"
                value={formData.lieuNaissance}
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="block text-sm font-medium text-gray-700">
                {t.cardNumberLabel} *
              </label>
              <input
                type="text"
                name="numeroCarte"
                value={formData.numeroCarte}
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
            </div>
          </div>
        </div>

        {/* Back side info (only if data present) */}
        {(formData.adresse ||
          formData.profession ||
          formData.nomMere ||
          formData.numeroEmpreinte ||
          formData.dateEtablissement) && (
            <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-gradient-to-br from-green-100 to-emerald-100 rounded-lg flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-xl text-gray-800">
                    {t.backInfoTitle}
                  </h3>
                  <p className="text-gray-600 text-sm">{t.backInfoSubtitle}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {formData.adresse && (
                  <div className="space-y-2 md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.addressLabel}
                    </label>
                    <input
                      type="text"
                      name="adresse"
                      value={formData.adresse}
                      onChange={handleChange}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>
                )}
                {formData.profession && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.professionLabel}
                    </label>
                    <input
                      type="text"
                      name="profession"
                      value={formData.profession}
                      onChange={handleChange}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>
                )}
                {formData.nomMere && (
                  <div className="space-y-2 md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.motherNameLabel}
                    </label>
                    <input
                      type="text"
                      name="nomMere"
                      value={formData.nomMere}
                      onChange={handleChange}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>
                )}
                {formData.numeroEmpreinte && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.fingerprintNumberLabel}
                    </label>
                    <input
                      type="text"
                      name="numeroEmpreinte"
                      value={formData.numeroEmpreinte}
                      onChange={handleChange}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>
                )}
                {formData.dateEtablissement && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.issueDateLabel}
                    </label>
                    <input
                      type="text"
                      name="dateEtablissement"
                      value={formData.dateEtablissement}
                      onChange={handleChange}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

        {/* Nationality */}
        <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              {t.nationalityLabel} *
            </label>
            <input
              type="text"
              name="nationalite"
              value={formData.nationalite}
              readOnly
              className="w-full p-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
            />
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
        <button
          onClick={downloadPDF}
          className="px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-600 shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-3 font-medium group"
          title={t.downloadPdfTitle}
          type="button"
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
      </div>
    </form>
  );
};

// ─── Main Page Component (rest of the code - continuing on next response due to length)
const OCRScannerPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
  const t = getOCRTranslations(currentLanguage);

  const [scannedData, setScannedData] = useState<IdentityCardData | null>(null);
  const [frontData, setFrontData] = useState<OCRResponseData | null>(null);
  const [backData, setBackData] = useState<OCRResponseData | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<
    "checking" | "connected" | "error"
  >("checking");
  const [apiMessage, setApiMessage] = useState<string>("");
  const [currentSide, setCurrentSide] = useState<"front" | "back">("front");
  const [frontDetectedSide, setFrontDetectedSide] = useState<
    "front" | "back" | null
  >(null);
  const [backDetectedSide, setBackDetectedSide] = useState<
    "front" | "back" | null
  >(null);
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [scannerResetKey, setScannerResetKey] = useState(0);

  const resetScan = () => {
    setFrontData(null);
    setBackData(null);
    setFrontDetectedSide(null);
    setBackDetectedSide(null);
    setScannedData(null);
    setShowForm(false);
    setUploadMessage(null);
    setCurrentSide("front");
    setScannerResetKey((prev) => prev + 1);
  };

  // Restore selected bank from localStorage on mount
  useEffect(() => {
    const savedBank = localStorage.getItem("selectedBank");
    if (savedBank) {
      setSelectedBank(savedBank);
    }
  }, []);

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

  const handleUploadComplete = (response: UploadResponse) => {
    if (!response.success || !response.data) return;

    const data = response.data;
    const isBhFlow = selectedBank === "bh";
    setUploadMessage(response.message || null);

    // First upload
    if (!frontData && !backData) {
      setFrontData(data);
      setFrontDetectedSide((data.side as "front" | "back") ?? null);
      if (isBhFlow) {
        setScannedData(data);
      }
      setCurrentSide("back");
      return;
    }

    // Second upload
    if (frontData && !backData) {
      setBackData(data);
      setBackDetectedSide((data.side as "front" | "back") ?? null);

      const slot1 = frontData;
      const det1 = frontDetectedSide;
      const slot2 = data;
      const det2 = data.side as "front" | "back";

      const actualFront =
        det1 === "front" ? slot1 : det2 === "front" ? slot2 : slot1;
      const actualBack =
        det1 === "back" ? slot1 : det2 === "back" ? slot2 : slot2;

      const combined = combineFrontAndBackData(actualFront, actualBack);
      setScannedData(combined);
      console.log("Données combinées:", combined);
      if (!isBhFlow) {
        setShowForm(true);
      }

      const bank = localStorage.getItem("selectedBank");
      if (bank) {
        setSelectedBank(bank);
      }
      return;
    }

    if (data.side === "front") {
      setCurrentSide("back");
    } else {
      setCurrentSide("front");
    }
  };

  const handleFormSubmit = (formData: IdentityFormData) => {
    console.log("Formulaire soumis:", formData);
    navigate("/bank-agent/chat", {
      state: {
        formData: {
          ...formData,
          source: "ocr-scanner",
          timestamp: new Date().toISOString(),
          fileUploaded: !!scannedData,
          ocrData: scannedData,
          uploadMessage,
          apiStatus,
          bank: selectedBank || t.genericBankLabel,
        },
      },
    });
  };

  const ApiStatusIndicator = () => {
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${apiStatus === "connected"
          ? "bg-green-100 text-green-700 border border-green-200"
          : apiStatus === "error"
            ? "bg-yellow-100 text-yellow-700 border border-yellow-200"
            : "bg-blue-100 text-blue-700 border border-blue-200"
          }`}
      >
        <div
          className={`w-2 h-2 rounded-full ${apiStatus === "connected"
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

  const scanCompleted = Boolean(frontData && backData);

  return (
    <div className="min-h-screen ">
      {/* Header */}
      <div className="w-full px-4 py-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              if (showForm) {
                resetScan();
                return;
              }
              if (scanCompleted) {
                resetScan();
                return;
              }
              if (currentSide === "front") {
                navigate(-1);
              } else {
                resetScan();
              }
            }}
            className="group flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
            <span className="font-medium text-gray-700 group-hover:text-gray-900">
              {showForm || scanCompleted
                ? t.backToScannerNav
                : currentSide === "front"
                  ? t.backToChatNav
                  : t.backToFrontNav}
            </span>
          </button>
        </div>
      </div>

      <main className="w-full px-0 py-8">
        {!showForm ? (
          <div className="space-y-8 animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 mx-0">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-8">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                      {t.scanDocumentTitle}
                    </h2>
                    <p className="text-gray-600">{t.step1Subtitle}</p>
                  </div>

                  {/* Bank logos section */}
                  <div className="flex items-center gap-6 border-l border-gray-300 pl-8">
                    <span className="text-sm text-gray-500 font-medium">
                      {t.partnersLabel}
                    </span>
                    <div className="flex items-center gap-4">
                      <button
                        onClick={() => {
                          localStorage.setItem("selectedBank", "stb");
                          setSelectedBank("stb");
                          if (showForm) setShowForm(true);
                        }}
                        className={`hidden group transition-all hover:scale-105 focus:outline-none ${selectedBank === "stb"
                          ? "ring-2 ring-blue-500 ring-offset-2"
                          : ""
                          }`}
                        title={t.bankStbTitle}
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img
                            src="/stb.jpg"
                            alt="STB"
                            className="w-full h-auto max-h-12 object-contain"
                          />
                        </div>
                      </button>

                      <button
                        onClick={() => {
                          localStorage.setItem("selectedBank", "comar");
                          setSelectedBank("comar");
                          if (showForm) setShowForm(true);
                        }}
                        className={`hidden group transition-all hover:scale-105 focus:outline-none ${selectedBank === "comar"
                            ? "ring-2 ring-red-500 ring-offset-2"
                            : ""
                          }`}
                        title="Comar Assurances"
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img
                            src="/comar-logo.png"
                            alt="Comar"
                            className="w-full h-auto max-h-12 object-contain"
                          />
                        </div>
                      </button>

                      <button
                        onClick={() => {
                          localStorage.setItem("selectedBank", "bh");
                          setSelectedBank("bh");
                          setShowForm(false);
                        }}
                        className={`group transition-all hover:scale-105 focus:outline-none ${selectedBank === "bh"
                          ? "ring-2 ring-green-500 ring-offset-2"
                          : ""
                          }`}
                        title={t.bankBhTitle}
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img
                            src="/BH_BANK.png"
                            alt="BH"
                            className="w-full h-auto max-h-12 object-contain"
                          />
                        </div>
                      </button>
                      <button
                        onClick={() => {
                          localStorage.setItem("selectedBank", "zitouna");
                          setSelectedBank("zitouna");
                          if (showForm) setShowForm(true);
                        }}
                        className={`group transition-all hover:scale-105 focus:outline-none ${selectedBank === "zitouna"
                          ? "ring-2 ring-amber-500 ring-offset-2"
                          : ""
                          }`}
                        title={t.bankZitounaTitle}
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img
                            src="/zitouna_bank_logo.jpg"
                            alt="Zitouna"
                            className="w-full h-full object-contain scale-125"
                          />
                        </div>
                      </button>
                      <button
                        onClick={() => {
                          localStorage.setItem("selectedBank", "atb");
                          setSelectedBank("atb");
                          if (showForm) setShowForm(true);
                        }}
                        className={`hidden group transition-all hover:scale-105 focus:outline-none ${selectedBank === "atb"
                          ? "ring-2 ring-purple-500 ring-offset-2"
                          : ""
                          }`}
                        title={t.bankAtbTitle}
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img
                            src="/atb.png"
                            alt="ATB"
                            className="w-full h-auto max-h-12 object-contain"
                          />
                        </div>
                      </button>

                      {/* Logo MARÉ - Bouton cliquable */}
                      <button
                        onClick={() => {
                          localStorage.setItem('selectedBank', 'mare');
                          setSelectedBank('mare');
                          if (showForm) {
                            setShowForm(true);
                          }
                        }}
                        className={`hidden group transition-all hover:scale-105 focus:outline-none ${selectedBank === 'mare' ? 'ring-2 ring-cyan-500 ring-offset-2' : ''
                          }`}
                        title="MARÉ - Assurance Assistance au Voyage"
                      >
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                          <img src="/mare2.png" alt="MARÉ" className="w-full h-full object-contain" />
                        </div>
                      </button>

                      {/* Bouton "Aucune banque" */}
                      <button
                        onClick={() => {
                          localStorage.removeItem("selectedBank");
                          setSelectedBank(null);
                          if (showForm) setShowForm(true);
                        }}
                        className={`text-sm px-3 py-1 rounded-lg transition-colors ${selectedBank === null
                          ? "bg-gray-100 text-gray-700 border border-gray-300"
                          : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                          }`}
                        title={t.genericBankTitle}
                      >
                        {t.genericBankLabel}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="px-4 py-2 bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-800 rounded-full text-sm font-medium border border-blue-200">
                  {t.stepProgressLabel(currentSide === "front" ? 1 : 2, 3)}
                </div>
              </div>

              {selectedBank && (
                <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center p-2 border border-blue-300">
                        <img
                          src={
                            selectedBank === "stb"
                              ? "/stb.jpg"
                              : selectedBank === "bh"
                                ? "/BH_BANK.png"
                                : selectedBank === "atb"
                                  ? "/atb.png" :
                                  selectedBank === "zitouna"
                                    ? "/zitouna_bank_logo.jpg"
                                    :
                                  selectedBank === 'mare' ? '/mare2.png' : '/bank-generic.png'
                          }
                          alt={selectedBank}
                          className={`w-full h-full object-contain ${selectedBank === "zitouna" ? "scale-125" : ""}`}
                        />
                      </div>
                      <div>
                        <p className="font-medium text-blue-800">
                          {selectedBank === "stb"
                            ? t.bankStbName
                            : selectedBank === "bh"
                              ? t.bankBhName
                              : selectedBank === "atb"
                                ? t.bankAtbName
                                : selectedBank === "zitouna"
                                  ? t.bankZitounaName
                                : selectedBank === 'mare' ? 'MARÉ - La Méditerranéenne d\'Assurances et de Réassurance' :
                                  t.bankGenericName}
                        </p>
                        <p className="text-sm text-blue-600">
                          {selectedBank === "stb"
                            ? t.bankStbDescription
                            : selectedBank === 'mare' ? 'Formulaire d\'assurance assistance au voyage' :
                              t.bankStandardDescription}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <OCRScanner
                key={scannerResetKey}
                onUploadComplete={handleUploadComplete}
                onFileRemove={resetScan}
                apiStatus={apiStatus}
                side={currentSide === "front" ? "recto" : "verso"}
                scanCompleted={scanCompleted}
                hasImportedData={Boolean(scannedData)}
                t={t}
              />

              {selectedBank === "bh" && (
                <div className="mt-8 border-t border-gray-200 pt-8">
                  <BHFormOcr
                    scannedData={scannedData || undefined}
                    initialData={scannedData ? mapIdentityToBankForm(getDataInLanguage(scannedData, "french")) : undefined}
                    translations={
                      scannedData
                        ? {
                          french: mapIdentityToBankForm(getDataInLanguage(scannedData, "french")),
                          arabic: mapIdentityToBankForm(getDataInLanguage(scannedData, "arabic")),
                        }
                        : undefined
                    }
                    autoFilledFields={scannedData ? getAutoFilledFields(scannedData) : []}
                    formResetToken={scannerResetKey}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 mx-0">
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setScannedData(null);
                    setUploadMessage(null);
                    setSelectedBank(null);
                    localStorage.removeItem("selectedBank");
                  }}
                  className="group flex items-center gap-2 text-blue-600 hover:text-blue-800 transition-colors text-sm font-medium"
                >
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                  <span>{t.backToScanner}</span>
                </button>
              </div>

              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {t.verifyInfoTitle}
                  </h2>
                  <p className="text-gray-600">{t.step2Subtitle}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="px-4 py-2 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 rounded-full text-sm font-medium border border-green-200">
                    {t.step3Badge}
                  </div>
                  <ApiStatusIndicator />
                </div>
              </div>

              {selectedBank && (
                <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center p-2 border border-blue-300 shadow-sm">
                        <img
                          src={
                            selectedBank === "stb"
                              ? "/stb.jpg"
                              : selectedBank === "bh"
                                ? "/BH_BANK.png"
                                : selectedBank === "atb"
                                  ? "/atb.png"
                                  : selectedBank === "zitouna"
                                    ? "/zitouna.png"
                                  : selectedBank === "comar"
                                    ? "/comar.png"
                                    : selectedBank === "mare"
                                      ? "/mare2.png"
                                      : "/bank-generic.png"
                          }
                          alt={selectedBank}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div>
                        <p className="font-bold text-blue-900">
                          {selectedBank === "stb"
                            ? t.bankFormTitleStb
                            : selectedBank === "bh"
                              ? t.bankFormTitleBh
                              : selectedBank === "atb"
                                ? t.bankFormTitleAtb
                                : selectedBank === "zitouna"
                                  ? t.bankFormTitleZitouna
                                : selectedBank === "comar"
                                  ? t.bankFormTitleComar
                                  : selectedBank === "mare"
                                    ? "FORMULAIRE MARÉ"
                                    : t.bankFormTitleGeneric}
                        </p>
                        <p className="text-sm text-blue-700">
                          {selectedBank === "stb"
                            ? t.bankFormSubtitleStb
                            : selectedBank === "comar"
                              ? t.bankFormSubtitleComar
                              : selectedBank === "bh" || selectedBank === "atb" || selectedBank === "zitouna"
                                ? t.bankFormSubtitleStandard
                                : selectedBank === "mare"
                                  ? "Formulaire d'assurance assistance au voyage"
                                  : t.bankFormSubtitleStandard}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedBank(null);
                        localStorage.removeItem("selectedBank");
                      }}
                      className="text-blue-600 hover:text-blue-800 text-sm font-medium px-3 py-1 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      {t.changeBank}
                    </button>
                  </div>
                </div>
              )}

              {scannedData ? (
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
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      {scannedData.nom && (
                        <div className="bg-white/70 p-2 rounded border border-green-100">
                          <span className="text-gray-600">
                            {t.labelLastName}:
                          </span>{" "}
                          {scannedData.nom}
                        </div>
                      )}
                      {scannedData.prenom && (
                        <div className="bg-white/70 p-2 rounded border border-green-100">
                          <span className="text-gray-600">
                            {t.labelFirstName}:
                          </span>{" "}
                          {scannedData.prenom}
                        </div>
                      )}
                      {scannedData.numeroCarte && (
                        <div className="bg-white/70 p-2 rounded border border-green-100">
                          <span className="text-gray-600">
                            {t.labelCardNumber}:
                          </span>{" "}
                          {scannedData.numeroCarte}
                        </div>
                      )}
                      {scannedData.dateNaissance && (
                        <div className="bg-white/70 p-2 rounded border border-green-100">
                          <span className="text-gray-600">
                            {t.labelBirthDate}:
                          </span>{" "}
                          {scannedData.dateNaissance}
                        </div>
                      )}
                    </div>
                    {(scannedData.adresse ||
                      scannedData.profession ||
                      scannedData.nomMere ||
                      scannedData.numeroEmpreinte ||
                      scannedData.dateEtablissement) && (
                        <div className="grid grid-cols-2 gap-3 text-sm mt-3">
                          {scannedData.adresse && (
                            <div className="bg-white/70 p-2 rounded border border-green-100">
                              <span className="text-gray-600">
                                {t.addressLabel}:
                              </span>{" "}
                              {scannedData.adresse}
                            </div>
                          )}
                          {scannedData.profession && (
                            <div className="bg-white/70 p-2 rounded border border-green-100">
                              <span className="text-gray-600">
                                {t.professionLabel}:
                              </span>{" "}
                              {scannedData.profession}
                            </div>
                          )}
                          {scannedData.nomMere && (
                            <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                              <span className="text-gray-600">
                                {t.motherNameLabel}:
                              </span>{" "}
                              {scannedData.nomMere}
                            </div>
                          )}
                          {scannedData.dateEtablissement && (
                            <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                              <span className="text-gray-600">
                                {t.issueDateLabel}:
                              </span>{" "}
                              {scannedData.dateEtablissement}
                            </div>
                          )}
                          {scannedData.numeroEmpreinte && (
                            <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                              <span className="text-gray-600">
                                {t.fingerprintNumberLabel}:
                              </span>{" "}
                              {scannedData.numeroEmpreinte}
                            </div>
                          )}
                        </div>
                      )}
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


              {selectedBank === "stb" ? (
                <STBForm
                  scannedData={scannedData}
                  translations={
                    scannedData
                      ? {
                        french: getDataInLanguage(scannedData, 'french') as any,
                        arabic: getDataInLanguage(scannedData, 'arabic') as any,
                      }
                      : undefined
                  }
                  autoFilledFields={scannedData ? getAutoFilledFields(scannedData) : []}
                  onSubmit={(data) => {
                    console.log("Formulaire STB soumis:", data);
                    navigate("/bank-agent/chat", {
                      state: {
                        formData: {
                          ...data,
                          bank: "STB",
                          source: "ocr-scanner",
                          timestamp: new Date().toISOString(),
                          fileUploaded: !!scannedData,
                          ocrData: scannedData,
                          uploadMessage,
                          apiStatus,
                        },
                      },
                    });
                    localStorage.removeItem("selectedBank");
                    setSelectedBank(null);
                  }}
                  onBack={() => {
                    setShowForm(false);
                    setScannedData(null);
                    setUploadMessage(null);
                    setSelectedBank(null);
                    localStorage.removeItem("selectedBank");
                  }}
                />
              ) : selectedBank === 'bh' ? (
                <BHFormOcr
                  scannedData={scannedData || undefined}
                  initialData={scannedData ? mapIdentityToBankForm(getDataInLanguage(scannedData, 'french')) : undefined}
                  translations={
                    scannedData
                      ? {
                        french: mapIdentityToBankForm(getDataInLanguage(scannedData, 'french')),
                        arabic: mapIdentityToBankForm(getDataInLanguage(scannedData, 'arabic')),
                      }
                      : undefined
                  }
                  autoFilledFields={scannedData ? getAutoFilledFields(scannedData) : []}
                  formResetToken={scannerResetKey}
                />
              ) : selectedBank === 'atb' ? (
                <FormulaireATB
                  scannedData={scannedData || undefined}
                  initialData={scannedData ? (getDataInLanguage(scannedData, "french") as any) : undefined}
                />
              ) : selectedBank === "comar" ? (
                <ComarOCR
                  initialData={scannedData ? mapIdentityToBankForm(getDataInLanguage(scannedData, 'french')) : undefined}
                  translations={
                    scannedData
                      ? {
                        french: mapIdentityToBankForm(getDataInLanguage(scannedData, 'french')),
                        arabic: mapIdentityToBankForm(getDataInLanguage(scannedData, 'arabic')),
                      }
                      : undefined
                  }
                  autoFilledFields={scannedData ? getAutoFilledFields(scannedData) : []}
                />
              ) : selectedBank === 'mare' ? (
                <MAREForm
                  scannedData={scannedData || undefined}
                  onSubmit={(data) => {
                    console.log("Formulaire MARÉ soumis:", data);
                    navigate("/bank-agent/chat", {
                      state: {
                        formData: {
                          ...data,
                          bank: "MARÉ",
                          source: "ocr-scanner",
                          timestamp: new Date().toISOString(),
                          fileUploaded: !!scannedData,
                          ocrData: scannedData,
                          uploadMessage,
                          apiStatus,
                        },
                      },
                    });
                    localStorage.removeItem("selectedBank");
                    setSelectedBank(null);
                  }}
                  onBack={() => {
                    setShowForm(false);
                    setScannedData(null);
                    setUploadMessage(null);
                    setSelectedBank(null);
                    localStorage.removeItem("selectedBank");
                  }}
                />
              ) : (
                <IdentityForm
                  initialData={
                    scannedData
                      ? ocrService.transformToFormData(scannedData)
                      : undefined
                  }
                  onSubmit={handleFormSubmit}
                  onBack={() => {
                    setShowForm(false);
                    setScannedData(null);
                    setUploadMessage(null);
                    setSelectedBank(null);
                    localStorage.removeItem("selectedBank");
                  }}
                  t={t}
                  ocrData={scannedData}
                />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default OCRScannerPage;
