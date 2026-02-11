import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { jsPDF } from "jspdf";
import {
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  FileText,
  Camera,
  User,
  CreditCard,
  Shield,
  X,
  Upload,
  Loader2,
  Server
} from 'lucide-react';
import { ocrService, OCRResponseData, IdentityFormData, UploadResponse ,combineFrontAndBackData} from '../../../api/ocrService';
import STBForm from './STBForm';
import FormulaireATB from './FormulaireATB';

type IdentityCardData = OCRResponseData;

// ─── OCRScanner Component ───────────────────────────────────────────────────
// ─── OCRScanner Component (REPLACE your current OCRScanner with this) ───
const OCRScanner: React.FC<{
  onUploadComplete: (response: UploadResponse) => void;
  apiStatus: 'checking' | 'connected' | 'error';
  side: 'recto' | 'verso';
}> = ({ onUploadComplete, apiStatus, side }) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // per-side storage (minimal change)
  const [sideFiles, setSideFiles] = useState<{ recto?: File; verso?: File }>({});
  const [sidePreviews, setSidePreviews] = useState<{ recto?: string; verso?: string }>({});

  const [progress, setProgress] = useState(0);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const processFileUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    setProgress(0);

    const progressInterval = setInterval(() => {
      setProgress(prev => Math.min(prev + 15, 85));
    }, 300);

    try {
      const result: UploadResponse = await ocrService.uploadDocument(file);
      setProgress(100);
      onUploadComplete(result);
    } catch (err: any) {
      setError(err.message || "Une erreur inattendue s'est produite");
    } finally {
      clearInterval(progressInterval);
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
      }, 400);
    }
  };

  const handleFileSelect = async (file: File) => {
    const validation = ocrService.validateFile(file);
    if (!validation.isValid) {
      setError(validation.error);
      return;
    }

    // store file for the current side (recto/verso) — don't override the other side
    setSideFiles(prev => ({ ...prev, [side]: file }));
    setError(null);

    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setSidePreviews(prev => ({ ...prev, [side]: url }));
    }

    await processFileUpload(file);
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await handleFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) await handleFileSelect(file);
  };

  // Retry should clear only the current side (keep the other side intact)
  const handleRetry = () => {
    setSideFiles(prev => {
      const copy = { ...prev };
      delete copy[side];
      return copy;
    });
    if (sidePreviews[side]) {
      try { URL.revokeObjectURL(sidePreviews[side] as string); } catch {}
    }
    setSidePreviews(prev => {
      const copy = { ...prev };
      delete copy[side];
      return copy;
    });
    setError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isDisabled = uploading || apiStatus === 'checking';

  // helper to get the other side name (for text/UX)
  const otherSide = side === 'recto' ? 'verso' : 'recto';

  return (
      <div className="space-y-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4 px-4 py-2 rounded-full bg-gradient-to-r from-blue-50 to-cyan-50 text-blue-700 border border-blue-200">
            <Shield className="w-4 h-4" />
            <span className="text-sm font-medium">Service OCR sécurisé</span>
          </div>

          <h3 className="text-2xl font-semibold text-gray-900 mb-2">
            Scan du {side} de votre carte d'identité
          </h3>
          <p className="text-gray-600 max-w-md mx-auto">
            Téléchargez une photo claire de votre carte d'identité
          </p>
        </div>

        {/* ======= Show existing previews for recto & verso (if present) ======= */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sideFiles.recto && (
              <div className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-28 h-20 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
                  {sidePreviews.recto ? (
                      <img
                          src={sidePreviews.recto}
                          alt="Recto preview"
                          className="w-full h-full object-contain"
                          onLoad={() => {
                            try { URL.revokeObjectURL(sidePreviews.recto as string); } catch {}
                          }}
                      />
                  ) : (
                      <FileText className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="font-medium text-gray-800 truncate">{sideFiles.recto.name}</div>
                  <div className="text-sm text-gray-500">Recto (face avant)</div>
                </div>
                {/* allow clearing recto preview from scanner if needed */}
                <button
                    onClick={() => {
                      // clear recto (use existing retry logic but explicit)
                      setSideFiles(prev => { const c = {...prev}; delete c.recto; return c; });
                      if (sidePreviews.recto) {
                        try { URL.revokeObjectURL(sidePreviews.recto); } catch {}
                      }
                      setSidePreviews(prev => { const c = {...prev}; delete c.recto; return c; });
                    }}
                    className="p-2 hover:bg-gray-100 rounded-lg transition"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
          )}

          {sideFiles.verso && (
              <div className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-28 h-20 bg-gray-50 rounded overflow-hidden flex items-center justify-center border">
                  {sidePreviews.verso ? (
                      <img
                          src={sidePreviews.verso}
                          alt="Verso preview"
                          className="w-full h-full object-contain"
                          onLoad={() => {
                            try { URL.revokeObjectURL(sidePreviews.verso as string); } catch {}
                          }}
                      />
                  ) : (
                      <FileText className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="font-medium text-gray-800 truncate">{sideFiles.verso.name}</div>
                  <div className="text-sm text-gray-500">Verso (face arrière)</div>
                </div>
                <button
                    onClick={() => {
                      setSideFiles(prev => { const c = {...prev}; delete c.verso; return c; });
                      if (sidePreviews.verso) {
                        try { URL.revokeObjectURL(sidePreviews.verso); } catch {}
                      }
                      setSidePreviews(prev => { const c = {...prev}; delete c.verso; return c; });
                    }}
                    className="p-2 hover:bg-gray-100 rounded-lg transition"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
          )}
        </div>

        {/* ================= UPLOAD AREA (ALWAYS AVAILABLE) ================= */}
        <div
            className={`relative p-8 bg-gradient-to-br from-white to-blue-50 border-2 border-dashed rounded-2xl transition-all duration-300 ${
                dragOver ? 'border-blue-500 bg-blue-50 scale-[1.02] shadow-lg' : 'border-gray-300 hover:border-blue-400 hover:shadow-md'
            } ${isDisabled ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
            onClick={() => !isDisabled && fileInputRef.current?.click()}
            onDragOver={!isDisabled ? handleDragOver : undefined}
            onDragLeave={!isDisabled ? handleDragLeave : undefined}
            onDrop={!isDisabled ? handleDrop : undefined}
        >
          <div className="flex flex-col items-center justify-center gap-6">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${dragOver ? 'bg-blue-100 scale-110' : 'bg-blue-50'}`}>
              {uploading ? (
                  <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
              ) : apiStatus === 'checking' ? (
                  <Server className="w-12 h-12 text-blue-600" />
              ) : (
                  <Camera className="w-12 h-12 text-blue-600" />
              )}
            </div>

            <div className="text-center">
              <h4 className="font-semibold text-xl text-gray-800 mb-2">
                {/* UX: if current side already has one file -> prompt to add the other face,
                  otherwise default instruction */}
                { (sideFiles.recto || sideFiles.verso) && !(sideFiles.recto && sideFiles.verso)
                    ? `Ajouter l’autre face`
                    : 'Cliquez ou déposez votre fichier'
                }
              </h4>
              <p className="text-gray-600 mb-3">
                {apiStatus === 'connected'
                    ? 'Glissez-déposez votre fichier ici ou cliquez pour parcourir'
                    : 'Attente de la connexion API...'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 text-sm text-gray-500">
                <span className="px-2 py-1 bg-gray-100 rounded-full">Max 20MB</span>
                <span className="px-2 py-1 bg-gray-100 rounded-full">JPG, PNG, PDF</span>
              </div>
            </div>

            <button
                className={`px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2 ${
                    isDisabled
                        ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                        : 'bg-gradient-to-r from-blue-600 to-blue-600 text-white hover:shadow-md'
                }`}
                disabled={isDisabled}
            >
              {uploading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Traitement...
                  </>
              ) : (
                  <>
                    <Upload className="w-5 h-5" />
                    Parcourir les fichiers
                  </>
              )}
            </button>
          </div>

          <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,.heic"
              className="hidden"
              onChange={handleFileInput}
              disabled={isDisabled}
          />

          {dragOver && (
              <div className="absolute inset-0 bg-blue-500/5 rounded-2xl flex items-center justify-center">
                <div className="bg-white/90 backdrop-blur-sm p-4 rounded-lg shadow-lg animate-pulse">
                  <p className="text-blue-600 font-medium">Déposez votre fichier ici</p>
                </div>
              </div>
          )}
        </div>

        {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-center animate-fadeIn">
              <div className="flex flex-col gap-2">
                <p className="font-medium">{error}</p>
                {error.includes('CORS') && (
                    <div className="text-sm text-red-600 mt-2 p-2 bg-red-100 rounded">
                      <p className="font-medium">Solution rapide :</p>
                      <ul className="text-left list-disc pl-4 mt-1 space-y-1">
                        <li>Installez l'extension "Allow CORS" sur Chrome/Firefox</li>
                        <li>Démarrez le serveur FastAPI : <code>uvicorn src.ocr.main:app --reload</code></li>
                        <li>Vérifiez l'URL : http://localhost:8000</li>
                      </ul>
                    </div>
                )}
              </div>
            </div>
        )}
      </div>
  );
};

// ─── IdentityForm Component ─────────────────────────────────────────────────
const IdentityForm: React.FC<{
  initialData?: Partial<IdentityFormData>;
  onSubmit: (data: IdentityFormData) => void;
  onBack?: () => void;
}> = ({ initialData, onSubmit, onBack }) => {
  const [formData, setFormData] = useState<IdentityFormData>({
    nom: '',
    prenom: '',
    dateNaissance: '',
    lieuNaissance: '',
    nationalite: 'تونس',
    numeroCarte: '',
    adresse: '',
    profession: '',
    nomMere: '',
    numeroEmpreinte: '',
    dateEtablissement: '',
  });

  const downloadPDF = async () => {
    if (!formData) return;

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;

    try {
      const logoImg = new Image();
      logoImg.crossOrigin = "anonymous";
      logoImg.src = "/MSAI.png";

      await new Promise<void>((resolve) => {
        logoImg.onload = () => {
          try {
            const logoHeightMM = 6;
            const aspect = (logoImg.naturalWidth || logoImg.width) / (logoImg.naturalHeight || logoImg.height || 1);
            const logoWidthMM = logoHeightMM * aspect;

            const scale = 3;
            const canvas = document.createElement("canvas");
            canvas.width = Math.round((logoImg.naturalWidth || 300) * scale);
            canvas.height = Math.round((logoImg.naturalHeight || 150) * scale);
            const ctx = canvas.getContext("2d");
            if (ctx) ctx.drawImage(logoImg, 0, 0, canvas.width, canvas.height);

            const pngDataUrl = canvas.toDataURL("image/png");

            doc.setFontSize(9);
            doc.setTextColor(107, 114, 128);
            const copyrightText = "© Extrait généré par MindState AI - OCR Scanner";
            const textWidth = doc.getTextWidth(copyrightText);

            const spacing = 2;
            const totalWidth = logoWidthMM + spacing + textWidth;
            const groupX = (pageWidth - totalWidth) / 2;
            const groupYTop = 18;

            doc.addImage(pngDataUrl, "PNG", groupX, groupYTop, logoWidthMM, logoHeightMM);
            doc.text(copyrightText, groupX + logoWidthMM + spacing, groupYTop + (logoHeightMM * 0.7));
          } catch (e) {
            console.error("Logo error", e);
          }
          resolve();
        };
        logoImg.onerror = () => resolve();
      });
    } catch (e) { /* fallback */ }

    doc.setDrawColor(229, 231, 235);
    doc.line(margin, 35, pageWidth - margin, 35);

    const fieldLabels: Record<string, string> = {
      firstName: "Prénom",
      lastName: "Nom",
      birthDate: "Date de naissance",
      cin: "Numéro CIN",
      address: "Adresse",
      gender: "Genre",
    };

    const htmlContent = Object.entries(formData)
        .map(([key, value]) => {
          if (!value) return "";
          const label = fieldLabels[key] || key;
          return `
          <div style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
            <span style="font-weight: bold; color: #333; font-size: 14px;">${label} :</span>
            <span style="font-size: 16px; margin-left: 10px; color: #000;">${value}</span>
          </div>
        `;
        })
        .join("");

    const tempDiv = document.createElement("div");
    tempDiv.style.cssText = `
      position: absolute;
      left: -9999px;
      width: ${contentWidth * 3.78}px;
      font-family: 'Arial', sans-serif;
      padding: 40px;
      background: white;
      direction: ltr;
    `;

    tempDiv.innerHTML = `
      <h2 style="text-align:center; color: #9C49E4; margin-bottom: 30px;">Informations Extraites</h2>
      <div style="font-size: 14px; line-height: 1.6;">
        ${htmlContent}
      </div>
    `;

    document.body.appendChild(tempDiv);

    const html2canvas = (await import("html2canvas")).default;
    const canvas = await html2canvas(tempDiv, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
    });

    document.body.removeChild(tempDiv);

    const imgData = canvas.toDataURL("image/png");
    const imgWidth = contentWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    doc.addImage(imgData, "PNG", margin, 45, imgWidth, imgHeight);
    doc.save("Identity_Card_Data.pdf");
  };

  useEffect(() => {
    if (initialData) {
      console.log("Initial data reçu:", initialData);
      setFormData(prev => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="space-y-6">
          <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-cyan-100 rounded-lg flex items-center justify-center">
                <User className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-xl text-gray-800">Informations recto CIN</h3>
                <p className="text-gray-600 text-sm">Données extraites de la face avant</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Nom *</label>
                <input
                    type="text"
                    name="nom"
                    value={formData.nom}
                    onChange={handleChange}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    required
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Prénom *</label>
                <input
                    type="text"
                    name="prenom"
                    value={formData.prenom}
                    onChange={handleChange}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    required
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Date de naissance *</label>
                <input
                    type="text"
                    name="dateNaissance"
                    value={formData.dateNaissance}
                    onChange={handleChange}
                    placeholder="JJ/MM/AAAA"
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    required
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Lieu de naissance</label>
                <input
                    type="text"
                    name="lieuNaissance"
                    value={formData.lieuNaissance}
                    onChange={handleChange}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="block text-sm font-medium text-gray-700">Numéro de carte *</label>
                <input
                    type="text"
                    name="numeroCarte"
                    value={formData.numeroCarte}
                    onChange={handleChange}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    required
                />
              </div>
            </div>
          </div>

          {/* Section 2: Verso (affichée seulement si données présentes) */}
          {(formData.adresse || formData.profession || formData.nomMere || formData.numeroEmpreinte || formData.dateEtablissement) && (
              <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 bg-gradient-to-br from-green-100 to-emerald-100 rounded-lg flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-xl text-gray-800">Informations verso</h3>
                    <p className="text-gray-600 text-sm">Données extraites du verso</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {formData.adresse && (
                      <div className="space-y-2 md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Adresse</label>
                        <input
                            type="text"
                            name="adresse"
                            value={formData.adresse}
                            onChange={handleChange}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                        />
                      </div>
                  )}
                  {formData.profession && (
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-gray-700">Profession</label>
                        <input
                            type="text"
                            name="profession"
                            value={formData.profession}
                            onChange={handleChange}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                        />
                      </div>
                  )}
                  {formData.nomMere && (
                      <div className="space-y-2 md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Nom et prénom de la mère</label>
                        <input
                            type="text"
                            name="nomMere"
                            value={formData.nomMere}
                            onChange={handleChange}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                        />
                      </div>
                  )}
                  {formData.numeroEmpreinte && (
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-gray-700">Numéro d'empreinte</label>
                        <input
                            type="text"
                            name="numeroEmpreinte"
                            value={formData.numeroEmpreinte}
                            onChange={handleChange}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                        />
                      </div>
                  )}
                  {formData.dateEtablissement && (
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-gray-700">Date d'établissement</label>
                        <input
                            type="text"
                            name="dateEtablissement"
                            value={formData.dateEtablissement}
                            onChange={handleChange}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                        />
                      </div>
                  )}
                </div>
              </div>
          )}

          <div className="border border-gray-200 rounded-2xl p-6 bg-white shadow-sm">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Nationalité *</label>
              <input
                  type="text"
                  name="nationalite"
                  value={formData.nationalite}
                  readOnly
                  className="w-full p-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-4 pt-8 border-t border-gray-200">
          <button
              type="button"
              onClick={onBack}
              className="px-8 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium transition-colors hover:border-gray-400"
          >
            Annuler
          </button>
          <button
              onClick={downloadPDF}
              className="px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-600 shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-3 font-medium group"
              title="Télécharger en PDF"
              type="button"
          >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="group-hover:scale-110 transition-transform"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2 H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            <span>Télécharger PDF</span>
          </button>
        </div>
      </form>
  );
};

// ─── Page principale ────────────────────────────────────────────────────────
const OCRScannerPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [scannedData, setScannedData] = useState<IdentityCardData | null>(null);
  const [frontData, setFrontData] = useState<OCRResponseData | null>(null);
  const [backData, setBackData] = useState<OCRResponseData | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [apiMessage, setApiMessage] = useState<string>('');
  const [currentSide, setCurrentSide] = useState<'front' | 'back'>('front');

  const [frontDetectedSide, setFrontDetectedSide] = useState<'front' | 'back' | null>(null);
  const [backDetectedSide, setBackDetectedSide] = useState<'front' | 'back' | null>(null);


  const resetScan = () => {
    setFrontData(null);
    setBackData(null);
    setFrontDetectedSide(null);
    setBackDetectedSide(null);
    setScannedData(null);
    setShowForm(false);
    setCurrentSide('front');
  };


  // État pour la banque sélectionnée
  const [selectedBank, setSelectedBank] = useState<string | null>(null);

  useEffect(() => {
    const testApi = async () => {
      setApiStatus('checking');
      const result = await ocrService.testConnection();

      if (result.connected) {
        setApiStatus('connected');
        setApiMessage(result.message);
        console.log("✅ API OCR connectée avec succès");
      } else {
        setApiStatus('error');
        setApiMessage(result.message);
        console.warn(
            `⚠️ API OCR non accessible.\n` +
            `URL: ${import.meta.env.VITE_OCR_API_URL || 'http://localhost:8000/ocr/extract'}\n` +
            `Message: ${result.message}\n\n`
        );
      }
    };

    testApi();

    // Refresh connection status every 30 seconds
    const interval = setInterval(testApi, 30000);

    // Nettoyer localStorage au départ
    localStorage.removeItem('selectedBank');

    return () => clearInterval(interval);
  }, []);

  const handleUploadComplete = (response: UploadResponse) => {
    if (!response.success || !response.data) return;

    const data = response.data; // data.side === 'front' | 'back'
    setUploadMessage(response.message || null);
    const handleFileUploaded = (message?: string) => {
      setUploadMessage(message || null);
      setShowForm(true);

      // Récupérer la banque depuis localStorage
      const bank = localStorage.getItem('selectedBank');
      if (bank) {
        setSelectedBank(bank);
      }
    };

    // ----- 1) First upload: always occupy front slot (UI-first), but remember detected side
    if (!frontData && !backData) {
      setFrontData(data);
      setFrontDetectedSide((data.side as 'front' | 'back') ?? null);
      setCurrentSide('back'); // prompt for second image
      return;
    }

    // ----- 2) Second upload: occupy back slot and remember detected side
    if (frontData && !backData) {
      setBackData(data);
      setBackDetectedSide((data.side as 'front' | 'back') ?? null);

      // Now decide which stored object actually contains the FRONT fields and which contains the BACK fields,
      // based on OCR-detected sides for each slot.
      // frontData is the first-upload slot, data is the second-upload slot (we just set it as back slot).
      const slot1 = frontData;
      const det1 = frontDetectedSide; // could be 'front' or 'back'
      const slot2 = data;
      const det2 = data.side as 'front' | 'back';

      // Determine actual front & back sources (fallback to slot1/slot2)
      const actualFront = det1 === 'front' ? slot1 : (det2 === 'front' ? slot2 : slot1);
      const actualBack  = det1 === 'back'  ? slot1 : (det2 === 'back'  ? slot2 : slot2);

      const combined = combineFrontAndBackData(actualFront, actualBack);
      setScannedData(combined);
      setShowForm(true);
      return;
    }

    // If we still miss the other side, switch the UI to the missing side so the
    // user sees the upload area / button for the second image.
    if (data.side === 'front') {
      // front uploaded, prompt for back
      setCurrentSide('back');
    } else {
      // back uploaded, prompt for front (optional). Most flows don't need this,
      // but kept for completeness:
      setCurrentSide('front');
    }
  };


  const handleFormSubmit = (formData: IdentityFormData) => {
    console.log("Formulaire soumis:", formData);

    navigate('/bank-agent/chat', {
      state: {
        formData: {
          ...formData,
          source: 'ocr-scanner',
          timestamp: new Date().toISOString(),
          fileUploaded: !!scannedData,
          ocrData: scannedData,
          uploadMessage,
          apiStatus,
          bank: selectedBank || 'Générique'
        }
      }
    });
  };

  // Composant pour l'indicateur de statut API
  const ApiStatusIndicator = () => {
    return (
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
            apiStatus === 'connected'
                ? 'bg-green-100 text-green-700 border border-green-200'
                : apiStatus === 'error'
                    ? 'bg-yellow-100 text-yellow-700 border border-yellow-200'
                    : 'bg-blue-100 text-blue-700 border border-blue-200'
        }`}>
          <div className={`w-2 h-2 rounded-full ${
              apiStatus === 'connected' ? 'bg-green-500'
                  : apiStatus === 'error' ? 'bg-yellow-500'
                      : 'bg-blue-500 animate-pulse'
          }`}></div>
          <span className="font-medium">
          {apiStatus === 'connected' ? 'API Connectée'
              : apiStatus === 'error' ? 'Mode Local (CORS)'
                  : 'Connexion...'}
        </span>
        </div>
    );
  };

  return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        {/* Header */}
        <div className="w-full px-4 py-4">
          <div className="flex items-center justify-between">
            <button
                onClick={() => {
                  if (showForm) {
                    // 👇 FULL reset when leaving the form
                    resetScan();
                    return;
                  }

                  if (currentSide === 'front') {
                    navigate(-1);
                  } else {
                    setCurrentSide('front');
                  }
                }}
                className="group flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
              <span className="font-medium text-gray-700 group-hover:text-gray-900">
    Retour {showForm ? 'au scanner' : (currentSide === 'front' ? 'au chat' : 'à la face recto')}
  </span>
            </button>

          </div>
        </div>

        <main className="w-full px-0 py-8">
          {!showForm ? (
              <div className="space-y-8 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 mx-0">
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-8">
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900">Scanner votre document</h2>
                        <p className="text-gray-600">Étape 1 - Capture de votre carte d'identité</p>
                      </div>

                      {/* Section logos des banques */}
                      <div className="flex items-center gap-6 border-l border-gray-300 pl-8">
                        <span className="text-sm text-gray-500 font-medium">Partenaires :</span>
                        <div className="flex items-center gap-4">
                          {/* Logo STB - Bouton cliquable */}
                          <button
                              onClick={() => {
                                localStorage.setItem('selectedBank', 'stb');
                                setSelectedBank('stb');
                                if (showForm) {
                                  setShowForm(true);
                                }
                              }}
                              className={`group transition-all hover:scale-105 focus:outline-none ${
                                  selectedBank === 'stb' ? 'ring-2 ring-blue-500 ring-offset-2' : ''
                              }`}
                              title="STB - Société Tunisienne de Banque"
                          >
                            <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                              <img
                                  src="/stb.jpg"
                                  alt="STB"
                                  className="w-full h-auto max-h-12 object-contain"
                              />
                            </div>
                          </button>

                          {/* Logo BH - Bouton cliquable */}
                          <button
                              onClick={() => {
                                localStorage.setItem('selectedBank', 'bh');
                                setSelectedBank('bh');
                                if (showForm) {
                                  setShowForm(true);
                                }
                              }}
                              className={`group transition-all hover:scale-105 focus:outline-none ${
                                  selectedBank === 'bh' ? 'ring-2 ring-green-500 ring-offset-2' : ''
                              }`}
                              title="BH - Banque de l'Habitat"
                          >
                            <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                              <img
                                  src="/BH_BANK.png"
                                  alt="BH"
                                  className="w-full h-auto max-h-12 object-contain"
                              />
                            </div>
                          </button>

                          {/* Logo ATB - Bouton cliquable */}
                          <button
                              onClick={() => {
                                localStorage.setItem('selectedBank', 'atb');
                                setSelectedBank('atb');
                                if (showForm) {
                                  setShowForm(true);
                                }
                              }}
                              className={`group transition-all hover:scale-105 focus:outline-none ${
                                  selectedBank === 'atb' ? 'ring-2 ring-purple-500 ring-offset-2' : ''
                              }`}
                              title="ATB - Arab Tunisian Bank"
                          >
                            <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center border border-gray-200 shadow-sm p-2 hover:shadow-lg transition-all">
                              <img
                                  src="/atb.png"
                                  alt="ATB"
                                  className="w-full h-auto max-h-12 object-contain"
                              />
                            </div>
                          </button>

                          {/* Bouton "Aucune banque" */}
                          <button
                              onClick={() => {
                                localStorage.removeItem('selectedBank');
                                setSelectedBank(null);
                                if (showForm) {
                                  setShowForm(true);
                                }
                              }}
                              className={`text-sm px-3 py-1 rounded-lg transition-colors ${
                                  selectedBank === null
                                      ? 'bg-gray-100 text-gray-700 border border-gray-300'
                                      : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                              }`}
                              title="Formulaire générique"
                          >
                            Générique
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-2 bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-800 rounded-full text-sm font-medium border border-blue-200">
                      Étape {currentSide === 'front' ? '1' : '2'}/3
                    </div>
                  </div>

                  {/* Indicateur de banque sélectionnée */}
                  {selectedBank && (
                      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center p-2 border border-blue-300">
                              <img
                                  src={
                                    selectedBank === 'stb' ? '/stb.jpg' :
                                        selectedBank === 'bh' ? '/BH_BANK.png' :
                                            selectedBank === 'atb' ? '/atb.png' : '/bank-generic.png'
                                  }
                                  alt={selectedBank}
                                  className="w-full h-full object-contain"
                              />
                            </div>
                            <div>
                              <p className="font-medium text-blue-800">
                                {selectedBank === 'stb' ? 'Société Tunisienne de Banque (STB)' :
                                    selectedBank === 'bh' ? 'Banque de l\'Habitat (BH)' :
                                        selectedBank === 'atb' ? 'Arab Tunisian Bank (ATB)' : 'Banque générique'}
                              </p>
                              <p className="text-sm text-blue-600">
                                {selectedBank === 'stb'
                                    ? 'Formulaire spécifique STB avec champs optimisés'
                                    : selectedBank === 'atb'
                                        ? 'Formulaire spécifique ATB avec champs optimisés'
                                        : 'Formulaire standard'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                  )}

                  <OCRScanner

                      onUploadComplete={handleUploadComplete}
                      apiStatus={apiStatus}
                      side={currentSide === 'front' ? 'recto' : 'verso'}
                  />
                </div>
              </div>
          ) : (
              <div className="animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 mx-0">
                  {/* Bouton retour */}
                  <div className="mb-4">
                    <button
                        type="button"
                        onClick={() => {
                          setShowForm(false);
                          setScannedData(null);
                          setUploadMessage(null);
                          setSelectedBank(null);
                          localStorage.removeItem('selectedBank');
                        }}
                        className="group flex items-center gap-2 text-blue-600 hover:text-blue-800 transition-colors text-sm font-medium"
                    >
                      <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                      <span>Retour au scanner</span>
                    </button>
                  </div>

                  {/* En-tête principal */}
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">Vérification des informations</h2>
                      <p className="text-gray-600">Étape 2 - Finalisez et validez vos informations</p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="px-4 py-2 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 rounded-full text-sm font-medium border border-green-200">
                        Étape 3/3
                      </div>
                      <ApiStatusIndicator />
                    </div>
                  </div>

                  {/* Badge de banque sélectionnée */}
                  {selectedBank && (
                      <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center p-2 border border-blue-300 shadow-sm">
                              <img
                                  src={
                                    selectedBank === 'stb' ? '/stb.jpg' :
                                        selectedBank === 'bh' ? '/BH_BANK.png' :
                                            selectedBank === 'atb' ? '/atb.png' : '/bank-generic.png'
                                  }
                                  alt={selectedBank}
                                  className="w-full h-full object-contain"
                              />
                            </div>
                            <div>
                              <p className="font-bold text-blue-900">
                                {selectedBank === 'stb' ? 'FORMULAIRE STB' :
                                    selectedBank === 'bh' ? 'FORMULAIRE BH' :
                                        selectedBank === 'atb' ? 'FORMULAIRE ATB' : 'FORMULAIRE GÉNÉRIQUE'}
                              </p>
                              <p className="text-sm text-blue-700">
                                {selectedBank === 'stb'
                                    ? 'Formulaire spécifique Société Tunisienne de Banque'
                                    : selectedBank === 'atb'
                                        ? 'Formulaire spécifique Arab Tunisian Bank'
                                        : 'Formulaire standard'}
                              </p>
                            </div>
                          </div>
                          <button
                              onClick={() => {
                                setSelectedBank(null);
                                localStorage.removeItem('selectedBank');
                              }}
                              className="text-blue-600 hover:text-blue-800 text-sm font-medium px-3 py-1 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            Changer
                          </button>
                        </div>
                      </div>
                  )}

                  {/* Données OCR extraites */}
                  {scannedData ? (
                      <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6">
                        <div className="flex items-center gap-3 mb-4">
                          <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
                          <div className="flex-1">
                            <h4 className="font-semibold text-green-800">
                              Données extraites par OCR
                            </h4>
                            <p className="text-sm text-green-700">
                              Vérifiez et complétez si nécessaire
                            </p>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-3 text-sm">
                            {scannedData.nom && (
                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                  <span className="text-gray-600">Nom:</span> {scannedData.nom}
                                </div>
                            )}
                            {scannedData.prenom && (
                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                  <span className="text-gray-600">Prénom:</span> {scannedData.prenom}
                                </div>
                            )}
                            {scannedData.numeroCarte && (
                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                  <span className="text-gray-600">N° Carte:</span> {scannedData.numeroCarte}
                                </div>
                            )}
                            {scannedData.dateNaissance && (
                                <div className="bg-white/70 p-2 rounded border border-green-100">
                                  <span className="text-gray-600">Naissance:</span> {scannedData.dateNaissance}
                                </div>
                            )}
                          </div>

                          {(scannedData.adresse || scannedData.profession || scannedData.nomMere || scannedData.numeroEmpreinte || scannedData.dateEtablissement) && (
                              <div className="grid grid-cols-2 gap-3 text-sm mt-3">
                                {scannedData.adresse && (
                                    <div className="bg-white/70 p-2 rounded border border-green-100">
                                      <span className="text-gray-600">Adresse:</span> {scannedData.adresse}
                                    </div>
                                )}
                                {scannedData.profession && (
                                    <div className="bg-white/70 p-2 rounded border border-green-100">
                                      <span className="text-gray-600">Profession:</span> {scannedData.profession}
                                    </div>
                                )}
                                {scannedData.nomMere && (
                                    <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                                      <span className="text-gray-600">Nom mère:</span> {scannedData.nomMere}
                                    </div>
                                )}
                                {scannedData.dateEtablissement && (
                                    <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                                      <span className="text-gray-600">Date établissement:</span> {scannedData.dateEtablissement}
                                    </div>
                                )}
                                {scannedData.numeroEmpreinte && (
                                    <div className="bg-white/70 p-2 rounded border border-green-100 col-span-2">
                                      <span className="text-gray-600">Numéro empreinte:</span> {scannedData.numeroEmpreinte}
                                    </div>
                                )}
                              </div>
                          )}

                          {uploadMessage && (
                              <div className="mt-4 p-3 bg-white/80 rounded-lg border border-green-100">
                                <p className="text-sm text-gray-700">{uploadMessage}</p>
                              </div>
                          )}
                        </div>
                      </div>
                  ) : (
                      <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-6 mb-6">
                        <div className="flex items-center gap-3">
                          <AlertCircle className="w-6 h-6 text-blue-600 flex-shrink-0" />
                          <div>
                            <p className="text-blue-800 font-medium">Mode manuel</p>
                            <p className="text-sm text-blue-700">
                              Veuillez remplir les champs ci-dessous
                            </p>
                          </div>
                        </div>

                        {uploadMessage && (
                            <div className="mt-4 p-3 bg-white/80 rounded-lg border border-blue-100">
                              <p className="text-sm text-gray-700">{uploadMessage}</p>
                            </div>
                        )}
                      </div>
                  )}

                  {/* Formulaire conditionnel */}
                  {selectedBank === 'stb' ? (
                      <STBForm
                          scannedData={scannedData}
                          initialData={scannedData ? ocrService.transformToFormData(scannedData) : undefined}
                          onSubmit={(data) => {
                            console.log("Formulaire STB soumis:", data);
                            navigate('/bank-agent/chat', {
                              state: {
                                formData: {
                                  ...data,
                                  bank: 'STB',
                                  source: 'ocr-scanner',
                                  timestamp: new Date().toISOString(),
                                  fileUploaded: !!scannedData,
                                  ocrData: scannedData,
                                  uploadMessage,
                                  apiStatus
                                }
                              }
                            });
                            localStorage.removeItem('selectedBank');
                            setSelectedBank(null);
                          }}
                          onBack={() => {
                            setShowForm(false);
                            setScannedData(null);
                            setUploadMessage(null);
                            setSelectedBank(null);
                            localStorage.removeItem('selectedBank');
                          }}
                      />
                  ) : selectedBank === 'atb' ? (
                      <FormulaireATB
                          scannedData={scannedData}
                          initialData={scannedData ? ocrService.transformToFormData(scannedData) : undefined}
                          onSubmit={(data) => {
                            console.log("Formulaire ATB soumis:", data);
                            navigate('/bank-agent/chat', {
                              state: {
                                formData: {
                                  ...data,
                                  bank: 'ATB',
                                  source: 'ocr-scanner',
                                  timestamp: new Date().toISOString(),
                                  fileUploaded: !!scannedData,
                                  ocrData: scannedData,
                                  uploadMessage,
                                  apiStatus
                                }
                              }
                            });
                            localStorage.removeItem('selectedBank');
                            setSelectedBank(null);
                          }}
                          onBack={() => {
                            setShowForm(false);
                            setScannedData(null);
                            setUploadMessage(null);
                            setSelectedBank(null);
                            localStorage.removeItem('selectedBank');
                          }}
                      />
                  ) : (
                      <IdentityForm
                          initialData={scannedData ?
                              ocrService.transformToFormData(scannedData)
                              : undefined}
                          onSubmit={handleFormSubmit}
                          onBack={() => {
                            setShowForm(false);
                            setScannedData(null);
                            setUploadMessage(null);
                            setSelectedBank(null);
                            localStorage.removeItem('selectedBank');
                          }}
                      />
                  )}
                </div>
              </div>
          )}
        </main>
      </div>
  );
};

export default OCRScannerPage;