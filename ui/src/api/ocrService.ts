import axios from 'axios';

const OCR_API_URL = import.meta.env.VITE_OCR_API_URL || 'http://localhost:8000/ocr/extract';

export interface OCRRawResponse {
  success: boolean;
  filename: string;
  total_pages: number;
  pages: Array<{
    page_number: number;
    text: string;  // Contient le raw_output markdown
  }>;
  processing_time_seconds: number;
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
  // Recto (toujours présent)
  nom: string;
  prenom: string;
  dateNaissance: string;
  lieuNaissance: string;
  nationalite: string;
  numeroCarte: string;
  
  // Verso (optionnel)
  adresse?: string;
  profession?: string;
  nomMere?: string;
  numeroEmpreinte?: string;
  dateEtablissement?: string;
}

export interface UploadResponse {
  success: boolean;
  message: string;
  data?: OCRResponseData;
  rawText?: string; // Pour debug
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
function combineFrontAndBackData(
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
    
    // Prompt optimisé pour votre modèle
    const prompt = `You are an OCR system for Tunisian identity documents.
Extract ALL visible information from the document.
Return a JSON object with ALL fields you can read.
Use these Arabic keys when available:
- For front side: "side": "front", "رقم البطاقة", "اللقب", "الاسم", "تاريخ الولادة", "مكانها"
- For back side: "side": "back", "اسم ولقب الأم", "المهنة", "العنوان", "رقم البصمة", "تاريخ الإنجاز"
Return ONLY valid JSON inside \`\`\`json \`\`\` markdown blocks.`;
    
    formData.append("prompt", prompt);
    formData.append("max_new_tokens", "400");

    try {
      console.log("Envoi du fichier à l'API OCR:", file.name);
      
      const response = await axios.post<OCRRawResponse>(OCR_API_URL, formData, {
        headers: { 
          "Content-Type": "multipart/form-data",
          "Accept": "application/json"
        },
        timeout: 90000, // 90 secondes
      });

      const raw = response.data;
      console.log("Réponse API complète:", raw);
      
      if (raw.success && raw.pages?.length) {
        const frontData: OCRResponseData[] = [];
        const backData: OCRResponseData[] = [];
        
        // Parser chaque page
        raw.pages.forEach((page, index) => {
          console.log(`Page ${index + 1} texte:`, page.text);
          
          const arabicData = extractJSONFromMarkdown(page.text);
          if (arabicData) {
            console.log(`Page ${index + 1} JSON parsé:`, arabicData);
            
            const parsedData = parseOCRData(arabicData);
            if (arabicData.side === 'front') {
              frontData.push(parsedData);
            } else if (arabicData.side === 'back') {
              backData.push(parsedData);
            } else {
              // Si pas de side spécifié, considérer comme recto
              frontData.push(parsedData);
            }
          }
        });
        
        // Combiner les données
        const finalData = combineFrontAndBackData(
          frontData[0],  // Prendre le premier recto
          backData[0]    // Prendre le premier verso
        );
        
        console.log("Données finales combinées:", finalData);
        
        // Vérifier si on a les infos essentielles
        const hasEssentialInfo = finalData.nom && finalData.prenom && finalData.numeroCarte;
        
        return {
          success: true,
          message: `Document analysé - ${raw.total_pages} page(s) en ${raw.processing_time_seconds}s`,
          data: hasEssentialInfo ? finalData : undefined,
          rawText: raw.pages.map(p => p.text).join('\n---\n')
        };
      }
      
      return {
        success: false,
        message: "Réponse API incomplète",
      };
      
    } catch (error: any) {
      console.error("Erreur OCR détaillée:", error);
      
      let errorMessage = "Erreur de traitement OCR";
      
      if (error.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      } else if (error.response?.status === 400) {
        errorMessage = "Format de fichier non supporté";
      } else if (error.response?.status === 500) {
        errorMessage = "Erreur serveur OCR";
      } else if (error.code === 'ECONNABORTED') {
        errorMessage = "Temps d'attente dépassé";
      } else if (error.message?.includes('Network Error')) {
        errorMessage = "Serveur OCR inaccessible. Vérifiez:\n• Serveur démarré\n• Extension CORS\n• URL: http://localhost:8000";
      }
      
      return {
        success: false,
        message: errorMessage
      };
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
    };
  },

  // Test de connexion à l'API
  async testConnection(): Promise<{ connected: boolean; message: string }> {
    try {
      const response = await axios.get(
        OCR_API_URL.replace('/ocr/extract', '/health'),
        { timeout: 5000 }
      );
      
      return {
        connected: response.data?.status === 'healthy',
        message: response.data?.status === 'healthy' 
          ? 'API OCR connectée' 
          : 'API répond mais pas healthy'
      };
    } catch (error: any) {
      return {
        connected: false,
        message: 'API OCR inaccessible'
      };
    }
  }
};