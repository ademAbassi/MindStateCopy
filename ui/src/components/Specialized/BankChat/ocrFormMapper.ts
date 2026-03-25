import { BankBhFormData } from "./bankForm.types";
import { OCRResponseData, IdentityFormData } from "../../../api/ocrService";

/**
 * Parse OCR date formats into a Date object.
 * Supports numeric and OCR month-word variants:
 * - DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
 * - YYYY/MM/DD
 * - DD <month> YYYY
 * - DD YYYY <month> (common OCR Arabic order)
 * @returns Date object or empty date if parsing fails
 */
const getEmptyDate = (): Date => new Date("");

const normalizeMonthToken = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[^\p{L}]/gu, "");

const OCR_MONTHS: Record<string, number> = {
  janvier: 1,
  janv: 1,
  جانفي: 1,
  يناير: 1,
  fevrier: 2,
  fevr: 2,
  fev: 2,
  "février": 2,
  "fév": 2,
  فيفري: 2,
  فيف: 2,
  فبراير: 2,
  mars: 3,
  مارس: 3,
  avril: 4,
  avr: 4,
  افريل: 4,
  "أفريل": 4,
  ابريل: 4,
  "أبريل": 4,
  mai: 5,
  ماي: 5,
  juin: 6,
  جوان: 6,
  juillet: 7,
  juil: 7,
  جويلية: 7,
  يوليو: 7,
  aout: 8,
  "août": 8,
  اوت: 8,
  "أوت": 8,
  "أغسطس": 8,
  septembre: 9,
  sept: 9,
  سبتمبر: 9,
  octobre: 10,
  oct: 10,
  اكتوبر: 10,
  "أكتوبر": 10,
  novembre: 11,
  nov: 11,
  نوفمبر: 11,
  decembre: 12,
  dec: 12,
  "décembre": 12,
  ديسمبر: 12,
};

const getMonthNumber = (token: string): number | undefined =>
  OCR_MONTHS[normalizeMonthToken(token)];

const toValidDate = (day: number, month: number, year: number): Date => {
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    return getEmptyDate();
  }

  const normalizedYear = year < 100 ? 2000 + year : year;
  const candidate = new Date(normalizedYear, month - 1, day);

  if (
    Number.isNaN(candidate.getTime()) ||
    candidate.getFullYear() !== normalizedYear ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return getEmptyDate();
  }

  return candidate;
};

const parseOCRDate = (dateStr: string): Date => {
  try {
    const cleaned = (dateStr || "")
      .replace(/تونس في|في تونس/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleaned) return getEmptyDate();

    // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
    const dmy = cleaned.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if (dmy) {
      return toValidDate(Number(dmy[1]), Number(dmy[2]), Number(dmy[3]));
    }

    // YYYY/MM/DD, YYYY-MM-DD, YYYY.MM.DD
    const ymd = cleaned.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
    if (ymd) {
      return toValidDate(Number(ymd[3]), Number(ymd[2]), Number(ymd[1]));
    }

    // DD <month> YYYY
    const dWordY = cleaned.match(/^(\d{1,2})\s+([^\d\s]+)\s+(\d{2,4})$/u);
    if (dWordY) {
      const month = getMonthNumber(dWordY[2]);
      if (month) return toValidDate(Number(dWordY[1]), month, Number(dWordY[3]));
    }

    // DD YYYY <month> (seen in OCR output: "15 2003 فيف")
    const dYWord = cleaned.match(/^(\d{1,2})\s+(\d{2,4})\s+([^\d\s]+)$/u);
    if (dYWord) {
      const month = getMonthNumber(dYWord[3]);
      if (month) return toValidDate(Number(dYWord[1]), month, Number(dYWord[2]));
    }

    // <month> DD YYYY
    const wordDY = cleaned.match(/^([^\d\s]+)\s+(\d{1,2})\s+(\d{2,4})$/u);
    if (wordDY) {
      const month = getMonthNumber(wordDY[1]);
      if (month) return toValidDate(Number(wordDY[2]), month, Number(wordDY[3]));
    }

    if (cleaned) {
      console.warn(`Invalid date format: ${dateStr}, using empty date`);
    }
    return getEmptyDate();
  } catch (error) {
    console.error(`Error parsing date: ${dateStr}`, error);
    return getEmptyDate();
  }
};

/**
 * Parse OCR date format for ID issue date
 * Uses dateEtablissement if available, otherwise empty date
 */
const parseIDIssueDate = (dateEtablissement?: string): Date => {
  if (dateEtablissement) {
    return parseOCRDate(dateEtablissement);
  }
  return getEmptyDate();
};

/**
 * Map OCR extracted data to Bank Form data structure
 * This function transforms identity card OCR data into the bank form format
 *
 * @param ocrData - OCR extracted data from identity card
 * @returns Partial bank form data with auto-filled fields
 */
export function mapOCRToBankForm(
  ocrData: OCRResponseData,
): Partial<BankBhFormData> {
  return {
    // ✅ Auto-filled from OCR - Customer Type
    customerType: "natural", // CIN cards are for natural persons only

    // ✅ Auto-filled from OCR - Personal Information
    nameOrCompanyName: ocrData.nom || "",
    firstName: ocrData.prenom || "",
    nationality: ocrData.nationalite || "Tunisienne",
    dateOfBirth: parseOCRDate(ocrData.dateNaissance),
    placeOfBirth: ocrData.lieuNaissance || "",

    // ✅ Auto-filled from OCR - ID Information
    idType: "CIN", // Default to CIN for Tunisian identity cards
    idNumber: ocrData.numeroCarte || "",
    idIssueDate: parseIDIssueDate(ocrData.dateEtablissement),

    // ✅ Auto-filled from OCR - Contact & Professional (if from back scan)
    address: ocrData.adresse || "",
    profession: ocrData.profession || "",

    // 🟡 Defaults - Account Configuration
    currency: "TND",
    signatureManagement: 0,
    agreementDate: new Date(""),

    // 🟡 Defaults - Legal Consents (user must explicitly check)
    dataUsageConsent: false,
    readAndApproved: false,

    // ❌ Empty required fields (user must fill manually)
    taxId: "",
    mobilePhone: "",
    email: "",
    sectorOfActivity: "",
    city: "",
    postalCode: "",
    governorate: "",
    jurisdictionLocation: "",
  };
}

/**
 * Map language-filtered identity data (French/Arabic view) to BH form fields.
 */
export function mapIdentityToBankForm(
  identity?: Partial<IdentityFormData>,
): Partial<BankBhFormData> {
  if (!identity) return {};

  return {
    customerType: "natural",
    nameOrCompanyName: identity.nom || "",
    firstName: identity.prenom || "",
    nationality: identity.nationalite || "Tunisienne",
    dateOfBirth: identity.dateNaissance
      ? parseOCRDate(identity.dateNaissance)
      : new Date(""),
    placeOfBirth: identity.lieuNaissance || "",
    idType: "CIN",
    idNumber: identity.numeroCarte || "",
    idIssueDate: identity.dateEtablissement
      ? parseOCRDate(identity.dateEtablissement)
      : new Date(""),
    address: identity.adresse || "",
    profession: identity.profession || "",
    currency: "TND",
    signatureManagement: 0,
    agreementDate: new Date(""),
    dataUsageConsent: false,
    readAndApproved: false,
    taxId: "",
    mobilePhone: "",
    email: "",
    sectorOfActivity: "",
    city: "",
    postalCode: "",
    governorate: "",
    jurisdictionLocation: "",
  };
}

/**
 * Get list of fields that were auto-filled from OCR
 * Useful for UI highlighting and user feedback
 */
export function getAutoFilledFields(ocrData: OCRResponseData): string[] {
  const fields: string[] = [
    "nameOrCompanyName",
    "firstName",
    "nationality",
    "dateOfBirth",
    "placeOfBirth",
    "idNumber",
  ];

  // Add conditional fields if available from back scan
  if (ocrData.adresse) fields.push("address");
  if (ocrData.profession) fields.push("profession");
  if (ocrData.dateEtablissement) fields.push("idIssueDate");

  return fields;
}
