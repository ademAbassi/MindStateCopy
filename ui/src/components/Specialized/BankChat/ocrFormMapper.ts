import { BankBhFormData } from "./bankForm.types";
import { OCRResponseData, IdentityFormData } from "../../../api/ocrService";

/**
 * Parse OCR date format (DD/MM/YYYY) to Date object
 * @param dateStr - Date string in DD/MM/YYYY format
 * @returns Date object or empty date if parsing fails
 */
const parseOCRDate = (dateStr: string): Date => {
  try {
    const [day, month, year] = dateStr.split("/").map(Number);
    if (!day || !month || !year) {
      console.warn(`Invalid date format: ${dateStr}, using empty date`);
      return new Date("");
    }
    return new Date(year, month - 1, day);
  } catch (error) {
    console.error(`Error parsing date: ${dateStr}`, error);
    return new Date("");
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
  return new Date("");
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
