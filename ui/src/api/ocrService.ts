import axios from "axios";

// Use environment variable for OCR API URL, fallback to production URL
const OCR_API_URL = import.meta.env.VITE_OCR_API_URL || "https://ocrv2.mindstate.tech/ocr";

// Check if mock mode is enabled from environment variables
const OCR_MOCK_MODE = import.meta.env.VITE_OCR_MOCK_MODE === "true";

console.log("🔧 OCR Service Configuration:");
console.log("   API URL:", OCR_API_URL);
console.log("   Mock Mode:", OCR_MOCK_MODE);

// ───────────────────────────────────────────────
// Interfaces
// ───────────────────────────────────────────────

export interface NewOCRResponse {
  success: boolean;
  filename: string;
  source: {
    language: string;
    data: {
      side?: string;
      [key: string]: any;
    };
  };
  translation: {
    language: string;
    data: {
      coté?: string;
      numero?: string;
      nom?: string;
      prénom?: string;
      nom_patern?: string;
      prénom_patern?: string;
      conjonction?: string;
      nom_conjonction?: string;
      nom_mere?: string;
      prénom_mere?: string;
      date_naissance?: string;
      lieu_naissance?: string;
      adresse?: string;
      profession?: string;
      date_etablissement?: string;
      date_emission?: string;
      numero_empreinte?: string;
      empreinte_digitale?: string;
      [key: string]: any;
    };
  };
  timestamp: string;
}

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
  sourceLanguage?: string;
  translationLanguage?: string;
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

function isNonEmpty(v: any): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function pickFirst(
  data: Record<string, any> | undefined,
  keys: string[],
): string {
  for (const k of keys) {
    const v = data?.[k];
    if (isNonEmpty(v)) return v.trim();
  }
  return "";
}

function prefer(...values: any[]): string {
  for (const v of values) {
    if (isNonEmpty(v)) return v.trim();
  }
  return "";
}

// ───────────────────────────────────────────────
// Helpers: éviter d'afficher de l'arabe en mode FR
// ───────────────────────────────────────────────

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function frOnly(v: any): string {
  if (!isNonEmpty(v)) return "";
  const s = String(v).trim();
  return containsArabic(s) ? "" : s;
}

function arOnly(v: any): string {
  if (!isNonEmpty(v)) return "";
  const s = String(v).trim();
  return containsArabic(s) ? s : "";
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
    .replace(/سبتمبر/gi, "09")
    .replace(/septembre/gi, "09")
    .replace(/أكتوبر/gi, "10")
    .replace(/اكتوبر/gi, "10")
    .replace(/octobre/gi, "10")
    .replace(/نوفمبر/gi, "11")
    .replace(/novembre/gi, "11")
    .replace(/ديسمبر/gi, "12")
    .replace(/décembre/gi, "12")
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
// Parsing français
// ───────────────────────────────────────────────
function parseFrenchTranslation(
  translation: NewOCRResponse["translation"],
): OCRResponseData {
  const data = translation.data;

  const coteRaw = pickFirst(data as any, [
    "coté",
    "côté",
    "Côté",
    "Cote",
    "cote",
  ]);
  const side =
    coteRaw.toLowerCase().includes("devant") ||
      coteRaw.toLowerCase().includes("front") ||
      coteRaw.toLowerCase().includes("recto")
      ? "front"
      : coteRaw.toLowerCase().includes("dos") ||
        coteRaw.toLowerCase().includes("arrière") ||
        coteRaw.toLowerCase().includes("arriere") ||
        coteRaw.toLowerCase().includes("back") ||
        coteRaw.toLowerCase().includes("verso")
        ? "back"
        : undefined;

  // Nom / Prénom
  const nomBase = pickFirst(data as any, ["nom", "Nom"]);
  const conjonction = pickFirst(data as any, ["conjonction", "Conjonction"]);
  const nomConj = pickFirst(data as any, [
    "nom_conjonction",
    "nom conjonction",
    "Nom conjonction",
  ]);
  const nom = [nomBase, conjonction, nomConj].filter(Boolean).join(" ").trim();

  const prenomBase = pickFirst(data as any, [
    "prénom",
    "prenom",
    "Prénom",
    "Prenom",
  ]);
  const prenomPatern = pickFirst(data as any, [
    "prénom_patern",
    "prenom_patern",
    "Prénom_patern",
    "Prenom_patern",
  ]);
  const prenom = [prenomBase, prenomPatern].filter(Boolean).join(" ").trim();

  // Recto
  const dateNaissanceRaw = pickFirst(data as any, [
    "date_naissance",
    "date naissance",
    "Date de naissance",
    "dateNaissance",
  ]);
  const lieuNaissance = pickFirst(data as any, [
    "lieu_naissance",
    "Lieu de naissance",
    "lieu naissance",
    "lieuNaissance",
  ]);
  const numeroCarte = pickFirst(data as any, [
    "numero",
    "numéro",
    "Numéro",
    "Numero",
    "N°",
    "N° carte",
    "numero_carte",
  ]);

  // Verso
  const adresse = pickFirst(data as any, [
    "adresse",
    "Adresse",
    "adresse complète",
    "Adresse complète",
    "domicile",
  ]);

  // ✅ profession est en fait "profession_mere" chez toi
  const profession = pickFirst(data as any, [
    "profession_mere",
    "profession",
    "Profession",
    "emploi",
    "métier",
    "metier",
  ]);

  // Nom mère
  const prenomMere = pickFirst(data as any, [
    "prénom_mere",
    "prenom_mere",
    "Prénom_mere",
    "Prenom_mere",
    "prenom mère",
    "prénom mère",
  ]);
  const nomMerePart = pickFirst(data as any, [
    "nom_mere",
    "nom_mère",
    "Nom_mere",
    "nom de la mère",
    "mere",
    "mère",
  ]);
  const nomMere = prefer(
    [prenomMere, nomMerePart].filter(Boolean).join(" "),
    nomMerePart,
  );

  const numeroEmpreinte = pickFirst(data as any, [
    "numero_empreinte",
    "numéro empreinte",
    "numéro d'empreinte",
    "empreinte_digitale",
    "empreinte digitale",
    "empreinte",
  ]);

  let dateEtablissement = pickFirst(data as any, [
    "date_etablissement",
    "date d'établissement",
    "date_emission",
    "date d'émission",
    "date_delivrance",
    "date de délivrance",
  ]);

  if (dateEtablissement) dateEtablissement = normalizeDate(dateEtablissement);

  return {
    nom,
    prenom,
    dateNaissance: dateNaissanceRaw ? normalizeDate(dateNaissanceRaw) : "",
    lieuNaissance,
    // on stocke une valeur par défaut (l'affichage final dépend de getDataInLanguage)
    nationalite: "Tunisienne",
    numeroCarte,
    side,
    frenchData: data,

    adresse,
    profession,
    nomMere,
    numeroEmpreinte,
    dateEtablissement,
  };
}

// ───────────────────────────────────────────────
// Parsing arabe
// ───────────────────────────────────────────────
function parseArabicData(source: NewOCRResponse["source"]): OCRResponseData {
  const data = source.data as Record<string, any>;

  const nom = pickFirst(data, ["اللقب", "اللقب :", "اللقب\u200f"]);
  const prenom = pickFirst(data, ["الاسم", "الاسم :", "الاسم\u200f"]);
  const dateNaissanceRaw = pickFirst(data, [
    "تاريخ الولادة",
    "تاريخ الولاده",
    "تاريخ الميلاد",
  ]);
  const lieuNaissance = prefer(
    pickFirst(data, ["مكان الولادة", "مكان الولاده"]),
    pickFirst(data, ["مكانها", "مكانها :"]),
  );
  const numeroCarte = prefer(
    pickFirst(data, ["رقم بطاقة التعريف", "رقم بطاقة التعريف الوطنية"]),
    pickFirst(data, ["رقم البطاقة", "رقم البطاقة :"]),
  );

  const result: OCRResponseData = {
    nom,
    prenom,
    dateNaissance: dateNaissanceRaw ? normalizeDate(dateNaissanceRaw) : "",
    lieuNaissance,
    nationalite: "تونس",
    numeroCarte,
    side: data.side,
    arabicData: data,
  };

  // Verso AR
  const adresse = pickFirst(data, ["العنوان", "عنوان السكن", "العنوان :"]);
  const profession = pickFirst(data, ["المهنة", "الحرفة", "المهنة :"]);
  const nomMere = pickFirst(data, [
    "اسم ولقب الأم",
    "اسم و لقب الأم",
    "اسم ولقب الام",
  ]);
  const numeroEmpreinte = pickFirst(data, ["رقم البصمة", "رقم البصمه"]);
  const dateEtablissementRaw = pickFirst(data, [
    "تاريخ الإنجاز",
    "تاريخ الانجاز",
    "تاريخ الإصدار",
    "تاريخ الاصدار",
  ]);

  if (adresse) result.adresse = adresse;
  if (profession) result.profession = profession;
  if (nomMere) result.nomMere = nomMere;
  if (numeroEmpreinte) result.numeroEmpreinte = numeroEmpreinte;
  if (dateEtablissementRaw)
    result.dateEtablissement = normalizeDate(dateEtablissementRaw);

  return result;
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
    // valeur “stockée”, l’affichage final se fait via getDataInLanguage
    nationalite: "Tunisienne",
    numeroCarte: rectoData?.numeroCarte || versoData?.numeroCarte || "",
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

  // Base (fallback) - mais nationalité hardcodée selon langue
  const base: Partial<IdentityFormData> = {
    nom: ocrData.nom || "",
    prenom: ocrData.prenom || "",
    dateNaissance: ocrData.dateNaissance || "",
    lieuNaissance: ocrData.lieuNaissance || "",
    nationalite: language === "french" ? "Tunisienne" : "تونس",
    numeroCarte: ocrData.numeroCarte || "",
    adresse: ocrData.adresse || "",
    profession: ocrData.profession || "",
    nomMere: ocrData.nomMere || "",
    numeroEmpreinte: ocrData.numeroEmpreinte || "",
    dateEtablissement: ocrData.dateEtablissement || "",
  };

  // ✅ Mode FR: ne pas afficher de champs arabes (pas de fallback base.*)
  if (language === "french" && fr) {
    const frDateN = pickFirst(fr, [
      "date_naissance",
      "Date de naissance",
      "date naissance",
    ]);
    const frDateE = pickFirst(fr, [
      "date_etablissement",
      "date_emission",
      "date d'établissement",
      "date d'émission",
    ]);

    return {
      ...base,

      nom: frOnly(pickFirst(fr, ["nom", "Nom"])) || "",
      prenom:
        frOnly(pickFirst(fr, ["prénom", "prenom", "Prénom", "Prenom"])) || "",
      numeroCarte:
        frOnly(pickFirst(fr, ["numero", "numéro", "Numero", "Numéro"])) ||
        base.numeroCarte ||
        "",
      dateNaissance: frDateN ? normalizeDate(frDateN) : "",
      lieuNaissance:
        frOnly(pickFirst(fr, ["lieu_naissance", "Lieu de naissance"])) || "",

      adresse: frOnly(pickFirst(fr, ["adresse", "Adresse"])) || "",
      // ✅ profession = profession_mere
      profession:
        frOnly(
          pickFirst(fr, ["profession_mere", "profession", "Profession"]),
        ) || "",
      nomMere:
        frOnly(pickFirst(fr, ["nom_mere", "nom_mère", "nom de la mère"])) || "",
      numeroEmpreinte:
        frOnly(
          pickFirst(fr, [
            "numero_empreinte",
            "empreinte_digitale",
            "numéro d'empreinte",
            "empreinte",
          ]),
        ) || "",
      dateEtablissement: frDateE ? normalizeDate(frDateE) : "",

      // ✅ hardcode
      nationalite: "Tunisienne",
    };
  }

  // ✅ Mode AR: tu peux garder le fallback base.* (ou arOnly si tu veux être strict)
  if (language === "arabic" && ar) {
    const arDateN = pickFirst(ar, [
      "تاريخ الولادة",
      "تاريخ الولاده",
      "تاريخ الميلاد",
    ]);
    const arDateE = pickFirst(ar, [
      "تاريخ الإنجاز",
      "تاريخ الانجاز",
      "تاريخ الإصدار",
      "تاريخ الاصدار",
    ]);

    return {
      ...base,
      nom: prefer(pickFirst(ar, ["اللقب"]), base.nom),
      prenom: prefer(pickFirst(ar, ["الاسم"]), base.prenom),
      numeroCarte: prefer(
        pickFirst(ar, [
          "رقم البطاقة",
          "رقم بطاقة التعريف",
          "رقم بطاقة التعريف الوطنية",
        ]),
        base.numeroCarte,
      ),
      dateNaissance: arDateN ? normalizeDate(arDateN) : base.dateNaissance,
      lieuNaissance: prefer(
        pickFirst(ar, ["مكانها", "مكان الولادة", "مكان الولاده"]),
        base.lieuNaissance,
      ),

      adresse: prefer(pickFirst(ar, ["العنوان", "عنوان السكن"]), base.adresse),
      profession: prefer(pickFirst(ar, ["المهنة", "الحرفة"]), base.profession),
      nomMere: prefer(
        pickFirst(ar, ["اسم ولقب الأم", "اسم و لقب الأم", "اسم ولقب الام"]),
        base.nomMere,
      ),
      numeroEmpreinte: prefer(
        pickFirst(ar, ["رقم البصمة", "رقم البصمه"]),
        base.numeroEmpreinte,
      ),
      dateEtablissement: arDateE
        ? normalizeDate(arDateE)
        : base.dateEtablissement,

      // ✅ hardcode
      nationalite: "تونس",
    };
  }

  return base;
}

// ───────────────────────────────────────────────
// Mock OCR Data Generator
// ───────────────────────────────────────────────
function generateMockOCRResponse(filename: string): NewOCRResponse {
  const isCarteGrise =
    filename.toLowerCase().includes("carte") ||
    filename.toLowerCase().includes("grise") ||
    filename.toLowerCase().includes("registration") ||
    filename.toLowerCase().includes("cg") ||
    filename.toLowerCase().includes("car");

  if (isCarteGrise) {
    return {
      success: true,
      filename: filename,
      source: {
        language: "arabic",
        data: {
          side: "front",
          "اللقب": "العبيدي",
          "الاسم": "محمد",
          "العنوان": "شارع الحبيب بورقيبة، تونس",
          "رقم بطاقة التعريف": "12345678",
          "تاريخ أول وضع في الجولان": "20/01/2020",
          "رقم التسجيل": "123 تونس 4567",
        },
      },
      translation: {
        language: "french",
        data: {
          coté: "recto",
          nom: "AL OBEIDI",
          prénom: "Mohamed",
          adresse: "Avenue Habib Bourguiba, Tunis",
          numero: "12345678",
          date_naissance: "20/01/2020", // Used as DPMC in transform
          lieu_naissance: "Tunis",
        },
      },
      timestamp: new Date().toISOString(),
    };
  }

  // Default ID card mock data
  const mockData = {
    success: true,
    filename: filename,
    source: {
      language: "arabic",
      data: {
        side: "front",
        "اللقب": "العبيدي",
        "الاسم": "محمد",
        "تاريخ الولادة": "15/05/1985",
        "مكان الولادة": "تونس",
        "رقم بطاقة التعريف": "12345678",
        "رقم البطاقة": "12345678",
      },
    },
    translation: {
      language: "french",
      data: {
        coté: "devant",
        nom: "AL OBEIDI",
        prénom: "Mohamed",
        date_naissance: "15 mai 1985",
        lieu_naissance: "Tunis",
        numero: "12345678",
      },
    },
    timestamp: new Date().toISOString(),
  };

  return mockData;
}

// ───────────────────────────────────────────────
// Service OCR
// ───────────────────────────────────────────────
export const ocrService = {
  async uploadDocument(file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("file", file);

    let attempts = 0;
    const maxRetries = 3; // Minimum changes: limit to 3 retries to avoid infinite loop, adjust if needed

    while (attempts <= maxRetries) {
      try {
        // Use mock mode if enabled
        if (OCR_MOCK_MODE) {
          console.log("🎭 Mode Mock OCR activé pour:", file.name);

          // Simulate a small delay to mimic real API call
          await new Promise(resolve => setTimeout(resolve, 1000));

          const raw = generateMockOCRResponse(file.name);
          console.log("📥 Réponse OCR mock générée:", raw);

          if (!raw.success || !raw.translation?.data || !raw.source?.data) {
            return {
              success: false,
              message: "Réponse OCR mock invalide ou données manquantes",
            };
          }

          const frenchParsed = parseFrenchTranslation(raw.translation);
          const arabicParsed = parseArabicData(raw.source);

          const side = frenchParsed.side || arabicParsed.side;

          const combinedData: OCRResponseData = {
            nom: prefer(frenchParsed.nom, arabicParsed.nom),
            prenom: prefer(frenchParsed.prenom, arabicParsed.prenom),
            dateNaissance: prefer(
              frenchParsed.dateNaissance,
              arabicParsed.dateNaissance,
            ),
            lieuNaissance: prefer(
              frenchParsed.lieuNaissance,
              arabicParsed.lieuNaissance,
            ),

            // ✅ stock: hardcode FR (l'affichage final dépend de getDataInLanguage)
            nationalite: "Tunisienne",

            numeroCarte: prefer(frenchParsed.numeroCarte, arabicParsed.numeroCarte),

            side,
            arabicData: arabicParsed.arabicData,
            frenchData: frenchParsed.frenchData,

            adresse: prefer(frenchParsed.adresse, arabicParsed.adresse),
            profession: prefer(frenchParsed.profession, arabicParsed.profession),
            nomMere: prefer(frenchParsed.nomMere, arabicParsed.nomMere),
            numeroEmpreinte: prefer(
              frenchParsed.numeroEmpreinte,
              arabicParsed.numeroEmpreinte,
            ),
            dateEtablissement: prefer(
              frenchParsed.dateEtablissement,
              arabicParsed.dateEtablissement,
            ),
          };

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
            numeroEmpreinte: combinedData.numeroEmpreinte,
            dateEtablissement: combinedData.dateEtablissement,
            nationalite: combinedData.nationalite,
          });

          return {
            success: true,
            message: `Document analysé (${raw.filename || "fichier"}) - Mode Mock`,
            data: combinedData,
            rawText: JSON.stringify(raw, null, 2),
            filename: raw.filename,
            sourceLanguage: raw.source.language,
            translationLanguage: raw.translation.language,
          };
        }

        // Real API call for production
        console.log("📤 Envoi du fichier vers:", OCR_API_URL, file.name);

        const response = await axios.post<NewOCRResponse>(OCR_API_URL, formData, {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 0, // Unlimited timeout
        });

        const raw = response.data;
        console.log("📥 Réponse OCR reçue:", raw);
        console.log("   ✅ Succès:", raw.success);
        console.log("   📁 Fichier:", raw.filename);
        console.log("   🌐 Langue source:", raw.source?.language);
        console.log("   🔄 Langue traduction:", raw.translation?.language);

        if (!raw.success || !raw.translation?.data || !raw.source?.data) {
          return {
            success: false,
            message: "Réponse OCR invalide ou données manquantes",
          };
        }

        const frenchParsed = parseFrenchTranslation(raw.translation);
        const arabicParsed = parseArabicData(raw.source);

        const side = frenchParsed.side || arabicParsed.side;

        const combinedData: OCRResponseData = {
          nom: prefer(frenchParsed.nom, arabicParsed.nom),
          prenom: prefer(frenchParsed.prenom, arabicParsed.prenom),
          dateNaissance: prefer(
            frenchParsed.dateNaissance,
            arabicParsed.dateNaissance,
          ),
          lieuNaissance: prefer(
            frenchParsed.lieuNaissance,
            arabicParsed.lieuNaissance,
          ),

          // ✅ stock: hardcode FR (l'affichage final dépend de getDataInLanguage)
          nationalite: "Tunisienne",

          numeroCarte: prefer(frenchParsed.numeroCarte, arabicParsed.numeroCarte),

          side,
          arabicData: arabicParsed.arabicData,
          frenchData: frenchParsed.frenchData,

          adresse: prefer(frenchParsed.adresse, arabicParsed.adresse),
          profession: prefer(frenchParsed.profession, arabicParsed.profession),
          nomMere: prefer(frenchParsed.nomMere, arabicParsed.nomMere),
          numeroEmpreinte: prefer(
            frenchParsed.numeroEmpreinte,
            arabicParsed.numeroEmpreinte,
          ),
          dateEtablissement: prefer(
            frenchParsed.dateEtablissement,
            arabicParsed.dateEtablissement,
          ),
        };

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
          numeroEmpreinte: combinedData.numeroEmpreinte,
          dateEtablissement: combinedData.dateEtablissement,
          nationalite: combinedData.nationalite,
        });

        return {
          success: true,
          message: `Document analysé (${raw.filename || "fichier"})`,
          data: combinedData,
          rawText: JSON.stringify(raw, null, 2),
          filename: raw.filename,
          sourceLanguage: raw.source.language,
          translationLanguage: raw.translation.language,
        };
      } catch (error: any) {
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
        // Optional: add a small delay between retries
        await new Promise(resolve => setTimeout(resolve, 2000 * attempts)); // Exponential backoff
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
      "image/heic",
      "application/pdf",
    ];
    const ext = file.name.toLowerCase().split(".").pop();

    if (!validTypes.includes(file.type) && ext !== "pdf" && ext !== "heic") {
      return {
        isValid: false,
        error: "Formats autorisés : JPG, PNG, HEIC, PDF",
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

  // async testConnection(): Promise<{ connected: boolean; message: string }> {
  //   // If in mock mode, always return connected
  //   if (OCR_MOCK_MODE) {
  //     console.log("🎭 Test de connexion OCR en mode Mock");
  //     return {
  //       connected: true,
  //       message: "API OCR connectée (mode Mock)",
  //     };
  //   }

  //   try {
  //     const baseUrl = OCR_API_URL.replace(/\/$/, "").replace(
  //       "/ocr-translate",
  //       "",
  //     );
  //     await axios.get(`${baseUrl}/health`, { timeout: 5000 });
  //     return { connected: true, message: "API OCR accessible" };
  //   } catch {
  //     console.log("⚠️ Health check non disponible, mais on continue");
  //     return {
  //       connected: true,
  //       message: "API OCR connectée (mode développement)",
  //     };
  //   }
  // },

  async testConnection(): Promise<{ connected: boolean; message: string }> {
    // Temporary shortcut for development: always "connected"
    return {
      connected: true,
      message: "API OCR connectée (mode développement — forçant true)",
    };
  }
};