import { useState, useEffect, useRef, useCallback } from "react";
import { BankBhFormData, CustomerType } from "./bankForm.types";
import toast from "react-hot-toast";
import bhBankLogo from "../../../assets/BH-Bank.png";
import { ocrService, type OCRResponseData } from "../../../api/ocrService";


const validateForm = (data: BankBhFormData, customerType: CustomerType) => {
  const newErrors: Partial<Record<keyof BankBhFormData, string>> = {};

  // ── Identification ──
  if (!data.nameOrCompanyName.trim()) {
    newErrors.nameOrCompanyName = "Le nom ou raison sociale est obligatoire";
  }

  if (customerType === "natural" && !data.firstName?.trim()) {
    newErrors.firstName =
      "Le prénom est obligatoire pour les personnes physiques";
  }

  if (!data.nationality.trim()) {
    newErrors.nationality = "La nationalité est obligatoire";
  }

  // ── Pièce d'identité ──
  if (!data.idNumber.trim()) {
    newErrors.idNumber = "Le numéro de pièce d'identité est obligatoire";
  } else if (data.idType === "CIN" && !/^\d{8}$/.test(data.idNumber.trim())) {
    newErrors.idNumber = "Le numéro CIN doit contenir exactement 8 chiffres";
  }

  if (
    data.idIssueDate instanceof Date &&
    !Number.isNaN(data.idIssueDate.getTime()) &&
    data.idIssueDate > new Date()
  ) {
    newErrors.idIssueDate =
      "La date de délivrance ne peut pas être dans le futur";
  }

  // ── Documents légaux (Personne Morale) ──
  if (customerType === "legal") {
    if (!data.taxId.trim()) {
      newErrors.taxId = "Le matricule fiscal est obligatoire";
    }
    if (!data.rne?.trim()) {
      newErrors.rne = "Le R.N.E est obligatoire pour les personnes morales";
    }
    if (!data.legalForm) {
      newErrors.legalForm = "La forme juridique est obligatoire";
    }
  }

  // ── Coordonnées ──
  if (!data.address.trim()) {
    newErrors.address = "L'adresse est obligatoire";
  }

  if (data.postalCode && !/^\d{4}$/.test(data.postalCode.trim())) {
    newErrors.postalCode = "Le code postal doit contenir 4 chiffres";
  }

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    newErrors.email = "L'adresse e-mail n'est pas valide";
  }

  if (!data.mobilePhone.trim()) {
    newErrors.mobilePhone = "Le numéro de téléphone est obligatoire";
  } else if (!/^(\+216)?\d{8}$/.test(data.mobilePhone.replace(/\s/g, ""))) {
    newErrors.mobilePhone = "Format attendu : +216 suivi de 8 chiffres";
  }

  // ── Consentements ──
  if (!data.dataUsageConsent) {
    newErrors.dataUsageConsent =
      "L'autorisation d'utilisation des données est requise";
  }

  if (!data.readAndApproved) {
    newErrors.readAndApproved = "Vous devez lire et approuver les conditions";
  }

  return newErrors;
};
const getInitialFormData = (): BankBhFormData => ({
  customerType: "natural",
  nameOrCompanyName: "",
  firstName: "",
  gender: undefined,
  nationality: "",
  dateOfBirth: new Date(""),
  placeOfBirth: "",
  idType: "CIN",
  idNumber: "",
  idIssueDate: new Date(""),
  rne: undefined,
  taxId: "",
  customsCode: undefined,
  profession: "",
  sectorOfActivity: "",
  legalForm: undefined,
  address: "",
  city: "",
  postalCode: "",
  governorate: "",
  email: "",
  mobilePhone: "",
  accountNumber: "",
  openingDate: "",
  currency: "TND",
  signatureManagement: 0,
  mandatoryName: undefined,
  mandateTitle: undefined,
  signatureSpecimen: undefined,
  dataUsageConsent: false,
  jurisdictionLocation: "",
  agreementDate: new Date(""),
  readAndApproved: false,
  finalSignature: undefined,
  bctAuthorization: "",
  footerDate: "",
});

const OCR_MONTHS: Record<string, string> = {
  janvier: "01",
  fevrier: "02",
  mars: "03",
  avril: "04",
  mai: "05",
  juin: "06",
  juillet: "07",
  aout: "08",
  septembre: "09",
  octobre: "10",
  novembre: "11",
  decembre: "12",
  "جانفي": "01",
  "يناير": "01",
  "فيفري": "02",
  "فبراير": "02",
  "مارس": "03",
  "افريل": "04",
  "أفريل": "04",
  "ابريل": "04",
  "أبريل": "04",
  "ماي": "05",
  "مايو": "05",
  "جوان": "06",
  "يونيو": "06",
  "جويلية": "07",
  "يوليو": "07",
  "أوت": "08",
  "اوت": "08",
  "أغسطس": "08",
  "اغسطس": "08",
  "سبتمبر": "09",
  "أكتوبر": "10",
  "اكتوبر": "10",
  "نوفمبر": "11",
  "ديسمبر": "12",
  "Ø£ÙƒØªÙˆØ¨Ø±": "10",
};

const normalizeMonthToken = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/[^\p{L}]/gu, "");

const toISODate = (value: string): string => {
  if (!value) return "";
  const clean = value.replace(/\s+/g, " ").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  const slash = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    return `${slash[3]}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;
  }

  const dashOrDot = clean.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/);
  if (dashOrDot) {
    return `${dashOrDot[3]}-${dashOrDot[2].padStart(2, "0")}-${dashOrDot[1].padStart(2, "0")}`;
  }

  const monthWord = clean.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{4})/u);
  if (monthWord) {
    const month = OCR_MONTHS[normalizeMonthToken(monthWord[2])];
    if (month) return `${monthWord[3]}-${month}-${monthWord[1].padStart(2, "0")}`;
  }

  return "";
};

const toDateOrUndefined = (isoDate: string): Date | undefined => {
  if (!isoDate) return undefined;
  const parsed = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const isValidDate = (value: unknown): value is Date =>
  value instanceof Date && !Number.isNaN(value.getTime());

const formatDateForInput = (value: Date): string => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseInputDate = (value: string): Date => {
  if (!value) return new Date("");
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((v) => Number.isNaN(v))) return new Date("");
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

interface BHFormOcrProps {
  initialData?: Partial<BankBhFormData>; // Data from OCR scan (optional)
  scannedData?: OCRResponseData;
  translations?: {
    french?: Partial<BankBhFormData>;
    arabic?: Partial<BankBhFormData>;
  };
  autoFilledFields?: string[]; // List of fields that were auto-filled
}

export const BHFormOcr: React.FC<BHFormOcrProps> = ({
  initialData,
  scannedData,
  translations,
  autoFilledFields = [],
}) => {
  const [customerType, setCustomerType] = useState<CustomerType>("natural");
  const [formData, setFormData] =
    useState<BankBhFormData>(getInitialFormData());
  const [errors, setErrors] = useState<
    Partial<Record<keyof BankBhFormData, string>>
  >({});
  const [dataLanguage, setDataLanguage] = useState<"french" | "arabic">(
    translations?.french
      ? "french"
      : translations?.arabic
        ? "arabic"
        : "french",
  );
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrMessage, setOcrMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  // Keep latest props in refs so the effect only re-runs when dataLanguage changes
  const translationsRef = useRef(translations);
  const initialDataRef = useRef(initialData);
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  translationsRef.current = translations;
  initialDataRef.current = initialData;

  const applyOCRData = (data: OCRResponseData) => {
    const birthDate = toDateOrUndefined(toISODate(data.dateNaissance || ""));
    const issueDate = toDateOrUndefined(
      toISODate((data.dateDelivrance || data.dateEtablissement || "").trim()),
    );

    setCustomerType("natural");
    setFormData((prev) => ({
      ...prev,
      customerType: "natural",
      nameOrCompanyName: data.nom || prev.nameOrCompanyName,
      firstName: data.prenom || prev.firstName,
      dateOfBirth: birthDate || prev.dateOfBirth,
      placeOfBirth: data.lieuNaissance || prev.placeOfBirth,
      nationality: data.nationalite || prev.nationality,
      idNumber: data.numeroCarte || prev.idNumber,
      idIssueDate: issueDate || prev.idIssueDate,
      idType: data.numeroCarte ? "CIN" : prev.idType,
      profession: data.profession || prev.profession,
      address: data.adresse || prev.address,
    }));
  };

  useEffect(() => {
    const t = translationsRef.current;
    const d = initialDataRef.current;
    const next =
      dataLanguage === "arabic" ? t?.arabic || t?.french || d : t?.french || d;

    if (next) {
      console.log("📥 Receiving OCR data (", dataLanguage, "):", next);
      setFormData((prev) => ({
        ...prev,
        ...next,
      }));
    }
    // Only re-merge when the user toggles language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLanguage]);

  useEffect(() => {
    if (!scannedData) return;
    applyOCRData(scannedData);
    setOcrMessage({ text: "Donnees OCR integrees depuis le scan", type: "success" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannedData]);

  /**
   * Helper function to check if a field was auto-filled by OCR
   */
  const isAutoFilled = (fieldName: string): boolean => {
    return autoFilledFields.includes(fieldName);
  };

  // Ref for the form container to capture as PDF
  const formRef = useRef<HTMLDivElement>(null);

  /**
   * Download the filled form as a PDF document
   */
  const downloadPDF = async () => {
    if (!formRef.current) return;

    try {
      toast.loading("Préparation du PDF...");

      // Wait for fonts
      if (document.fonts?.ready) await document.fonts.ready;

      const sourceEl = formRef.current;

      // ── Step 1: Collect all stylesheets from the current page ──
      const styleSheets: string[] = [];

      // Grab all <link rel="stylesheet"> hrefs
      document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
        styleSheets.push((link as HTMLLinkElement).outerHTML);
      });

      // Grab all <style> tags
      document.querySelectorAll("style").forEach((style) => {
        styleSheets.push(style.outerHTML);
      });

      // ── Step 2: Clone the form and bake in all input values ──
      const clone = sourceEl.cloneNode(true) as HTMLElement;

      // Bake input values into the clone
      const origInputs = sourceEl.querySelectorAll("input");
      const cloneInputs = clone.querySelectorAll("input");
      origInputs.forEach((orig, i) => {
        const cl = cloneInputs[i];
        if (!cl) return;
        if (orig.type === "radio" || orig.type === "checkbox") {
          if (orig.checked) cl.setAttribute("checked", "checked");
          else cl.removeAttribute("checked");
        } else {
          cl.setAttribute("value", orig.value);
        }
      });

      const origSelects = sourceEl.querySelectorAll("select");
      const cloneSelects = clone.querySelectorAll("select");
      origSelects.forEach((orig, i) => {
        const cl = cloneSelects[i];
        if (!cl) return;
        Array.from(cl.options).forEach((opt, oi) => {
          if (oi === orig.selectedIndex)
            opt.setAttribute("selected", "selected");
          else opt.removeAttribute("selected");
        });
      });

      const origTextareas = sourceEl.querySelectorAll("textarea");
      const cloneTextareas = clone.querySelectorAll("textarea");
      origTextareas.forEach((orig, i) => {
        const cl = cloneTextareas[i];
        if (cl) cl.textContent = orig.value;
      });

      // Bake canvas drawings (signatures) into <img> tags
      const origCanvases = sourceEl.querySelectorAll("canvas");
      const cloneCanvases = clone.querySelectorAll("canvas");
      origCanvases.forEach((orig, i) => {
        const cl = cloneCanvases[i];
        if (!cl) return;
        try {
          const dataUrl = orig.toDataURL("image/png");
          const img = document.createElement("img");
          img.src = dataUrl;
          img.style.width = "100%";
          img.style.height = cl.style.height || "96px";
          img.style.objectFit = "contain";
          img.style.border = "1px solid #d1d5db";
          img.style.background = "#fff";
          cl.parentNode?.replaceChild(img, cl);
        } catch {
          // canvas tainted or empty — leave as-is
        }
      });

      // Remove action buttons from clone
      clone.querySelectorAll('[data-pdf-hide="true"]').forEach((el) => {
        el.remove();
      });

      // Remove box-shadow for print
      clone.style.boxShadow = "none";
      clone.style.margin = "0 auto";

      // ── Step 3: Build the print HTML document ──
      const printHTML = `<!DOCTYPE html>
<html lang="fr" dir="ltr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Demande d'ouverture de compte courant</title>
  ${styleSheets.join("\n  ")}
  <style>
    @page {
      size: A4;
      margin: 8mm;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    body {
      display: flex;
      justify-content: center;
      padding: 0;
    }
    /* Ensure the form looks identical */
    [data-pdf-root="true"] {
      box-shadow: none !important;
      border: 1px solid #d1d5db;
      max-width: 820px;
      width: 100%;
      margin: 0 auto;
    }
    @media print {
      html, body {
        width: 210mm;
      }
      [data-pdf-root="true"] {
        border: 1px solid #d1d5db;
        box-shadow: none !important;
      }
    }
  </style>
</head>
<body>
  ${clone.outerHTML}
  <script>
    // Auto-print when the page loads, then close
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 500);
    };
    // Close after print (or cancel)
    window.onafterprint = function() {
      window.close();
    };
  </script>
</body>
</html>`;

      // ── Step 4: Open in a new window and trigger print ──
      const printWindow = window.open("", "_blank", "width=900,height=700");
      if (!printWindow) {
        toast.dismiss();
        toast.error("Veuillez autoriser les popups pour télécharger le PDF");
        return;
      }

      printWindow.document.open();
      printWindow.document.write(printHTML);
      printWindow.document.close();

      toast.dismiss();
      toast.success(
        'Choisissez "Enregistrer en PDF" dans la boîte de dialogue',
      );
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.dismiss();
      toast.error("Erreur lors de la génération du PDF");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateForm(formData, customerType);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      toast.error("Veuillez corriger les erreurs dans le formulaire");
      // Scroll to first error
      setTimeout(() => {
        const firstErrorEl = document.querySelector(".text-red-500");
        firstErrorEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
      return;
    }
    console.log("Formulaire soumis:", formData);
    toast.success("Formulaire envoyé avec succès !");
  };

  const handleCustomerTypeChange = (newType: CustomerType) => {
    setCustomerType(newType);
    setFormData((prev) => {
      const updated = { ...prev, customerType: newType };
      if (newType === "legal") {
        updated.firstName = "";
        updated.gender = undefined;
      } else {
        updated.rne = undefined;
        updated.legalForm = undefined;
      }
      return updated;
    });
    setErrors({});
  };

  const handleInputChange = (field: keyof BankBhFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleOCRUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = ocrService.validateFile(file);
    if (!validation.isValid) {
      setOcrMessage({ text: validation.error || "Fichier OCR invalide", type: "error" });
      return;
    }

    setIsOcrLoading(true);
    setOcrMessage(null);

    try {
      const result = await ocrService.uploadDocument(file);
      if (result.success && result.data) {
        applyOCRData(result.data);
        setOcrMessage({ text: "Donnees extraites avec succes", type: "success" });
      } else {
        setOcrMessage({
          text: result.message || "Echec de l'extraction OCR",
          type: "error",
        });
      }
    } catch {
      setOcrMessage({ text: "Erreur lors du traitement OCR", type: "error" });
    } finally {
      setIsOcrLoading(false);
      if (ocrInputRef.current) ocrInputRef.current.value = "";
    }
  };

  /* ── Shared styles ── */
  const inp = (f?: keyof BankBhFormData) =>
    `w-full bg-transparent border-b border-dotted border-gray-400 px-1 py-1 text-sm focus:outline-none focus:border-[#003B7E] transition ${
      f && errors[f] ? "border-red-500! border-solid" : ""
    }`;
  const sel = () =>
    "w-full bg-transparent border-b border-dotted border-gray-400 px-0 py-1 text-sm focus:outline-none focus:border-[#003B7E] transition";
  const lbl =
    "text-[11px] font-medium text-[#003B7E] leading-tight whitespace-nowrap";
  const lblAr =
    "text-[11px] text-gray-500 leading-tight text-right whitespace-nowrap";
  const hdr =
    "bg-[#003B7E] text-white text-center text-xs font-bold py-1.5 tracking-wide";
  const err = "text-red-500 text-[10px] mt-0.5";

  return (
    <>
      <style>{`
        @page { size: A4; margin: 10mm; }
        @media print {
          [data-pdf-hide="true"] { display: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          [data-pdf-root="true"] { box-shadow: none !important; border: 1px solid #d1d5db; }
        }
      `}</style>
      <div
        ref={formRef}
        data-pdf-root="true"
        className="max-w-[820px] mx-auto bg-white shadow-md border border-gray-300 print:shadow-none print:border-0"
      >
        <div
          className="flex items-center justify-start gap-2 px-4 pt-3"
          data-pdf-hide="true"
        >
          <input
            ref={ocrInputRef}
            type="file"
            className="hidden"
            accept=".jpg,.jpeg,.png,.bmp,.tiff,.heic,.pdf,image/*"
            onChange={handleOCRUpload}
          />
          <button
            type="button"
            onClick={() => ocrInputRef.current?.click()}
            disabled={isOcrLoading}
            className="inline-flex w-fit items-center rounded border border-[#003B7E] px-3 py-1 text-xs font-medium text-[#003B7E] transition hover:bg-[#003B7E] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isOcrLoading ? "Extraction OCR..." : "Importer depuis OCR"}
          </button>
          {ocrMessage ? (
            <span
              className={`text-xs ${ocrMessage.type === "success" ? "text-green-700" : "text-red-600"}`}
            >
              {ocrMessage.text}
            </span>
          ) : null}
        </div>

        {/* Language toggle (not printed) */}
        <div
          className="flex items-center justify-end gap-2 px-4 pt-3"
          data-pdf-hide="true"
        >
          <span className="text-xs text-gray-600">Version données</span>
          <div className="inline-flex rounded border border-gray-300 overflow-hidden">
            <button
              type="button"
              onClick={() => setDataLanguage("french")}
              disabled={!translations?.french && dataLanguage !== "french"}
              className={`px-3 py-1 text-xs font-medium transition-colors ${
                dataLanguage === "french"
                  ? "bg-[#003B7E] text-white"
                  : "bg-white text-gray-700 hover:bg-gray-100"
              } ${!translations?.french ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              Français
            </button>
            <button
              type="button"
              onClick={() => setDataLanguage("arabic")}
              disabled={!translations?.arabic && dataLanguage !== "arabic"}
              className={`px-3 py-1 text-xs font-medium border-l border-gray-300 transition-colors ${
                dataLanguage === "arabic"
                  ? "bg-[#003B7E] text-white"
                  : "bg-white text-gray-700 hover:bg-gray-100"
              } ${!translations?.arabic ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              عربي
            </button>
          </div>
        </div>

        {/* ══════════ HEADER ══════════ */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b-2 border-[#003B7E]">
          {/* Logo */}
          <div className="flex items-center">
            <img
              src={bhBankLogo}
              alt="BH Bank"
              className="h-12 w-auto object-contain"
            />
          </div>

          {/* Title */}
          <div className="text-center flex-1 px-4">
            <p className="text-sm font-bold text-[#003B7E]">
              مطلب فتح حساب جاري
            </p>
            <p className="text-base font-bold text-[#003B7E]">
              DEMANDE D'OUVERTURE
            </p>
            <p className="text-base font-bold text-[#003B7E]">
              DE COMPTE COURANT
            </p>
          </div>

          {/* Customer Type */}
          <div className="text-right text-xs space-y-1.5">
            <label className="flex items-center justify-end gap-2 cursor-pointer">
              <span className="text-[#003B7E] font-medium">شخص معنوي</span>
              <span className="text-[#003B7E] font-medium">
                PERSONNE MORALE
              </span>
              <input
                type="radio"
                name="customerType"
                checked={customerType === "legal"}
                onChange={() => handleCustomerTypeChange("legal")}
                className="w-3.5 h-3.5 accent-[#003B7E]"
              />
            </label>
            <label className="flex items-center justify-end gap-2 cursor-pointer">
              <span className="text-[#003B7E] font-medium">شخص طبيعي</span>
              <span className="text-[#003B7E] font-medium">
                PERSONNE PHYSIQUE
              </span>
              <input
                type="radio"
                name="customerType"
                checked={customerType === "natural"}
                onChange={() => handleCustomerTypeChange("natural")}
                className="w-3.5 h-3.5 accent-[#003B7E]"
              />
            </label>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* ══════════ TOP GRID — Account info / ID Document ══════════ */}
          <div className="grid grid-cols-2 border-b border-gray-300">
            {/* Left: Account info */}
            <div className="border-r border-gray-300 p-3 space-y-2.5">
              <Row lbl="compte N°" lblAr="رقم الحساب">
                <BoxCells
                  count={13}
                  value={formData.accountNumber || ""}
                  onChange={(val) => handleInputChange("accountNumber", val)}
                  maxLength={13}
                />
              </Row>
              <Row lbl="Date d'ouverture" lblAr="تاريخ فتح الحساب">
                <BoxCells
                  count={8}
                  value={formData.openingDate || ""}
                  onChange={(val) => handleInputChange("openingDate", val)}
                  maxLength={8}
                />
              </Row>
              <Row lbl="Matricule fiscal" lblAr="المعرف الجبائي">
                <BoxCells
                  count={11}
                  value={formData.taxId}
                  onChange={(val) => handleInputChange("taxId", val)}
                  maxLength={11}
                />
              </Row>
              {errors.taxId && <p className={err}>{errors.taxId}</p>}
              <Row lbl="Code Devise" lblAr="رمز العملة">
                <BoxCells
                  count={3}
                  value={formData.currency}
                  onChange={(val) =>
                    handleInputChange("currency", val.toUpperCase())
                  }
                  maxLength={3}
                  inputType="alpha"
                />
              </Row>
            </div>

            {/* Right: ID documents */}
            <div className="p-3 space-y-2.5">
              <Row lbl="Pièce d'identité N°" lblAr="وثيقة تعريف عدد">
                <input
                  type="text"
                  value={formData.idNumber}
                  onChange={(e) =>
                    handleInputChange("idNumber", e.target.value)
                  }
                  className={inp("idNumber")}
                />
              </Row>
              {errors.idNumber && <p className={err}>{errors.idNumber}</p>}
              <Row
                lbl="Nature de la pièce d'identité"
                lblAr="طبيعة وثيقة التعريف"
              >
                <select
                  value={formData.idType}
                  onChange={(e) => handleInputChange("idType", e.target.value)}
                  className={sel()}
                >
                  <option value="CIN">CIN</option>
                  <option value="Passport">Passeport</option>
                  <option value="Carte Séjour">Carte Séjour</option>
                </select>
              </Row>
              <Row lbl="Délivrée le" lblAr="مسلّمة في">
                <input
                  type="date"
                  value={
                    isValidDate(formData.idIssueDate)
                      ? formatDateForInput(formData.idIssueDate)
                      : ""
                  }
                  onChange={(e) =>
                    handleInputChange(
                      "idIssueDate",
                      parseInputDate(e.target.value),
                    )
                  }
                  className={inp("idIssueDate")}
                />
              </Row>
              {errors.idIssueDate && (
                <p className={err}>{errors.idIssueDate}</p>
              )}
              <Row lbl="Documents d'immatriculation" lblAr="وثائق التسجيل">
                <input
                  type="text"
                  disabled
                  // className={inp()}
                  style={{ opacity: 0.4 }}
                />
              </Row>
              <Row lbl="R.N.E*" lblAr="السجل الوطني للمؤسسات">
                <BoxCells
                  count={11}
                  value={formData.rne || ""}
                  onChange={(val) => handleInputChange("rne", val)}
                  maxLength={11}
                />
              </Row>
              {errors.rne && <p className={err}>{errors.rne}</p>}
              <Row lbl="Code en douane" lblAr="الرمز بالديوانة">
                <BoxCells
                  count={8}
                  value={formData.customsCode || ""}
                  onChange={(val) => handleInputChange("customsCode", val)}
                  maxLength={8}
                />
              </Row>
            </div>
          </div>

          {/* ══════════ BENEFICIAIRE ══════════ */}
          <div className={hdr}>صاحب الحساب — BÉNÉFICIAIRE</div>
          <div className="border-b border-gray-300 p-4 space-y-3">
            {/* Nom ou raison sociale — full width */}
            <Row lbl="Nom ou raison sociale" lblAr="اللقب أو الإسم الاجتماعي">
              <input
                type="text"
                value={formData.nameOrCompanyName}
                onChange={(e) =>
                  handleInputChange("nameOrCompanyName", e.target.value)
                }
                className={inp("nameOrCompanyName")}
              />
            </Row>
            {errors.nameOrCompanyName && (
              <p className={err}>{errors.nameOrCompanyName}</p>
            )}

            {/* Row: Prénom + Sexe (natural only) */}
            {customerType === "natural" && (
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <Row lbl="Prénom" lblAr="الإسم">
                    <input
                      type="text"
                      value={formData.firstName}
                      onChange={(e) =>
                        handleInputChange("firstName", e.target.value)
                      }
                      className={inp("firstName")}
                    />
                  </Row>
                  {errors.firstName && (
                    <p className={err}>{errors.firstName}</p>
                  )}
                </div>
                <div>
                  <Row lbl="Sexe" lblAr="الجنس">
                    <select
                      value={formData.gender || ""}
                      onChange={(e) =>
                        handleInputChange("gender", e.target.value)
                      }
                      className={sel()}
                    >
                      <option value="">—</option>
                      <option value="M">M / ذكر</option>
                      <option value="F">F / أنثى</option>
                    </select>
                  </Row>
                </div>
              </div>
            )}

            {/* Row: Nationalité + Forme juridique + Profession */}
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Row lbl="Nationalité" lblAr="الجنسية">
                  <input
                    type="text"
                    value={formData.nationality}
                    onChange={(e) =>
                      handleInputChange("nationality", e.target.value)
                    }
                    className={inp("nationality")}
                  />
                </Row>
                {errors.nationality && (
                  <p className={err}>{errors.nationality}</p>
                )}
              </div>
              <div>
                <Row lbl="Forme juridique" lblAr="الشكل القانوني">
                  <select
                    value={formData.legalForm || ""}
                    onChange={(e) =>
                      handleInputChange("legalForm", e.target.value)
                    }
                    className={`${sel()} ${errors.legalForm ? "border-red-500! border-solid" : ""}`}
                    disabled={customerType === "natural"}
                    style={{ opacity: customerType === "natural" ? 0.4 : 1 }}
                  >
                    <option value="">—</option>
                    <option value="SARL">SARL</option>
                    <option value="SUARL">SUARL</option>
                    <option value="SA">SA</option>
                    <option value="SNC">SNC</option>
                    <option value="SCS">SCS</option>
                  </select>
                </Row>
                {errors.legalForm && <p className={err}>{errors.legalForm}</p>}
              </div>
              <div>
                <Row lbl="Profession" lblAr="المهنة">
                  <input
                    type="text"
                    value={formData.profession}
                    onChange={(e) =>
                      handleInputChange("profession", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
              </div>
            </div>

            {/* Row: Secteur d'activité + Date de naissance */}
            <div className="grid grid-cols-2 gap-4">
              <Row lbl="Secteur d'activité" lblAr="ميدان النشاط">
                <select
                  value={formData.sectorOfActivity}
                  onChange={(e) =>
                    handleInputChange("sectorOfActivity", e.target.value)
                  }
                  className={sel()}
                >
                  <option value="">—</option>
                  <option value="agriculture">Agriculture / فلاحة</option>
                  <option value="commerce">Commerce / تجارة</option>
                  <option value="industrie">Industrie / صناعة</option>
                  <option value="services">Services / خدمات</option>
                  <option value="btp">BTP / بناء</option>
                  <option value="tourisme">Tourisme / سياحة</option>
                  <option value="sante">Santé / صحة</option>
                  <option value="education">Éducation / تعليم</option>
                  <option value="technologie">Technologie / تكنولوجيا</option>
                  <option value="autre">Autre / أخرى</option>
                </select>
              </Row>
              <Row
                lbl="Date de naissance ou de constitution"
                lblAr="تاريخ الولادة أو التكوين"
              >
                <input
                  type="date"
                  value={
                    isValidDate(formData.dateOfBirth)
                      ? formatDateForInput(formData.dateOfBirth)
                      : ""
                  }
                  onChange={(e) =>
                    handleInputChange(
                      "dateOfBirth",
                      parseInputDate(e.target.value),
                    )
                  }
                  className={inp()}
                />
              </Row>
            </div>
          </div>

          {/* ══════════ ADDRESS / CONTACT ══════════ */}
          <div className="border-b border-gray-300 p-4 space-y-3">
            {/* Domicile ou siège */}
            <Row lbl="Domicile ou siège N°" lblAr="العنوان أو المقر">
              <input
                type="text"
                value={formData.address}
                onChange={(e) => handleInputChange("address", e.target.value)}
                className={inp("address")}
              />
            </Row>
            {errors.address && <p className={err}>{errors.address}</p>}

            <div className="grid grid-cols-2 gap-4">
              <Row lbl="Cité" lblAr="المدينة">
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => handleInputChange("city", e.target.value)}
                  className={inp()}
                />
              </Row>
              <Row lbl="Code Postal" lblAr="الرقم البريدي">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formData.postalCode}
                  onChange={(e) =>
                    handleInputChange("postalCode", e.target.value)
                  }
                  className={inp("postalCode")}
                />
              </Row>
              {errors.postalCode && <p className={err}>{errors.postalCode}</p>}
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Row lbl="Ville" lblAr="المدينة">
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => handleInputChange("city", e.target.value)}
                  className={inp()}
                />
              </Row>
              <Row lbl="Délégation / Gouvernorat" lblAr="الولاية/المعتمدية">
                <select
                  value={formData.governorate}
                  onChange={(e) =>
                    handleInputChange("governorate", e.target.value)
                  }
                  className={sel()}
                >
                  <option value="">—</option>
                  <option value="tunis">Tunis</option>
                  <option value="ariana">Ariana</option>
                  <option value="ben_arous">Ben Arous</option>
                  <option value="manouba">Manouba</option>
                  <option value="nabeul">Nabeul</option>
                  <option value="zaghouan">Zaghouan</option>
                  <option value="bizerte">Bizerte</option>
                  <option value="beja">Béja</option>
                  <option value="jendouba">Jendouba</option>
                  <option value="kef">Le Kef</option>
                  <option value="siliana">Siliana</option>
                  <option value="sousse">Sousse</option>
                  <option value="monastir">Monastir</option>
                  <option value="mahdia">Mahdia</option>
                  <option value="sfax">Sfax</option>
                  <option value="kairouan">Kairouan</option>
                  <option value="kasserine">Kasserine</option>
                  <option value="sidi_bouzid">Sidi Bouzid</option>
                  <option value="gabes">Gabès</option>
                  <option value="medenine">Médenine</option>
                  <option value="tataouine">Tataouine</option>
                  <option value="gafsa">Gafsa</option>
                  <option value="tozeur">Tozeur</option>
                  <option value="kebili">Kébili</option>
                </select>
              </Row>
              <Row lbl="Sigle (abréviation)" lblAr="شعار">
                <input type="text" className={inp()} />
              </Row>
            </div>

            {/* Phone / Email row */}
            <div className="grid grid-cols-3 gap-4">
              <Row lbl="N° Téléphone" lblAr="رقم الهاتف">
                <input
                  type="tel"
                  value={formData.mobilePhone}
                  onChange={(e) =>
                    handleInputChange("mobilePhone", e.target.value)
                  }
                  className={inp("mobilePhone")}
                  placeholder="+216"
                />
              </Row>
              {errors.mobilePhone && (
                <p className={err}>{errors.mobilePhone}</p>
              )}
              <Row lbl="N° téléphone portable" lblAr="رقم الهاتف الجوال">
                <input
                  type="tel"
                  value={formData.mobilePhone}
                  onChange={(e) =>
                    handleInputChange("mobilePhone", e.target.value)
                  }
                  className={inp()}
                />
              </Row>
              <Row lbl="E-mail" lblAr="البريد الالكتروني">
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  className={inp("email")}
                />
              </Row>
              {errors.email && <p className={err}>{errors.email}</p>}
            </div>
          </div>

          {/* ══════════ OPTION DE SIGNATURE ══════════ */}
          <div className={hdr}>طبيعة الإمضاء — OPTION DE SIGNATURE</div>
          <div className="border-b border-gray-300 p-4 space-y-4">
            {/* Signature type radios */}
            <div className="flex items-center justify-center gap-8 text-sm">
              {[
                { value: 0 as const, fr: "Unique", ar: "أوحد", code: "0" },
                { value: 1 as const, fr: "Séparée", ar: "منفرد", code: "1" },
                { value: 2 as const, fr: "Conjointe", ar: "مشترك", code: "2" },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="text-[#003B7E] font-medium">{opt.ar}</span>
                  <span className="text-[#003B7E]">{opt.fr}</span>
                  <input
                    type="radio"
                    name="signatureManagement"
                    checked={formData.signatureManagement === opt.value}
                    onChange={() =>
                      handleInputChange("signatureManagement", opt.value)
                    }
                    className="w-3.5 h-3.5 accent-[#003B7E]"
                  />
                </label>
              ))}
            </div>
            <p className="text-center text-[10px] text-gray-500">
              O : Unique - 1 séparée - 2 conjointe
            </p>

            {/* Two-column: Owner info + Mandatory info */}
            <div className="grid grid-cols-2 gap-4 border border-gray-300">
              {/* Left: Account holder */}
              <div className="border-r border-gray-300 p-3 space-y-2">
                <Row lbl="Nom et Prénom" lblAr="الإسم واللقب">
                  <input
                    type="text"
                    value={`${formData.nameOrCompanyName} ${formData.firstName || ""}`}
                    readOnly
                    className={inp()}
                  />
                </Row>
                <Row
                  lbl="Date et lieu de naissance"
                  lblAr="تاريخ ومكان الولادة"
                >
                  <input
                    type="text"
                    value={formData.placeOfBirth}
                    onChange={(e) =>
                      handleInputChange("placeOfBirth", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
                <Row lbl="Pièce d'identité N°" lblAr="وثيقة تعريف عدد">
                  <input
                    type="text"
                    value={formData.idNumber}
                    readOnly
                    className={inp()}
                  />
                </Row>
                <Row
                  lbl="Nature de la pièce d'identité"
                  lblAr="طبيعة وثيقة التعريف"
                >
                  <input
                    type="text"
                    value={formData.idType}
                    readOnly
                    className={inp()}
                  />
                </Row>
                <Row lbl="Adresse" lblAr="العنوان">
                  <input
                    type="text"
                    value={formData.address}
                    readOnly
                    className={inp()}
                  />
                </Row>
              </div>

              {/* Right: Mandatory */}
              <div className="p-3 space-y-2">
                <Row lbl="Nom et Prénom" lblAr="الإسم واللقب">
                  <input
                    type="text"
                    value={formData.mandatoryName || ""}
                    onChange={(e) =>
                      handleInputChange("mandatoryName", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
                <Row
                  lbl="Date et lieu de naissance"
                  lblAr="تاريخ ومكان الولادة"
                >
                  <input type="text" className={inp()} />
                </Row>
                <Row lbl="Pièce identité N°" lblAr="وثيقة تعريف عدد">
                  <input type="text" className={inp()} />
                </Row>
                <Row
                  lbl="Nature de la pièce d'identité"
                  lblAr="طبيعة وثيقة التعريف"
                >
                  <input type="text" className={inp()} />
                </Row>
                <Row lbl="Adresse" lblAr="العنوان">
                  <input type="text" className={inp()} />
                </Row>
                <Row lbl="Titre du Mandat" lblAr="سند الوكالة">
                  <input
                    type="text"
                    value={formData.mandateTitle || ""}
                    onChange={(e) =>
                      handleInputChange("mandateTitle", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
              </div>
            </div>

            {/* Signature specimens */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-[#003B7E] font-medium mb-1">
                  أنموذج إمضاء صاحب الحساب
                </p>
                <p className="text-[11px] text-[#003B7E] mb-2">
                  Spécimen de signature du (des) titulaire(s)
                </p>
                <SignaturePad
                  value={formData.signatureSpecimen}
                  onChange={(data) =>
                    handleInputChange("signatureSpecimen", data)
                  }
                />
              </div>
              <div>
                <p className="text-[11px] text-[#003B7E] font-medium mb-1">
                  أنموذج إمضاء الوكيل
                </p>
                <p className="text-[11px] text-[#003B7E] mb-2">
                  Spécimen de signature du mandataire
                </p>
                <SignaturePad
                  value={formData.finalSignature}
                  onChange={(data) => handleInputChange("finalSignature", data)}
                />
              </div>
            </div>
          </div>

          {/* ══════════ FOOTER ══════════ */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-300">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#003B7E] font-medium">
                Autorisation BCT
              </span>
              <BoxCells
                count={8}
                value={formData.bctAuthorization || ""}
                onChange={(val) => handleInputChange("bctAuthorization", val)}
                maxLength={8}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#003B7E] font-medium">
                Date
              </span>
              <BoxCells
                count={8}
                value={formData.footerDate || ""}
                onChange={(val) => handleInputChange("footerDate", val)}
                maxLength={8}
              />
            </div>
          </div>

          {/* ══════════ ACTIONS ══════════ */}
          <div
            data-pdf-hide="true"
            className="flex justify-between gap-3 px-4 py-3 bg-gray-50 border-t border-gray-200"
          >
            <button
              type="button"
              onClick={downloadPDF}
              className="px-5 py-2 text-sm rounded border border-[#003B7E] text-[#003B7E] hover:bg-[#003B7E] hover:text-white transition flex items-center gap-2 font-medium"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Télécharger PDF
            </button>
            {/* <div className="flex gap-3">
              <button
                type="button"
                className="px-5 py-2 text-sm rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition"
              >
                Enregistrer le Brouillon
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm rounded bg-[#003B7E] text-white font-medium hover:bg-[#002a5c] transition"
              >
                Soumettre la Demande
              </button>
            </div> */}
          </div>
        </form>
      </div>
    </>
  );
};

/* ── Helper components ── */

/** A labeled row with French (left) + Arabic (right) labels and a field in between */
function Row({
  lbl: label,
  lblAr: labelAr,
  children,
}: {
  lbl: string;
  lblAr: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="shrink-0 min-w-0">
        <p className="text-[11px] text-gray-500 leading-tight text-right">
          {labelAr}
        </p>
        <p className="text-[11px] font-medium text-[#003B7E] leading-tight">
          {label}
        </p>
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

/** Small box cells used for account numbers, dates, etc. */
function BoxCells({
  count,
  value,
  onChange,
  maxLength,
  inputType = "numeric",
}: {
  count: number;
  value?: string;
  onChange?: (val: string) => void;
  maxLength?: number;
  inputType?: "numeric" | "alpha";
}) {
  const cellRefs = useRef<(HTMLInputElement | null)[]>([]);
  const effectiveMax = maxLength ?? count;
  const chars = (value || "").split("");

  const filterChar = (raw: string) =>
    inputType === "alpha"
      ? raw.replace(/[^a-zA-Z]/g, "")
      : raw.replace(/\D/g, "");

  // Non-interactive mode (e.g. footer boxes)
  if (!onChange) {
    return (
      <div className="flex gap-px">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="w-4 h-5 border border-gray-300 text-center text-[10px] leading-5 bg-white"
          />
        ))}
      </div>
    );
  }

  const handleCellChange = (idx: number, char: string) => {
    const filtered = filterChar(char);
    if (!filtered) return;

    const arr = [...chars];
    while (arr.length < idx) arr.push("");
    arr[idx] = filtered;
    const next = arr.join("").slice(0, effectiveMax);
    onChange(next);

    // Auto-focus next cell
    if (idx < count - 1) {
      cellRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const arr = [...chars];
      if (arr[idx]) {
        arr[idx] = "";
        onChange(arr.join("").replace(/\s+$/g, ""));
      } else if (idx > 0) {
        arr[idx - 1] = "";
        onChange(arr.join("").replace(/\s+$/g, ""));
        cellRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      cellRefs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < count - 1) {
      cellRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = filterChar(e.clipboardData.getData("text")).slice(
      0,
      effectiveMax,
    );
    if (pasted) {
      onChange(pasted);
      const focusIdx = Math.min(pasted.length, count - 1);
      setTimeout(() => cellRefs.current[focusIdx]?.focus(), 0);
    }
  };

  return (
    <div className="flex gap-px">
      {Array.from({ length: count }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            cellRefs.current[i] = el;
          }}
          type="text"
          inputMode={inputType === "alpha" ? "text" : "numeric"}
          maxLength={1}
          value={chars[i] || ""}
          onChange={(e) => handleCellChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={i === 0 ? handlePaste : undefined}
          className="w-4 h-5 border border-gray-300 text-center text-[10px] leading-5 bg-white focus:outline-none focus:border-[#003B7E] focus:ring-1 focus:ring-[#003B7E]/30 transition"
        />
      ))}
    </div>
  );
}

/* ── Drawable Signature Pad ── */
function SignaturePad({
  value,
  onChange,
}: {
  value?: string;
  onChange: (data: string | undefined) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);

  // Resize canvas to match its CSS size and redraw existing value
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1a1a1a";

    // Restore saved image if present
    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height);
      };
      img.src = value;
    }
  }, [value]);

  useEffect(() => {
    initCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getPos = (
    e: React.MouseEvent | React.TouchEvent,
  ): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    isDrawing.current = true;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL("image/png"));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onChange(undefined);
  };

  return (
    <div className="relative group">
      <canvas
        ref={canvasRef}
        className="w-full h-24 border border-gray-300 cursor-crosshair bg-white rounded-sm touch-none"
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={endDraw}
      />
      {value && (
        <button
          type="button"
          onClick={clearCanvas}
          className="absolute top-1 right-1 bg-white/80 hover:bg-red-50 text-red-500 rounded-full p-0.5 text-xs opacity-0 group-hover:opacity-100 transition-opacity border border-red-200"
          title="Effacer"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}
      {!value && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-gray-300 text-xs select-none">
            Dessinez votre signature ici
          </span>
        </div>
      )}
    </div>
  );
}
