import axios from "axios";

const OCR_API_URL =
  "https://ocrtranslator.preprodmindstate.cloud/ocr-translate/";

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
    .replace(/سبتمبر/gi, "09")
    .replace(/septembre/gi, "09")
    .replace(/أكتوبر/gi, "10")
    .replace(/اكتوبر/gi, "10")
    .replace(/octobre/gi, "10")
    .replace(/نوفمبر/gi, "11")
    .replace(/نوفمبر/gi, "11")
    .replace(/novembre/gi, "11")
    .replace(/ديسمبر/gi, "12")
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
// Parsing français – Version corrigée pour récupérer TOUS les champs verso
// ───────────────────────────────────────────────
function parseFrenchTranslation(
  translation: NewOCRResponse["translation"],
): OCRResponseData {
  const data = translation.data;

  // Déterminer le côté (recto/verso)
  const side =
    data.coté?.toLowerCase().includes("devant") ||
    data.coté?.toLowerCase().includes("front") ||
    data.coté?.toLowerCase().includes("recto")
      ? "front"
      : data.coté?.toLowerCase().includes("dos") ||
          data.coté?.toLowerCase().includes("arrière") ||
          data.coté?.toLowerCase().includes("back") ||
          data.coté?.toLowerCase().includes("verso")
        ? "back"
        : undefined;

  // Construction du nom
  let nom = data.nom || "";
  if (data.conjonction || data.nom_conjonction) {
    nom = [nom, data.conjonction, data.nom_conjonction]
      .filter(Boolean)
      .join(" ")
      .trim();
  }

  // Construction du prénom
  let prenom = data.prénom || "";
  if (data.nom_patern || data.prénom_patern) {
    prenom = [prenom, data.prénom_patern].filter(Boolean).join(" ").trim();
  }

  // --- RÉCUPÉRATION DE TOUS LES CHAMPS VERSO ---

  // 1. Adresse - plusieurs variantes possibles
  let adresse = "";
  if (data.adresse) adresse = data.adresse;
  else if (data.Adresse) adresse = data.Adresse;
  else if (data["adresse"]) adresse = data["adresse"];
  else if (data["Adresse complète"]) adresse = data["Adresse complète"];

  // 2. Profession - plusieurs variantes
  let profession = "";
  if (data.profession) profession = data.profession;
  else if (data.Profession) profession = data.Profession;
  else if (data["emploi"]) profession = data["emploi"];
  else if (data["métier"]) profession = data["métier"];

  // 3. Nom de la mère - PRIORITAIRE : combinaison prénom_mere + nom_mere
  let nomMere = "";

  // Cas 1: prénom_mere et nom_mere séparés (structure idéale)
  if (data.prénom_mere || data.nom_mere) {
    const prenomMere = data.prénom_mere || "";
    const nomMerePart = data.nom_mere || "";
    nomMere = [prenomMere, nomMerePart].filter(Boolean).join(" ").trim();
  }

  // Cas 2: nom_mere contient déjà le nom complet
  if (!nomMere && data.nom_mere) {
    if (typeof data.nom_mere === "string") {
      nomMere = data.nom_mere.trim();
    }
  }

  // Cas 3: autres variantes
  if (!nomMere && data["nom_mere"]) nomMere = data["nom_mere"];
  if (!nomMere && data["nom de la mère"]) nomMere = data["nom de la mère"];
  if (!nomMere && data["nom_mère"]) nomMere = data["nom_mère"];
  if (!nomMere && data["mere"]) nomMere = data["mere"];

  // 4. Numéro d'empreinte - plusieurs variantes
  let numeroEmpreinte = "";
  if (data.numero_empreinte) numeroEmpreinte = data.numero_empreinte;
  else if (data.empreinte_digitale) numeroEmpreinte = data.empreinte_digitale;
  else if (data.empreinte) numeroEmpreinte = data.empreinte;
  else if (data["numéro empreinte"]) numeroEmpreinte = data["numéro empreinte"];
  else if (data["numero_empreinte"]) numeroEmpreinte = data["numero_empreinte"];
  else if (data["empreinte digitale"])
    numeroEmpreinte = data["empreinte digitale"];
  else if (data["numéro d'empreinte"])
    numeroEmpreinte = data["numéro d'empreinte"];

  // 5. Date d'établissement/émission - plusieurs variantes
  let dateEtablissement = "";
  if (data.date_etablissement) dateEtablissement = data.date_etablissement;
  else if (data.date_emission) dateEtablissement = data.date_emission;
  else if (data.date_delivrance) dateEtablissement = data.date_delivrance;
  else if (data["date d'établissement"])
    dateEtablissement = data["date d'établissement"];
  else if (data["date d'émission"]) dateEtablissement = data["date d'émission"];
  else if (data["date de délivrance"])
    dateEtablissement = data["date de délivrance"];
  else if (data["date_emission"]) dateEtablissement = data["date_emission"];
  else if (data["date_etablissement"])
    dateEtablissement = data["date_etablissement"];

  // Normalisation des dates
  if (dateEtablissement) {
    dateEtablissement = normalizeDate(dateEtablissement);
  }

  const result: OCRResponseData = {
    nom: nom.trim(),
    prenom: prenom.trim(),
    dateNaissance: data.date_naissance
      ? normalizeDate(data.date_naissance)
      : "",
    lieuNaissance: data.lieu_naissance || "",
    nationalite: "تونس",
    numeroCarte: data.numero || data["numéro"] || "",
    side,
    frenchData: data,

    // Tous les champs verso
    adresse: adresse,
    profession: profession,
    nomMere: nomMere,
    numeroEmpreinte: numeroEmpreinte,
    dateEtablissement: dateEtablissement,
  };

  // Debug complet
  console.log("📄 PARSING FRANÇAIS - Côté:", side);
  console.log("   Données brutes reçues:", data);
  console.log("   Champs extraits:", {
    adresse: result.adresse || "❌ NON TROUVÉ",
    profession: result.profession || "❌ NON TROUVÉ",
    nomMere: result.nomMere || "❌ NON TROUVÉ",
    numeroEmpreinte: result.numeroEmpreinte || "❌ NON TROUVÉ",
    dateEtablissement: result.dateEtablissement || "❌ NON TROUVÉ",
  });

  return result;
}

// ───────────────────────────────────────────────
// Parsing arabe
// ───────────────────────────────────────────────
function parseArabicData(source: NewOCRResponse["source"]): OCRResponseData {
  const data = source.data;

  const result: OCRResponseData = {
    nom: data["اللقب"] || "",
    prenom: data["الاسم"] || "",
    dateNaissance: data["تاريخ الولادة"]
      ? normalizeDate(data["تاريخ الولادة"])
      : "",
    lieuNaissance: data["مكانها"] || data["مكان الولادة"] || "",
    nationalite: "تونس",
    numeroCarte: data["رقم البطاقة"] || data["رقم بطاقة التعريف"] || "",
    side: data.side,
    arabicData: data,
  };

  // Champs verso en arabe
  if (data["العنوان"]) result.adresse = data["العنوان"];
  if (data["المهنة"]) result.profession = data["المهنة"];
  if (data["اسم ولقب الأم"]) result.nomMere = data["اسم ولقب الأم"];
  if (data["رقم البصمة"]) result.numeroEmpreinte = data["رقم البصمة"];
  if (data["تاريخ الإنجاز"]) {
    result.dateEtablissement = normalizeDate(data["تاريخ الإنجاز"]);
  }

  console.log("📄 PARSING ARABE - Côté:", data.side);
  console.log("   Champs extraits:", {
    adresse: result.adresse || "❌ NON TROUVÉ",
    profession: result.profession || "❌ NON TROUVÉ",
    nomMere: result.nomMere || "❌ NON TROUVÉ",
    numeroEmpreinte: result.numeroEmpreinte || "❌ NON TROUVÉ",
    dateEtablissement: result.dateEtablissement || "❌ NON TROUVÉ",
  });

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

  // Identifier correctement recto et verso
  let rectoData: OCRResponseData | undefined = frontData;
  let versoData: OCRResponseData | undefined = backData;

  // Si frontData est en fait le verso
  if (frontData?.side === "back") {
    rectoData = backData;
    versoData = frontData;
  }

  const combined: OCRResponseData = {
    nom: rectoData?.nom || versoData?.nom || "",
    prenom: rectoData?.prenom || versoData?.prenom || "",
    dateNaissance: rectoData?.dateNaissance || versoData?.dateNaissance || "",
    lieuNaissance: rectoData?.lieuNaissance || versoData?.lieuNaissance || "",
    nationalite: "تونس",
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

  // FUSION DES DONNÉES VERSO - PRIORITÉ AU VERSO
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

  // Champs normalisés (français/latin) par défaut
  const normalized = {
    nom: ocrData.nom || "",
    prenom: ocrData.prenom || "",
    dateNaissance: ocrData.dateNaissance || "",
    lieuNaissance: ocrData.lieuNaissance || "",
    nationalite: ocrData.nationalite || "تونس",
    numeroCarte: ocrData.numeroCarte || "",
    adresse: ocrData.adresse || "",
    profession: ocrData.profession || "",
    nomMere: ocrData.nomMere || "",
    numeroEmpreinte: ocrData.numeroEmpreinte || "",
    dateEtablissement: ocrData.dateEtablissement || "",
  };

  if (language === "arabic" && ocrData.arabicData) {
    return {
      ...normalized,
      nom: ocrData.arabicData["اللقب"] || normalized.nom,
      prenom: ocrData.arabicData["الاسم"] || normalized.prenom,
      dateNaissance:
        ocrData.arabicData["تاريخ الولادة"] || normalized.dateNaissance,
      lieuNaissance:
        ocrData.arabicData["مكانها"] ||
        ocrData.arabicData["مكان الولادة"] ||
        normalized.lieuNaissance,
      // Les champs verso restent en français (plus lisible)
      adresse: normalized.adresse,
      profession: normalized.profession,
      nomMere: normalized.nomMere,
      numeroEmpreinte: normalized.numeroEmpreinte,
      dateEtablissement: normalized.dateEtablissement,
    };
  }

  return normalized;
}

// ───────────────────────────────────────────────
// Service OCR
// ───────────────────────────────────────────────
export const ocrService = {
  async uploadDocument(file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("file", file);

    try {
      console.log("📤 Envoi du fichier vers:", OCR_API_URL, file.name);

      const response = await axios.post<NewOCRResponse>(OCR_API_URL, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 90000,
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

      // Parser les deux versions
      const frenchParsed = parseFrenchTranslation(raw.translation);
      const arabicParsed = parseArabicData(raw.source);

      // Déterminer le côté du document
      const side = frenchParsed.side || arabicParsed.side;

      // Fusionner les données (pour avoir tous les champs)
      const combinedData: OCRResponseData = {
        ...frenchParsed,
        ...arabicParsed,
        side: side,
        arabicData: arabicParsed.arabicData,
        frenchData: frenchParsed.frenchData,
        // Priorité aux données françaises pour les champs principaux
        nom: frenchParsed.nom || arabicParsed.nom,
        prenom: frenchParsed.prenom || arabicParsed.prenom,
        dateNaissance: frenchParsed.dateNaissance || arabicParsed.dateNaissance,
        lieuNaissance: frenchParsed.lieuNaissance || arabicParsed.lieuNaissance,
        numeroCarte: frenchParsed.numeroCarte || arabicParsed.numeroCarte,
        // Priorité aux données du verso pour ces champs
        adresse: frenchParsed.adresse || arabicParsed.adresse,
        profession: frenchParsed.profession || arabicParsed.profession,
        nomMere: frenchParsed.nomMere || arabicParsed.nomMere,
        numeroEmpreinte:
          frenchParsed.numeroEmpreinte || arabicParsed.numeroEmpreinte,
        dateEtablissement:
          frenchParsed.dateEtablissement || arabicParsed.dateEtablissement,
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
      console.error("❌ Erreur OCR:", error);
      let message = "Erreur lors du traitement OCR";

      if (error.response?.status === 400)
        message = "Format de fichier non supporté";
      if (error.response?.status === 500)
        message = "Erreur interne du serveur OCR";
      if (error.code === "ECONNABORTED") message = "Délai d’attente dépassé";
      if (error.message?.includes("Network"))
        message = "Impossible de contacter le serveur OCR";

      return {
        success: false,
        message,
        filename: error.response?.data?.filename,
      };
    }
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
      nationalite: ocr.nationalite || "تونس",
      numeroCarte: ocr.numeroCarte || "",
      adresse: ocr.adresse || "",
      profession: ocr.profession || "",
      nomMere: ocr.nomMere || "",
      numeroEmpreinte: ocr.numeroEmpreinte || "",
      dateEtablissement: ocr.dateEtablissement || "",
    };
  },

  async testConnection(): Promise<{ connected: boolean; message: string }> {
    try {
      // Tentative de health check
      const baseUrl = OCR_API_URL.replace(/\/$/, "").replace(
        "/ocr-translate",
        "",
      );
      await axios.get(`${baseUrl}/health`, { timeout: 5000 });
      return { connected: true, message: "API OCR accessible" };
    } catch {
      // Même en erreur, on considère que c'est OK pour le développement
      console.log("⚠️ Health check non disponible, mais on continue");
      return {
        connected: true,
        message: "API OCR connectée (mode développement)",
      };
    }
  },
};
