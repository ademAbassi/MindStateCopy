import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { jsPDF } from "jspdf";
import {
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  Camera,
  User,
  X,
  Upload,
  Loader2,
  Car,
  MapPin,
  Calendar,
  Hash,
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
import { ComarOCR } from "./ComarOCR";

// ============= TYPES POUR CARTE GRISE =============
interface CarteGriseData {
    "Immatriculation": string;
    "Marque": string;
    "Nom et Prénom": string;
    "Adresse": string;
    "CIN": string;
    "DPMC": string;
}

interface PermisData {
  "Numéro Permis": string;
  Nom: string;
  Prénom: string;
  "Date Naissance": string;
  "Lieu Naissance": string;
  Catégories: string;
  "Date Délivrance": string;
  "Date Expiration": string;
  Adresse: string;
}

interface PermisData {
    "Numéro Permis": string;
    "Nom": string;
    "Prénom": string;
    "Date Naissance": string;
    "Lieu Naissance": string;
    "Catégories": string;
    "Date Délivrance": string;
    "Date Expiration": string;
    "Adresse": string;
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
  nomPrenomLabel: string;
  adresseLabel: string;
  cinLabel: string;
  dpmcLabel: string;
  immatriculationLabel: string;
  marqueLabel: string;

  permisTitle: string;
  permisSubtitle: string;
  uploadPermis: string;
  permisNumberLabel: string;
  permisCategoriesLabel: string;
  permisDateDelivranceLabel: string;
  permisDateExpirationLabel: string;
  permisLastNameLabel: string;
  permisFirstNameLabel: string;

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

// Traductions uniquement en français
const t: OCRTranslations = {
  secureService: "Service OCR sécurisé",
  scanIdTitle: "Scanner vos documents",
  scanIdSubtitle: "Téléchargez des photos claires de vos documents",
  scanSideTitle: (sideLabel: string) => `Scanner le ${sideLabel}`,
  analyzing: "Analyse en cours...",
  checkingConnection: "Vérification de la connexion...",
  clickOrDrop: "Cliquez ou déposez votre fichier",
  addOtherSide: "Ajouter l'autre face",
  dragDropBrowse: "Glissez-déposez votre fichier ici ou cliquez pour parcourir",
  waitingApi: "Connexion à l'API...",
  maxSize: "Max 20Mo",
  supportedFormats: "JPG, PNG, PDF",
  processing: "Traitement...",
  browseFiles: "Parcourir",
  dropHere: "Déposez votre fichier",
  processingInProgress: "Traitement en cours...",
  rectoShort: "recto",
  versoShort: "verso",
  rectoFaceLabel: "Recto (face avant)",
  versoFaceLabel: "Verso (face arrière)",
  rectoPreviewAlt: "Aperçu recto",
  versoPreviewAlt: "Aperçu verso",
  quickFixTitle: "Solution rapide :",
  corsInstall: 'Installez l\'extension "Allow CORS"',
  corsStartServer: "Démarrez le serveur :",
  corsCheckUrl: "Vérifiez l'URL : http://localhost:8000",
  goToForm: "Passer au formulaire",
  ocrFailure: "Échec de l'extraction",
  unexpectedError: "Erreur inattendue",
  manualModeActivated: "Mode manuel",
  frontInfoTitle: "Informations carte grise",
  frontInfoSubtitle: "Données extraites de la carte grise",
  backInfoTitle: "Informations verso",
  backInfoSubtitle: "Données extraites du verso",
  lastNameLabel: "Nom",
  firstNameLabel: "Prénom",
  birthDateLabel: "Date de naissance",
  birthPlaceLabel: "Lieu",
  cardNumberLabel: "N° Carte",
  addressLabel: "Adresse",
  professionLabel: "Profession",
  motherNameLabel: "Nom de la mère",
  nationalityLabel: "Nationalité",
  datePlaceholder: "JJ/MM/AAAA",
  cancel: "Annuler",
  downloadPdfTitle: "Télécharger PDF",
  downloadPdf: "Télécharger PDF",
  extractedInfoTitle: "Informations extraites",
  generatedBy: "© Extrait généré par MindState AI",
  pdfFileName: "Carte_Grise_Data.pdf",
  backToChat: "Retour au chat",
  scanDocumentTitle: "Scanner vos documents",
  step1Subtitle: "Étape 1 - Capture des documents",
  step1Badge: "Étape 1/4",
  backToScanner: "Retour au scanner",
  backToScannerNav: "Retour",
  backToChatNav: "Retour au chat",
  backToFrontNav: "Retour recto",
  verifyInfoTitle: "Vérification",
  step2Subtitle: "Étape 2 - Vérification",
  step2Badge: "Étape 2/4",
  step3Badge: "Étape 3/4",
  ocrDataTitle: "Données carte grise",
  ocrDataSubtitle: "Vérifiez les informations extraites",
  labelLastName: "Nom",
  labelFirstName: "Prénom",
  labelCardNumber: "N° Carte",
  labelBirthDate: "Naissance",
  issueDateLabel: "Date d'établissement",
  fingerprintNumberLabel: "N° empreinte",
  manualModeTitle: "Mode manuel",
  manualModeSubtitle: "Remplissez les champs",
  apiConnected: "API Connectée",
  apiLocalCors: "Mode Local",
  apiConnecting: "Connexion...",
  stepProgressLabel: (current: number, total: number) =>
    `Étape ${current}/${total}`,
  showInArabic: "Arabe",
  showInFrench: "Français",
  dataLanguage: "Langue",

  // Champs spécifiques carte grise
  nomPrenomLabel: "Nom et Prénom",
  adresseLabel: "Adresse",
  cinLabel: "N° CIN",
  dpmcLabel: "DPMC",
  immatriculationLabel: "Immatriculation",
  marqueLabel: "Marque",

  // Champs spécifiques permis
  permisTitle: "Permis de Conduire",
  permisSubtitle: "Téléchargez votre permis de conduire",
  uploadPermis: "Permis de Conduire",
  permisNumberLabel: "N° Permis",
  permisCategoriesLabel: "Catégories",
  permisDateDelivranceLabel: "Date Délivrance",
  permisDateExpirationLabel: "Date Expiration",
  permisLastNameLabel: "Nom",
  permisFirstNameLabel: "Prénom",

  pdfLabels: {
    "Nom et Prénom": "Nom et Prénom",
    Adresse: "Adresse",
    CIN: "N° Carte",
    DPMC: "DPMC",
    Immatriculation: "Immatriculation",
    Marque: "Marque",
    "Numéro Permis": "N° Permis",
    Nom: "Nom",
    Prénom: "Prénom",
    Catégories: "Catégories",
    "Date Délivrance": "Date Délivrance",
    "Date Expiration": "Date Expiration",
    "Date Naissance": "Date Naissance",
    "Lieu Naissance": "Lieu",
  },

  // Nouveaux libellés
  comarFormTitle: "FORMULAIRE COMAR",
  comarFormSubtitle: "Formulaire d'assurance automobile",
  continueToComar: "Continuer vers COMAR",
  cinFrontTitle: "Recto CIN",
  cinBackTitle: "Verso CIN",
  carteGriseTitle: "Carte Grise",
  uploadCINFront: "Recto CIN",
  uploadCINBack: "Verso CIN",
  uploadCarteGrise: "Carte Grise",
  processingFile: "Traitement...",
  fileUploaded: "Fichier téléchargé",
  allDocumentsUploaded: "Tous les documents sont téléchargés",
  nextStep: "Suivant",
  uploadSuccess: "Succès",
  uploadError: "Erreur",
};

// Fonction pour transformer les données combinées (CIN + carte grise) au format BankBhFormData
const transformCombinedToComar = (
  cinData: OCRResponseData | null,
  carteGrise: CarteGriseData | null,
): Partial<BankBhFormData> => {
  const result: Partial<BankBhFormData> = {};

  if (cinData) {
    result.nameOrCompanyName = cinData.nom || "";
    result.firstName = cinData.prenom || "";
    result.address = cinData.adresse || "";
    result.idNumber = cinData.numeroCarte || "";
    result.dateOfBirth = cinData.dateNaissance
      ? new Date(cinData.dateNaissance)
      : undefined;
    result.placeOfBirth = cinData.lieuNaissance || "";
    result.nationality = cinData.nationalite || "";
  }

  if (carteGrise && !cinData) {
    result.nameOrCompanyName = carteGrise["Nom et Prénom"] || "";
    result.address = carteGrise["Adresse"] || "";
    result.idNumber = carteGrise["CIN"] || "";
  }

  return result;
};

// Fonction pour transformer les données OCR en format Permis
const transformOCRToPermis = (
  ocrData: OCRResponseData,
  dataLanguage: "french" | "arabic",
): Partial<PermisData> => {
  const dataInLang = getDataInLanguage(ocrData, dataLanguage);
  const fr = ocrData.frenchData as any;
  const ar = ocrData.arabicData as any;

    return {
        "Numéro Permis": dataInLang.numeroCarte || fr?.license_number || ar?.license_number || "",
        "Nom": dataInLang.nom || fr?.last_name || ar?.last_name || "",
        "Prénom": dataInLang.prenom || fr?.first_name || ar?.first_name || "",
        "Date Naissance": dataInLang.dateNaissance || "",
        "Lieu Naissance": dataInLang.lieuNaissance || fr?.place_of_birth || ar?.place_of_birth || "",
        "Catégories": fr?.categories || ar?.categories || "",
        "Date Délivrance": "",
        "Date Expiration": "",
        "Adresse": dataInLang.adresse || fr?.address || ar?.address || "",
    };
};

// ─── Formulaire Carte Grise ─────────────────────────────────────
const CarteGriseForm: React.FC<{
  initialData?: Partial<CarteGriseData>;
  onSubmit: (data: CarteGriseData) => void;
  onBack?: () => void;
}> = ({ initialData, onSubmit, onBack }) => {
  const [formData, setFormData] = useState<CarteGriseData>({
    "Nom et Prénom": "",
    Adresse: "",
    CIN: "",
    DPMC: "",
    Immatriculation: "",
    Marque: "",
  });

  useEffect(() => {
    if (initialData) {
      console.log("Initial data reçu:", initialData);
      setFormData((prev) => ({ ...prev, ...initialData }));
    }
    console.log("Form data après initialisation:", formData);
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.nomPrenomLabel}
          </label>
          <input
            type="text"
            name="Nom et Prénom"
            value={formData["Nom et Prénom"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.cinLabel}
          </label>
          <input
            type="text"
            name="CIN"
            value={formData["CIN"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.adresseLabel}
          </label>
          <input
            type="text"
            name="Adresse"
            value={formData["Adresse"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.dpmcLabel}
          </label>
          <input
            type="text"
            name="DPMC"
            value={formData["DPMC"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.immatriculationLabel}
          </label>
          <input
            type="text"
            name="Immatriculation"
            value={formData["Immatriculation"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.marqueLabel}
          </label>
          <input
            type="text"
            name="Marque"
            value={formData["Marque"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-4 pt-8 border-t border-gray-200">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium transition-colors hover:border-gray-400"
          >
            {t.cancel}
          </button>
        </div>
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
        </div>
      </div>
    </form>
  );
};

// ─── Formulaire Permis ─────────────────────────────────────
const PermisForm: React.FC<{
  initialData?: Partial<PermisData>;
  onSubmit: (data: PermisData) => void;
  onBack?: () => void;
}> = ({ initialData, onSubmit, onBack }) => {
  const [formData, setFormData] = useState<PermisData>({
    "Numéro Permis": "",
    Nom: "",
    Prénom: "",
    "Date Naissance": "",
    "Lieu Naissance": "",
    Catégories: "",
    "Date Délivrance": "",
    "Date Expiration": "",
    Adresse: "",
  });

  useEffect(() => {
    if (initialData) {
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
    doc.save("Permis_Conduire_Data.pdf");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisNumberLabel}
          </label>
          <input
            type="text"
            name="Numéro Permis"
            value={formData["Numéro Permis"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisLastNameLabel}
          </label>
          <input
            type="text"
            name="Nom"
            value={formData["Nom"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisFirstNameLabel}
          </label>
          <input
            type="text"
            name="Prénom"
            value={formData["Prénom"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.birthDateLabel}
          </label>
          <input
            type="text"
            name="Date Naissance"
            value={formData["Date Naissance"]}
            onChange={handleChange}
            placeholder={t.datePlaceholder}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.birthPlaceLabel}
          </label>
          <input
            type="text"
            name="Lieu Naissance"
            value={formData["Lieu Naissance"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisCategoriesLabel}
          </label>
          <input
            type="text"
            name="Catégories"
            value={formData["Catégories"]}
            onChange={handleChange}
            placeholder="A, B, C, ..."
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisDateDelivranceLabel}
          </label>
          <input
            type="text"
            name="Date Délivrance"
            value={formData["Date Délivrance"]}
            onChange={handleChange}
            placeholder={t.datePlaceholder}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.permisDateExpirationLabel}
          </label>
          <input
            type="text"
            name="Date Expiration"
            value={formData["Date Expiration"]}
            onChange={handleChange}
            placeholder={t.datePlaceholder}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-gray-700">
            {t.adresseLabel}
          </label>
          <input
            type="text"
            name="Adresse"
            value={formData["Adresse"]}
            onChange={handleChange}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-4 pt-8 border-t border-gray-200">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium transition-colors hover:border-gray-400"
          >
            {t.cancel}
          </button>
        </div>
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
        </div>
      </div>
    </form>
  );
};

// ─── Main Page Component ───────────────────────────────────────────────────
const Insurance: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

    // État pour la langue des données OCR (français/arabe)
    const [dataLanguage, setDataLanguage] = useState<"french" | "arabic">("french");
    const [permisTranslations, setPermisTranslations] = useState<{ french?: any; arabic?: any; } | undefined>(undefined);
    const [cinFrontData, setCinFrontData] = useState<OCRResponseData | null>(null);
    const [cinBackData, setCinBackData] = useState<OCRResponseData | null>(null);
    const [carteGriseRawData, setCarteGriseRawData] = useState<OCRResponseData | null>(null);
    const [permisRawData, setPermisRawData] = useState<OCRResponseData | null>(null);

  const [cinFrontFile, setCinFrontFile] = useState<File | null>(null);
  const [cinFrontPreview, setCinFrontPreview] = useState<string | null>(null);
  const [cinBackFile, setCinBackFile] = useState<File | null>(null);
  const [cinBackPreview, setCinBackPreview] = useState<string | null>(null);
  const [carteGriseFile, setCarteGriseFile] = useState<File | null>(null);
  const [carteGrisePreview, setCarteGrisePreview] = useState<string | null>(
    null,
  );
  const [permisFile, setPermisFile] = useState<File | null>(null);
  const [permisPreview, setPermisPreview] = useState<string | null>(null);

  const [combinedCinData, setCombinedCinData] =
    useState<OCRResponseData | null>(null);
  const [carteGriseData, setCarteGriseData] =
    useState<Partial<CarteGriseData> | null>(null);
  const [permisData, setPermisData] = useState<Partial<PermisData> | null>(
    null,
  );

  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<
    "checking" | "connected" | "error"
  >("checking");
  const [apiMessage, setApiMessage] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [showComarForm, setShowComarForm] = useState(false);
  const [comarFormData, setComarFormData] =
    useState<Partial<BankBhFormData> | null>(null);

  const [currentUploadStep, setCurrentUploadStep] = useState<
    "cinFront" | "cinBack" | "carteGrise" | "permis"
  >("cinFront");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

    const [comarVehicleTranslations, setComarVehicleTranslations] = useState<{
        french?: any;
        arabic?: any;
    } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Fonction pour obtenir les données dans la langue sélectionnée
  const getDataInCurrentLanguage = (data: OCRResponseData | null) => {
    if (!data) return null;
    return getDataInLanguage(data, dataLanguage);
  };

  useEffect(() => {
    const testApi = async () => {
      setApiStatus("checking");
      const result = await ocrService.testConnection();
      setApiStatus(result.connected ? "connected" : "error");
      setApiMessage(result.message);
    };

    testApi();
    const interval = setInterval(testApi, 30000);
    return () => clearInterval(interval);
  }, []);

  // Combiner les données CIN recto/verso
  useEffect(() => {
    if (cinFrontData && cinBackData) {
      const combined = combineFrontAndBackData(cinFrontData, cinBackData);
      setCombinedCinData(combined);
    }
  }, [cinFrontData, cinBackData]);

  // Mettre à jour les données carte grise quand la langue change
  useEffect(() => {
    if (carteGriseRawData) {
      const transformed = transformOCRToCarteGrise(
        carteGriseRawData,
        dataLanguage,
      );
      setCarteGriseData(transformed);
    }
  }, [carteGriseRawData, dataLanguage]);

    // Mettre à jour les données carte grise quand la langue change
    useEffect(() => {
        if (carteGriseRawData) {
            const transformed = transformOCRToCarteGrise(carteGriseRawData, dataLanguage);
            setCarteGriseData(transformed);
        }
    }, [carteGriseRawData, dataLanguage]);

  useEffect(() => {
    return () => {
      if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
      if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
      if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);
      if (permisPreview) URL.revokeObjectURL(permisPreview);
    };
  }, []);

  const normalizeDate = (dateStr: string): string => {
    if (!dateStr) return "";
    if (dateStr.includes("/")) return dateStr;
    const months: Record<string, string> = {
      janvier: "01",
      février: "02",
      mars: "03",
      avril: "04",
      mai: "05",
      juin: "06",
      juillet: "07",
      août: "08",
      septembre: "09",
      octobre: "10",
      novembre: "11",
      décembre: "12",
    };
    const parts = dateStr.toLowerCase().split(" ");
    if (parts.length === 3) {
      const day = parts[0].padStart(2, "0");
      const month = months[parts[1]] || "01";
      const year = parts[2];
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  };

  const transformOCRToCarteGrise = (
    ocrData: OCRResponseData,
    language: "french" | "arabic",
  ): Partial<CarteGriseData> => {
    const dataInLang = getDataInLanguage(ocrData, language);
    const fr = ocrData.frenchData as any;
    const ar = ocrData.arabicData as any;
    return {
      "Nom et Prénom":
        `${dataInLang.prenom || ""} ${dataInLang.nom || ""}`.trim() ||
        fr?.nom_prenom ||
        "",
      Adresse:
        dataInLang.adresse || dataInLang.lieuNaissance || fr?.adresse || "",
      CIN: dataInLang.numeroCarte || fr?.numero_cin || "",
      DPMC: dataInLang.dateNaissance
        ? normalizeDate(dataInLang.dateNaissance)
        : fr?.dpmc || "",
      Immatriculation: fr?.immatriculation || ar?.["رقم التسجيل"] || "",
      Marque: fr?.marque || "",
    };

    const transformOCRToCarteGrise = (
        ocrData: OCRResponseData,
        language: "french" | "arabic"
    ): Partial<CarteGriseData> => {
        const dataInLang = getDataInLanguage(ocrData, language);
        const fr = ocrData.frenchData as any;
        const ar = ocrData.arabicData as any;

        // Read from new Ocr-2.0 bilingual keys
        const src = language === "arabic" ? (ar || fr) : (fr || ar);
        const fallback = language === "arabic" ? fr : ar;

        const nomPrenom = src?.["Nom et Prénom / الإسم واللقب"]
            || fallback?.["Nom et Prénom / الإسم واللقب"]
            || `${dataInLang.prenom || ''} ${dataInLang.nom || ''}`.trim();

        const adresse = src?.["Adresse / العنوان"]
            || fallback?.["Adresse / العنوان"]
            || dataInLang.adresse || "";

        const cin = src?.["CIN (ou MF) / ب ت و (أو م ج)"]
            || fallback?.["CIN (ou MF) / ب ت و (أو م ج)"]
            || dataInLang.numeroCarte || "";

        const dpmc = src?.["DPMC / تاريخ أول إذن بالجولان"]
            || fallback?.["DPMC / تاريخ أول إذن بالجولان"]
            || "";

        const immatriculation = src?.["N° d'immatriculation"]
            || fallback?.["N° d'immatriculation"]
            || "";

        const marque = src?.["Type commercial / النوع التجاري"]
            || fallback?.["Type commercial / النوع التجاري"]
            || src?.["Constructeur / الصانع"]
            || fallback?.["Constructeur / الصانع"]
            || "";

        return {
            "Nom et Prénom": nomPrenom || "",
            "Adresse": adresse,
            "CIN": cin,
            "DPMC": dpmc ? normalizeDate(dpmc) : "",
            "Immatriculation": immatriculation,
            "Marque": marque,
        };
    };

    const handleFileSelect = async (file: File) => {
        setIsUploading(true);
        setUploadError(null);
        setUploadProgress(0);

    const interval = setInterval(() => {
      setUploadProgress((prev) => Math.min(prev + 10, 90));
    }, 200);

    try {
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
        } else if (currentUploadStep === "permis") {
          setPermisFile(file);
          setPermisPreview(url);
        }
      }

            // Map step to backend document_type
            const STEP_TO_DOC_TYPE: Record<string, string> = {
                cinFront: "front_id_card",
                cinBack: "back_id_card",
                carteGrise: "registry_card",
                permis: "permis_card",
            };
            const docType = STEP_TO_DOC_TYPE[currentUploadStep] || "front_id_card";
            const result = await ocrService.uploadDocument(file, docType);
            clearInterval(interval);
            setUploadProgress(100);

      if (!result.success || !result.data) {
        throw new Error(result.message || t.ocrFailure);
      }

      const data = result.data;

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
                const transformed = transformOCRToCarteGrise(data, dataLanguage);
                setCarteGriseData(transformed);
                setTimeout(() => {
                    setCurrentUploadStep("permis");
                    setIsUploading(false);
                    setUploadProgress(0);
                }, 1000);
            } else if (currentUploadStep === "permis") {
                setPermisRawData(data);
                const transformed = transformOCRToPermis(data, dataLanguage);
                setPermisData(transformed);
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
            } else if (currentUploadStep === "permis") {
                if (permisPreview) URL.revokeObjectURL(permisPreview);
                setPermisFile(null);
                setPermisPreview(null);
            }
        }
    };

    const handleCarteGriseChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setCarteGriseData((prev) => prev ? ({ ...prev, [name]: value }) : null);
    };

    const downloadPDF = async () => {
        if (!carteGriseData) return;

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

        const htmlContent = Object.entries(carteGriseData)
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

    const handleRemoveFile = (step: "cinFront" | "cinBack" | "carteGrise" | "permis") => {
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
        } else if (step === "permis") {
            if (permisPreview) URL.revokeObjectURL(permisPreview);
            setPermisFile(null);
            setPermisPreview(null);
            setPermisRawData(null);
            setPermisData(null);
        }
    };

    const handleFormSubmit = (formData: CarteGriseData | PermisData) => {
        navigate(-1);
    };

    const handleContinueToComar = (formData: CarteGriseData) => {
        const transformedData = transformCombinedToComar(combinedCinData, formData);
        setComarFormData(transformedData);
        if (carteGriseRawData) {
            const french = transformOCRToCarteGrise(carteGriseRawData, 'french');
            const arabic = transformOCRToCarteGrise(carteGriseRawData, 'arabic');
            // Use edited formData for the current language, transformed for the other
            setComarVehicleTranslations({
                french: dataLanguage === 'french' ? formData : french,
                arabic: dataLanguage === 'arabic' ? formData : arabic,
            });
        }
        if (permisRawData) {
            const french = transformOCRToPermis(permisRawData, 'french');
            const arabic = transformOCRToPermis(permisRawData, 'arabic');
            setPermisTranslations({
                french: dataLanguage === 'french' ? permisData : french,
                arabic: dataLanguage === 'arabic' ? permisData : arabic,
            });
        }
        setShowComarForm(true);
    };

    const resetScan = () => {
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
      } else if (currentUploadStep === "permis") {
        if (permisPreview) URL.revokeObjectURL(permisPreview);
        setPermisFile(null);
        setPermisPreview(null);
      }
    }
  };

    const ApiStatusIndicator = () => {
        return (
            <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${apiStatus === "connected"
                    ? "bg-green-100 text-green-700"
                    : apiStatus === "error"
                        ? "bg-yellow-100 text-yellow-700"
                        : "bg-blue-100 text-blue-700"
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

  const handleFormSubmit = (formData: CarteGriseData | PermisData) => {
    navigate(-1);
  };

  const handleContinueToComar = (formData: CarteGriseData) => {
    const transformedData = transformCombinedToComar(combinedCinData, formData);
    setComarFormData(transformedData);
    if (carteGriseRawData) {
      const french = transformOCRToCarteGrise(carteGriseRawData, "french");
      const arabic = transformOCRToCarteGrise(carteGriseRawData, "arabic");
      // Use edited formData for the current language, transformed for the other
      setComarVehicleTranslations({
        french: dataLanguage === "french" ? formData : french,
        arabic: dataLanguage === "arabic" ? formData : arabic,
      });
    }
    setShowComarForm(true);
  };

  const resetScan = () => {
    if (cinFrontPreview) URL.revokeObjectURL(cinFrontPreview);
    if (cinBackPreview) URL.revokeObjectURL(cinBackPreview);
    if (carteGrisePreview) URL.revokeObjectURL(carteGrisePreview);
    if (permisPreview) URL.revokeObjectURL(permisPreview);

    setCinFrontData(null);
    setCinBackData(null);
    setCarteGriseRawData(null);
    setPermisRawData(null);
    setCombinedCinData(null);
    setCarteGriseData(null);
    setPermisData(null);
    setCinFrontFile(null);
    setCinBackFile(null);
    setCarteGriseFile(null);
    setPermisFile(null);
    setCinFrontPreview(null);
    setCinBackPreview(null);
    setCarteGrisePreview(null);
    setPermisPreview(null);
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
            ? "bg-green-100 text-green-700"
            : apiStatus === "error"
              ? "bg-yellow-100 text-yellow-700"
              : "bg-blue-100 text-blue-700"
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

  const getCurrentStep = () => {
    if (currentUploadStep === "cinFront") return 1;
    if (currentUploadStep === "cinBack") return 2;
    if (currentUploadStep === "carteGrise") return 3;
    return 4;
  };

                            <ComarOCR
                                initialData={comarFormData}
                                translations={
                                    combinedCinData
                                        ? {
                                            french: getDataInLanguage(combinedCinData, 'french') as any,
                                            arabic: getDataInLanguage(combinedCinData, 'arabic') as any,
                                        }
                                        : undefined
                                }
                                vehicleTranslations={comarVehicleTranslations || undefined}
                                permisTranslations={permisTranslations}
                                autoFilledFields={[
                                    'nameOrCompanyName',
                                    'firstName',
                                    'address',
                                    'idNumber',
                                    'dateOfBirth',
                                    'placeOfBirth',
                                    'nom',
                                    'prenom',
                                    'cin',
                                    'marque_type_vehicule',
                                    'numero_immatriculation_vehicule',
                                    'date_mise_circulation_vehicule',
                                ]}
                            />
                        </div>
                    </div>
                ) : !showForm ? (
                    <div className="space-y-4 sm:space-y-8 animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-4 sm:p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-2xl font-bold text-gray-900">
                                        {t.scanDocumentTitle}
                                    </h2>
                                    <p className="text-gray-600">{t.step1Subtitle}</p>
                                </div>
                                <div className="px-4 py-2 bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-800 rounded-full text-sm font-medium">
                                    {t.stepProgressLabel(getCurrentStep(), 4)}
                                </div>
                            </div>

                            {/* Indicateur de progression */}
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
                                        <div className={`flex items-center gap-2 ${permisData ? 'text-green-600' : 'text-gray-400'}`}>
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${permisData ? 'bg-green-100' : 'bg-gray-100'}`}>
                                                {permisData ? <Check className="w-4 h-4" /> : <span className="text-xs">4</span>}
                                            </div>
                                            <span className="text-sm">{t.permisTitle}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-2.5">
                                    <div
                                        className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                                        style={{
                                            width: `${(cinFrontData ? 25 : 0) +
                                                (cinBackData ? 25 : 0) +
                                                (carteGriseData ? 25 : 0) +
                                                (permisData ? 25 : 0)}%`
                                        }}
                                    ></div>
                                </div>
                            </div>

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
                navigate("/insurance-agent/chat");
              } else if (currentUploadStep === "cinBack") {
                setCurrentUploadStep("cinFront");
                handleRemoveFile("cinFront");
              } else if (currentUploadStep === "carteGrise") {
                setCurrentUploadStep("cinBack");
                handleRemoveFile("cinBack");
              } else if (currentUploadStep === "permis") {
                setCurrentUploadStep("carteGrise");
                handleRemoveFile("carteGrise");
              }
            }}
            className="group flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
            <span className="font-medium text-gray-700 group-hover:text-gray-900">
              {showComarForm
                ? "Retour"
                : showForm
                  ? t.backToScannerNav
                  : currentUploadStep === "cinFront"
                    ? t.backToChatNav
                    : "Retour"}
            </span>
          </button>
          <ApiStatusIndicator />
        </div>
      </div>

      <main className="w-full px-4 py-8 max-w-7xl mx-auto">
        {showComarForm && comarFormData ? (
          <div className="animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-4 sm:p-8">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {t.comarFormTitle}
                  </h2>
                  <p className="text-gray-600">{t.comarFormSubtitle}</p>
                </div>
                <div className="px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 text-purple-800 rounded-full text-sm font-medium">
                  COMAR
                </div>
              </div>

              <ComarOCR
                initialData={comarFormData}
                translations={
                  combinedCinData
                    ? {
                        french: getDataInLanguage(
                          combinedCinData,
                          "french",
                        ) as any,
                        arabic: getDataInLanguage(
                          combinedCinData,
                          "arabic",
                        ) as any,
                      }
                    : undefined
                }
                vehicleTranslations={comarVehicleTranslations || undefined}
                autoFilledFields={[
                  "nameOrCompanyName",
                  "firstName",
                  "address",
                  "idNumber",
                  "dateOfBirth",
                  "placeOfBirth",
                  "nom",
                  "prenom",
                  "cin",
                  "marque_type_vehicule",
                  "numero_immatriculation_vehicule",
                  "date_mise_circulation_vehicule",
                ]}
              />
            </div>
          </div>
        ) : !showForm ? (
          <div className="space-y-4 sm:space-y-8 animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-4 sm:p-8">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {t.scanDocumentTitle}
                  </h2>
                  <p className="text-gray-600">{t.step1Subtitle}</p>
                </div>
                <div className="px-4 py-2 bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-800 rounded-full text-sm font-medium">
                  {t.stepProgressLabel(getCurrentStep(), 4)}
                </div>
              </div>

              {/* Indicateur de progression */}
              <div className="mb-8">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex items-center gap-2 ${cinFrontData ? "text-green-600" : "text-gray-400"}`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${cinFrontData ? "bg-green-100" : "bg-gray-100"}`}
                      >
                        {cinFrontData ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <span className="text-xs">1</span>
                        )}
                      </div>
                      <span className="text-sm">{t.cinFrontTitle}</span>
                    </div>
                    <div
                      className={`flex items-center gap-2 ${cinBackData ? "text-green-600" : "text-gray-400"}`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${cinBackData ? "bg-green-100" : "bg-gray-100"}`}
                      >
                        {cinBackData ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <span className="text-xs">2</span>
                        )}
                      </div>
                      <span className="text-sm">{t.cinBackTitle}</span>
                    </div>
                    <div
                      className={`flex items-center gap-2 ${carteGriseData ? "text-green-600" : "text-gray-400"}`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${carteGriseData ? "bg-green-100" : "bg-gray-100"}`}
                      >
                        {carteGriseData ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <span className="text-xs">3</span>
                        )}
                      </div>
                      <span className="text-sm">{t.carteGriseTitle}</span>
                    </div>
                    <div
                      className={`flex items-center gap-2 ${permisData ? "text-green-600" : "text-gray-400"}`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${permisData ? "bg-green-100" : "bg-gray-100"}`}
                      >
                        {permisData ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <span className="text-xs">4</span>
                        )}
                      </div>
                      <span className="text-sm">{t.permisTitle}</span>
                    </div>
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5">
                  <div
                    className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        (cinFrontData ? 25 : 0) +
                        (cinBackData ? 25 : 0) +
                        (carteGriseData ? 25 : 0) +
                        (permisData ? 25 : 0)
                      }%`,
                    }}
                  ></div>
                </div>
              </div>

              {/* Zone d'upload */}
              <div className="bg-gradient-to-br from-white to-blue-50 rounded-2xl p-4 sm:p-8">
                <div className="flex flex-col items-center justify-center gap-6">
                  <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center">
                    {isUploading ? (
                      <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
                    ) : currentUploadStep === "carteGrise" ? (
                      <Car className="w-12 h-12 text-blue-600" />
                    ) : currentUploadStep === "permis" ? (
                      <div className="w-12 h-12 text-blue-600">🚗</div>
                    ) : (
                      <Camera className="w-12 h-12 text-blue-600" />
                    )}
                  </div>

                  <div className="text-center">
                    <h4 className="font-semibold text-xl text-gray-800 mb-2">
                      {currentUploadStep === "cinFront" && t.cinFrontTitle}
                      {currentUploadStep === "cinBack" && t.cinBackTitle}
                      {currentUploadStep === "carteGrise" && t.carteGriseTitle}
                      {currentUploadStep === "permis" && t.permisTitle}
                    </h4>
                    <p className="text-gray-600 mb-3">{t.scanIdSubtitle}</p>
                    <div className="flex flex-wrap justify-center gap-2 text-sm text-gray-500">
                      <span className="px-2 py-1 bg-gray-100 rounded-full">
                        {t.maxSize}
                      </span>
                      <span className="px-2 py-1 bg-gray-100 rounded-full">
                        {t.supportedFormats}
                      </span>
                    </div>
                  </div>

                  {isUploading && (
                    <div className="w-full max-w-md">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-blue-600">
                          {t.processingFile}
                        </span>
                        <span className="text-sm text-gray-500">
                          {uploadProgress}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div
                          className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                          style={{ width: `${uploadProgress}%` }}
                        ></div>
                      </div>
                    </div>
                  )}

                  {currentFile && currentPreview && !isUploading && (
                    <div className="w-full max-w-md bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-4">
                      <div className="w-20 h-16 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
                        <img
                          src={currentPreview}
                          alt="Aperçu"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1">
                        <div className="font-medium text-gray-800 truncate">
                          {currentFile?.name}
                        </div>
                        <div className="text-sm text-gray-500">
                          {(currentFile?.size || 0 / 1024).toFixed(2)} Ko
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveFile(currentUploadStep)}
                        className="p-2 hover:bg-gray-100 rounded-lg transition"
                      >
                        <X className="w-5 h-5 text-gray-500" />
                      </button>
                    </div>
                ) : (
                    <div className="animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-4 sm:p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                                        {t.verifyInfoTitle}
                                    </h2>
                                    <p className="text-sm sm:text-base text-gray-600">{t.step2Subtitle}</p>
                                </div>
                                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 sm:gap-4">
                                    {/* Language Toggle - Switch français/arabe */}
                                    {combinedCinData && combinedCinData.arabicData && combinedCinData.frenchData && (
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
                                    )}
                                    <div className="px-4 py-2 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 rounded-full text-sm font-medium">
                                        {t.step3Badge}
                                    </div>
                                </div>
                            </div>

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
                      {currentUploadStep === "permis" && t.uploadPermis}
                    </button>
                  )}

                  {apiStatus !== "connected" && !isUploading && (
                    <p className="text-sm text-yellow-600 bg-yellow-50 px-4 py-2 rounded-lg">
                      {t.waitingApi}
                    </p>
                  )}
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".jpg,.jpeg,.png,.pdf,.heic"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleFileSelect(file);
                    e.target.value = "";
                  }
                }}
                disabled={isUploading || apiStatus !== "connected"}
              />
            </div>
          </div>
        ) : (
          <div className="animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-4 sm:p-8">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                    {t.verifyInfoTitle}
                  </h2>
                  <p className="text-sm sm:text-base text-gray-600">
                    {t.step2Subtitle}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 sm:gap-4">
                  {/* Language Toggle - Switch français/arabe */}
                  {combinedCinData &&
                    combinedCinData.arabicData &&
                    combinedCinData.frenchData && (
                      <div className="flex items-center gap-2 bg-white rounded-lg p-1 shadow-sm border border-gray-200">
                        <button
                          type="button"
                          onClick={() => setDataLanguage("french")}
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                            dataLanguage === "french"
                              ? "bg-blue-600 text-white shadow-sm"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          {t.showInFrench}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDataLanguage("arabic")}
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                            dataLanguage === "arabic"
                              ? "bg-blue-600 text-white shadow-sm"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          {t.showInArabic}
                        </button>
                      </div>
                    )}
                  <div className="px-4 py-2 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 rounded-full text-sm font-medium">
                    {t.step3Badge}
                  </div>
                </div>
              </div>

              {/* Données CIN avec la langue sélectionnée - TOUTES LES DONNÉES */}
              {combinedCinData && (
                <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-6 mb-6">
                  <div className="flex items-center gap-3 mb-4">
                    <User className="w-6 h-6 text-blue-600" />
                    <div>
                      <h4 className="font-semibold text-blue-800">
                        Données CIN
                      </h4>
                      <p className="text-sm text-blue-700">
                        Toutes les informations extraites (
                        {dataLanguage === "french" ? "Français" : "العربية"})
                      </p>
                    </div>
                  </div>

                  {/* Données du Recto */}
                  {cinFrontData && (
                    <>
                      <h5 className="font-medium text-blue-700 mb-2 mt-2">
                        Recto CIN
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mb-4">
                        {getDataInCurrentLanguage(cinFrontData)?.nom && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Nom:</span>{" "}
                            {getDataInCurrentLanguage(cinFrontData)?.nom}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)?.prenom && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Prénom:</span>{" "}
                            {getDataInCurrentLanguage(cinFrontData)?.prenom}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)
                          ?.numeroCarte && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">N° Carte:</span>{" "}
                            {
                              getDataInCurrentLanguage(cinFrontData)
                                ?.numeroCarte
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)
                          ?.dateNaissance && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Date Naissance:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinFrontData)
                                ?.dateNaissance
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)
                          ?.lieuNaissance && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Lieu Naissance:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinFrontData)
                                ?.lieuNaissance
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)?.adresse && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Adresse:</span>{" "}
                            {getDataInCurrentLanguage(cinFrontData)?.adresse}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinFrontData)
                          ?.nationalite && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Nationalité:</span>{" "}
                            {
                              getDataInCurrentLanguage(cinFrontData)
                                ?.nationalite
                            }
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Données du Verso */}
                  {cinBackData && (
                    <>
                      <h5 className="font-medium text-blue-700 mb-2 mt-4">
                        Verso CIN
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        {getDataInCurrentLanguage(cinBackData)?.nom && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Nom:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.nom}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.prenom && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Prénom:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.prenom}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.numeroCarte && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">N° Carte:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.numeroCarte}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)
                          ?.dateNaissance && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Date Naissance:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinBackData)
                                ?.dateNaissance
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)
                          ?.lieuNaissance && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Lieu Naissance:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinBackData)
                                ?.lieuNaissance
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.adresse && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Adresse:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.adresse}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.profession && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Profession:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.profession}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.nomMere && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Nom de la mère:
                            </span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.nomMere}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)?.nationalite && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">Nationalité:</span>{" "}
                            {getDataInCurrentLanguage(cinBackData)?.nationalite}
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)
                          ?.dateDelivrance && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Date Délivrance:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinBackData)
                                ?.dateDelivrance
                            }
                          </div>
                        )}
                        {getDataInCurrentLanguage(cinBackData)
                          ?.dateExpiration && (
                          <div className="bg-white/70 p-2 rounded">
                            <span className="text-gray-600">
                              Date Expiration:
                            </span>{" "}
                            {
                              getDataInCurrentLanguage(cinBackData)
                                ?.dateExpiration
                            }
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

                            {/* Données carte grise avec la langue sélectionnée */}
                            {carteGriseData && (
                                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6">
                                    <div className="flex items-center gap-3 mb-4">
                                        <Car className="w-6 h-6 text-green-600" />
                                        <div>
                                            <h4 className="font-semibold text-green-800">{t.ocrDataTitle}</h4>
                                            <p className="text-sm text-green-700">{t.ocrDataSubtitle} ({dataLanguage === "french" ? "Français" : "العربية"})</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                        <div className="bg-white/70 p-3 rounded-lg border border-green-200">
                                            <label className="text-gray-600 font-semibold block mb-1">{t.immatriculationLabel}</label>
                                            <input
                                                type="text"
                                                name="Immatriculation"
                                                value={carteGriseData["Immatriculation"] || ""}
                                                onChange={handleCarteGriseChange}
                                                className="w-full bg-transparent border-b border-green-300 focus:border-green-600 outline-none py-1 transition-colors"
                                            />
                                        </div>
                                        <div className="bg-white/70 p-3 rounded-lg border border-green-200">
                                            <label className="text-gray-600 font-semibold block mb-1">{t.marqueLabel}</label>
                                            <input
                                                type="text"
                                                name="Marque"
                                                value={carteGriseData["Marque"] || ""}
                                                onChange={handleCarteGriseChange}
                                                className="w-full bg-transparent border-b border-green-300 focus:border-green-600 outline-none py-1 transition-colors"
                                            />
                                        </div>
                                        {carteGriseData["Nom et Prénom"] && (
                                            <div className="bg-white/50 p-2 rounded">
                                                <span className="text-gray-500">{t.nomPrenomLabel}:</span>{" "}
                                                <span className="font-medium">{carteGriseData["Nom et Prénom"]}</span>
                                            </div>
                                        )}
                                        {carteGriseData["Adresse"] && (
                                            <div className="bg-white/50 p-2 rounded">
                                                <span className="text-gray-500">{t.adresseLabel}:</span>{" "}
                                                <span className="font-medium">{carteGriseData["Adresse"]}</span>
                                            </div>
                                        )}
                                        {carteGriseData["CIN"] && (
                                            <div className="bg-white/50 p-2 rounded">
                                                <span className="text-gray-500">{t.cinLabel}:</span>{" "}
                                                <span className="font-medium">{carteGriseData["CIN"]}</span>
                                            </div>
                                        )}
                                        {carteGriseData["DPMC"] && (
                                            <div className="bg-white/50 p-2 rounded">
                                                <span className="text-gray-500">{t.dpmcLabel}:</span>{" "}
                                                <span className="font-medium">{carteGriseData["DPMC"]}</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="mt-8 flex flex-col sm:flex-row justify-between gap-4 pt-6 border-t border-green-200">
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={resetScan}
                                                className="px-6 py-2.5 border border-green-300 rounded-lg hover:bg-green-100 text-green-700 font-medium transition-colors"
                                            >
                                                {t.cancel}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={downloadPDF}
                                                className="px-6 py-2.5 bg-white border border-green-300 text-green-700 rounded-lg hover:bg-green-100 transition-all flex items-center gap-2 font-medium"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                                                {t.downloadPdf}
                                            </button>
                                        </div>
                                        <button
                                            onClick={() => handleContinueToComar(carteGriseData as CarteGriseData)}
                                            className="px-8 py-3 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-lg hover:from-purple-700 hover:to-purple-800 shadow-md hover:shadow-lg transition-all font-bold flex items-center justify-center gap-2"
                                        >
                                            <Car className="w-5 h-5" />
                                            <span>{t.continueToComar}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};

export default Insurance;
