import axios from "axios";

// Use environment variable for OCR API URL, fallback to production URL
const OCR_API_URL = "https://ocrayet2.preprodmindstate.cloud/ocr";

// Check if mock mode is enabled from environment variables
const OCR_MOCK_MODE = import.meta.env.VITE_OCR_MOCK_MODE === "true";

console.log("🔧 OCR Service Configuration:");
console.log("   API URL:", OCR_API_URL);
console.log("   Mock Mode:", OCR_MOCK_MODE);

// ───────────────────────────────────────────────
// Interfaces
// ───────────────────────────────────────────────

/**
 * New Ocr-2.0 backend response shape.
 * - original_data: Arabic OCR extraction (raw)
 * - transliterated_data: French/Latin transliteration
 */
export interface NewOCRResponse {
  success: boolean;
  document_type: string;
  original_data: Record<string, any>;
  transliterated_data: Record<string, any>;
  filename: string;
}

/**
 * Valid document types accepted by the backend.
 */
export type OCRDocumentType = "front_id_card" | "back_id_card" | "registry_card" | "permis_card";

/**
 * Normalized OCR data — the common interface consumed by all frontend components.
 * Field names are kept in French for backward compatibility.
 */
export interface OCRResponseData {
  nom: string;
  prenom: string;
  dateNaissance: string;
  lieuNaissance: string;
  nationalite: string;
  numeroCarte: string;
  adresse?: string;
  profession?: string;
  nomMere?: string;
  nomPere?: string;
  numeroEmpreinte?: string;
  dateEtablissement?: string;
  dateDelivrance?: string;
  side?: string;
  arabicData?: Record<string, any>;
  frenchData?: Record<string, any>;
}

export interface UploadResponse {
  success: boolean;
  message: string;
  data?: OCRResponseData;
  rawText?: string;
  filename?: string;
}

export interface UploadDocumentOptions {
  signal?: AbortSignal;
}

export interface IdentityFormData {
  nom: string;
  prenom: string;
  dateNaissance: string;
  lieuNaissance: string;
  nationalite: string;
  numeroCarte: string;
  adresse?: string;
  profession?: string;
  nomMere?: string;
  numeroEmpreinte?: string;
  dateEtablissement?: string;
  dateDelivrance?: string;
}

function toText(value: any, depth = 0): string {
  if (value == null || depth > 4) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = toText(item, depth + 1);
      if (text) return text;
    }
    return "";
  }
  if (typeof value === "object") {
    const obj = value as Record<string, any>;
    const preferredKeys = [
      "latin",
      "french",
      "fr",
      "transliterated",
      "arabic",
      "ar",
      "text",
      "value",
      "content",
      "label",
      "name",
    ];

    for (const key of preferredKeys) {
      if (!(key in obj)) continue;
      const text = toText(obj[key], depth + 1);
      if (text) return text;
    }

    for (const nested of Object.values(obj)) {
      const text = toText(nested, depth + 1);
      if (text) return text;
    }
  }
  return "";
}

function isNonEmpty(v: any): boolean {
  return toText(v).length > 0;
}

function pickFirst(
  data: Record<string, any> | undefined,
  keys: string[],
): string {
  for (const k of keys) {
    const v = data?.[k];
    if (isNonEmpty(v)) return toText(v);
  }
  return "";
}

function prefer(...values: any[]): string {
  for (const v of values) {
    if (isNonEmpty(v)) return toText(v);
  }
  return "";
}

// ───────────────────────────────────────────────
// Fonctions de normalisation
// ───────────────────────────────────────────────

function normalizeDate(dateStr: string): string {
  if (!dateStr) return "";

  let cleaned = dateStr
    .replace(/افريل/gi, "04")
    .replace(/أفريل/gi, "04")
    .replace(/avril/gi, "04")
    .replace(/جانفي/gi, "01")
    .replace(/يناير/gi, "01")
    .replace(/janvier/gi, "01")
    .replace(/فيفري/gi, "02")
    .replace(/فبراير/gi, "02")
    .replace(/février/gi, "02")
    .replace(/مارس/gi, "03")
    .replace(/mars/gi, "03")
    .replace(/ماي/gi, "05")
    .replace(/مايو/gi, "05")
    .replace(/mai/gi, "05")
    .replace(/جوان/gi, "06")
    .replace(/يونيو/gi, "06")
    .replace(/juin/gi, "06")
    .replace(/جويلية/gi, "07")
    .replace(/يوليو/gi, "07")
    .replace(/juillet/gi, "07")
    .replace(/أوت/gi, "08")
    .replace(/أغسطس/gi, "08")
    .replace(/août/gi, "08")
    .replace(/aout/gi, "08")
    .replace(/سبتمبر/gi, "09")
    .replace(/septembre/gi, "09")
    .replace(/أكتوبر/gi, "10")
    .replace(/اكتوبر/gi, "10")
    .replace(/octobre/gi, "10")
    .replace(/نوفمبر/gi, "11")
    .replace(/novembre/gi, "11")
    .replace(/ديسمبر/gi, "12")
    .replace(/décembre/gi, "12")
    .replace(/decembre/gi, "12")
    .replace(/fevrier/gi, "02")
    .replace(/تونس في|في تونس/gi, "")
    .trim();

  const numbers = cleaned.match(/\d+/g);
  if (!numbers) return dateStr;

  if (numbers.length >= 3) {
    const day = numbers[0].padStart(2, "0");
    const month = numbers[1].padStart(2, "0");
    const year = numbers[2].length === 2 ? `20${numbers[2]}` : numbers[2];
    return `${day}/${month}/${year}`;
  }

  return dateStr;
}

// ───────────────────────────────────────────────
// Per-document-type field mapping
// ───────────────────────────────────────────────

/**
 * Maps the new backend response (original_data + transliterated_data)
 * into the common OCRResponseData interface.
 *
 * @param originalData    Arabic extraction from backend
 * @param transliteratedData  French/Latin transliteration from backend
 * @param docType  Document type used for the request
 */
function mapToOCRResponseData(
  originalData: Record<string, any>,
  transliteratedData: Record<string, any>,
  docType: string,
): OCRResponseData {
  switch (docType) {
    case "front_id_card":
      return mapFrontIdCard(originalData, transliteratedData);
    case "back_id_card":
      return mapBackIdCard(originalData, transliteratedData);
    case "registry_card":
      return mapRegistryCard(originalData, transliteratedData);
    case "permis_card":
      return mapPermisCard(originalData, transliteratedData);
    default:
      // Fallback: try front_id_card mapping
      console.warn(`⚠️ Unknown document type: ${docType}, falling back to front_id_card`);
      return mapFrontIdCard(originalData, transliteratedData);
  }
}

function mapFrontIdCard(
  originalData: Record<string, any>,
  transliteratedData: Record<string, any>,
): OCRResponseData {
  const fr = transliteratedData;
  const ar = originalData;

  return {
    nom: prefer(fr?.last_name, ar?.last_name),
    prenom: prefer(fr?.first_name, ar?.first_name),
    nomPere: prefer(fr?.father_name, ar?.father_name),
    dateNaissance: normalizeDate(prefer(fr?.date_of_birth, ar?.date_of_birth)),
    lieuNaissance: prefer(fr?.place_of_birth, ar?.place_of_birth),
    nationalite: "Tunisienne",
    numeroCarte: prefer(fr?.id_number, ar?.id_number),
    side: "front",
    arabicData: ar,
    frenchData: fr,
  };
}

function mapBackIdCard(
  originalData: Record<string, any>,
  transliteratedData: Record<string, any>,
): OCRResponseData {
  const fr = transliteratedData;
  const ar = originalData;

  return {
    nom: "",
    prenom: "",
    dateNaissance: "",
    lieuNaissance: "",
    nationalite: "Tunisienne",
    numeroCarte: "",
    side: "back",
    arabicData: ar,
    frenchData: fr,

    nomMere: prefer(fr?.mother_name, ar?.mother_name),
    profession: prefer(fr?.profession, ar?.profession),
    adresse: prefer(fr?.address, ar?.address),
    dateEtablissement: normalizeDate(prefer(fr?.issue_date, ar?.issue_date)),
  };
}

function mapRegistryCard(
  originalData: Record<string, any>,
  transliteratedData: Record<string, any>,
): OCRResponseData {
  const fr = transliteratedData;
  const ar = originalData;

  // Registry card has bilingual keys like "Nom et Prénom / الإسم واللقب"
  const nomPrenom = prefer(
    pickFirst(fr, ["Nom et Prénom / الإسم واللقب", "Nom et Prénom", "Nom et Prenom"]),
    pickFirst(ar, ["Nom et Prénom / الإسم واللقب", "Nom et Prénom", "Nom et Prenom"]),
  );

  const adresse = prefer(
    pickFirst(fr, ["Adresse / العنوان", "Adresse"]),
    pickFirst(ar, ["Adresse / العنوان", "Adresse"]),
  );

  const cin = prefer(
    pickFirst(fr, ["CIN (ou MF) / ب ت و (أو م ج)", "CIN"]),
    pickFirst(ar, ["CIN (ou MF) / ب ت و (أو م ج)", "CIN"]),
  );

  const dpmc = prefer(
    pickFirst(fr, ["DPMC / تاريخ أول إذن بالجولان", "DPMC"]),
    pickFirst(ar, ["DPMC / تاريخ أول إذن بالجولان", "DPMC"]),
  );

  return {
    nom: nomPrenom,
    prenom: "",
    dateNaissance: dpmc ? normalizeDate(dpmc) : "",
    lieuNaissance: "",
    nationalite: "Tunisienne",
    numeroCarte: cin,
    side: "front",
    adresse,
    dateEtablissement: dpmc ? normalizeDate(dpmc) : "",
    arabicData: ar,
    frenchData: fr,
  };
}

function mapPermisCard(
  originalData: Record<string, any>,
  transliteratedData: Record<string, any>,
): OCRResponseData {
  const fr = transliteratedData;
  const ar = originalData;

  return {
    nom: prefer(fr?.last_name, ar?.last_name),
    prenom: prefer(fr?.first_name, ar?.first_name),
    dateNaissance: "",
    lieuNaissance: prefer(fr?.place_of_birth, ar?.place_of_birth),
    nationalite: "Tunisienne",
    numeroCarte: prefer(fr?.license_number, ar?.license_number),
    side: "front",
    adresse: prefer(fr?.address, ar?.address),
    arabicData: ar,
    frenchData: fr,
  };
}

// ───────────────────────────────────────────────
// Fusion recto + verso
// ───────────────────────────────────────────────
export function combineFrontAndBackData(
  frontData?: OCRResponseData,
  backData?: OCRResponseData,
): OCRResponseData {
  console.log("🔄 FUSION DES DONNÉES");
  console.log("   Front data:", frontData);
  console.log("   Back data:", backData);

  let rectoData: OCRResponseData | undefined = frontData;
  let versoData: OCRResponseData | undefined = backData;

  if (frontData?.side === "back") {
    rectoData = backData;
    versoData = frontData;
  }

  const combined: OCRResponseData = {
    nom: rectoData?.nom || versoData?.nom || "",
    prenom: rectoData?.prenom || versoData?.prenom || "",
    dateNaissance: rectoData?.dateNaissance || versoData?.dateNaissance || "",
    lieuNaissance: rectoData?.lieuNaissance || versoData?.lieuNaissance || "",
    // valeur "stockée", l'affichage final se fait via getDataInLanguage
    nationalite: "Tunisienne",
    numeroCarte: rectoData?.numeroCarte || versoData?.numeroCarte || "",
    nomPere: rectoData?.nomPere || versoData?.nomPere,
    side: rectoData?.side || versoData?.side,
    arabicData: {
      ...(rectoData?.arabicData || {}),
      ...(versoData?.arabicData || {}),
    },
    frenchData: {
      ...(rectoData?.frenchData || {}),
      ...(versoData?.frenchData || {}),
    },
  };

  if (versoData) {
    combined.adresse = versoData.adresse || combined.adresse;
    combined.profession = versoData.profession || combined.profession;
    combined.nomMere = versoData.nomMere || combined.nomMere;
    combined.numeroEmpreinte =
      versoData.numeroEmpreinte || combined.numeroEmpreinte;
    combined.dateEtablissement =
      versoData.dateEtablissement || combined.dateEtablissement;

    console.log("   ✅ Données verso fusionnées:", {
      adresse: combined.adresse || "⚠️ MANQUANT",
      profession: combined.profession || "⚠️ MANQUANT",
      nomMere: combined.nomMere || "⚠️ MANQUANT",
      numeroEmpreinte: combined.numeroEmpreinte || "⚠️ MANQUANT",
      dateEtablissement: combined.dateEtablissement || "⚠️ MANQUANT",
    });
  } else {
    console.log("   ⚠️ Aucune donnée verso à fusionner");
  }

  return combined;
}

// ───────────────────────────────────────────────
// Récupération des données selon la langue choisie
// ───────────────────────────────────────────────
export function getDataInLanguage(
  ocrData: OCRResponseData | null,
  language: "arabic" | "french",
): Partial<IdentityFormData> {
  if (!ocrData) return {};

  const fr = ocrData.frenchData as Record<string, any> | undefined;
  const ar = ocrData.arabicData as Record<string, any> | undefined;

  // Base (fallback) — uses the merged top-level fields
  const base: Partial<IdentityFormData> = {
    nom: ocrData.nom || "",
    prenom: ocrData.prenom || "",
    dateNaissance: ocrData.dateNaissance || "",
    lieuNaissance: ocrData.lieuNaissance || "",
    nationalite: language === "french" ? "Tunisienne" : "تونسية",
    numeroCarte: ocrData.numeroCarte || "",
    adresse: ocrData.adresse || "",
    profession: ocrData.profession || "",
    nomMere: ocrData.nomMere || "",
    numeroEmpreinte: ocrData.numeroEmpreinte || "",
    dateEtablissement: ocrData.dateEtablissement || "",
  };

  // ✅ Mode FR: return transliterated_data fields (already French/Latin)
  if (language === "french" && fr) {
    return {
      ...base,
      nom: prefer(fr.last_name, fr["Nom et Prénom / الإسم واللقب"], fr["Nom et Prénom"], base.nom),
      prenom: prefer(fr.first_name, base.prenom),
      numeroCarte: prefer(
        fr.id_number,
        fr.license_number,
        fr["CIN (ou MF) / ب ت و (أو م ج)"],
        fr["CIN"],
        base.numeroCarte,
      ),
      dateNaissance: (() => {
        const d = prefer(fr.date_of_birth);
        return d ? normalizeDate(d) : base.dateNaissance || "";
      })(),
      lieuNaissance: prefer(fr.place_of_birth, base.lieuNaissance),
      adresse: prefer(fr.address, fr["Adresse / العنوان"], fr["Adresse"], base.adresse),
      profession: prefer(fr.profession, base.profession),
      nomMere: prefer(fr.mother_name, base.nomMere),
      dateEtablissement: (() => {
        const d = prefer(fr.issue_date, fr["DPMC / تاريخ أول إذن بالجولان"], fr["DPMC"]);
        return d ? normalizeDate(d) : base.dateEtablissement || "";
      })(),
      nationalite: "Tunisienne",
    };
  }

  // ✅ Mode AR: return original_data fields (Arabic)
  if (language === "arabic" && ar) {
    return {
      ...base,
      nom: prefer(ar.last_name, ar["Nom et Prénom / الإسم واللقب"], base.nom),
      prenom: prefer(ar.first_name, base.prenom),
      numeroCarte: prefer(
        ar.id_number,
        ar.license_number,
        ar["CIN (ou MF) / ب ت و (أو م ج)"],
        base.numeroCarte,
      ),
      dateNaissance: (() => {
        const d = prefer(ar.date_of_birth);
        return d ? normalizeDate(d) : base.dateNaissance || "";
      })(),
      lieuNaissance: prefer(ar.place_of_birth, base.lieuNaissance),
      adresse: prefer(ar.address, ar["Adresse / العنوان"], base.adresse),
      profession: prefer(ar.profession, base.profession),
      nomMere: prefer(ar.mother_name, base.nomMere),
      dateEtablissement: (() => {
        const d = prefer(ar.issue_date, ar["DPMC / تاريخ أول إذن بالجولان"]);
        return d ? normalizeDate(d) : base.dateEtablissement || "";
      })(),
      nationalite: "تونسية",
    };
  }

  return base;
}

// ───────────────────────────────────────────────
// Mock OCR Data Generator (updated for Ocr-2.0 shape)
// ───────────────────────────────────────────────
function generateMockOCRResponse(
  filename: string,
  documentType: string,
): NewOCRResponse {
  switch (documentType) {
    case "back_id_card":
      return {
        success: true,
        document_type: "Back ID Card",
        filename,
        original_data: {
          document_type: "بطاقة التعريف الوطنية",
          card_side: "back",
          mother_name: "عائشة السماوي",
          profession: "مدير تجاري",
          address: "38 نهج 4178 الملابسين تونس",
          issue_date: "05 جويلية 2011",
        },
        transliterated_data: {
          document_type: "Bitakat At-Taarif Al-Wataniya",
          card_side: "back",
          mother_name: "Aicha Smaoui",
          profession: "Moudir Tijari",
          address: "38 Nahj 4178 Al-Malabsin Tunis",
          issue_date: "05 juillet 2011",
        },
      };

    case "registry_card":
      return {
        success: true,
        document_type: "Registry Card",
        filename,
        original_data: {
          "N° d'immatriculation": "160 تونس 4523",
          "Nom et Prénom / الإسم واللقب": "علي بن سالم",
          "Adresse / العنوان": "شارع الحبيب بورقيبة، سوسة",
          "CIN (ou MF) / ب ت و (أو م ج)": "09123456",
          "Genre / الصنف": "سيارة سياحية",
          "Constructeur / الصانع": "PEUGEOT",
          "Type commercial / النوع التجاري": "PEUGEOT 208 ACTIVE",
          "DPMC / تاريخ أول إذن بالجولان": "2019/03/15",
        },
        transliterated_data: {
          "N° d'immatriculation": "160 Tunis 4523",
          "Nom et Prénom / الإسم واللقب": "Ali Ben Salem",
          "Adresse / العنوان": "Avenue Habib Bourguiba, Sousse",
          "CIN (ou MF) / ب ت و (أو م ج)": "09123456",
          "Genre / الصنف": "Voiture de tourisme",
          "Constructeur / الصانع": "PEUGEOT",
          "Type commercial / النوع التجاري": "PEUGEOT 208 ACTIVE",
          "DPMC / تاريخ أول إذن بالجولان": "2019/03/15",
        },
      };

    case "permis_card":
      return {
        success: true,
        document_type: "Permis Card",
        filename,
        original_data: {
          document_type: "permis_de_conduire",
          country: "الجمهورية التونسية",
          card_side: "front",
          license_number: "04/18593",
          first_name: null,
          last_name: null,
          place_of_birth: null,
          national_id_number: "08123456",
          address: null,
          categories: "A1 B",
        },
        transliterated_data: {
          document_type: "permis_de_conduire",
          country: "Republique Tunisienne",
          card_side: "front",
          license_number: "04/18593",
          first_name: null,
          last_name: null,
          place_of_birth: null,
          national_id_number: "08123456",
          address: null,
          categories: "A1 B",
        },
      };

    case "front_id_card":
    default:
      return {
        success: true,
        document_type: "Front ID Card",
        filename,
        original_data: {
          document_type: "بطاقة التعريف الوطنية",
          country: "الجمهورية التونسية",
          card_side: "front",
          id_number: "08123456",
          last_name: "العبيدي",
          first_name: "محمد",
          father_name: "بن أحمد بن علي",
          date_of_birth: "22 أوت 2002",
          place_of_birth: "سيدي بوزيد",
        },
        transliterated_data: {
          document_type: "Bitakat At-Taarif Al-Wataniya",
          country: "Republique Tunisienne",
          card_side: "front",
          id_number: "08123456",
          last_name: "Al Obeidi",
          first_name: "Mohamed",
          father_name: "Ben Ahmed Ben Ali",
          date_of_birth: "22 aout 2002",
          place_of_birth: "Sidi Bouzid",
        },
      };
  }
}

// ───────────────────────────────────────────────
// Service OCR
// ───────────────────────────────────────────────
export const ocrService = {
  /**
   * Upload a document for OCR processing.
   * @param file       The file to upload
   * @param documentType  The type of document: "front_id_card" | "back_id_card" | "registry_card" | "permis_card"
   */
  async uploadDocument(
    file: File,
    documentType: string = "front_id_card",
    options?: UploadDocumentOptions,
  ): Promise<UploadResponse> {
    const cancelledResponse: UploadResponse = {
      success: false,
      message: "Traitement OCR annulé",
    };
    const isAborted = () => options?.signal?.aborted === true;

    if (isAborted()) return cancelledResponse;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", documentType);

    let attempts = 0;
    const maxRetries = 3;

    while (attempts <= maxRetries) {
      try {
        if (isAborted()) return cancelledResponse;

        // Use mock mode if enabled
        if (OCR_MOCK_MODE) {
          console.log("🎭 Mode Mock OCR activé pour:", file.name, "type:", documentType);

          // Simulate a small delay to mimic real API call
          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, 1000);
            if (!options?.signal) return;
            const onAbort = () => {
              clearTimeout(timer);
              reject(new DOMException("The operation was aborted.", "AbortError"));
            };
            options.signal.addEventListener("abort", onAbort, { once: true });
          });

          if (isAborted()) return cancelledResponse;

          const raw = generateMockOCRResponse(file.name, documentType);
          console.log("📥 Réponse OCR mock générée:", raw);

          if (!raw.success || !raw.original_data || !raw.transliterated_data) {
            return {
              success: false,
              message: "Réponse OCR mock invalide ou données manquantes",
            };
          }

          const combinedData = mapToOCRResponseData(
            raw.original_data,
            raw.transliterated_data,
            documentType,
          );

          console.log("🎯 DONNÉES COMBINÉES FINALES (Mock):", {
            side: combinedData.side,
            nom: combinedData.nom,
            prenom: combinedData.prenom,
            dateNaissance: combinedData.dateNaissance,
            lieuNaissance: combinedData.lieuNaissance,
            numeroCarte: combinedData.numeroCarte,
            adresse: combinedData.adresse,
            profession: combinedData.profession,
            nomMere: combinedData.nomMere,
            nomPere: combinedData.nomPere,
            dateEtablissement: combinedData.dateEtablissement,
            nationalite: combinedData.nationalite,
          });

          return {
            success: true,
            message: `Document analysé (${raw.filename || "fichier"}) - Mode Mock`,
            data: combinedData,
            rawText: JSON.stringify(raw, null, 2),
            filename: raw.filename,
          };
        }

        // Real API call for production
        console.log("📤 Envoi du fichier vers:", OCR_API_URL, file.name, "type:", documentType);

        const response = await axios.post<NewOCRResponse>(OCR_API_URL, formData, {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 0, // Unlimited timeout
          signal: options?.signal,
        });

        const raw = response.data;
        console.log("📥 Réponse OCR reçue:", raw);
        console.log("   ✅ Succès:", raw.success);
        console.log("   📁 Fichier:", raw.filename);
        console.log("   📄 Type document:", raw.document_type);

        if (!raw.success || !raw.original_data || !raw.transliterated_data) {
          return {
            success: false,
            message: "Réponse OCR invalide ou données manquantes",
          };
        }

        const combinedData = mapToOCRResponseData(
          raw.original_data,
          raw.transliterated_data,
          documentType,
        );

        console.log("🎯 DONNÉES COMBINÉES FINALES:", {
          side: combinedData.side,
          nom: combinedData.nom,
          prenom: combinedData.prenom,
          dateNaissance: combinedData.dateNaissance,
          lieuNaissance: combinedData.lieuNaissance,
          numeroCarte: combinedData.numeroCarte,
          adresse: combinedData.adresse,
          profession: combinedData.profession,
          nomMere: combinedData.nomMere,
          nomPere: combinedData.nomPere,
          dateEtablissement: combinedData.dateEtablissement,
          nationalite: combinedData.nationalite,
        });

        return {
          success: true,
          message: `Document analysé (${raw.filename || "fichier"})`,
          data: combinedData,
          rawText: JSON.stringify(raw, null, 2),
          filename: raw.filename,
        };
      } catch (error: any) {
        if (
          isAborted() ||
          error?.name === "AbortError" ||
          error?.code === "ERR_CANCELED" ||
          error?.name === "CanceledError" ||
          axios.isCancel?.(error)
        ) {
          return cancelledResponse;
        }

        attempts++;
        console.error(`❌ Erreur OCR (tentative ${attempts}/${maxRetries}):`, error);
        if (attempts > maxRetries) {
          let message = "Erreur lors du traitement OCR après plusieurs tentatives";
          if (error.response?.status === 400) message = "Format de fichier non supporté";
          if (error.response?.status === 500) message = "Erreur interne du serveur OCR";
          if (error.code === "ECONNABORTED") message = "Délai d'attente dépassé";
          if (error.message?.includes("Network")) message = "Impossible de contacter le serveur OCR";

          return {
            success: false,
            message,
            filename: error.response?.data?.filename,
          };
        }
        // Exponential backoff
        if (isAborted()) return cancelledResponse;
        await new Promise(resolve => setTimeout(resolve, 2000 * attempts));
      }
    }

    // If loop exits without return (should not happen)
    return {
      success: false,
      message: "Échec après toutes les tentatives",
    };
  },

  validateFile(file: File) {
    if (!file) return { isValid: false, error: "Aucun fichier sélectionné" };

    if (file.size > 20 * 1024 * 1024) {
      return { isValid: false, error: "Fichier trop volumineux (> 20 Mo)" };
    }

    const validTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/bmp",
      "image/tiff",
      "image/heic",
      "application/pdf",
    ];
    const ext = file.name.toLowerCase().split(".").pop();

    if (!validTypes.includes(file.type) && ext !== "pdf" && ext !== "heic" && ext !== "bmp" && ext !== "tiff") {
      return {
        isValid: false,
        error: "Formats autorisés : JPG, PNG, BMP, TIFF, HEIC, PDF",
      };
    }

    return { isValid: true, error: null };
  },

  transformToFormData(ocr?: OCRResponseData): Partial<IdentityFormData> {
    if (!ocr) return {};

    return {
      nom: ocr.nom || "",
      prenom: ocr.prenom || "",
      dateNaissance: ocr.dateNaissance || "",
      lieuNaissance: ocr.lieuNaissance || "",
      // ✅ hardcode fallback FR
      nationalite: ocr.nationalite || "Tunisienne",
      numeroCarte: ocr.numeroCarte || "",
      adresse: ocr.adresse || "",
      profession: ocr.profession || "",
      nomMere: ocr.nomMere || "",
      numeroEmpreinte: ocr.numeroEmpreinte || "",
      dateEtablissement: ocr.dateEtablissement || "",
    };
  },

  async testConnection(): Promise<{ connected: boolean; message: string }> {
    // Temporary shortcut for development: always "connected"
    return {
      connected: true,
      message: "API OCR connectée (mode développement — forçant true)",
    };
  }
};
