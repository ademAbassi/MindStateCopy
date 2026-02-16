import React, { useState, useEffect, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import {
    FileSignature,
    Eraser,
    PenTool,
    Trash2,
    Save,
    Upload,
    CheckCircle,
    AlertCircle
} from 'lucide-react';

// ─── Types STB ───────────────────────────────────────────────────────────
interface STBFormData {
    // === PARTIE RÉSERVÉE À LA BANQUE ===
    agence: string;
    codeAgence: string;
    rib: string[]; // 20 cases individuelles
    numeroCompte: string;
    dateOuverture: string;
    typeCompte: string;
    natureCompte: string;
    devise: string;

    // === 1. INFORMATIONS PERSONNELLES ===
    nom: string;
    prenom: string;
    dateNaissance: string;
    lieuNaissance: string;
    nationalite: string;
    sexe: 'M' | 'F' | '';
    situationFamiliale: string;
    numeroPiece: string;
    dateDelivrance: string;
    lieuDelivrance: string;
    dateExpiration: string;

    // === 2. ADRESSE ET COORDONNÉES ===
    adresse: string;
    ville: string;
    codePostal: string;
    gouvernorat: string;
    telephone: string;
    mobile: string;
    email: string;

    // === 3. INFORMATIONS PROFESSIONNELLES ===
    profession: string;
    secteurActivite: string;
    employeur: string;
    adresseEmployeur: string;
    telephoneProfessionnel: string;
    revenusMensuels: string;

    // === 4. INFORMATIONS COMPLÉMENTAIRES ===
    statut: 'Résident' | 'Non Résident' | '';
    paysResidenceFiscale: string;
    autresComptes: 'Oui' | 'Non' | '';
    autresComptesPrecisions: string;
    objetOuverture: string;

    // === 5. SPÉCIMEN DE SIGNATURE ===
    signature: File | null;
}

interface STBFormProps {
    initialData?: Partial<STBFormData>;
    scannedData?: any;
    translations?: {
        french?: Partial<STBFormData>;
        arabic?: Partial<STBFormData>;
    };
    autoFilledFields?: string[];
    onSubmit: (data: STBFormData) => void;
    onBack: () => void;
}

// ─── SignaturePad Component ─────────────────────────────────────────────
interface SignaturePadProps {
    onSignatureChange: (signatureDataUrl: string | null) => void;
    initialSignature?: string | null;
}

const SignaturePad: React.FC<SignaturePadProps> = ({ onSignatureChange, initialSignature }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [penSize, setPenSize] = useState(3);
    const [penColor, setPenColor] = useState('#000000');
    const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
    const [hasSignature, setHasSignature] = useState(false);

    const isInitialized = useRef(false);
    const rafId = useRef<number>();
    const points = useRef<{ x: number; y: number }[]>([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || isInitialized.current) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const container = containerRef.current;
        if (container) {
            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;
        } else {
            canvas.width = 600;
            canvas.height = 200;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = penColor;
        ctx.lineWidth = penSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (initialSignature) {
            const img = new Image();
            img.onload = () => {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                setHasSignature(true);
                onSignatureChange(initialSignature);
            };
            img.src = initialSignature;
        }

        isInitialized.current = true;
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
        ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
    }, [penColor, penSize, tool]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        let resizeTimeout: NodeJS.Timeout;

        const resizeCanvas = () => {
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;

            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
            ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.putImageData(imageData, 0, 0);
        };

        const handleResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(resizeCanvas, 100);
        };

        window.addEventListener('resize', handleResize);

        const resizeObserver = new ResizeObserver(() => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(resizeCanvas, 100);
        });

        resizeObserver.observe(container);

        return () => {
            window.removeEventListener('resize', handleResize);
            resizeObserver.disconnect();
            clearTimeout(resizeTimeout);
        };
    }, [penColor, penSize, tool]);

    const drawPoint = useCallback((x: number, y: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        points.current.push({ x, y });

        if (points.current.length < 3) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y);
            ctx.stroke();
            return;
        }

        const p1 = points.current[points.current.length - 3];
        const p2 = points.current[points.current.length - 2];
        const p3 = points.current[points.current.length - 1];

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(p2.x, p2.y, p3.x, p3.y);
        ctx.stroke();
    }, []);

    const startDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        e.preventDefault();

        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        let clientX: number, clientY: number;

        if ('touches' in e) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }

        const x = clientX - rect.left;
        const y = clientY - rect.top;

        setIsDrawing(true);
        points.current = [{ x, y }];

        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
            ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
        }
    }, [penColor, penSize, tool]);

    const draw = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        if (!isDrawing) return;

        if (rafId.current) {
            cancelAnimationFrame(rafId.current);
        }

        rafId.current = requestAnimationFrame(() => {
            const canvas = canvasRef.current;
            if (!canvas) return;

            const rect = canvas.getBoundingClientRect();
            let clientX: number, clientY: number;

            if ('touches' in e) {
                clientX = e.touches[0].clientX;
                clientY = e.touches[0].clientY;
            } else {
                clientX = e.clientX;
                clientY = e.clientY;
            }

            const x = clientX - rect.left;
            const y = clientY - rect.top;

            const clampedX = Math.max(0, Math.min(canvas.width, x));
            const clampedY = Math.max(0, Math.min(canvas.height, y));

            drawPoint(clampedX, clampedY);
            setHasSignature(true);
        });
    }, [isDrawing, drawPoint]);

    const stopDrawing = useCallback(() => {
        if (isDrawing) {
            setIsDrawing(false);
            points.current = [];

            if (rafId.current) {
                cancelAnimationFrame(rafId.current);
            }

            const canvas = canvasRef.current;
            if (canvas) {
                const signatureDataUrl = canvas.toDataURL('image/png');
                onSignatureChange(signatureDataUrl);
            }
        }
    }, [isDrawing, onSignatureChange]);

    const clearCanvas = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
        ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;

        setHasSignature(false);
        onSignatureChange(null);
    };

    const handlePenColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setPenColor(e.target.value);
    };

    const handlePenSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setPenSize(parseInt(e.target.value));
    };

    const handleUploadSignature = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = canvasRef.current;
                if (!canvas) return;

                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                const ratio = Math.min(canvas.width / img.width, canvas.height / img.height) * 0.8;
                const width = img.width * ratio;
                const height = img.height * ratio;
                const x = (canvas.width - width) / 2;
                const y = (canvas.height - height) / 2;

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, x, y, width, height);

                setHasSignature(true);
                onSignatureChange(canvas.toDataURL('image/png'));
            };
            img.src = event.target?.result as string;
        };
        reader.readAsDataURL(file);
    };

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center gap-1 bg-white p-1 rounded-md shadow-sm">
                    <button
                        type="button"
                        onClick={() => setTool('pen')}
                        className={`p-2 rounded-md transition-colors ${
                            tool === 'pen'
                                ? 'bg-blue-100 text-blue-700 border-2 border-blue-500'
                                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
                        }`}
                        title="Stylo"
                    >
                        <PenTool className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setTool('eraser')}
                        className={`p-2 rounded-md transition-colors ${
                            tool === 'eraser'
                                ? 'bg-blue-100 text-blue-700 border-2 border-blue-500'
                                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
                        }`}
                        title="Gomme"
                    >
                        <Eraser className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex items-center gap-2 bg-white p-2 rounded-md shadow-sm border border-gray-200">
                    <label className="text-xs font-medium text-gray-600">Couleur:</label>
                    <input
                        type="color"
                        value={penColor}
                        onChange={handlePenColorChange}
                        className="w-8 h-8 rounded cursor-pointer"
                        disabled={tool === 'eraser'}
                    />
                </div>

                <div className="flex items-center gap-2 bg-white p-2 rounded-md shadow-sm border border-gray-200">
                    <label className="text-xs font-medium text-gray-600">Taille:</label>
                    <div className="flex items-center gap-2">
                        <input
                            type="range"
                            min="1"
                            max="20"
                            value={penSize}
                            onChange={handlePenSizeChange}
                            className="w-24 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                        />
                        <span className="text-xs font-mono w-8 px-2 py-1 bg-gray-100 rounded">
                            {penSize}px
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                    <button
                        type="button"
                        onClick={clearCanvas}
                        className="px-3 py-2 bg-red-50 text-red-700 rounded-md hover:bg-red-100 border border-red-200 flex items-center gap-1 text-sm"
                        title="Effacer"
                    >
                        <Trash2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Effacer</span>
                    </button>

                    <div className="relative">
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadSignature}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            id="signature-upload"
                        />
                        <label
                            htmlFor="signature-upload"
                            className="px-3 py-2 bg-blue-50 text-blue-700 rounded-md hover:bg-blue-100 border border-blue-200 flex items-center gap-1 text-sm cursor-pointer"
                        >
                            <Upload className="w-4 h-4" />
                            <span className="hidden sm:inline">Importer</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Signature area */}
            <div
                ref={containerRef}
                className="border-2 border-gray-300 rounded-lg overflow-hidden bg-white shadow-inner"
                style={{ height: '200px', width: '100%', position: 'relative' }}
            >
                <canvas
                    ref={canvasRef}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    onTouchCancel={stopDrawing}
                    className="absolute top-0 left-0 w-full h-full cursor-crosshair touch-none"
                    style={{ display: 'block' }}
                />
            </div>

            {/* Signature indicator */}
            <div className="flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-2">
                    {hasSignature ? (
                        <>
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            <span className="text-green-700">Signature enregistrée</span>
                        </>
                    ) : (
                        <>
                            <AlertCircle className="w-4 h-4 text-amber-600" />
                            <span className="text-amber-700">Dessinez votre signature</span>
                        </>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => {
                        const canvas = canvasRef.current;
                        if (canvas && hasSignature) {
                            const link = document.createElement('a');
                            link.download = 'signature.png';
                            link.href = canvas.toDataURL('image/png');
                            link.click();
                        }
                    }}
                    className="text-blue-600 hover:text-blue-800 flex items-center gap-1"
                    disabled={!hasSignature}
                >
                    <Save className="w-3 h-3" />
                    Sauvegarder
                </button>
            </div>
        </div>
    );
};

// ─── Validation ────────────────────────────────────────────────────────
const validateForm = (data: STBFormData) => {
    const newErrors: Partial<Record<keyof STBFormData, string>> = {};

    if (!data.nom?.trim()) {
        newErrors.nom = "Le nom est obligatoire";
    }

    if (!data.prenom?.trim()) {
        newErrors.prenom = "Le prénom est obligatoire";
    }

    if (!data.nationalite?.trim()) {
        newErrors.nationalite = "La nationalité est obligatoire";
    }

    if (!data.numeroPiece?.trim()) {
        newErrors.numeroPiece = "Le numéro de pièce d'identité est obligatoire";
    } else if (data.numeroPiece && !/^\d{8}$/.test(data.numeroPiece.trim())) {
        newErrors.numeroPiece = "Le numéro CIN doit contenir exactement 8 chiffres";
    }

    if (data.dateDelivrance && new Date(data.dateDelivrance) > new Date()) {
        newErrors.dateDelivrance = "La date de délivrance ne peut pas être dans le futur";
    }

    if (!data.adresse?.trim()) {
        newErrors.adresse = "L'adresse est obligatoire";
    }

    if (data.codePostal && !/^\d{4}$/.test(data.codePostal.trim())) {
        newErrors.codePostal = "Le code postal doit contenir 4 chiffres";
    }

    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
        newErrors.email = "L'adresse e-mail n'est pas valide";
    }

    if (!data.mobile?.trim()) {
        newErrors.mobile = "Le numéro de téléphone est obligatoire";
    } else if (!/^(\+216)?\d{8}$/.test(data.mobile.replace(/\s/g, ""))) {
        newErrors.mobile = "Format attendu : +216 suivi de 8 chiffres";
    }

    if (!data.signature) {
        newErrors.signature = "La signature est obligatoire";
    }

    return newErrors;
};

const getInitialFormData = (): STBFormData => ({
    agence: '',
    codeAgence: '',
    rib: Array(20).fill(''),
    numeroCompte: '',
    dateOuverture: '',
    typeCompte: 'Compte courant',
    natureCompte: 'Particulier',
    devise: 'TND',
    nom: '',
    prenom: '',
    dateNaissance: '',
    lieuNaissance: '',
    nationalite: 'Tunisienne',
    sexe: '',
    situationFamiliale: 'Célibataire',
    numeroPiece: '',
    dateDelivrance: '',
    lieuDelivrance: '',
    dateExpiration: '',
    adresse: '',
    ville: '',
    codePostal: '',
    gouvernorat: '',
    telephone: '',
    mobile: '',
    email: '',
    profession: '',
    secteurActivite: 'Privé',
    employeur: '',
    adresseEmployeur: '',
    telephoneProfessionnel: '',
    revenusMensuels: '',
    statut: '',
    paysResidenceFiscale: 'Tunisie',
    autresComptes: '',
    autresComptesPrecisions: '',
    objetOuverture: 'Gestion de salaire',
    signature: null,
});

/**
 * STB Form Component - Adapté du design BH avec extraction arabe
 */
export const STBForm: React.FC<STBFormProps> = ({
                                                    initialData,
                                                    scannedData,
                                                    translations,
                                                    autoFilledFields = [],
                                                    onSubmit,
                                                    onBack,
                                                }) => {
    const [formData, setFormData] = useState<STBFormData>(getInitialFormData);
    const [errors, setErrors] = useState<Partial<Record<keyof STBFormData, string>>>({});
    const [dataLanguage, setDataLanguage] = useState<"french" | "arabic">(
        translations?.french
            ? "french"
            : translations?.arabic
                ? "arabic"
                : "french",
    );
    const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const ribInputs = useRef<(HTMLInputElement | null)[]>([]);
    const formRef = useRef<HTMLDivElement>(null);
    const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);

    /**
     * Effet pour les données OCR - EXACTEMENT COMME DANS BH
     */
    useEffect(() => {
        console.log("📥 STBForm - Données reçues:", {
            scannedData,
            initialData,
            translations,
            dataLanguage
        });

        const next =
            dataLanguage === "arabic"
                ? translations?.arabic || translations?.french || initialData || scannedData
                : translations?.french || initialData || scannedData;

        if (next) {
            console.log("📥 Données appliquées (", dataLanguage, "):", next);

            const formatDateForInput = (dateStr: string): string => {
                if (!dateStr) return '';
                if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;
                if (dateStr.includes('/')) {
                    const parts = dateStr.split('/');
                    if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
                }
                return dateStr;
            };

            setFormData(prev => ({
                ...prev,
                ...next,
                // CORRECTION: Mapper correctement le numéro CIN
                numeroPiece: next.numeroCarte || next.cin || next.numeroPiece || prev.numeroPiece,
                dateNaissance: formatDateForInput(next.dateNaissance) || prev.dateNaissance,
                dateDelivrance: formatDateForInput(next.dateDelivrance) || prev.dateDelivrance,
                dateExpiration: formatDateForInput(next.dateExpiration) || prev.dateExpiration,
            }));
        }
    }, [initialData, scannedData, translations, dataLanguage]);

    /**
     * Helper function to check if a field was auto-filled by OCR
     */
    const isAutoFilled = (fieldName: string): boolean => {
        return autoFilledFields.includes(fieldName);
    };

    const handleSignatureChange = (signatureDataUrl: string | null) => {
        setSignatureDataUrl(signatureDataUrl);

        // Sauvegarder la référence du canvas pour le PDF
        if (signatureDataUrl) {
            // Créer une image à partir du data URL
            const img = new Image();
            img.onload = () => {
                // Stocker l'image pour le PDF
                signatureCanvasRef.current = img as any;
            };
            img.src = signatureDataUrl;

            // Convertir en File pour le formData
            fetch(signatureDataUrl)
                .then(res => res.blob())
                .then(blob => {
                    const file = new File([blob], "signature.png", { type: "image/png" });
                    setFormData(prev => ({ ...prev, signature: file }));
                });
        } else {
            setFormData(prev => ({ ...prev, signature: null }));
            signatureCanvasRef.current = null;
        }
    };

    /**
     * Télécharger le formulaire en PDF avec design amélioré
     */
    const downloadPDF = async () => {
        if (!formRef.current) return;

        try {
            toast.loading("Préparation du PDF...");

            if (document.fonts?.ready) await document.fonts.ready;

            const sourceEl = formRef.current;

            const styleSheets: string[] = [];
            document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
                styleSheets.push((link as HTMLLinkElement).outerHTML);
            });
            document.querySelectorAll("style").forEach((style) => {
                styleSheets.push(style.outerHTML);
            });

            const clone = sourceEl.cloneNode(true) as HTMLElement;

            // CORRECTION: Sauvegarder la signature dans le clone
            if (signatureDataUrl) {
                // Remplacer le canvas par une image dans le clone
                const signatureContainers = clone.querySelectorAll('[data-signature-container="true"]');
                signatureContainers.forEach(container => {
                    // Remplacer le canvas par une image
                    const img = document.createElement('img');
                    img.src = signatureDataUrl;
                    img.className = 'max-h-24 object-contain mx-auto border border-gray-200 p-1';
                    img.alt = 'Signature';
                    container.innerHTML = '';
                    container.appendChild(img);
                });

                // Remplacer aussi dans la zone de déclaration
                const declarationSignature = clone.querySelector('[data-declaration-signature="true"]');
                if (declarationSignature) {
                    const img = document.createElement('img');
                    img.src = signatureDataUrl;
                    img.className = 'max-h-8 object-contain mx-auto';
                    img.alt = 'Signature';
                    declarationSignature.innerHTML = '';
                    declarationSignature.appendChild(img);
                }
            }

            // Sauvegarder les valeurs des inputs
            const origInputs = sourceEl.querySelectorAll("input");
            const cloneInputs = clone.querySelectorAll("input");
            origInputs.forEach((orig, i) => {
                const cl = cloneInputs[i];
                if (!cl) return;
                if (orig.type === "radio" || orig.type === "checkbox") {
                    if (orig.checked) cl.setAttribute("checked", "checked");
                    else cl.removeAttribute("checked");
                } else {
                    cl.setAttribute("value", orig.value);
                }
            });

            const origSelects = sourceEl.querySelectorAll("select");
            const cloneSelects = clone.querySelectorAll("select");
            origSelects.forEach((orig, i) => {
                const cl = cloneSelects[i];
                if (!cl) return;
                Array.from(cl.options).forEach((opt, oi) => {
                    if (oi === orig.selectedIndex) opt.setAttribute("selected", "selected");
                    else opt.removeAttribute("selected");
                });
            });

            // Supprimer les éléments interactifs
            clone.querySelectorAll('[data-pdf-hide="true"]').forEach((el) => {
                el.remove();
            });

            // Supprimer les toolbars de signature
            clone.querySelectorAll('.signature-toolbar').forEach((el) => {
                el.remove();
            });

            // Ajouter la date correcte
            const today = new Date();
            const formattedDate = today.toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });

            clone.style.boxShadow = "none";
            clone.style.margin = "0 auto";
            clone.style.fontFamily = "'Inter', 'Helvetica', 'Arial', sans-serif";

            const printHTML = `<!DOCTYPE html>
<html lang="fr" dir="ltr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Demande d'ouverture de compte STB</title>
  ${styleSheets.join("\n  ")}
  <style>
    @page { 
      size: A4; 
      margin: 1.5cm;
    }
    @media print {
      html, body { 
        margin: 0; 
        padding: 0; 
        background: #fff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body { 
        display: flex; 
        justify-content: center;
        font-size: 12pt;
      }
      [data-pdf-root="true"] {
        box-shadow: none !important;
        border: none !important;
        max-width: 100%;
        width: 100%;
        margin: 0 auto;
        background: white;
      }
      .signature-toolbar { 
        display: none !important; 
      }
      canvas { 
        display: none !important; 
      }
      [data-signature-container="true"] img { 
        display: block !important;
        max-height: 80px;
        border: 1px solid #e5e7eb;
        padding: 4px;
      }
      [data-declaration-signature="true"] img {
        max-height: 30px;
      }
      .bg-\\[\\#1e3a8a\\] {
        background-color: #1e3a8a !important;
        color: white !important;
        print-color-adjust: exact;
      }
      .border-\\[\\#1e3a8a\\] {
        border-color: #1e3a8a !important;
      }
      .text-\\[\\#1e3a8a\\] {
        color: #1e3a8a !important;
      }
      input, select, textarea {
        border: none !important;
        border-bottom: 1px dotted #9ca3af !important;
        background: transparent !important;
        font-size: 11pt !important;
        padding: 2px 0 !important;
      }
      input[type="radio"], input[type="checkbox"] {
        border: 1px solid #4b5563 !important;
        -webkit-appearance: none;
        appearance: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 2px;
      }
      input[type="radio"]:checked {
        background-color: #1e3a8a !important;
        border: 2px solid white !important;
        box-shadow: 0 0 0 1px #1e3a8a;
      }
      .box-cells input {
        width: 18px !important;
        height: 24px !important;
        border: 1px solid #d1d5db !important;
        text-align: center !important;
      }
    }
    body {
      font-family: 'Inter', 'Helvetica', 'Arial', sans-serif;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  ${clone.outerHTML.replace('value=""', `value="${formattedDate}"`)}
  <script>
    window.onload = function() {
      // Mettre à jour la date dans la déclaration
      const dateInputs = document.querySelectorAll('.declaration-date input');
      dateInputs.forEach(input => {
        input.value = "${formattedDate}";
      });
      
      setTimeout(function() { 
        window.print(); 
      }, 500);
    };
    window.onafterprint = function() { 
      window.close(); 
    };
  </script>
</body>
</html>`;

            const printWindow = window.open("", "_blank", "width=900,height=700");
            if (!printWindow) {
                toast.dismiss();
                toast.error("Veuillez autoriser les popups pour télécharger le PDF");
                return;
            }

            printWindow.document.open();
            printWindow.document.write(printHTML);
            printWindow.document.close();

            toast.dismiss();
            toast.success('Choisissez "Enregistrer en PDF" dans la boîte de dialogue');
        } catch (error) {
            console.error("Erreur PDF:", error);
            toast.dismiss();
            toast.error("Erreur lors de la génération du PDF");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const validationErrors = validateForm(formData);
        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            toast.error("Veuillez corriger les erreurs dans le formulaire");
            setTimeout(() => {
                const firstErrorEl = document.querySelector(".text-red-500");
                firstErrorEl?.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 100);
            return;
        }

        setIsSubmitting(true);
        try {
            console.log("Formulaire soumis:", formData);
            await onSubmit(formData);
            toast.success("Formulaire envoyé avec succès !");
        } catch (error) {
            toast.error("Erreur lors de l'envoi du formulaire");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleInputChange = (field: keyof STBFormData, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: undefined }));
        }
    };

    const handleRIBChange = (index: number, value: string) => {
        if (value.length <= 1 && /^[0-9]*$/.test(value)) {
            const newRIB = [...formData.rib];
            newRIB[index] = value;
            setFormData(prev => ({ ...prev, rib: newRIB }));

            if (value.length === 1 && index < 19) {
                setTimeout(() => {
                    ribInputs.current[index + 1]?.focus();
                }, 10);
            }
        }
    };

    const handleRIBKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace' && !formData.rib[index] && index > 0) {
            setTimeout(() => {
                ribInputs.current[index - 1]?.focus();
            }, 10);
        }
    };

    /* ── Shared styles (comme BH) ── */
    const color = "#1e3a8a"; // Bleu STB
    const inp = (f?: keyof STBFormData) =>
        `w-full bg-transparent border-b border-dotted border-gray-400 px-1 py-1 text-sm focus:outline-none focus:border-[${color}] transition ${
            f && errors[f] ? "border-red-500 border-solid" : ""
        } ${f && isAutoFilled(f) ? "bg-green-50" : ""}`;
    const sel = () =>
        `w-full bg-transparent border-b border-dotted border-gray-400 px-0 py-1 text-sm focus:outline-none focus:border-[${color}] transition`;
    const hdr =
        `bg-[${color}] text-white text-center text-xs font-bold py-1.5 tracking-wide`;
    const err = "text-red-500 text-[10px] mt-0.5";

    const gouvernoratsTunisie = [
        'Tunis', 'Ariana', 'Ben Arous', 'La Manouba', 'Nabeul', 'Zaghouan', 'Bizerte',
        'Béja', 'Jendouba', 'Le Kef', 'Siliana', 'Sousse', 'Monastir', 'Mahdia',
        'Sfax', 'Kairouan', 'Kasserine', 'Sidi Bouzid', 'Gabès', 'Médenine',
        'Tataouine', 'Gafsa', 'Tozeur', 'Kébili'
    ];

    return (
        <>
            <style>{`
        @page { size: A4; margin: 1.5cm; }
        @media print {
          [data-pdf-hide="true"] { display: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          [data-pdf-root="true"] { box-shadow: none !important; border: none !important; }
        }
        .box-cells input {
          width: 20px;
          height: 26px;
          border: 1px solid #d1d5db;
          text-align: center;
          font-size: 12px;
        }
        .declaration-date input {
          width: 100px;
          text-align: center;
        }
      `}</style>

            <div
                ref={formRef}
                data-pdf-root="true"
                className="max-w-[820px] mx-auto bg-white shadow-lg border border-gray-200 print:shadow-none print:border-0 rounded-lg overflow-hidden"
            >
                {/* Language toggle - EXACTEMENT COMME BH */}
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
                            className={`px-3 py-1 text-xs font-medium transition-colors ${
                                dataLanguage === "french"
                                    ? `bg-[${color}] text-white`
                                    : "bg-white text-gray-700 hover:bg-gray-100"
                            } ${!translations?.french ? "opacity-50 cursor-not-allowed" : ""}`}
                        >
                            Français
                        </button>
                        <button
                            type="button"
                            onClick={() => setDataLanguage("arabic")}
                            disabled={!translations?.arabic && dataLanguage !== "arabic"}
                            className={`px-3 py-1 text-xs font-medium border-l border-gray-300 transition-colors ${
                                dataLanguage === "arabic"
                                    ? `bg-[${color}] text-white`
                                    : "bg-white text-gray-700 hover:bg-gray-100"
                            } ${!translations?.arabic ? "opacity-50 cursor-not-allowed" : ""}`}
                        >
                            عربي
                        </button>
                    </div>
                </div>

                {/* HEADER STB amélioré */}
                <div className={`flex items-start justify-between px-6 pt-5 pb-4 border-b-2 border-[${color}] bg-gradient-to-r from-blue-50 to-white`}>
                    {/* Logo */}
                    <div className="flex items-center">
                        <img
                            src="/stb.jpg"
                            alt="STB"
                            className="h-14 w-auto object-contain"
                            onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                                if (target.parentElement) {
                                    target.parentElement.innerHTML = '<div className="w-14 h-14 bg-[#1e3a8a] rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-md">STB</div>';
                                }
                            }}
                        />
                    </div>

                    {/* Title */}
                    <div className="text-center flex-1 px-4">
                        <p className={`text-xs font-bold text-[${color}] uppercase tracking-wider`}>
                            مطلب فتح حساب
                        </p>
                        <p className={`text-lg font-bold text-[${color}] mt-1`}>
                            DEMANDE D'OUVERTURE DE COMPTE
                        </p>
                        <div className={`w-24 h-0.5 bg-[${color}] mx-auto mt-1`}></div>
                    </div>

                    {/* Date et référence */}
                    <div className="text-right">
                        <p className="text-xs text-gray-500">Date: {new Date().toLocaleDateString('fr-FR')}</p>
                        <p className="text-xs text-gray-500 mt-1">Réf: ________</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit}>
                    {/* TOP GRID — Infos banque / Pièce d'identité */}
                    <div className="grid grid-cols-2 border-b border-gray-300">
                        {/* Left: Infos banque */}
                        <div className="border-r border-gray-300 p-4 space-y-3">
                            <Row lbl="Agence" lblAr="الوكالة">
                                <input
                                    type="text"
                                    name="agence"
                                    value={formData.agence}
                                    onChange={(e) => handleInputChange("agence", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                            <Row lbl="Code agence" lblAr="رمز الوكالة">
                                <input
                                    type="text"
                                    name="codeAgence"
                                    value={formData.codeAgence}
                                    onChange={(e) => handleInputChange("codeAgence", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                            <Row lbl="RIB (20 chiffres)" lblAr="الحساب البنكي">
                                <BoxCells
                                    count={20}
                                    values={formData.rib}
                                    onChange={handleRIBChange}
                                    onKeyDown={handleRIBKeyDown}
                                    inputRefs={ribInputs}
                                />
                            </Row>
                            <Row lbl="N° de compte" lblAr="رقم الحساب">
                                <input
                                    type="text"
                                    name="numeroCompte"
                                    value={formData.numeroCompte}
                                    onChange={(e) => handleInputChange("numeroCompte", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                            <Row lbl="Date d'ouverture" lblAr="تاريخ الفتح">
                                <input
                                    type="date"
                                    name="dateOuverture"
                                    value={formData.dateOuverture}
                                    onChange={(e) => handleInputChange("dateOuverture", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                            <Row lbl="Type de compte" lblAr="نوع الحساب">
                                <select
                                    name="typeCompte"
                                    value={formData.typeCompte}
                                    onChange={(e) => handleInputChange("typeCompte", e.target.value)}
                                    className={sel()}
                                >
                                    <option value="Compte courant">Compte courant</option>
                                    <option value="Compte d'épargne">Compte d'épargne</option>
                                    <option value="Compte professionnel">Compte professionnel</option>
                                </select>
                            </Row>
                            <Row lbl="Nature du compte" lblAr="طبيعة الحساب">
                                <select
                                    name="natureCompte"
                                    value={formData.natureCompte}
                                    onChange={(e) => handleInputChange("natureCompte", e.target.value)}
                                    className={sel()}
                                >
                                    <option value="Particulier">Particulier</option>
                                    <option value="Professionnel">Professionnel</option>
                                    <option value="Joint">Joint</option>
                                </select>
                            </Row>
                            <Row lbl="Devise" lblAr="العملة">
                                <select
                                    name="devise"
                                    value={formData.devise}
                                    onChange={(e) => handleInputChange("devise", e.target.value)}
                                    className={sel()}
                                >
                                    <option value="TND">TND</option>
                                    <option value="EUR">EUR</option>
                                    <option value="USD">USD</option>
                                </select>
                            </Row>
                        </div>

                        {/* Right: Pièce d'identité */}
                        <div className="p-4 space-y-3">
                            <Row lbl="CIN / Passeport N°" lblAr="رقم بطاقة التعريف">
                                <input
                                    type="text"
                                    name="numeroPiece"
                                    value={formData.numeroPiece}
                                    onChange={(e) => handleInputChange("numeroPiece", e.target.value)}
                                    className={inp("numeroPiece")}
                                />
                            </Row>
                            {errors.numeroPiece && <p className={err}>{errors.numeroPiece}</p>}

                            <Row lbl="Date de délivrance" lblAr="تاريخ الإصدار">
                                <input
                                    type="date"
                                    name="dateDelivrance"
                                    value={formData.dateDelivrance}
                                    onChange={(e) => handleInputChange("dateDelivrance", e.target.value)}
                                    className={inp("dateDelivrance")}
                                />
                            </Row>
                            {errors.dateDelivrance && <p className={err}>{errors.dateDelivrance}</p>}

                            <Row lbl="Lieu de délivrance" lblAr="مكان الإصدار">
                                <input
                                    type="text"
                                    name="lieuDelivrance"
                                    value={formData.lieuDelivrance}
                                    onChange={(e) => handleInputChange("lieuDelivrance", e.target.value)}
                                    className={inp()}
                                />
                            </Row>

                            <Row lbl="Date d'expiration" lblAr="تاريخ الانتهاء">
                                <input
                                    type="date"
                                    name="dateExpiration"
                                    value={formData.dateExpiration}
                                    onChange={(e) => handleInputChange("dateExpiration", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                        </div>
                    </div>

                    {/* INFORMATIONS PERSONNELLES */}
                    <div className={hdr}>المعلومات الشخصية — INFORMATIONS PERSONNELLES</div>
                    <div className="border-b border-gray-300 p-4 space-y-3">
                        {/* Nom et prénom */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Row lbl="Nom" lblAr="اللقب">
                                    <input
                                        type="text"
                                        name="nom"
                                        value={formData.nom}
                                        onChange={(e) => handleInputChange("nom", e.target.value)}
                                        className={inp("nom")}
                                    />
                                </Row>
                                {errors.nom && <p className={err}>{errors.nom}</p>}
                            </div>
                            <div>
                                <Row lbl="Prénom" lblAr="الاسم">
                                    <input
                                        type="text"
                                        name="prenom"
                                        value={formData.prenom}
                                        onChange={(e) => handleInputChange("prenom", e.target.value)}
                                        className={inp("prenom")}
                                    />
                                </Row>
                                {errors.prenom && <p className={err}>{errors.prenom}</p>}
                            </div>
                        </div>

                        {/* Date et lieu de naissance */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Row lbl="Date de naissance" lblAr="تاريخ الميلاد">
                                    <input
                                        type="date"
                                        name="dateNaissance"
                                        value={formData.dateNaissance}
                                        onChange={(e) => handleInputChange("dateNaissance", e.target.value)}
                                        className={inp("dateNaissance")}
                                    />
                                </Row>
                                {errors.dateNaissance && <p className={err}>{errors.dateNaissance}</p>}
                            </div>
                            <div>
                                <Row lbl="Lieu de naissance" lblAr="مكان الميلاد">
                                    <input
                                        type="text"
                                        name="lieuNaissance"
                                        value={formData.lieuNaissance}
                                        onChange={(e) => handleInputChange("lieuNaissance", e.target.value)}
                                        className={inp()}
                                    />
                                </Row>
                            </div>
                        </div>

                        {/* Nationalité, Sexe, Situation familiale */}
                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <Row lbl="Nationalité" lblAr="الجنسية">
                                    <input
                                        type="text"
                                        name="nationalite"
                                        value={formData.nationalite}
                                        onChange={(e) => handleInputChange("nationalite", e.target.value)}
                                        className={inp("nationalite")}
                                    />
                                </Row>
                                {errors.nationalite && <p className={err}>{errors.nationalite}</p>}
                            </div>
                            <div>
                                <Row lbl="Sexe" lblAr="الجنس">
                                    <div className="flex items-center gap-4 mt-1">
                                        <label className="flex items-center gap-1">
                                            <input
                                                type="radio"
                                                name="sexe"
                                                value="M"
                                                checked={formData.sexe === 'M'}
                                                onChange={(e) => handleInputChange("sexe", e.target.value)}
                                                className="w-3 h-3"
                                            />
                                            <span className="text-xs">M</span>
                                        </label>
                                        <label className="flex items-center gap-1">
                                            <input
                                                type="radio"
                                                name="sexe"
                                                value="F"
                                                checked={formData.sexe === 'F'}
                                                onChange={(e) => handleInputChange("sexe", e.target.value)}
                                                className="w-3 h-3"
                                            />
                                            <span className="text-xs">F</span>
                                        </label>
                                    </div>
                                </Row>
                                {errors.sexe && <p className={err}>{errors.sexe}</p>}
                            </div>
                            <div>
                                <Row lbl="Situation familiale" lblAr="الحالة العائلية">
                                    <select
                                        name="situationFamiliale"
                                        value={formData.situationFamiliale}
                                        onChange={(e) => handleInputChange("situationFamiliale", e.target.value)}
                                        className={sel()}
                                    >
                                        <option value="Célibataire">Célibataire</option>
                                        <option value="Marié(e)">Marié(e)</option>
                                        <option value="Divorcé(e)">Divorcé(e)</option>
                                        <option value="Veuf(ve)">Veuf(ve)</option>
                                    </select>
                                </Row>
                            </div>
                        </div>
                    </div>

                    {/* ADRESSE ET COORDONNÉES */}
                    <div className={hdr}>العنوان وبيانات الاتصال — ADRESSE ET COORDONNÉES</div>
                    <div className="border-b border-gray-300 p-4 space-y-3">
                        <div>
                            <Row lbl="Adresse complète" lblAr="العنوان الكامل">
                                <input
                                    type="text"
                                    name="adresse"
                                    value={formData.adresse}
                                    onChange={(e) => handleInputChange("adresse", e.target.value)}
                                    className={inp("adresse")}
                                />
                            </Row>
                            {errors.adresse && <p className={err}>{errors.adresse}</p>}
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <Row lbl="Ville" lblAr="المدينة">
                                    <input
                                        type="text"
                                        name="ville"
                                        value={formData.ville}
                                        onChange={(e) => handleInputChange("ville", e.target.value)}
                                        className={inp()}
                                    />
                                </Row>
                            </div>
                            <div>
                                <Row lbl="Code postal" lblAr="الرمز البريدي">
                                    <input
                                        type="text"
                                        name="codePostal"
                                        value={formData.codePostal}
                                        onChange={(e) => handleInputChange("codePostal", e.target.value)}
                                        className={inp("codePostal")}
                                    />
                                </Row>
                                {errors.codePostal && <p className={err}>{errors.codePostal}</p>}
                            </div>
                            <div>
                                <Row lbl="Gouvernorat" lblAr="الولاية">
                                    <select
                                        name="gouvernorat"
                                        value={formData.gouvernorat}
                                        onChange={(e) => handleInputChange("gouvernorat", e.target.value)}
                                        className={sel()}
                                    >
                                        <option value="">—</option>
                                        {gouvernoratsTunisie.map(gov => (
                                            <option key={gov} value={gov}>{gov}</option>
                                        ))}
                                    </select>
                                </Row>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <Row lbl="Téléphone" lblAr="الهاتف">
                                    <input
                                        type="tel"
                                        name="telephone"
                                        value={formData.telephone}
                                        onChange={(e) => handleInputChange("telephone", e.target.value)}
                                        className={inp()}
                                    />
                                </Row>
                            </div>
                            <div>
                                <Row lbl="Mobile" lblAr="الهاتف المحمول">
                                    <input
                                        type="tel"
                                        name="mobile"
                                        value={formData.mobile}
                                        onChange={(e) => handleInputChange("mobile", e.target.value)}
                                        className={inp("mobile")}
                                        placeholder="+216"
                                    />
                                </Row>
                                {errors.mobile && <p className={err}>{errors.mobile}</p>}
                            </div>
                            <div>
                                <Row lbl="Email" lblAr="البريد الإلكتروني">
                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={(e) => handleInputChange("email", e.target.value)}
                                        className={inp("email")}
                                    />
                                </Row>
                                {errors.email && <p className={err}>{errors.email}</p>}
                            </div>
                        </div>
                    </div>

                    {/* INFORMATIONS PROFESSIONNELLES */}
                    <div className={hdr}>المعلومات المهنية — INFORMATIONS PROFESSIONNELLES</div>
                    <div className="border-b border-gray-300 p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Row lbl="Profession" lblAr="المهنة">
                                    <input
                                        type="text"
                                        name="profession"
                                        value={formData.profession}
                                        onChange={(e) => handleInputChange("profession", e.target.value)}
                                        className={inp()}
                                    />
                                </Row>
                            </div>
                            <div>
                                <Row lbl="Secteur d'activité" lblAr="قطاع النشاط">
                                    <select
                                        name="secteurActivite"
                                        value={formData.secteurActivite}
                                        onChange={(e) => handleInputChange("secteurActivite", e.target.value)}
                                        className={sel()}
                                    >
                                        <option value="Public">Public</option>
                                        <option value="Privé">Privé</option>
                                        <option value="Mixte">Mixte</option>
                                        <option value="Indépendant">Indépendant</option>
                                    </select>
                                </Row>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <Row lbl="Employeur" lblAr="صاحب العمل">
                                <input
                                    type="text"
                                    name="employeur"
                                    value={formData.employeur}
                                    onChange={(e) => handleInputChange("employeur", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                            <Row lbl="Téléphone professionnel" lblAr="الهاتف المهني">
                                <input
                                    type="tel"
                                    name="telephoneProfessionnel"
                                    value={formData.telephoneProfessionnel}
                                    onChange={(e) => handleInputChange("telephoneProfessionnel", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                        </div>

                        <Row lbl="Adresse employeur" lblAr="عنوان صاحب العمل">
                            <input
                                type="text"
                                name="adresseEmployeur"
                                value={formData.adresseEmployeur}
                                onChange={(e) => handleInputChange("adresseEmployeur", e.target.value)}
                                className={inp()}
                            />
                        </Row>

                        <Row lbl="Revenus mensuels (TND)" lblAr="الدخل الشهري">
                            <input
                                type="number"
                                name="revenusMensuels"
                                value={formData.revenusMensuels}
                                onChange={(e) => handleInputChange("revenusMensuels", e.target.value)}
                                className={inp()}
                            />
                        </Row>
                    </div>

                    {/* INFORMATIONS COMPLÉMENTAIRES */}
                    <div className={hdr}>معلومات إضافية — INFORMATIONS COMPLÉMENTAIRES</div>
                    <div className="border-b border-gray-300 p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Row lbl="Statut" lblAr="الحالة">
                                    <div className="flex items-center gap-4">
                                        <label className="flex items-center gap-1">
                                            <input
                                                type="radio"
                                                name="statut"
                                                value="Résident"
                                                checked={formData.statut === 'Résident'}
                                                onChange={(e) => handleInputChange("statut", e.target.value as 'Résident')}
                                                className="w-3 h-3"
                                            />
                                            <span className="text-xs">Résident</span>
                                        </label>
                                        <label className="flex items-center gap-1">
                                            <input
                                                type="radio"
                                                name="statut"
                                                value="Non Résident"
                                                checked={formData.statut === 'Non Résident'}
                                                onChange={(e) => handleInputChange("statut", e.target.value as 'Non Résident')}
                                                className="w-3 h-3"
                                            />
                                            <span className="text-xs">Non Résident</span>
                                        </label>
                                    </div>
                                </Row>
                            </div>
                            <Row lbl="Pays résidence fiscale" lblAr="بلد الإقامة الضريبية">
                                <input
                                    type="text"
                                    name="paysResidenceFiscale"
                                    value={formData.paysResidenceFiscale}
                                    onChange={(e) => handleInputChange("paysResidenceFiscale", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                        </div>

                        <Row lbl="Autres comptes bancaires" lblAr="حسابات بنكية أخرى">
                            <div className="flex items-center gap-4">
                                <label className="flex items-center gap-1">
                                    <input
                                        type="radio"
                                        name="autresComptes"
                                        value="Oui"
                                        checked={formData.autresComptes === 'Oui'}
                                        onChange={(e) => handleInputChange("autresComptes", e.target.value as 'Oui')}
                                        className="w-3 h-3"
                                    />
                                    <span className="text-xs">Oui</span>
                                </label>
                                <label className="flex items-center gap-1">
                                    <input
                                        type="radio"
                                        name="autresComptes"
                                        value="Non"
                                        checked={formData.autresComptes === 'Non'}
                                        onChange={(e) => handleInputChange("autresComptes", e.target.value as 'Non')}
                                        className="w-3 h-3"
                                    />
                                    <span className="text-xs">Non</span>
                                </label>
                            </div>
                        </Row>

                        {formData.autresComptes === 'Oui' && (
                            <Row lbl="Précisions" lblAr="التفاصيل">
                                <input
                                    type="text"
                                    name="autresComptesPrecisions"
                                    value={formData.autresComptesPrecisions}
                                    onChange={(e) => handleInputChange("autresComptesPrecisions", e.target.value)}
                                    className={inp()}
                                />
                            </Row>
                        )}

                        <Row lbl="Objet de l'ouverture" lblAr="الغرض من فتح الحساب">
                            <select
                                name="objetOuverture"
                                value={formData.objetOuverture}
                                onChange={(e) => handleInputChange("objetOuverture", e.target.value)}
                                className={sel()}
                            >
                                <option value="Gestion de salaire">Gestion de salaire</option>
                                <option value="Épargne">Épargne</option>
                                <option value="Investissement">Investissement</option>
                                <option value="Autre">Autre</option>
                            </select>
                        </Row>
                    </div>

                    {/* SPÉCIMEN DE SIGNATURE */}
                    <div className={hdr}>نموذج الإمضاء — SPÉCIMEN DE SIGNATURE</div>
                    <div className="border-b border-gray-300 p-4">
                        <div data-signature-container="true">
                            <SignaturePad
                                onSignatureChange={handleSignatureChange}
                                initialSignature={signatureDataUrl}
                            />
                        </div>
                        {errors.signature && (
                            <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                {errors.signature}
                            </p>
                        )}
                    </div>

                    {/* DÉCLARATION */}
                    <div className={hdr}>التصريح — DÉCLARATION</div>
                    <div className="p-6 bg-gray-50">
                        <p className="text-xs text-gray-700 italic text-center mb-4 leading-relaxed">
                            "Je soussigné(e), certifie l'exactitude des informations fournies ci-dessus et déclare accepter les conditions générales régissant l'ouverture et le fonctionnement du compte."
                        </p>
                        <p className="text-xs text-gray-700 italic text-center mb-6 leading-relaxed">
                            "أنا الموقع أدناه، أقر بصحة المعلومات المقدمة أعلاه وأوافق على الشروط العامة التي تحكم فتح وتشغيل الحساب."
                        </p>

                        <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
                            <div className="flex items-center gap-3 declaration-date">
                                <span className="text-xs font-medium text-[#1e3a8a]">Date :</span>
                                <input
                                    type="text"
                                    value={new Date().toLocaleDateString('fr-FR')}
                                    readOnly
                                    className="w-28 bg-transparent border-b border-dotted border-gray-400 px-2 py-1 text-xs text-center font-mono"
                                />
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="text-xs font-medium text-[#1e3a8a]">Signature :</span>
                                <div data-declaration-signature="true" className="w-32 h-10 border border-gray-200 rounded bg-white p-1">
                                    {signatureDataUrl ? (
                                        <img
                                            src={signatureDataUrl}
                                            alt="Signature"
                                            className="max-h-full max-w-full object-contain mx-auto"
                                        />
                                    ) : (
                                        <div className="w-full h-full border-b-2 border-gray-300"></div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ACTIONS (non imprimées) */}
                    <div
                        data-pdf-hide="true"
                        className="flex justify-between gap-3 px-6 py-4 bg-gray-50 border-t border-gray-200"
                    >
                        <button
                            type="button"
                            onClick={onBack}
                            className="px-6 py-2.5 text-sm rounded-lg border-2 border-gray-300 text-gray-600 hover:bg-gray-100 transition font-medium"
                        >
                            ← Retour
                        </button>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={downloadPDF}
                                className={`px-6 py-2.5 text-sm rounded-lg border-2 border-[${color}] text-[${color}] hover:bg-[${color}] hover:text-white transition flex items-center gap-2 font-medium`}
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



                        </div>
                    </div>
                </form>
            </div>
        </>
    );
};

/* ── Helper components ── */

/** A labeled row with French + Arabic labels (comme BH) */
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
            <div className="shrink-0 min-w-0 w-24">
                <p className="text-[11px] text-gray-500 leading-tight text-right">
                    {labelAr}
                </p>
                <p className="text-[11px] font-medium text-[#1e3a8a] leading-tight">
                    {label}
                </p>
            </div>
            <div className="flex-1 min-w-0">{children}</div>
        </div>
    );
}

/** Small box cells for RIB - CORRIGÉ pour tenir sur une ligne */
function BoxCells({
                      count,
                      values,
                      onChange,
                      onKeyDown,
                      inputRefs
                  }: {
    count: number;
    values: string[];
    onChange: (index: number, value: string) => void;
    onKeyDown: (index: number, e: React.KeyboardEvent<HTMLInputElement>) => void;
    inputRefs: React.MutableRefObject<(HTMLInputElement | null)[]>;
}) {
    return (
        <div className="flex flex-wrap gap-px">
            {Array.from({ length: count }).map((_, i) => (
                <input
                    key={i}
                    ref={el => inputRefs.current[i] = el}
                    type="text"
                    value={values[i] || ''}
                    onChange={(e) => onChange(i, e.target.value)}
                    onKeyDown={(e) => onKeyDown(i, e)}
                    className="w-5 h-6 border border-gray-300 text-center text-xs leading-6 bg-white"
                    maxLength={1}
                    inputMode="numeric"
                />
            ))}
        </div>
    );
}

export default STBForm;