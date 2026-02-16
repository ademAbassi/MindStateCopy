import React, { useState, useEffect, useRef, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import {
    User,
    FileText,
    Download,
    CheckCircle,
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    FileSignature,
    Eraser,
    PenTool,
    Trash2,
    Save,
    Upload
} from 'lucide-react';

interface PersonneAssurer {
    nom: string;
    prenom: string;
    dateNaissance: string;
    lieuNaissance: string;  // Ajouté
    adresse: string;
    ville: string;
    codePostal: string;
    tel: string;
    profession: string;
    cin: string;
    delivreeLe: string;
}

interface Souscripteur {
    nom: string;
    prenoms: string;
    dateNaissance: string;
    typeContrat: string;
}

interface MAREFormData {
    souscripteur: {
        nomRaisonSociale: string;
    };
    contratIndividuel: {
        personneAssurer: PersonneAssurer;
        beneficiaires: string;
        butVoyage: string;
        demandeAssistance: string;
        exclusionGaranties: string;
        voyageTherapeutique: string;
        interventionChirurgicale: string;
        handicapInvalidite: string;
        maladieGrave: string;
        maladieGravePrecision: string;
    };
    contratFamilial: {
        personnesAssurer: Souscripteur[];
    };
    sejour: {
        duree: string;
        dureePeriode: string;
        du: string;
        au: string;
        dateDebut?: string;
        dateFin?: string;
        typeContrat?: string;
    };
    paysSejourExclus: string;

    // Nouveaux champs pour la déclaration
    declaration: {
        ville: string;
        date: string;
    };
    signature: string | null;  // Signature en base64
}

interface MAREFormProps {
    scannedData?: any;
    onSubmit: (data: MAREFormData) => void;
    onBack: () => void;
}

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

    // Initialisation du canvas UNE SEULE FOIS
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || isInitialized.current) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Définir la taille réelle du canvas
        const container = containerRef.current;
        if (container) {
            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;
        } else {
            canvas.width = 600;
            canvas.height = 200;
        }

        // Configuration initiale
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = penColor;
        ctx.lineWidth = penSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Charger la signature initiale si elle existe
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
    }, [initialSignature, onSignatureChange, penColor, penSize]);

    // Mise à jour des styles de dessin
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
        ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
    }, [penColor, penSize, tool]);

    // Dessin optimisé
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
            {/* Barre d'outils */}
            <div className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center gap-1 bg-white p-1 rounded-md shadow-sm">
                    <button
                        type="button"
                        onClick={() => setTool('pen')}
                        className={`p-2 rounded-md transition-colors ${tool === 'pen'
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
                        className={`p-2 rounded-md transition-colors ${tool === 'eraser'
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
                        title="Effacer tout"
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
                            id="signature-upload-mare"
                        />
                        <label
                            htmlFor="signature-upload-mare"
                            className="px-3 py-2 bg-blue-50 text-blue-700 rounded-md hover:bg-blue-100 border border-blue-200 flex items-center gap-1 text-sm cursor-pointer"
                        >
                            <Upload className="w-4 h-4" />
                            <span className="hidden sm:inline">Importer</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Zone de signature */}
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

            {/* Indicateur de signature */}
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

const MAREForm: React.FC<MAREFormProps> = ({ scannedData, onSubmit, onBack }) => {
    const [currentPage, setCurrentPage] = useState(1);
    const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
    const [formData, setFormData] = useState<MAREFormData>({
        souscripteur: {
            nomRaisonSociale: ''
        },
        contratIndividuel: {
            personneAssurer: {
                nom: '',
                prenom: '',
                dateNaissance: '',
                lieuNaissance: '',  // Ajouté
                adresse: '',
                ville: '',
                codePostal: '',
                tel: '',
                profession: '',
                cin: '',
                delivreeLe: ''
            },
            beneficiaires: '',
            butVoyage: '',
            demandeAssistance: '',
            exclusionGaranties: '',
            voyageTherapeutique: '',
            interventionChirurgicale: '',
            handicapInvalidite: '',
            maladieGrave: '',
            maladieGravePrecision: ''
        },
        contratFamilial: {
            personnesAssurer: Array(3).fill(null).map(() => ({
                nom: '',
                prenoms: '',
                dateNaissance: '',
                typeContrat: ''
            }))
        },
        sejour: {
            duree: '',
            dureePeriode: 'jours',
            du: '',
            au: '',
            dateDebut: '',
            dateFin: '',
            typeContrat: ''
        },
        paysSejourExclus: '',
        declaration: {
            ville: '',
            date: new Date().toISOString().split('T')[0]  // Date du jour par défaut
        },
        signature: null
    });

    // Helper function to convert DD/MM/YYYY to YYYY-MM-DD for HTML date inputs
    const convertDateFormat = (dateStr: string): string => {
        if (!dateStr) return '';
        // Check if already in YYYY-MM-DD format
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
        // Convert DD/MM/YYYY to YYYY-MM-DD
        const parts = dateStr.split('/');
        if (parts.length === 3) {
            const [day, month, year] = parts;
            return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        }
        return '';
    };

    useEffect(() => {
        if (scannedData) {
            setFormData(prev => ({
                ...prev,
                souscripteur: {
                    ...prev.souscripteur,
                    nomRaisonSociale: `${scannedData.nom || scannedData.Nom || ''} ${scannedData.prenom || scannedData['Prénom'] || ''}`.trim()
                },
                contratIndividuel: {
                    ...prev.contratIndividuel,
                    personneAssurer: {
                        ...prev.contratIndividuel.personneAssurer,
                        // Basic identity fields
                        nom: scannedData.nom || scannedData.Nom || '',
                        prenom: scannedData.prenom || scannedData['Prénom'] || '',
                        dateNaissance: convertDateFormat(scannedData.dateNaissance || scannedData.Naissance || ''),
                        cin: scannedData.numeroCarte || scannedData['N° Carte'] || scannedData.numeroCIN || '',

                        // Address and location fields
                        adresse: scannedData.adresse || scannedData.Adresse || '',
                        ville: scannedData.lieuNaissance || '',
                        profession: scannedData.profession || '',

                        // Issue date
                        delivreeLe: convertDateFormat(scannedData.dateEtablissement || scannedData.dateDelivrance || '')

                        // Note: ville, codePostal, tel are not available from OCR and must be filled manually
                    }
                }
            }));
        }
    }, [scannedData]);

    const generatePDF = async () => {
        try {
            const doc = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4'
            });

            const pageWidth = doc.internal.pageSize.getWidth();
            const margin = 20;
            const contentWidth = pageWidth - margin * 2;

            const p = formData.contratIndividuel.personneAssurer;

            // Helper function for checkboxes
            const checkbox = (checked: boolean) => checked ? '☑' : '☐';

            // Helper function for fields: if value exists, show larger text without underline; else show underline
            const field = (value: string, minWidth: string = '100px') => {
                if (value && value.trim()) {
                    // Has value: larger text, no underline
                    return `<span style="display: inline-block; min-width: ${minWidth}; font-size: 11px; font-weight: 500; padding-bottom: 2px;">${value}</span>`;
                } else {
                    // No value: show underline
                    return `<span style="border-bottom: 1px solid #000; display: inline-block; min-width: ${minWidth}; vertical-align: bottom; padding-bottom: 2px;"></span>`;
                }
            };

            const htmlContent = `
                <div style="font-family: Arial, sans-serif; padding: 20px; background: white; color: #000;">
                    <!-- PAGE 1: CONTRAT INDIVIDUEL -->
                    <div style="text-align: left; margin-bottom: 20px;">
                        <img src="/mare_logo.png" alt="MARÉ" style="height: 50px; object-fit: contain;" />
                    </div>

                    <h2 style="font-size: 14px; font-weight: bold; margin: 10px 0 5px 0; text-decoration: underline; text-align: center;">FORMULAIRE DE DECLARATION DU RISQUE</h2>
                    <h3 style="font-size: 12px; font-weight: bold; margin: 0 0 10px 0; text-decoration: underline; text-align: center;">ASSURANCE ASSISTANCE AU VOYAGE</h3>
                    <br/>
                    <br/>
                    

                    <p style="font-size: 9px; line-height: 1.4; margin-bottom: 15px;">
                        LE PRESENT FORMULAIRE DOIT ETRE SOIGNEUSEMENT REMPLI ET SIGNE PAR L'ASSURE (OU PAR LE SOUSCRIPTEUR S'IL S'AGIT D'UN CONTRAT GROUPE). 
                        IL EST ETABLI EN VERTU DE L'ARTICLE 7 ALINEA 2 DU CODE DES ASSURANCES. LES DECLARATIONS QUI Y SONT CONSIGNEES SERVIRONT DE BAS A L'ETABLISSEMENT DU CONTRAT.
                    </p>

                    <div style="margin-bottom: 20px;">
                        <h4 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">SOUSCRIPTEUR</h4>
                        <div style="font-size: 10px; line-height: 1.8;">Nom & prénom (ou raison sociale) : ${field(formData.souscripteur.nomRaisonSociale || '', '350px')}</div>
                    </div>

                    <div style="margin-bottom: 20px;">
                        <h4 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">CONTRAT INDIVIDUEL</h4>
                        <div style="font-size: 10px; line-height: 2;">
                            <div><strong>1. Personne à assurer :</strong></div>
                            <div style="margin-top: 5px;">
                                Nom & Prénom : ${field(`${p.nom || ''} ${p.prenom || ''}`.trim(), '200px')}
                                <span style="margin-left: 40px;">Date & lieu de naissance : ${field(p.dateNaissance || '', '100px')} à ${field(p.ville || '', '80px')}</span>
                                <span style="margin-left: 30px;">C.I.N. N° : ${field(p.cin || '', '100px')}</span>
                            </div>
                            <div style="margin-top: 8px;">
                                Adresse : ${field(p.adresse || '', '300px')}
                                <span style="margin-left: 40px;">Ville : ${field(p.ville || '', '150px')}</span>
                            </div>
                            <div style="margin-top: 8px;">
                                Code postal : ${field(p.codePostal || '', '100px')}
                                <span style="margin-left: 30px;">Tél. N° : ${field(p.tel || '', '120px')}</span>
                                <span style="margin-left: 30px;">Profession : ${field(p.profession || '', '150px')}</span>
                            </div>
                            <div style="margin-top: 8px;">Délivrée le : ${field(p.delivreeLe || '', '100px')}</div>
                            <br/>

                            <div style="margin-top: 15px;"><strong>2. Bénéficiaire(s) en cas de décès :</strong> <span style="${formData.contratIndividuel.beneficiaires ? '' : 'border-bottom: 1px solid #000;'} display: inline-block; min-width: 250px;">${formData.contratIndividuel.beneficiaires || ''}</span> ${formData.contratIndividuel.beneficiaires ? '' : 'à défaut, les ayants droits.'}</div>
                            
                            <div style="margin-top: 15px;"><strong>3. But du voyage :</strong> ${checkbox(formData.contratIndividuel.butVoyage === 'Privé')} Privé &nbsp;&nbsp; ${checkbox(formData.contratIndividuel.butVoyage === 'Professionnel')} Professionnel &nbsp;&nbsp; ${checkbox(formData.contratIndividuel.butVoyage === 'Médical')} Médical &nbsp;&nbsp; ${checkbox(formData.contratIndividuel.butVoyage === 'Autre')} Autre (à préciser)</div>
                            <br/>
                            <div style="margin-top: 15px;"><strong>4. Questionnaire de santé : (à faire remplir par la personne à assurer)</strong></div>
                            <div style="margin-left: 10px; font-size: 9px; line-height: 1.8; margin-top: 8px;">
                                <div>a- Avez-vous déjà effectué une demande d'assurance assistance qui a fait l'objet d'un rejet ou d'une</div>
                                <div style="margin-left: 15px;">exclusion de certaines garanties ? <span style="float: right; margin-right: 50px;">${checkbox(formData.contratIndividuel.demandeAssistance === 'oui')} oui &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${checkbox(formData.contratIndividuel.demandeAssistance === 'non')} non</span></div>
                                ${formData.contratIndividuel.demandeAssistance === 'oui' && formData.contratIndividuel.exclusionGaranties ? `<div style="margin-left: 15px; margin-top: 5px;">Si oui, préciser l'exclusion : ${formData.contratIndividuel.exclusionGaranties}</div>` : ''}
                                
                                <div style="margin-top: 8px;">b. S'agit-il d'un voyage thérapeutique ? <span style="float: right; margin-right: 50px;">${checkbox(formData.contratIndividuel.voyageTherapeutique === 'oui')} oui &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${checkbox(formData.contratIndividuel.voyageTherapeutique === 'non')} non</span></div>
                                
                                <div style="margin-top: 8px;">c. Devez-vous subir une intervention chirurgicale ou être hospitalisé ? <span style="float: right; margin-right: 50px;">${checkbox(formData.contratIndividuel.interventionChirurgicale === 'oui')} oui &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${checkbox(formData.contratIndividuel.interventionChirurgicale === 'non')} non</span></div>
                                
                                <div style="margin-top: 8px;">d. Êtes-vous atteint d'un handicap ou d'une invalidité ? <span style="float: right; margin-right: 50px;">${checkbox(formData.contratIndividuel.handicapInvalidite === 'oui')} oui &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${checkbox(formData.contratIndividuel.handicapInvalidite === 'non')} non</span></div>
                                
                                <div style="margin-top: 8px;">e. Êtes vous atteint d'une maladie grave (cardio-vasculaire, affection pulmonaire, rénale, cancer, sida...) ? <span style="float: right; margin-right: 50px;">${checkbox(formData.contratIndividuel.maladieGrave === 'oui')} oui &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${checkbox(formData.contratIndividuel.maladieGrave === 'non')} non</span></div>
                                ${formData.contratIndividuel.maladieGrave === 'oui' && formData.contratIndividuel.maladieGravePrecision ? `<div style="margin-left: 15px; margin-top: 5px;">Si oui, laquelle ? ${formData.contratIndividuel.maladieGravePrecision}</div>` : ''}
                            </div>
                        </div>
                    </div>
                    <br/>
                    <br/>
                    <br/>
                    <br/>
                    <br/>
                    <br/>



                    <!-- PAGE BREAK -->
                    <div style="page-break-after: always;"></div>

                    <!-- PAGE 2: CONDITIONS DE SOUSCRIPTION -->
                    <div style="text-align: left; margin-bottom: 20px; margin-top: 20px;">
                        <img src="/mare_logo.png" alt="MARÉ" style="height: 50px; object-fit: contain;" />
                    </div>

                    <div style="margin-bottom: 20px;">
                        <h4 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">CONTRAT FAMILIAL / GROUPE</h4>
                        <div style="font-size: 10px; margin-bottom: 10px;">Personnes à assurer :</div>
                        
                        <!-- Header row with column titles -->
                        <div style="display: grid; grid-template-columns: 1.5fr 1.5fr 1.5fr 2fr; font-size: 9px; font-weight: normal; padding: 5px 0; border-bottom: 1px solid #000;">
                            <div style="padding-right: 10px;">Nom</div>
                            <div style="padding-right: 10px;">Prénoms</div>
                            <div style="padding-right: 10px;">Date de naissance</div>
                            <div style="font-size: 8px; line-height: 1.2;">Contrat familial : préciser le lien de parenté<br/>Contrat groupe : préciser le N° de la C.I.N.</div>
                        </div>
                        
                        <!-- Data rows -->
                        ${formData.contratFamilial.personnesAssurer.map((personne, index) => `
                            <div style="display: grid; grid-template-columns: 1.5fr 1.5fr 1.5fr 2fr; font-size: 9px; padding: 6px 0; border-bottom: 1px solid #ccc; align-items: center;">
                                <div style="padding-right: 10px;">${personne.nom || ''}</div>
                                <div style="padding-right: 10px;">${personne.prenoms || ''}</div>
                                <div style="padding-right: 10px;">${personne.dateNaissance || ''}</div>
                                <div>${personne.typeContrat || ''}</div>
                            </div>
                        `).join('')}
                        
                        <p style="font-size: 9px; margin-top: 10px;"><strong>NB</strong> : En cas de décès de l'un des assurés ci-dessus mentionnés, le capital sera attribué à ses ayants droit.</p>
                    </div>

                    <div style="margin-bottom: 20px;">
                        <h4 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">CONDITIONS DE SOUSCRIPTION</h4>
                        <div style="font-size: 9px; line-height: 2;">
                            <div><strong>1.</strong> Séjour : (Pour les contrats annuels, le séjour à l'étranger ne doit en aucun cas dépasser 90 jours consécutifs.</div>
                            <div style="margin-left: 20px; margin-top: 5px;">
                                Durée : ${field(formData.sejour.duree || '', '15px')} ${formData.sejour.dureePeriode || 'jours'} ;&nbsp;&nbsp;
                                Du : ${field(formData.sejour.dateDebut || formData.sejour.du || '', '100px')} 
                                au : ${field(formData.sejour.dateFin || formData.sejour.au || '', '100px')} ;&nbsp;&nbsp;
                                Type de contrat : ${checkbox(formData.sejour.typeContrat?.includes('Seul') || false)} Seul &nbsp;&nbsp; ${checkbox(formData.sejour.typeContrat?.includes('Fermé') || false)} Fermé &nbsp;&nbsp; ${checkbox(formData.sejour.typeContrat?.includes('Renouvelable') || false)} Renouvelable
                            </div>
                           
                            <div style="margin-top: 8px;"><strong>2.</strong> Pays de séjour : ${field(formData.paysSejourExclus || '', '200px')} (Pays exclus : pays en instabilité politique ou en état de guerre)</div>
                        </div>
                    </div>

                    <div style="margin-top: 30px;">
                        <h4 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">DECLARATION DU SOUSCRIPTEUR OU DE L'ASSURE</h4>
                        <p style="font-size: 9px; line-height: 1.5;">
                            Je soussigné(e) certifie exactes et sincères les déclarations ci-dessus et affirme que je n'ai rien omis ou déclaré 
                            qui puisse induire en erreur l'assureur, sous peine des sanctions prévues par l'article 8 du code des assurances.
                        </p>
                        <div style="margin-top: 30px; text-align: center; font-size: 10px;">
                            <div>Fait à ${field(formData.declaration.ville || '', '150px')}, le ${field(formData.declaration.date || '', '150px')}</div>
                            <div style="margin-top: 15px;">Signature de l'assuré précédée de la mention</div>
                            <div style="margin-top: 5px;">« Lu et approuvé »</div>
                            ${formData.signature ? `<div style="margin-top: 15px;"><img src="${formData.signature}" style="max-width: 200px; max-height: 80px; display: block; margin: 0 auto;" /></div>` : '<div style="margin-top: 5px; height: 80px; width: 200px; margin-left: auto; margin-right: auto;"></div>'}
                            <div style="margin-top: 15px; font-size: 9px;">(Ou du souscripteur en cas d'un contrat familial / groupe)</div>
                        </div>
                    </div>
                </div>
            `;

            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = htmlContent;
            tempDiv.style.position = 'absolute';
            tempDiv.style.left = '-9999px';
            tempDiv.style.width = `${contentWidth * 3.78}px`;
            document.body.appendChild(tempDiv);

            const canvas = await html2canvas(tempDiv, {
                scale: 2,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
            });

            document.body.removeChild(tempDiv);

            const imgData = canvas.toDataURL('image/png');
            const imgWidth = contentWidth;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;

            let yPosition = 20;
            const pageHeight = doc.internal.pageSize.getHeight();
            const remainingHeight = pageHeight - yPosition - 20;

            if (imgHeight > remainingHeight) {
                let srcY = 0;
                const pageContentHeight = pageHeight - 40;

                while (srcY < canvas.height) {
                    const sliceHeight = Math.min(
                        (pageContentHeight * canvas.width) / imgWidth,
                        canvas.height - srcY
                    );

                    const sliceCanvas = document.createElement('canvas');
                    sliceCanvas.width = canvas.width;
                    sliceCanvas.height = sliceHeight;
                    const sliceCtx = sliceCanvas.getContext('2d');
                    if (sliceCtx) {
                        sliceCtx.drawImage(canvas, 0, srcY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
                        const sliceImgData = sliceCanvas.toDataURL('image/png');
                        const sliceImgHeight = (sliceHeight * imgWidth) / canvas.width;

                        doc.addImage(sliceImgData, 'PNG', margin, yPosition, imgWidth, sliceImgHeight);

                        srcY += sliceHeight;
                        if (srcY < canvas.height) {
                            doc.addPage();
                            yPosition = 20;
                        }
                    }
                }
            } else {
                doc.addImage(imgData, 'PNG', margin, yPosition, imgWidth, imgHeight);
            }

            const fileName = `MARE_${(p.nom || 'Formulaire').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
            doc.save(fileName);
        } catch (error) {
            console.error('Erreur génération PDF:', error);
            alert('Erreur lors de la génération du PDF. Vérifiez la console.');
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (currentPage === 2) {
            onSubmit(formData);
        }
    };

    return (
        <div className="max-w-5xl mx-auto p-6 bg-white rounded-lg shadow-lg">
            {/* Header - STB Style */}
            <div className="mb-8 bg-blue-100 rounded-lg p-6 shadow-md">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        {/* MARÉ Logo */}
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center p-2">
                            <img src="/mare2.png" alt="MARÉ Logo" className="w-full h-full object-contain" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-blue-600">MARÉ</h1>
                            <p className="text-sm text-gray-700">La Méditerranéenne d'Assurances et de Réassurance</p>
                        </div>
                    </div>
                    <button
                        onClick={onBack}
                        className="px-4 py-2 text-blue-700 hover:text-blue-900 transition-colors font-medium"
                    >
                        ← Retour
                    </button>
                </div>
            </div>

            {/* Page 1: CONTRAT INDIVIDUEL + Questionnaire de santé */}
            {currentPage === 1 && (
                <div className="space-y-6">
                    <h2 className="text-xl font-bold text-center">FORMULAIRE DE DECLARATION DU RISQUE</h2>
                    <h3 className="text-lg font-semibold text-center">ASSURANCE ASSISTANCE AU VOYAGE</h3>

                    {/* SOUSCRIPTEUR */}
                    <div className="p-6 bg-gray-50 rounded-lg border-2 border-gray-300">
                        <h4 className="font-bold text-lg mb-4">SOUSCRIPTEUR</h4>
                        <div>
                            <label className="block text-sm font-medium mb-1">Nom & prénom (ou raison sociale)</label>
                            <input
                                type="text"
                                value={formData.souscripteur.nomRaisonSociale}
                                onChange={(e) => setFormData({
                                    ...formData,
                                    souscripteur: {
                                        ...formData.souscripteur,
                                        nomRaisonSociale: e.target.value
                                    }
                                })}
                                className="w-full border rounded px-3 py-2"
                            />
                        </div>
                    </div>

                    {/* CONTRAT INDIVIDUEL */}
                    <div className="p-6 bg-gray-50 rounded-lg border-2 border-gray-300">
                        <h4 className="font-bold text-lg mb-4">CONTRAT INDIVIDUEL</h4>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium mb-1">Nom</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.nom}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                nom: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Prénom</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.prenom}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                prenom: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Date de naissance</label>
                                <input
                                    type="date"
                                    value={formData.contratIndividuel.personneAssurer.dateNaissance}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                dateNaissance: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium mb-1">CIN</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.cin}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                cin: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div className="col-span-2">
                                <label className="block text-sm font-medium mb-1">Adresse</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.adresse}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                adresse: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Ville</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.ville}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                ville: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Code Postal</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.codePostal}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                codePostal: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Tél N°</label>
                                <input
                                    type="tel"
                                    value={formData.contratIndividuel.personneAssurer.tel}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                tel: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Profession</label>
                                <input
                                    type="text"
                                    value={formData.contratIndividuel.personneAssurer.profession}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                profession: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Délivrée le</label>
                                <input
                                    type="date"
                                    value={formData.contratIndividuel.personneAssurer.delivreeLe}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        contratIndividuel: {
                                            ...formData.contratIndividuel,
                                            personneAssurer: {
                                                ...formData.contratIndividuel.personneAssurer,
                                                delivreeLe: e.target.value
                                            }
                                        }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                        </div>

                        <div className="mt-4">
                            <label className="block text-sm font-medium mb-1">Bénéficiaire(s) en cas de décès</label>
                            <input
                                type="text"
                                value={formData.contratIndividuel.beneficiaires}
                                onChange={(e) => setFormData({
                                    ...formData,
                                    contratIndividuel: { ...formData.contratIndividuel, beneficiaires: e.target.value }
                                })}
                                placeholder="À défaut, les ayants droits"
                                className="w-full border rounded px-3 py-2"
                            />
                        </div>

                        <div className="mt-4">
                            <label className="block text-sm font-medium mb-1">But du voyage</label>
                            <select
                                value={formData.contratIndividuel.butVoyage}
                                onChange={(e) => setFormData({
                                    ...formData,
                                    contratIndividuel: { ...formData.contratIndividuel, butVoyage: e.target.value }
                                })}
                                className="w-full border rounded px-3 py-2"
                            >
                                <option value="">Sélectionner...</option>
                                <option value="Privé">Privé</option>
                                <option value="Professionnel">Professionnel</option>
                                <option value="Médical">Médical</option>
                                <option value="Autre">Autre</option>
                            </select>
                        </div>
                    </div>


                    {/* QUESTIONNAIRE DE SANTÉ */}
                    <div className="mt-6 p-6 bg-gray-50 rounded-lg border-2 border-gray-300">
                        <h4 className="font-bold text-lg mb-4">4. Questionnaire de santé : (à faire remplir par la personne à assurer)</h4>

                        <div className="space-y-4">
                            {/* Question a */}
                            <div className="border-b border-gray-300 pb-4">
                                <p className="text-sm mb-3">
                                    <span className="font-semibold">a.</span> Avez-vous déjà effectué une demande d'assurance assistance qui a fait l'objet d'un rejet ou d'une exclusion de certaines garanties ?
                                </p>
                                <div className="flex items-center gap-6 ml-6">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="demandeAssistance"
                                            value="oui"
                                            checked={formData.contratIndividuel.demandeAssistance === 'oui'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    demandeAssistance: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">oui</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="demandeAssistance"
                                            value="non"
                                            checked={formData.contratIndividuel.demandeAssistance === 'non'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    demandeAssistance: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">non</span>
                                    </label>
                                </div>
                                {formData.contratIndividuel.demandeAssistance === 'oui' && (
                                    <div className="mt-3 ml-6">
                                        <label className="block text-sm mb-1">Si oui, préciser l'exclusion :</label>
                                        <input
                                            type="text"
                                            value={formData.contratIndividuel.exclusionGaranties}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    exclusionGaranties: e.target.value
                                                }
                                            })}
                                            className="w-full border rounded px-3 py-2"
                                            placeholder="Préciser..."
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Question b */}
                            <div className="border-b border-gray-300 pb-4">
                                <p className="text-sm mb-3">
                                    <span className="font-semibold">b.</span> S'agit-il d'un voyage thérapeutique ?
                                </p>
                                <div className="flex items-center gap-6 ml-6">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="voyageTherapeutique"
                                            value="oui"
                                            checked={formData.contratIndividuel.voyageTherapeutique === 'oui'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    voyageTherapeutique: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">oui</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="voyageTherapeutique"
                                            value="non"
                                            checked={formData.contratIndividuel.voyageTherapeutique === 'non'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    voyageTherapeutique: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">non</span>
                                    </label>
                                </div>
                            </div>

                            {/* Question c */}
                            <div className="border-b border-gray-300 pb-4">
                                <p className="text-sm mb-3">
                                    <span className="font-semibold">c.</span> Devez-vous subir une intervention chirurgicale ou être hospitalisé ?
                                </p>
                                <div className="flex items-center gap-6 ml-6">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="interventionChirurgicale"
                                            value="oui"
                                            checked={formData.contratIndividuel.interventionChirurgicale === 'oui'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    interventionChirurgicale: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">oui</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="interventionChirurgicale"
                                            value="non"
                                            checked={formData.contratIndividuel.interventionChirurgicale === 'non'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    interventionChirurgicale: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">non</span>
                                    </label>
                                </div>
                            </div>

                            {/* Question d */}
                            <div className="border-b border-gray-300 pb-4">
                                <p className="text-sm mb-3">
                                    <span className="font-semibold">d.</span> Êtes-vous atteint d'un handicap ou d'une invalidité ?
                                </p>
                                <div className="flex items-center gap-6 ml-6">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="handicapInvalidite"
                                            value="oui"
                                            checked={formData.contratIndividuel.handicapInvalidite === 'oui'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    handicapInvalidite: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">oui</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="handicapInvalidite"
                                            value="non"
                                            checked={formData.contratIndividuel.handicapInvalidite === 'non'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    handicapInvalidite: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">non</span>
                                    </label>
                                </div>
                            </div>

                            {/* Question e */}
                            <div className="pb-2">
                                <p className="text-sm mb-3">
                                    <span className="font-semibold">e.</span> Êtes vous atteint d'une maladie grave (cardio-vasculaire, affection pulmonaire, rénale, cancer, sida...) ?
                                </p>
                                <div className="flex items-center gap-6 ml-6">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="maladieGrave"
                                            value="oui"
                                            checked={formData.contratIndividuel.maladieGrave === 'oui'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    maladieGrave: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">oui</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="maladieGrave"
                                            value="non"
                                            checked={formData.contratIndividuel.maladieGrave === 'non'}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    maladieGrave: e.target.value
                                                }
                                            })}
                                            className="w-4 h-4"
                                        />
                                        <span className="text-sm">non</span>
                                    </label>
                                </div>
                                {formData.contratIndividuel.maladieGrave === 'oui' && (
                                    <div className="mt-3 ml-6">
                                        <label className="block text-sm mb-1">Si oui, laquelle ?</label>
                                        <input
                                            type="text"
                                            value={formData.contratIndividuel.maladieGravePrecision}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                contratIndividuel: {
                                                    ...formData.contratIndividuel,
                                                    maladieGravePrecision: e.target.value
                                                }
                                            })}
                                            className="w-full border rounded px-3 py-2"
                                            placeholder="Préciser la maladie..."
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>



                    {/* Navigation */}

                    <div className="flex justify-end pt-6">

                        <button

                            type="button"

                            onClick={() => setCurrentPage(2)}

                            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"

                        >

                            Page suivante

                            <ChevronRight className="w-5 h-5" />

                        </button>

                    </div>

                </div>

            )}



            {/* Page 2: CONTRAT FAMILIAL + CONDITIONS + DECLARATION */}

            {currentPage === 2 && (

                <form onSubmit={handleSubmit} className="space-y-6">



                    {/* CONTRAT FAMILIAL / GROUPE - Bloc gris global */}
                    <div className="p-6 bg-gray-50 rounded-lg border-2 border-gray-300">

                        <h2 className="text-xl font-bold mb-4">CONTRAT FAMILIAL / GROUPE</h2>

                        <div className="space-y-6">
                            {formData.contratFamilial.personnesAssurer.map((personne, index) => (
                                <div key={index} className="p-4 border-2 border-gray-300 rounded-lg bg-white relative">
                                    {/* Bouton de suppression */}
                                    {formData.contratFamilial.personnesAssurer.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newPersonnes = formData.contratFamilial.personnesAssurer.filter((_, i) => i !== index);
                                                setFormData({
                                                    ...formData,
                                                    contratFamilial: { personnesAssurer: newPersonnes }
                                                });
                                            }}
                                            className="absolute top-2 right-2 p-2 text-red-600 hover:bg-red-100 rounded"
                                            title="Supprimer ce membre"
                                        >
                                            <Trash2 size={20} />
                                        </button>
                                    )}

                                    <h4 className="font-semibold mb-3 text-gray-700">Membre {index + 1}</h4>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium mb-1">Nom</label>
                                            <input
                                                type="text"
                                                value={personne.nom}
                                                onChange={(e) => {
                                                    const newPersonnes = [...formData.contratFamilial.personnesAssurer];
                                                    newPersonnes[index].nom = e.target.value;
                                                    setFormData({
                                                        ...formData,
                                                        contratFamilial: { personnesAssurer: newPersonnes }
                                                    });
                                                }}
                                                className="w-full border rounded px-3 py-2"
                                                placeholder="Nom"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium mb-1">Prénoms</label>
                                            <input
                                                type="text"
                                                value={personne.prenoms}
                                                onChange={(e) => {
                                                    const newPersonnes = [...formData.contratFamilial.personnesAssurer];
                                                    newPersonnes[index].prenoms = e.target.value;
                                                    setFormData({
                                                        ...formData,
                                                        contratFamilial: { personnesAssurer: newPersonnes }
                                                    });
                                                }}
                                                className="w-full border rounded px-3 py-2"
                                                placeholder="Prénoms"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium mb-1">Date de naissance</label>
                                            <input
                                                type="date"
                                                value={personne.dateNaissance}
                                                onChange={(e) => {
                                                    const newPersonnes = [...formData.contratFamilial.personnesAssurer];
                                                    newPersonnes[index].dateNaissance = e.target.value;
                                                    setFormData({
                                                        ...formData,
                                                        contratFamilial: { personnesAssurer: newPersonnes }
                                                    });
                                                }}
                                                className="w-full border rounded px-3 py-2"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-sm font-medium mb-1">
                                                <div className="text-xs text-gray-600">
                                                    <div>Contrat familial : lien de parenté</div>
                                                    <div>Contrat groupe : N° de la C.I.N.</div>
                                                </div>
                                            </label>
                                            <input
                                                type="text"
                                                value={personne.typeContrat}
                                                onChange={(e) => {
                                                    const newPersonnes = [...formData.contratFamilial.personnesAssurer];
                                                    newPersonnes[index].typeContrat = e.target.value;
                                                    setFormData({
                                                        ...formData,
                                                        contratFamilial: { personnesAssurer: newPersonnes }
                                                    });
                                                }}
                                                className="w-full border rounded px-3 py-2"
                                                placeholder="Lien de parenté ou N° CIN"
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {/* Bouton pour ajouter un nouveau membre */}
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormData({
                                            ...formData,
                                            contratFamilial: {
                                                personnesAssurer: [
                                                    ...formData.contratFamilial.personnesAssurer,
                                                    { nom: '', prenoms: '', dateNaissance: '', typeContrat: '' }
                                                ]
                                            }
                                        });
                                    }}
                                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-2"
                                >
                                    <span className="text-xl">+</span>
                                    Ajouter un membre
                                </button>
                            </div>
                        </div>
                    </div>
                    {/* Fin du bloc gris CONTRAT FAMILIAL */}

                    {/* CONDITIONS DE SOUSCRIPTION - Bloc gris séparé */}
                    <div className="p-6 bg-gray-50 rounded-lg border-2 border-gray-300">
                        <h3 className="font-bold mb-4">CONDITIONS DE SOUSCRIPTION</h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    1. Séjour : (Pour les contrats annuels, le séjour à l'étranger ne doit en aucun cas dépasser 90 jours consécutifs.
                                </label>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs mb-1">Durée</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                value={formData.sejour.duree}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    sejour: { ...formData.sejour, duree: e.target.value }
                                                })}
                                                className="border rounded px-3 py-2 w-24"
                                            />
                                            <select
                                                value={formData.sejour.dureePeriode}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    sejour: { ...formData.sejour, dureePeriode: e.target.value }
                                                })}
                                                className="border rounded px-3 py-2"
                                            >
                                                <option value="jours">jours</option>
                                                <option value="mois">mois</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs mb-1">Du ___ au ___</label>
                                        <div className="flex gap-2 items-center">
                                            <input
                                                type="date"
                                                value={formData.sejour.dateDebut || ''}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    sejour: { ...formData.sejour, dateDebut: e.target.value }
                                                })}
                                                className="border rounded px-3 py-2 flex-1"
                                            />
                                            <span>au</span>
                                            <input
                                                type="date"
                                                value={formData.sejour.dateFin || ''}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    sejour: { ...formData.sejour, dateFin: e.target.value }
                                                })}
                                                className="border rounded px-3 py-2 flex-1"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3">
                                    <label className="block text-xs mb-2">Type de contrat :</label>
                                    <div className="flex gap-6">
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={formData.sejour.typeContrat?.includes('Seul')}
                                                onChange={(e) => {
                                                    const types = formData.sejour.typeContrat?.split(',').filter(t => t) || [];
                                                    const newTypes = e.target.checked
                                                        ? [...types, 'Seul']
                                                        : types.filter(t => t !== 'Seul');
                                                    setFormData({
                                                        ...formData,
                                                        sejour: { ...formData.sejour, typeContrat: newTypes.join(',') }
                                                    });
                                                }}
                                                className="w-4 h-4"
                                            />
                                            <span className="text-sm">Seul</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={formData.sejour.typeContrat?.includes('Fermé')}
                                                onChange={(e) => {
                                                    const types = formData.sejour.typeContrat?.split(',').filter(t => t) || [];
                                                    const newTypes = e.target.checked
                                                        ? [...types, 'Fermé']
                                                        : types.filter(t => t !== 'Fermé');
                                                    setFormData({
                                                        ...formData,
                                                        sejour: { ...formData.sejour, typeContrat: newTypes.join(',') }
                                                    });
                                                }}
                                                className="w-4 h-4"
                                            />
                                            <span className="text-sm">Fermé</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={formData.sejour.typeContrat?.includes('Renouvelable')}
                                                onChange={(e) => {
                                                    const types = formData.sejour.typeContrat?.split(',').filter(t => t) || [];
                                                    const newTypes = e.target.checked
                                                        ? [...types, 'Renouvelable']
                                                        : types.filter(t => t !== 'Renouvelable');
                                                    setFormData({
                                                        ...formData,
                                                        sejour: { ...formData.sejour, typeContrat: newTypes.join(',') }
                                                    });
                                                }}
                                                className="w-4 h-4"
                                            />
                                            <span className="text-sm">Renouvelable</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    2. Pays de séjour exclus:
                                    <input
                                        type="text"
                                        value={formData.paysSejourExclus}
                                        onChange={(e) => setFormData({ ...formData, paysSejourExclus: e.target.value })}
                                        className="w-full border rounded px-3 py-2 mt-1"
                                    />
                                </label>
                            </div>
                        </div>
                    </div>
                    {/* Fin du bloc gris CONDITIONS DE SOUSCRIPTION */}

                    {/* DECLARATION SECTION - Continued in same form */}




                    {/* DECLARATION DU SOUSCRIPTEUR */}


                    <div className="mt-8 p-6 bg-gray-50 rounded-lg border-2 border-gray-300">
                        <h4 className="font-bold text-lg mb-4 flex items-center gap-2">
                            <FileSignature className="w-5 h-5" />
                            DECLARATION DU SOUSCRIPTEUR
                        </h4>

                        <div className="bg-white p-4 rounded border border-gray-200 mb-4">
                            <p className="text-sm text-gray-700 leading-relaxed">
                                Je soussigné(e) certifie exactes et sincères les déclarations ci-dessus
                                et affirme que je n'ai rien omis ou déclaré qui puisse induire en erreur
                                l'assureur, sous peine des sanctions prévues par l'article 8 du code des assurances.
                            </p>
                            <p className="text-sm text-gray-700 mt-2 font-semibold">
                                Lu et approuvé
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                            <div>
                                <label className="block text-sm font-medium mb-1">Fait à</label>
                                <input
                                    type="text"
                                    value={formData.declaration.ville}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        declaration: { ...formData.declaration, ville: e.target.value }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                    placeholder="Ville"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Le</label>
                                <input
                                    type="date"
                                    value={formData.declaration.date}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        declaration: { ...formData.declaration, date: e.target.value }
                                    })}
                                    className="w-full border rounded px-3 py-2"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium mb-2">Signature du souscripteur</label>
                            <SignaturePad
                                onSignatureChange={(dataUrl) => {
                                    setSignatureDataUrl(dataUrl);
                                    setFormData({ ...formData, signature: dataUrl });
                                }}
                                initialSignature={signatureDataUrl}
                            />
                        </div>
                    </div>

                    <div className="flex justify-between items-center pt-8">
                        <button
                            type="button"
                            onClick={() => setCurrentPage(1)}
                            className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
                        >
                            <ChevronLeft className="w-5 h-5" />
                            Page précédente
                        </button>

                        <button
                            type="button"
                            onClick={generatePDF}
                            className="px-8 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2"
                        >
                            <Download className="w-5 h-5" />
                            Télécharger PDF
                        </button>
                    </div>
                </form>


            )
            }

        </div >

    )

}



export default MAREForm;
