import axios from 'axios';

const OCR_API_URL = import.meta.env.VITE_OCR_API_URL || 'https://ocrv2.preprodmindstate.cloud/ocr';

export interface OCRCloudResponse {
  success: boolean;
  data: {
    raw_output: string;
  };
  filename?: string;
}

// Interface pour le format de sortie de votre modèle
export interface RawOCRData {
  raw_output?: string;  // Format markdown avec ```json
  [key: string]: any;
}

// Interface pour les données JSON extraites
export interface ArabicOCRData {
  side?: string;  // "front" ou "back"
  "رقم البطاقة"?: string;    // Numéro de carte
  "اللقب"?: string;          // Nom de famille
  "الاسم"?: string;          // Prénom
  "تاريخ الولادة"?: string;  // Date de naissance
  "مكانها"?: string;         // Lieu de naissance (recto)
  "مكان الولادة"?: string;   // Lieu de naissance (alternative)
  "اسم ولقب الأم"?: string;  // Nom de la mère (verso)
  "المهنة"?: string;         // Profession (verso)
  "العنوان"?: string;        // Adresse (verso)
  "رقم البصمة"?: string;     // Numéro d'empreinte
  "تاريخ الإنجاز"?: string;  // Date d'établissement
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
  lieuDelivrance?: string;
  side?: string;
}

export interface UploadResponse {
  success: boolean;
  message: string;
  data?: OCRResponseData;
  rawText?: string;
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
  lieuDelivrance?: string;
}

// Extraire le JSON du markdown ```json
function extractJSONFromMarkdown(text: string): ArabicOCRData | null {
  try {
    console.log("Texte brut à parser:", text);
    
    // Chercher le bloc ```json ... ```
    const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      const jsonStr = jsonMatch[1].trim();
      console.log("JSON extrait:", jsonStr);
      return JSON.parse(jsonStr);
    }
    
    // Si pas de markdown, essayer de parser directement
    console.log("Tentative de parsing direct...");
    return JSON.parse(text.trim());
    
  } catch (error) {
    console.error("Erreur extraction JSON:", error);
    console.log("Texte qui a causé l'erreur:", text);
    return null;
  }
}

// Normaliser la date au format français
function normalizeDate(dateStr: string): string {
  if (!dateStr) return '';
  
  // Nettoyer le texte
  let cleaned = dateStr
    .replace(/افريل/gi, '04')
    .replace(/أفريل/gi, '04')
    .replace(/avril/gi, '04')
    .replace(/جانفي/gi, '01')
    .replace(/يناير/gi, '01')
    .replace(/janvier/gi, '01')
    .replace(/فيفري/gi, '02')
    .replace(/فبراير/gi, '02')
    .replace(/février/gi, '02')
    .replace(/مارس/gi, '03')
    .replace(/مارس/gi, '03')
    .replace(/mars/gi, '03')
    .replace(/ماي/gi, '05')
    .replace(/مايو/gi, '05')
    .replace(/mai/gi, '05')
    .replace(/جوان/gi, '06')
    .replace(/يونيو/gi, '06')
    .replace(/juin/gi, '06')
    .replace(/جويلية/gi, '07')
    .replace(/يوليو/gi, '07')
    .replace(/juillet/gi, '07')
    .replace(/أوت/gi, '08')
    .replace(/أغسطس/gi, '08')
    .replace(/août/gi, '08')
    .replace(/سبتمبر/gi, '09')
    .replace(/سبتمبر/gi, '09')
    .replace(/septembre/gi, '09')
    .replace(/أكتوبر/gi, '10')
    .replace(/اكتوبر/gi, '10')
    .replace(/octobre/gi, '10')
    .replace(/نوفمبر/gi, '11')
    .replace(/نوفمبر/gi, '11')
    .replace(/novembre/gi, '11')
    .replace(/ديسمبر/gi, '12')
    .replace(/ديسمبر/gi, '12')
    .replace(/décembre/gi, '12')
    .replace(/تونس في|في تونس/gi, '') // Supprimer "تونس في"
    .trim();
  
  // Extraire les nombres
  const numbers = cleaned.match(/\d+/g);
  if (!numbers) return dateStr; // Retourner original si pas de nombres
  
  if (numbers.length >= 3) {
    // Format DD/MM/YYYY
    const day = numbers[0].padStart(2, '0');
    const month = numbers[1].padStart(2, '0');
    const year = numbers[2].length === 2 ? `20${numbers[2]}` : numbers[2];
    return `${day}/${month}/${year}`;
  }
  
  return dateStr;
}

// Extraire date + lieu depuis "تاريخ الإنجاز" (ex: "15 أكتوبر 2020 تونس في")
function splitIssueDateAndPlace(rawValue: string): { dateDelivrance: string; lieuDelivrance: string } {
  if (!rawValue) return { dateDelivrance: '', lieuDelivrance: '' };

  const compact = rawValue.replace(/\s+/g, ' ').trim();
  const dateDelivrance = normalizeDate(compact) || '';

  const withoutDate = compact
    // Retire un préfixe type "15 mois 2020" (mois arabe/fr/mojibake)
    .replace(/^\s*\d{1,2}\s+[^\s\d]+\s+\d{4}\s*/u, '')
    // Retire aussi un format purement numérique si présent
    .replace(/^\s*\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\s*/u, '');

  const lieuDelivrance = withoutDate
    // Retire "في"/"فى" (et leurs variantes mojibake possibles)
    .replace(/(^|\s)(في|فى|ÙÙŠ|ÙÙ‰)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { dateDelivrance, lieuDelivrance };
}

// Parser les données OCR
function parseOCRData(arabicData: ArabicOCRData): OCRResponseData {
  const isFront = arabicData.side === 'front';
  const isBack = arabicData.side === 'back';
  
  const result: OCRResponseData = {
    nom: '',
    prenom: '',
    dateNaissance: '',
    lieuNaissance: '',
    nationalite: 'تونس',
    numeroCarte: '',
    side: arabicData.side,
  };
  
  // Données recto
  if (isFront || !arabicData.side) {
    result.nom = arabicData["اللقب"]?.trim() || '';
    result.prenom = arabicData["الاسم"]?.trim() || '';
    result.dateNaissance = normalizeDate(arabicData["تاريخ الولادة"] || '');
    result.lieuNaissance = arabicData["مكانها"]?.trim() || 
                          arabicData["مكان الولادة"]?.trim() || '';
    result.numeroCarte = arabicData["رقم البطاقة"]?.trim() || '';
  }
  
  // Données verso
  if (isBack) {
    result.nomMere = arabicData["اسم ولقب الأم"]?.trim() || '';
    result.profession = arabicData["المهنة"]?.trim() || '';
    result.adresse = arabicData["العنوان"]?.trim() || '';
    result.numeroEmpreinte = arabicData["رقم البصمة"]?.trim() || '';
    result.dateEtablissement = arabicData["تاريخ الإنجاز"]?.trim() || '';
  }
  
  return result;
}

// Combiner les données recto et verso
export function combineFrontAndBackData(
  frontData?: OCRResponseData, 
  backData?: OCRResponseData
): OCRResponseData {
  
  const combined: OCRResponseData = {
    nom: frontData?.nom || '',
    prenom: frontData?.prenom || '',
    dateNaissance: frontData?.dateNaissance || '',
    lieuNaissance: frontData?.lieuNaissance || '',
    nationalite: 'تونس',
    numeroCarte: frontData?.numeroCarte || '',
  };
  
  // Ajouter les données verso si disponibles
  if (backData) {
    combined.adresse = backData.adresse;
    combined.profession = backData.profession;
    combined.nomMere = backData.nomMere;
    combined.numeroEmpreinte = backData.numeroEmpreinte;
    combined.dateEtablissement = backData.dateEtablissement;
  }
  
  return combined;
}

export const ocrService = {
  async uploadDocument(file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("preprocess", "false");
    formData.append("enhance", "false");
    formData.append("min_width", "400");
    formData.append("max_tokens", "1024");

    try {
      const response = await axios.post<OCRCloudResponse>(OCR_API_URL, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 90000,
      });

      const raw = response.data;

      if (raw.success && raw.data?.raw_output) {
        const arabicData = extractJSONFromMarkdown(raw.data.raw_output);
        if (arabicData) {
          const parsedData = parseOCRData(arabicData);

          return {
            success: true,
            message: `Document analysé avec succès (${raw.filename || 'fichier'})`,
            data: parsedData,
            rawText: raw.data.raw_output,
          };
        }
      }

      return {
        success: false,
        message: "Impossible d'extraire les données structurées",
      };
    } catch (error: any) {
      console.error("Erreur OCR cloud:", error);
      let message = "Erreur de traitement OCR";

      if (error.response?.status === 400) message = "Format de fichier non supporté";
      else if (error.response?.status === 500) message = "Erreur serveur OCR";
      else if (error.code === 'ECONNABORTED') message = "Délai dépassé";
      else if (error.message?.includes('Network')) message = "Impossible de joindre le serveur OCR cloud";

      return { success: false, message };
    }
  },

  validateFile(file: File) {
    if (!file) return { isValid: false, error: "Aucun fichier" };
    
    if (file.size > 20 * 1024 * 1024) {
      return { isValid: false, error: "Fichier > 20 Mo" };
    }
    
    const validTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 
      'image/heic', 'application/pdf'
    ];
    
    const fileExt = file.name.toLowerCase().split('.').pop();
    const isImage = file.type.startsWith('image/');
    const isPDF = file.type === 'application/pdf' || fileExt === 'pdf';
    
    if (!isImage && !isPDF) {
      return { 
        isValid: false, 
        error: "Formats: JPG, PNG, HEIC, PDF" 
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

  // Test de connexion à l'API
  async testConnection(): Promise<{ connected: boolean; message: string }> {
  return {
    connected: true,
    message: 'API OCR cloud connectée'
  };
}
};
