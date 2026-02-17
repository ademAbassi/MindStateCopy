// types/bankForm.types.ts
export type CustomerType = "natural" | "legal";

export type IDType = "CIN" | "Passport" | "Carte Séjour";

export type SignatureOption = 0 | 1 | 2; // Unique, Separated, Joint

export type LegalForm = "SARL" | "SUARL" | "SA" | "SNC" | "SCS";

export interface BankBhFormData {
  // Section 1: Customer Type
  customerType: CustomerType;

  // Section 2: General Identification
  nameOrCompanyName: string;
  firstName?: string; // Only for natural persons
  gender?: "M" | "F"; // Only for natural persons
  nationality: string;
  dateOfBirth: Date;
  placeOfBirth: string;

  // Section 3: ID & Legal Documents
  idType: IDType;
  idNumber: string;
  idIssueDate: Date;
  rne?: string; // Only for companies
  taxId: string;
  customsCode?: string;

  // Section 4: Professional Information
  profession: string;
  sectorOfActivity: string;
  legalForm?: LegalForm; // Only for companies

  // Section 5: Contact Information
  address: string;
  city: string;
  postalCode: string;
  governorate: string;
  sigle?: string;
  email: string;
  mobilePhone: string;

  // Section 6: Account Configuration
  accountNumber?: string;
  openingDate?: string;
  currency: string;
  signatureManagement: SignatureOption;

  // Section 7: Mandatories
  mandatoryName?: string;
  mandatoryDatePlaceOfBirth?: string;
  mandatoryIdNumber?: string;
  mandatoryIdType?: string;
  mandatoryAddress?: string;
  mandateTitle?: string;
  signatureSpecimen?: string; // Base64 signature data from canvas

  // Section 8: Legal Consents
  dataUsageConsent: boolean;
  jurisdictionLocation: string;
  agreementDate: Date;
  readAndApproved: boolean;
  finalSignature?: string; // Base64 signature data from canvas

  // Section 9: Footer
  bctAuthorization?: string;
  footerDate?: string;
}
