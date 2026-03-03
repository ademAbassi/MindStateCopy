import { useState, useEffect, useRef, useCallback } from "react";
import { BankBhFormData, CustomerType } from "./bankForm.types";
import toast from "react-hot-toast";
import bhBankLogo from "../../../assets/BH-Bank.png";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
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

const getTodayCompactDate = (): string => {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, "0");
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const yyyy = String(today.getFullYear());
  return `${dd}${mm}${yyyy}`;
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
  sigle: "",
  email: "",
  mobilePhone: "",
  accountNumber: "",
  openingDate: getTodayCompactDate(),
  currency: "TND",
  signatureManagement: 0,
  mandatoryName: undefined,
  mandatoryDatePlaceOfBirth: "",
  mandatoryIdNumber: "",
  mandatoryIdType: "",
  mandatoryAddress: "",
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
  janv: "01",
  fevrier: "02",
  fevr: "02",
  fev: "02",
  "fév": "02",
  mars: "03",
  avril: "04",
  avr: "04",
  mai: "05",
  juin: "06",
  juillet: "07",
  juil: "07",
  aout: "08",
  "août": "08",
  septembre: "09",
  sept: "09",
  octobre: "10",
  oct: "10",
  novembre: "11",
  nov: "11",
  decembre: "12",
  dec: "12",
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
  const clean = value
    .replace(/تونس في|في تونس/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  const slash = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    return `${slash[3]}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;
  }

  const dashOrDot = clean.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/);
  if (dashOrDot) {
    return `${dashOrDot[3]}-${dashOrDot[2].padStart(2, "0")}-${dashOrDot[1].padStart(2, "0")}`;
  }

  const yearFirst = clean.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if (yearFirst) {
    return `${yearFirst[1]}-${yearFirst[2].padStart(2, "0")}-${yearFirst[3].padStart(2, "0")}`;
  }

  const monthWord = clean.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{4})/u);
  if (monthWord) {
    const month = OCR_MONTHS[normalizeMonthToken(monthWord[2])];
    if (month) return `${monthWord[3]}-${month}-${monthWord[1].padStart(2, "0")}`;
  }

  const dayYearWord = clean.match(/^(\d{1,2})\s+(\d{4})\s+([^\s\d]+)/u);
  if (dayYearWord) {
    const month = OCR_MONTHS[normalizeMonthToken(dayYearWord[3])];
    if (month) return `${dayYearWord[2]}-${month}-${dayYearWord[1].padStart(2, "0")}`;
  }

  const wordDayYear = clean.match(/^([^\s\d]+)\s+(\d{1,2})\s+(\d{4})/u);
  if (wordDayYear) {
    const month = OCR_MONTHS[normalizeMonthToken(wordDayYear[1])];
    if (month) return `${wordDayYear[3]}-${month}-${wordDayYear[2].padStart(2, "0")}`;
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
  formResetToken?: number;
}

export const BHFormOcr: React.FC<BHFormOcrProps> = ({
  initialData,
  scannedData,
  translations,
  autoFilledFields = [],
  formResetToken,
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
  const previousScannedDataRef = useRef<OCRResponseData | undefined>(scannedData);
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
        openingDate:
          typeof next.openingDate === "string" && next.openingDate.trim()
            ? next.openingDate
            : prev.openingDate,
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

  useEffect(() => {
    if (!scannedData && previousScannedDataRef.current) {
      setCustomerType("natural");
      setFormData(getInitialFormData());
      setErrors({});
      setOcrMessage(null);
    }
    previousScannedDataRef.current = scannedData;
  }, [scannedData]);

  useEffect(() => {
    if (formResetToken === undefined) return;
    setCustomerType("natural");
    setFormData(getInitialFormData());
    setErrors({});
    setOcrMessage(null);
    setDataLanguage("french");
  }, [formResetToken]);

  /**
   * Helper function to check if a field was auto-filled by OCR
   */
  const isAutoFilled = (fieldName: string): boolean => {
    return autoFilledFields.includes(fieldName);
  };

  // Ref for the form container to capture as PDF
  const formRef = useRef<HTMLDivElement>(null);

  /**
   * Format a Date to ddMMyyyy string (no separators, for box fields)
   */
  const formatDateRaw = (d: Date | string | undefined): string => {
    if (!d) return "";
    if (d instanceof Date) {
      if (Number.isNaN(d.getTime())) return "";
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yyyy = d.getFullYear();
      return `${dd}${mm}${yyyy}`;
    }

    const value = d.trim();
    if (!value) return "";

    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[3]}${iso[2]}${iso[1]}`;

    const fr = value.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
    if (fr) return `${fr[1]}${fr[2]}${fr[3]}`;

    const digits = value.replace(/\D/g, "");
    if (digits.length === 8) return digits;

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}${mm}${yyyy}`;
  };

  /**
   * Download the filled form as a PDF using pdf-lib
   */
  const downloadPDFLegacy = async () => {
    try {
      toast.loading("Préparation du PDF...");

      // ── Step 1: Load the BH template PDF ──
      const templateUrl = "/bh_template.pdf";
      const templateBytes = await fetch(templateUrl).then((res) => {
        if (!res.ok)
          throw new Error(
            `Impossible de charger le template PDF (${res.status})`,
          );
        return res.arrayBuffer();
      });

      const pdfDoc = await PDFDocument.load(templateBytes);
      pdfDoc.registerFontkit(fontkit);

      // Remove any existing interactive form fields from the template
      try {
        const form = pdfDoc.getForm();
        const fields = form.getFields();
        fields.forEach((field) => form.removeField(field));
      } catch {
        // No form fields in template
      }

      // ── Step 2: Embed Arabic-capable font ──
      const fontUrl = "/Rubik-VariableFont_wght.ttf";
      const fontBytes = await fetch(fontUrl).then((res) => res.arrayBuffer());
      const font = await pdfDoc.embedFont(fontBytes, { subset: true });
      const boxFont = await pdfDoc.embedFont(StandardFonts.CourierBold);

      const page = pdfDoc.getPage(0);
      const textColor = rgb(0, 0, 0);
      const BOX_W = 12;
      const BOX_H = 14;

      /**
       * Draw characters one-per-box, centered in each box.
       * groups: array of { count, gapAfter } defining box groups.
       * e.g. [{ count: 3, gapAfter: 6 }, { count: 4, gapAfter: 6 }, ...]
       *
       * Centering uses CourierBold metrics:
       *   - width  = fontSize × 0.6   (600 / 1000 em)
       *   - descent= fontSize × 0.157 (157 / 1000 em)
       *   - total glyph height = boxFont.heightAtSize(fontSize)
       *   - baseline = (BOX_H − glyphH) / 2 + descent   → true visual centre
       */
      const drawBoxField = (
        value: string | undefined,
        startX: number,
        startY: number,
        groups: { count: number; gapAfter: number }[],
        fontSize: number = 10,
      ) => {
        if (!value) return;
        const totalBoxes = groups.reduce((sum, g) => sum + g.count, 0);
        const chars = value
          .padEnd(totalBoxes, " ")
          .slice(0, totalBoxes)
          .split("");

        // Pre-compute vertical baseline offset (same for every char in Courier)
        const glyphH = boxFont.heightAtSize(fontSize);
        const descent = fontSize * 0.157; // Courier descent
        const yBase = (BOX_H - glyphH) / 2 + descent; // baseline from box bottom

        let charIdx = 0;
        let currentX = startX;

        for (const group of groups) {
          for (let b = 0; b < group.count; b++) {
            if (charIdx < chars.length) {
              const ch = chars[charIdx];
              if (ch.trim()) {
                const charWidth = boxFont.widthOfTextAtSize(ch, fontSize);
                const xOffset = (BOX_W - charWidth) / 2;
                page.drawText(ch, {
                  x: currentX + xOffset,
                  y: startY + yBase,
                  size: fontSize,
                  font: boxFont,
                  color: textColor,
                });
              }
            }
            charIdx++;
            currentX += BOX_W;
          }
          currentX += group.gapAfter;
        }
      };

      /**
       * Draw plain text in a field area (auto-scales to fit).
       */
      const drawTextField = (
        value: string | undefined,
        x: number,
        y: number,
        maxWidth: number = 200,
        fontSize: number = 10,
      ) => {
        if (!value) return;
        // Scale down if text is too wide
        let size = fontSize;
        while (size > 5 && font.widthOfTextAtSize(value, size) > maxWidth) {
          size -= 0.5;
        }
        page.drawText(value, {
          x,
          y,
          size,
          font,
          color: textColor,
          maxWidth,
        });
      };

      // Build full name helper
      const fullName =
        `${formData.nameOrCompanyName || ""} ${formData.firstName || ""}`.trim();

      // ── Step 3: Draw each form field at its coordinates ──
      // Note: PDF coordinates are from bottom-left. Y values below are
      // measured from the bottom of the page.

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  TOP SECTION: Account, ID, Registration                       ║
      // ╚════════════════════════════════════════════════════════════════╝

      // --- Left Side ---

      // Compte N° — 13 boxes: groups 3/gap6/4/gap6/5/gap6/1
      drawBoxField(formData.accountNumber, 140, 743, [
        { count: 3, gapAfter: 0 },
        { count: 4, gapAfter: 0 },
        { count: 5, gapAfter: 0 },
        { count: 1, gapAfter: 0 },
      ]);

      // Date d'ouverture — 8 boxes (ddMMyyyy)
      drawBoxField(formData.openingDate, 145, 702, [
        { count: 2, gapAfter: 0 },
        { count: 2, gapAfter: 0 },
        { count: 4, gapAfter: 0 },
      ]);

      // Matricule fiscal — 11 boxes
      drawBoxField(formData.taxId, 145, 671, [{ count: 11, gapAfter: 0 }]);

      // Code devise — 3 boxes
      drawBoxField(formData.currency, 151, 647, [{ count: 3, gapAfter: 0 }]);

      // --- Right Side ---

      // Pièce d'identité N° — 8 boxes
      drawBoxField(formData.idNumber, 467, 755, [{ count: 8, gapAfter: 0 }]);

      // Nature de la pièce d'identité — plain text
      drawTextField(formData.idType, 507, 738, 62, 10);

      // Délivrée le — 8 boxes: 2/gap9/2/gap9/4
      drawBoxField(formatDateRaw(formData.idIssueDate), 468, 719, [
        { count: 2, gapAfter: 9 },
        { count: 2, gapAfter: 9 },
        { count: 4, gapAfter: 0 },
      ]);

      // R.N.E° — 11 boxes
      drawBoxField(formData.rne, 460, 670, [{ count: 11, gapAfter: 0 }]);

      // Code en douane — 8 boxes
      drawBoxField(formData.customsCode, 468, 646, [{ count: 8, gapAfter: 0 }]);

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  IDENTIFICATION SECTION                                       ║
      // ╚════════════════════════════════════════════════════════════════╝

      // Nom ou raison sociale — plain text
      drawTextField(formData.nameOrCompanyName, 177, 579, 396, 11);

      // Prénom — plain text
      drawTextField(formData.firstName, 129, 550, 389, 11);

      // Sexe — 1 box
      drawBoxField(formData.gender, 556, 553, [{ count: 1, gapAfter: 0 }]);

      // Nationalité — plain text
      drawTextField(formData.nationality, 125, 521, 180, 10);

      // Forme juridique — plain text
      drawTextField(formData.legalForm, 374, 520, 97, 10);

      // Profession/Fonction — plain text
      drawTextField(formData.profession, 515, 514, 55, 10);

      // Secteur d'activité — plain text
      drawTextField(formData.sectorOfActivity, 149, 487, 154, 10);

      // Date de naissance ou de constitution — 8 boxes (ddMMyyyy)
      drawBoxField(formatDateRaw(formData.dateOfBirth), 487, 485, [
        { count: 2, gapAfter: 0 },
        { count: 2, gapAfter: 0 },
        { count: 4, gapAfter: 0 },
      ]);

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  ADDRESS & CONTACT SECTION                                    ║
      // ╚════════════════════════════════════════════════════════════════╝

      // Domicile ou siège N° — plain text
      drawTextField(formData.address, 157, 453, 425, 10);

      // Cité — plain text
      drawTextField(formData.city, 117, 424, 294, 10);

      // Code postal — 5 boxes
      drawBoxField(formData.postalCode, 468, 426, [{ count: 5, gapAfter: 0 }]);

      // Ville — plain text
      drawTextField(formData.city, 117, 401, 285, 10);

      // Délégation / Gouvernorat — plain text
      drawTextField(formData.governorate, 466, 399, 115, 10);

      // Sigle (abréviation) — plain text
      drawTextField(formData.sigle, 156, 378, 400, 10);

      // N° Téléphone — 8 boxes
      const phoneDigits = formData.mobilePhone?.replace(/\D/g, "").slice(-8);
      drawBoxField(phoneDigits, 142, 345, [{ count: 8, gapAfter: 0 }]);

      // N° Téléphone portable — 8 boxes
      drawBoxField(phoneDigits, 325, 343, [{ count: 8, gapAfter: 0 }]);

      // E-mail — plain text
      drawTextField(formData.email, 442, 340, 143, 9);

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  OPTION DE SIGNATURE SECTION                                  ║
      // ╚════════════════════════════════════════════════════════════════╝

      // Signature management type indicator
      // 0=Unique, 1=Séparée, 2=Conjointe
      // Draw a mark/check at the appropriate radio option position
      const sigType = formData.signatureManagement;
      // We'll write the number near the option — approximate positions
      // These are rough; the radio circles in the PDF are at approximately:
      // Unique: ~168, Séparée: ~263, Conjointe: ~380 (y ≈ 310)
      if (sigType === 0) {
        drawTextField("X", 168, 310, 12, 10);
      } else if (sigType === 1) {
        drawTextField("X", 263, 310, 12, 10);
      } else {
        drawTextField("X", 380, 310, 12, 10);
      }

      // --- Left column: Account Holder Info ---
      // Nom et Prénom (left)
      drawTextField(fullName, 163, 265, 191, 9);

      // Date et lieu de naissance (left)
      drawTextField(formData.placeOfBirth, 218, 243, 155, 9);

      // Pièce d'identité N° (left)
      drawTextField(formData.idNumber, 182, 221, 123, 9);

      // Nature de la pièce d'identité (left)
      drawTextField(formData.idType, 207, 208, 123, 9);

      // Adresse (left)
      drawTextField(formData.address, 165, 188, 191, 9);

      // --- Right column: Mandatory/Mandataire Info ---
      // Nom et Prénom (right)
      drawTextField(formData.mandatoryName, 429, 265, 100, 9);

      // Date et lieu de naissance (right)
      drawTextField(formData.mandatoryDatePlaceOfBirth, 449, 239, 148, 9);

      // Pièce identité N° (right)
      drawTextField(formData.mandatoryIdNumber, 456, 218, 148, 9);

      // Nature de la pièce d'identité (right)
      drawTextField(formData.mandatoryIdType, 476, 208, 117, 9);

      // Adresse (right)
      drawTextField(formData.mandatoryAddress, 412, 190, 128, 9);

      // Titre du Mandat (right)
      drawTextField(formData.mandateTitle, 437, 170, 117, 9);

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  SIGNATURES                                                   ║
      // ╚════════════════════════════════════════════════════════════════╝

      // Embed signature images if available
      const embedSignature = async (
        dataUrl: string | undefined,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        if (!dataUrl) return;
        try {
          const pngBytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
          const pngImage = await pdfDoc.embedPng(pngBytes);
          page.drawImage(pngImage, { x, y, width: w, height: h });
        } catch {
          // signature data invalid or empty
        }
      };

      // Spécimen de signature du (des) titulaire(s) — left
      await embedSignature(formData.signatureSpecimen, 86, 101, 177, 43);

      // Spécimen de signature du mandataire — right
      await embedSignature(formData.finalSignature, 404, 101, 175, 43);

      // ╔════════════════════════════════════════════════════════════════╗
      // ║  FOOTER                                                       ║
      // ╚════════════════════════════════════════════════════════════════╝

      // Autorisation BCT — 7 boxes
      drawBoxField(formData.bctAuthorization, 154, 88, [
        { count: 7, gapAfter: 0 },
      ]);

      // Date (footer) — 8 boxes (ddMMyyyy)
      drawBoxField(formData.footerDate, 470, 88, [
        { count: 2, gapAfter: 8 },
        { count: 2, gapAfter: 8 },
        { count: 4, gapAfter: 0 },
      ]);

      // ── Step 4: Save and trigger download ──
      const pdfBytes = await pdfDoc.save();
      const pdfArray = new Uint8Array(pdfBytes.byteLength);
      pdfArray.set(pdfBytes);
      const blob = new Blob([pdfArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `BH_Ouverture_Compte_${formData.nameOrCompanyName || "formulaire"}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.dismiss();
      toast.success("PDF téléchargé avec succès");
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.dismiss();
      toast.error("Erreur lors de la génération du PDF");
    }
  };

  const downloadPDF = async () => {
    const toastId = toast.loading("Preparation du PDF...");
    try {
      const templateBytes = await fetch("/bh_template.pdf").then((res) => {
        if (!res.ok) {
          throw new Error(`Impossible de charger le template PDF (${res.status})`);
        }
        return res.arrayBuffer();
      });

      const pdfDoc = await PDFDocument.load(templateBytes);
      pdfDoc.registerFontkit(fontkit);

      try {
        const form = pdfDoc.getForm();
        const fields = form.getFields();
        fields.forEach((field) => form.removeField(field));
      } catch {
        // Template without interactive fields
      }

      const fontBytes = await fetch("/Rubik-VariableFont_wght.ttf").then((res) =>
        res.arrayBuffer(),
      );
      const textFont = await pdfDoc.embedFont(fontBytes, { subset: true });
      const boxFont = await pdfDoc.embedFont(StandardFonts.CourierBold);
      const pages = pdfDoc.getPages();

      type Coord = {
        page: number;
        x: number;
        y: number;
        width: number;
        height: number;
      };

      const c = (
        x: number,
        y: number,
        width: number,
        height: number,
        page = 1,
      ): Coord => ({ page, x, y, width, height });

      const rawCoords = {
        personLegal: c(573, 836, 23, 14),
        personNatural: c(573, 813, 25, 11),

        accountNumber: [
          c(144, 742, 11, 12),
          c(154, 742, 11, 12),
          c(164, 742, 11, 12),
          c(177, 742, 11, 12),
          c(187, 742, 11, 12),
          c(197, 742, 10, 12),
          c(207, 742, 11, 12),
          c(221, 742, 12, 12),
          c(231, 742, 11, 12),
          c(241, 742, 11, 12),
          c(251, 742, 10, 12),
          c(261, 742, 12, 12),
          c(277, 742, 13, 12),
        ],
        openingDate: [
          c(149, 700, 14, 13),
          c(159, 701, 13, 11),
          c(170.5, 701, 11, 12),
          c(180, 700, 11, 14),
          c(188, 700, 15, 14),
          c(200, 700, 11, 14),
          c(209, 700, 15, 14),
          c(218, 700, 16, 14),
        ],
        taxId: [
          c(144, 671, 11, 11),
          c(154, 671, 13, 11),
          c(164, 671, 13, 11),
          c(175, 671, 12, 11),
          c(187, 671, 11, 11),
          c(195, 671, 13, 11),
          c(206, 671, 11, 11),
          c(215, 671, 13, 11),
          c(227, 671, 12, 11),
          c(237, 671, 11, 11),
          c(247, 671, 11, 11),
        ],
        currency: [c(150, 648, 11, 10), c(160, 648, 12, 9), c(170, 648, 11, 9)],

        idNumber: [
          c(466, 755, 11, 11),
          c(476, 755, 12, 11),
          c(488, 755, 10, 11),
          c(495, 755, 14, 11),
          c(507, 755, 11, 11),
          c(517, 755, 12, 11),
          c(527, 755, 11, 11),
          c(537, 755, 13, 11),
        ],
        idType: c(505, 735, 65, 15),
        idIssueDate: [
          c(467, 717, 12, 13),
          c(478, 717, 11, 13),
          c(497, 717, 13, 13),
          c(509, 717, 11, 13),
          c(526, 717, 12, 13),
          c(536, 717, 12, 13),
          c(545, 717, 12, 13),
          c(556, 717, 11, 13),
        ],
        rne: [
          c(460, 669, 11, 12),
          c(470, 669, 11, 12),
          c(481, 669, 11, 12),
          c(491, 669, 11, 12),
          c(500, 669, 14, 12),
          c(513, 669, 10, 12),
          c(520, 669, 15, 12),
          c(533, 669, 12, 12),
          c(542, 669, 11, 12),
          c(551, 669, 13, 12),
          c(563, 669, 14, 12),
        ],
        customsCode: [
          c(466, 645, 12, 14),
          c(475, 645, 14, 14),
          c(487, 645, 14, 14),
          c(496, 645, 13, 14),
          c(506, 645, 14, 14),
          c(518, 645, 11, 14),
          c(526, 645, 14, 14),
          c(538, 645, 11, 14),
        ],

        beneficiaryName: c(250, 578, 209, 17),
        beneficiaryFirstName: c(178, 550, 245, 15),
        beneficiaryGender: c(551, 550, 20, 18),
        beneficiaryNationality: c(143, 520, 123, 14),
        beneficiaryLegalForm: c(383, 520, 78, 17),
        profession: c(390, 520, 71, 17),
        beneficiarySector: c(179, 487, 83, 11),
        beneficiaryBirthDate: [
          c(484, 484, 13, 12),
          c(496, 484, 12, 12),
          c(506, 484, 10, 12),
          c(513, 484, 14, 12),
          c(524, 484, 14, 12),
          c(536, 484, 11, 12),
          c(545, 484, 11, 12),
          c(556, 484, 12, 12),
        ],

        address: c(215, 454, 213, 11),
        cityDistrict: c(154, 426, 167, 12),
        postalCode: [
          c(466, 422, 13, 16),
          c(476, 422, 12, 16),
          c(487, 422, 11, 16),
          c(496, 422, 12, 16),
          c(507, 422, 11, 16),
        ],
        city: c(168, 401, 163, 15),
        governorate: c(496, 401, 68, 14),
        sigle: c(223, 380, 243, 8),
        phone: [
          c(141, 342, 14, 14),
          c(154, 342, 11, 14),
          c(163, 342, 12, 14),
          c(174, 342, 11, 14),
          c(184, 342, 13, 14),
          c(193, 342, 13, 14),
          c(205, 342, 11, 14),
          c(214, 342, 12, 14),
        ],
        mobile: [
          c(325, 343, 11, 12),
          c(334, 343, 13, 12),
          c(345, 343, 12, 12),
          c(354, 343, 14, 12),
          c(365, 343, 12, 12),
          c(377, 343, 9, 12),
          c(385, 343, 11, 12),
          c(395, 343, 14, 12),
        ],
        email: c(447, 343, 117, 8),

        sigUnique: c(244, 284, 11, 11),
        sigSeparated: c(287, 284, 8, 11),
        sigJoint: c(328, 284, 8, 11),
        leftName: c(163, 265, 120, 17),
        leftBirthDatePlace: c(190, 242, 101, 17),
        leftIdNumber: c(182, 222, 100, 15),
        leftIdType: c(200, 210, 87, 10),
        leftAddress: c(149, 189, 113, 15),

        rightName: c(429, 265, 100, 15),
        rightBirthDatePlace: c(457, 242, 85, 16),
        rightIdNumber: c(450, 220, 95, 18),
        rightIdType: c(460, 209, 89, 11),
        rightAddress: c(412, 190, 128, 11),
        mandateTitle: c(431, 173, 112, 14),

        signatureHolder: c(91, 105, 164, 38),
        signatureHolderPage3: c(246, 581, 75, 23, 3),
        signatureMandatory: c(425, 104, 133, 40),

        bctAuthorization: [
          c(153, 87, 13, 11),
          c(165, 87, 11, 11),
          c(175, 87, 12, 11),
          c(185, 87, 12, 11),
          c(196, 87, 11, 11),
          c(205, 87, 14, 11),
          c(215, 87, 15, 11),
        ],
        footerDate: [
          c(468, 86, 12, 11),
          c(478, 86, 12, 11),
          c(496, 86, 11, 11),
          c(505, 86, 13, 11),
          c(524, 86, 14, 11),
          c(534, 86, 13, 11),
          c(545, 86, 13, 11),
          c(556, 86, 12, 11),
        ],
      };

      const isCoord = (value: unknown): value is Coord => {
        if (!value || typeof value !== "object") return false;
        const candidate = value as Partial<Coord>;
        return (
          typeof candidate.page === "number" &&
          typeof candidate.x === "number" &&
          typeof candidate.y === "number" &&
          typeof candidate.width === "number" &&
          typeof candidate.height === "number"
        );
      };

      const collectCoords = (value: unknown): Coord[] => {
        if (isCoord(value)) return [value];
        if (Array.isArray(value)) return value.flatMap((item) => collectCoords(item));
        if (value && typeof value === "object") {
          return Object.values(value as Record<string, unknown>).flatMap((item) =>
            collectCoords(item),
          );
        }
        return [];
      };

      const transformCoords = <T,>(
        value: T,
        mapper: (coord: Coord) => Coord,
      ): T => {
        if (isCoord(value)) return mapper(value) as T;
        if (Array.isArray(value)) {
          return value.map((item) => transformCoords(item, mapper)) as T;
        }
        if (value && typeof value === "object") {
          const mappedEntries = Object.entries(value as Record<string, unknown>).map(
            ([key, nested]) => [key, transformCoords(nested, mapper)],
          );
          return Object.fromEntries(mappedEntries) as T;
        }
        return value;
      };

      // Auto-center all overlay fields on each page to reduce global drift.
      const AUTO_CENTER_COORDS = false;
      const MANUAL_NUDGE_BY_PAGE: Record<number, { x: number; y: number }> = {
        1: { x: 0, y: 0 },
      };

      const allCoords = collectCoords(rawCoords);
      const autoOffsetByPage: Record<number, { x: number; y: number }> = {};

      if (AUTO_CENTER_COORDS) {
        const pagesWithCoords = Array.from(new Set(allCoords.map((coord) => coord.page)));
        for (const pageNumber of pagesWithCoords) {
          const pageCoords = allCoords.filter((coord) => coord.page === pageNumber);
          if (!pageCoords.length) continue;

          const minX = Math.min(...pageCoords.map((coord) => coord.x));
          const maxX = Math.max(...pageCoords.map((coord) => coord.x + coord.width));
          const minY = Math.min(...pageCoords.map((coord) => coord.y));
          const maxY = Math.max(...pageCoords.map((coord) => coord.y + coord.height));

          const page = pages[pageNumber - 1];
          if (!page) continue;

          const pageCenterX = page.getWidth() / 2;
          const pageCenterY = page.getHeight() / 2;
          const dataCenterX = minX + (maxX - minX) / 2;
          const dataCenterY = minY + (maxY - minY) / 2;

          autoOffsetByPage[pageNumber] = {
            x: pageCenterX - dataCenterX,
            y: pageCenterY - dataCenterY,
          };
        }
      }

      const getPageOffset = (pageNumber: number) => {
        const autoOffset = autoOffsetByPage[pageNumber] || { x: 0, y: 0 };
        const manualOffset = MANUAL_NUDGE_BY_PAGE[pageNumber] || { x: 0, y: 0 };
        return {
          x: autoOffset.x + manualOffset.x,
          y: autoOffset.y + manualOffset.y,
        };
      };

      const coords = transformCoords(rawCoords, (coord) => {
        const offset = getPageOffset(coord.page);
        return {
          ...coord,
          x: coord.x + offset.x,
          y: coord.y + offset.y,
        };
      });

      const getPage = (coord: Coord) => {
        const page = pages[coord.page - 1];
        if (!page) throw new Error(`Page ${coord.page} introuvable`);
        return page;
      };

      const compactForBoxes = (
        value: string | undefined,
        mode: "any" | "digits" | "alnum" = "any",
      ) => {
        const raw = value || "";
        if (mode === "digits") return raw.replace(/\D/g, "");
        if (mode === "alnum") return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        return raw.replace(/\s+/g, "");
      };

      const PDF_NUDGE = {
        text: { x: 0, y: 0 },
        boxes: { x: 0, y: 0 },
        marks: { x: 0, y: 0 },
      };
      const INK = rgb(0, 0, 0);

      type DrawCenteredTextOptions = {
        value?: string;
        coord: Coord;
        page: import("pdf-lib").PDFPage;
        font: import("pdf-lib").PDFFont;
        color?: ReturnType<typeof rgb>;
        maxFontSize?: number;
        minFontSize?: number;
        paddingX?: number;
        align?: "left" | "center";
        baselineNudge?: number;
      };

      const drawCenteredTextInCoord = ({
        value,
        coord,
        page,
        font,
        color = INK,
        maxFontSize = 9,
        minFontSize = 5,
        paddingX = 1,
        align = "left",
        baselineNudge = 0,
      }: DrawCenteredTextOptions) => {
        const text = (value ?? "").trim();
        if (!text) return;

        const maxWidth = Math.max(0, coord.width - paddingX * 2);
        let size = maxFontSize;
        while (size > minFontSize && font.widthOfTextAtSize(text, size) > maxWidth) {
          size -= 0.5;
        }

        const textWidth = font.widthOfTextAtSize(text, size);
        const glyphH = font.heightAtSize(size);
        const descent = size * 0.18;
        const y = coord.y + (coord.height - glyphH) / 2 + descent + baselineNudge;

        const x =
          align === "center"
            ? coord.x + (coord.width - textWidth) / 2
            : coord.x + paddingX;

        page.drawText(text, { x, y, size, font, color });
      };

      type DrawBoxesOptions = {
        value?: string;
        boxCoords: Coord[];
        pages: import("pdf-lib").PDFPage[];
        boxFont: import("pdf-lib").PDFFont;
        color?: ReturnType<typeof rgb>;
        maxFontSize?: number;
        minFontSize?: number;
        baselineNudge?: number;
      };

      const drawCenteredBoxes = ({
        value,
        boxCoords,
        pages,
        boxFont,
        color = INK,
        maxFontSize = 9,
        minFontSize = 6,
        baselineNudge = 0,
      }: DrawBoxesOptions) => {
        const chars = (value || "").slice(0, boxCoords.length).split("");

        boxCoords.forEach((coord, idx) => {
          const ch = chars[idx];
          if (!ch) return;
          const page = pages[coord.page - 1];
          if (!page) return;

          let size = maxFontSize;
          while (
            size > minFontSize &&
            boxFont.widthOfTextAtSize(ch, size) > coord.width - 2
          ) {
            size -= 0.5;
          }

          const charWidth = boxFont.widthOfTextAtSize(ch, size);
          const glyphH = boxFont.heightAtSize(size);
          const descent = size * 0.157;
          const x = coord.x + (coord.width - charWidth) / 2;
          const y = coord.y + (coord.height - glyphH) / 2 + descent + baselineNudge;

          page.drawText(ch, { x, y, size, font: boxFont, color });
        });
      };

      const drawTextAt = (
        value: string | undefined,
        coord: Coord,
        sizeBase = 9,
        centered = true,
      ) => {
        const page = getPage(coord);
        drawCenteredTextInCoord({
          value,
          coord: { ...coord, x: coord.x + PDF_NUDGE.text.x },
          page,
          font: textFont,
          color: INK,
          maxFontSize: sizeBase,
          minFontSize: 5,
          align: centered ? "center" : "left",
          baselineNudge: PDF_NUDGE.text.y,
        });
      };

      const drawMark = (coord: Coord) => {
        const page = getPage(coord);
        drawCenteredTextInCoord({
          value: "X",
          coord: { ...coord, x: coord.x + PDF_NUDGE.marks.x },
          page,
          font: textFont,
          color: INK,
          maxFontSize: 10,
          minFontSize: 6,
          align: "center",
          baselineNudge: PDF_NUDGE.marks.y,
        });
      };

      const drawSelectedOptionCircle = (coord: Coord) => {
        const page = getPage(coord);
        const cx = coord.x + coord.width / 2 + PDF_NUDGE.marks.x;
        const cy = coord.y + coord.height / 2 + PDF_NUDGE.marks.y;
        const radius = Math.max(4, Math.min(coord.width, coord.height) * 0.45);
        page.drawCircle({
          x: cx,
          y: cy,
          size: radius,
          borderColor: INK,
          borderWidth: 1,
          color: rgb(1, 1, 1),
          opacity: 0,
          borderOpacity: 1,
        });
      };

      const drawBoxes = (value: string | undefined, boxCoords: Coord[], sizeBase = 9) => {
        drawCenteredBoxes({
          value,
          boxCoords: boxCoords.map((coord) => ({
            ...coord,
            x: coord.x + PDF_NUDGE.boxes.x,
          })),
          pages,
          boxFont,
          color: INK,
          maxFontSize: sizeBase,
          minFontSize: 6,
          baselineNudge: PDF_NUDGE.boxes.y,
        });
      };

      const drawSignature = async (dataUrl: string | undefined, coord: Coord) => {
        if (!dataUrl) return;
        const page = pages[coord.page - 1];
        if (!page) return;
        try {
          const imgBytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
          let image;
          try {
            image = await pdfDoc.embedPng(imgBytes);
          } catch {
            image = await pdfDoc.embedJpg(imgBytes);
          }
          page.drawImage(image, {
            x: coord.x,
            y: coord.y,
            width: coord.width,
            height: coord.height,
          });
        } catch {
          // Ignore malformed signature data
        }
      };

      const formatDateSlash = (value: Date | string | undefined) => {
        const raw = formatDateRaw(value);
        if (raw.length !== 8) return "";
        return `${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4)}`;
      };

      const formatSlashFromAnyDate = (value: string | undefined) => {
        if (!value) return "";
        const iso = toISODate(value);
        if (!iso) return "";
        const parts = iso.split("-");
        if (parts.length !== 3) return "";
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      };

      const normalizeBirthPlace = (value: string | undefined) =>
        (value || "").replace(/\s+/g, " ").trim();

      const extractDateAndPlaceFromText = (rawValue: string | undefined) => {
        const source = normalizeBirthPlace(rawValue);
        if (!source) return { date: "", place: "" };

        const datePatterns = [
          /\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/u,
          /\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}/u,
          /\d{1,2}\s+[^\s\d]+\s+\d{2,4}/u,
          /\d{1,2}\s+\d{2,4}\s+[^\s\d]+/u,
          /[^\s\d]+\s+\d{1,2}\s+\d{2,4}/u,
        ];

        for (const pattern of datePatterns) {
          const found = source.match(pattern);
          if (!found) continue;
          const date = formatSlashFromAnyDate(found[0]);
          if (!date) continue;
          const place = source
            .replace(found[0], " ")
            .replace(/^[,;:./\-\s]+|[,;:./\-\s]+$/g, "")
            .replace(/\s+/g, " ")
            .trim();
          return { date, place };
        }

        return { date: "", place: source };
      };

      const truncateToWidth = (
        value: string,
        maxWidth: number,
        size: number,
        forceVisible = false,
      ) => {
        const text = value.trim();
        if (!text) return "";
        if (maxWidth <= 0) return "";
        if (textFont.widthOfTextAtSize(text, size) <= maxWidth) return text;

        const ellipsis = "...";
        const ellipsisW = textFont.widthOfTextAtSize(ellipsis, size);
        if (ellipsisW > maxWidth) {
          return forceVisible ? "." : "";
        }

        let out = text;
        while (out.length > 1) {
          const candidate = `${out.slice(0, -1).trim()}${ellipsis}`;
          if (textFont.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate;
          out = out.slice(0, -1);
        }

        return forceVisible ? ellipsis : "";
      };

      // Keep numeric dates left-to-right when mixed with Arabic text.
      // LRM + LRE/PDF are more consistently respected in PDF viewers.
      const asLtr = (value: string) =>
        value ? `\u200E\u202A${value}\u202C\u200E` : "";
      const containsArabic = (value: string) => /[\u0600-\u06FF]/.test(value);

      const ext = formData as BankBhFormData & {
        sigle?: string;
        mandatoryDatePlaceOfBirth?: string;
        mandatoryIdNumber?: string;
        mandatoryIdType?: string;
        mandatoryAddress?: string;
      };

      const fullName = `${formData.nameOrCompanyName || ""} ${formData.firstName || ""}`.trim();
      const phoneDigits = compactForBoxes(formData.mobilePhone, "digits").slice(-8);

      const drawLeftBirthDatePlace = () => {
        const coord = coords.leftBirthDatePlace;
        const typedPlace = normalizeBirthPlace(formData.placeOfBirth);
        const extracted = extractDateAndPlaceFromText(typedPlace);

        const dateText =
          formatDateSlash(formData.dateOfBirth) ||
          extracted.date ||
          formatSlashFromAnyDate(scannedData?.dateNaissance);

        const placeText =
          extracted.place ||
          (extracted.date ? "" : typedPlace) ||
          normalizeBirthPlace(scannedData?.lieuNaissance);

        if (!dateText && !placeText) return;

        // Hard fix for Arabic + digits bidi inversion: draw date and place separately.
        if (containsArabic(placeText) && dateText) {
          const page = getPage(coord);
          let size = 8;
          const maxWidth = Math.max(0, coord.width - 2);
          let placeToDraw = placeText;

          while (size > 5) {
            const dateW = textFont.widthOfTextAtSize(dateText, size);
            const availableForPlace = Math.max(0, maxWidth - dateW - (placeText ? 3 : 0));
            placeToDraw = truncateToWidth(placeText, availableForPlace, size, true);
            const placeW = placeToDraw ? textFont.widthOfTextAtSize(placeToDraw, size) : 0;
            const totalW = dateW + (placeToDraw ? 3 : 0) + placeW;
            if (totalW <= maxWidth) break;
            size -= 0.5;
          }

          const glyphH = textFont.heightAtSize(size);
          const descent = size * 0.18;
          const y = coord.y + (coord.height - glyphH) / 2 + descent + PDF_NUDGE.text.y;
          const xStart = coord.x + 1 + PDF_NUDGE.text.x;
          page.drawText(dateText, { x: xStart, y, size, font: textFont, color: INK });

          if (placeToDraw) {
            const dateW = textFont.widthOfTextAtSize(dateText, size);
            page.drawText(placeToDraw, {
              x: xStart + dateW + 3,
              y,
              size,
              font: textFont,
              color: INK,
            });
          }
          return;
        }

        let size = 8;
        let placeToDraw = placeText;
        const maxWidth = Math.max(0, coord.width - 2);
        while (size > 5) {
          if (!dateText) {
            placeToDraw = truncateToWidth(placeText, maxWidth, size, false);
            break;
          }
          const dateW = textFont.widthOfTextAtSize(dateText, size);
          const availableForPlace = Math.max(0, maxWidth - dateW - (placeText ? 3 : 0));
          placeToDraw = truncateToWidth(placeText, availableForPlace, size, true);
          const placeW = placeToDraw ? textFont.widthOfTextAtSize(placeToDraw, size) : 0;
          if (dateW + (placeToDraw ? 3 : 0) + placeW <= maxWidth) break;
          size -= 0.5;
        }

        const combined = [asLtr(dateText), placeToDraw].filter(Boolean).join(" ").trim();
        drawTextAt(combined, coord, 8);
      };

      if (customerType === "legal") drawMark(coords.personLegal);
      if (customerType === "natural") drawMark(coords.personNatural);

      drawBoxes(compactForBoxes(formData.accountNumber, "alnum"), coords.accountNumber);
      drawBoxes(compactForBoxes(formData.openingDate, "digits"), coords.openingDate);
      drawBoxes(compactForBoxes(formData.taxId, "alnum"), coords.taxId);
      drawBoxes(compactForBoxes(formData.currency, "alnum"), coords.currency);
      drawBoxes(compactForBoxes(formData.idNumber, "alnum"), coords.idNumber);
      drawTextAt(formData.idType, coords.idType, 9);
      drawBoxes(formatDateRaw(formData.idIssueDate), coords.idIssueDate);
      drawBoxes(compactForBoxes(formData.rne, "alnum"), coords.rne);
      drawBoxes(compactForBoxes(formData.customsCode, "alnum"), coords.customsCode);

      drawTextAt(formData.nameOrCompanyName, coords.beneficiaryName, 10);
      drawTextAt(formData.firstName, coords.beneficiaryFirstName, 10);
      drawTextAt(formData.gender, coords.beneficiaryGender, 9, true);
      drawTextAt(formData.nationality, coords.beneficiaryNationality, 9);
      drawTextAt(formData.legalForm, coords.beneficiaryLegalForm, 9);
      drawTextAt(formData.profession, coords.profession, 9);
      drawTextAt(formData.sectorOfActivity, coords.beneficiarySector, 8);
      drawBoxes(formatDateRaw(formData.dateOfBirth), coords.beneficiaryBirthDate);

      drawTextAt(formData.address, coords.address, 8);
      drawTextAt(formData.city, coords.cityDistrict, 8);
      drawBoxes(compactForBoxes(formData.postalCode, "digits"), coords.postalCode);
      drawTextAt(formData.city, coords.city, 9);
      drawTextAt(formData.governorate, coords.governorate, 8);
      drawTextAt(ext.sigle, coords.sigle, 8);
      drawBoxes(phoneDigits, coords.phone);
      drawBoxes(phoneDigits, coords.mobile);
      drawTextAt(formData.email, coords.email, 7);

      if (formData.signatureManagement === 0) drawSelectedOptionCircle(coords.sigUnique);
      if (formData.signatureManagement === 1) drawSelectedOptionCircle(coords.sigSeparated);
      if (formData.signatureManagement === 2) drawSelectedOptionCircle(coords.sigJoint);

      drawTextAt(fullName, coords.leftName, 9);
      drawLeftBirthDatePlace();
      drawTextAt(formData.idNumber, coords.leftIdNumber, 9);
      drawTextAt(formData.idType, coords.leftIdType, 8);
      drawTextAt(formData.address, coords.leftAddress, 8);
      drawTextAt(formData.mandatoryName, coords.rightName, 9);
      drawTextAt(ext.mandatoryDatePlaceOfBirth, coords.rightBirthDatePlace, 8);
      drawTextAt(ext.mandatoryIdNumber, coords.rightIdNumber, 9);
      drawTextAt(ext.mandatoryIdType, coords.rightIdType, 8);
      drawTextAt(ext.mandatoryAddress, coords.rightAddress, 8);
      drawTextAt(formData.mandateTitle, coords.mandateTitle, 8);

      await drawSignature(formData.signatureSpecimen, coords.signatureHolder);
      await drawSignature(formData.signatureSpecimen, coords.signatureHolderPage3);
      await drawSignature(formData.finalSignature, coords.signatureMandatory);

      drawBoxes(compactForBoxes(formData.bctAuthorization, "alnum"), coords.bctAuthorization);
      drawBoxes(compactForBoxes(formData.footerDate, "digits"), coords.footerDate);

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `BH_Ouverture_Compte_${formData.nameOrCompanyName || "formulaire"}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.dismiss(toastId);
      toast.success("PDF telecharge avec succes");
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.dismiss(toastId);
      toast.error("Erreur lors de la generation du PDF");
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

  const signatureBirthDateDisplay = (() => {
    const raw = formatDateRaw(formData.dateOfBirth);
    if (raw.length === 8) {
      return `${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4)}`;
    }

    const scannedIso = toISODate(scannedData?.dateNaissance || "");
    if (scannedIso) {
      const [year, month, day] = scannedIso.split("-");
      if (year && month && day) return `${day}/${month}/${year}`;
    }

    return "";
  })();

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
    `w-full bg-transparent border-b border-dotted border-gray-400 px-1 py-1 text-sm focus:outline-none focus:border-[#003B7E] transition ${f && errors[f] ? "border-red-500! border-solid" : ""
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
              className={`px-3 py-1 text-xs font-medium transition-colors ${dataLanguage === "french"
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
              className={`px-3 py-1 text-xs font-medium border-l border-gray-300 transition-colors ${dataLanguage === "arabic"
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
                <input
                  type="text"
                  value={formData.sigle || ""}
                  onChange={(e) => handleInputChange("sigle", e.target.value)}
                  className={inp()}
                />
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
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={signatureBirthDateDisplay}
                      readOnly
                      className={inp()}
                      placeholder="JJ/MM/AAAA"
                    />
                    <input
                      type="text"
                      value={formData.placeOfBirth}
                      onChange={(e) =>
                        handleInputChange("placeOfBirth", e.target.value)
                      }
                      className={inp()}
                      placeholder="Lieu de naissance"
                    />
                  </div>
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
                  <input
                    type="text"
                    value={formData.mandatoryDatePlaceOfBirth || ""}
                    onChange={(e) =>
                      handleInputChange(
                        "mandatoryDatePlaceOfBirth",
                        e.target.value,
                      )
                    }
                    className={inp()}
                  />
                </Row>
                <Row lbl="Pièce identité N°" lblAr="وثيقة تعريف عدد">
                  <input
                    type="text"
                    value={formData.mandatoryIdNumber || ""}
                    onChange={(e) =>
                      handleInputChange("mandatoryIdNumber", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
                <Row
                  lbl="Nature de la pièce d'identité"
                  lblAr="طبيعة وثيقة التعريف"
                >
                  <input
                    type="text"
                    value={formData.mandatoryIdType || ""}
                    onChange={(e) =>
                      handleInputChange("mandatoryIdType", e.target.value)
                    }
                    className={inp()}
                  />
                </Row>
                <Row lbl="Adresse" lblAr="العنوان">
                  <input
                    type="text"
                    value={formData.mandatoryAddress || ""}
                    onChange={(e) =>
                      handleInputChange("mandatoryAddress", e.target.value)
                    }
                    className={inp()}
                  />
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
  const chars = (value || "")
    .padEnd(effectiveMax, " ")
    .slice(0, effectiveMax)
    .split("");

  const filterChar = (raw: string) =>
    inputType === "alpha"
      ? raw.replace(/[^a-zA-Z]/g, "")
      : raw.replace(/\D/g, "");

  // Non-interactive mode (e.g. footer boxes)
  if (!onChange) {
    return (
      <div className="flex gap-0">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="w-4 h-5 border border-gray-300 text-center text-[10px] leading-5 font-mono tabular-nums tracking-normal bg-white"
          />
        ))}
      </div>
    );
  }

  const handleCellChange = (idx: number, char: string) => {
    const filtered = filterChar(char);
    if (!filtered) return;

    const arr = [...chars];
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
      if (arr[idx] && arr[idx].trim()) {
        arr[idx] = " ";
        onChange(arr.join(""));
      } else if (idx > 0) {
        arr[idx - 1] = " ";
        onChange(arr.join(""));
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
      const arr = Array.from(
        { length: effectiveMax },
        (_, i) => pasted[i] || " ",
      );
      onChange(arr.join(""));
      const focusIdx = Math.min(pasted.length, effectiveMax - 1, count - 1);
      setTimeout(() => cellRefs.current[focusIdx]?.focus(), 0);
    }
  };

  return (
    <div className="flex gap-0">
      {Array.from({ length: count }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            cellRefs.current[i] = el;
          }}
          type="text"
          inputMode={inputType === "alpha" ? "text" : "numeric"}
          maxLength={1}
          value={chars[i] === " " ? "" : chars[i] || ""}
          onChange={(e) => handleCellChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={i === 0 ? handlePaste : undefined}
          className="w-4 h-5 border border-gray-300 text-center text-[10px] leading-5 font-mono tabular-nums tracking-normal bg-white focus:outline-none focus:border-[#003B7E] focus:ring-1 focus:ring-[#003B7E]/30 transition"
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
  }, [initCanvas]);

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
