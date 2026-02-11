import React, { useState, useEffect, useRef } from 'react';
import { jsPDF } from "jspdf";
import {
    Building,
    User,
    CreditCard,
    Briefcase,
    Home,
    FileText,
    Download,
    CheckCircle,
    AlertCircle,
    ChevronRight,
    ChevronLeft,
    FileSignature
} from 'lucide-react';

interface STBFormData {
    // === PARTIE RÉSERVÉE À LA BANQUE ===
    agence: string;
    codeAgence: string;
    rib: string[];  // 20 cases individuelles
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

    // === OCR - Données en arabe (UNIQUEMENT dans le formulaire React) ===
    nomArabe: string;
    prenomArabe: string;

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

    // === DOCUMENTS ===
    cinRecto: File | null;
    cinVerso: File | null;
    justificatifDomicile: File | null;
    justificatifRevenu: File | null;
    photoIdentite: File | null;
}

interface STBFormProps {
    initialData?: Partial<STBFormData>;
    scannedData?: any;
    onSubmit: (data: STBFormData) => void;
    onBack: () => void;
}

const STBForm: React.FC<STBFormProps> = ({ initialData, scannedData, onSubmit, onBack }) => {
    const ribInputs = useRef<(HTMLInputElement | null)[]>([]);

    const [formData, setFormData] = useState<STBFormData>({
        // PARTIE BANQUE
        agence: '',
        codeAgence: '',
        rib: Array(20).fill(''),
        numeroCompte: '',
        dateOuverture: '',
        typeCompte: 'Compte courant',
        natureCompte: 'Particulier',
        devise: 'TND',

        // 1. INFORMATIONS PERSONNELLES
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

        // OCR - Arabe (UNIQUEMENT dans le formulaire)
        nomArabe: '',
        prenomArabe: '',

        // 2. ADRESSE
        adresse: '',
        ville: '',
        codePostal: '',
        gouvernorat: '',
        telephone: '',
        mobile: '',
        email: '',

        // 3. PROFESSION
        profession: '',
        secteurActivite: 'Privé',
        employeur: '',
        adresseEmployeur: '',
        telephoneProfessionnel: '',
        revenusMensuels: '',

        // 4. COMPLÉMENTAIRES
        statut: '',
        paysResidenceFiscale: 'Tunisie',
        autresComptes: '',
        autresComptesPrecisions: '',
        objetOuverture: 'Gestion de salaire',

        // 5. SIGNATURE
        signature: null,

        // DOCUMENTS
        cinRecto: null,
        cinVerso: null,
        justificatifDomicile: null,
        justificatifRevenu: null,
        photoIdentite: null,
    });

    const [currentPage, setCurrentPage] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    // ✅ EXTRACTION OCR
    useEffect(() => {
        if (scannedData) {
            console.log("📄 Données OCR reçues:", scannedData);

            let dateNaissanceFormatted = '';
            if (scannedData.dateNaissance) {
                if (scannedData.dateNaissance.includes('/')) {
                    dateNaissanceFormatted = scannedData.dateNaissance;
                } else if (scannedData.dateNaissance.includes('-')) {
                    const parts = scannedData.dateNaissance.split('-');
                    if (parts.length === 3) {
                        dateNaissanceFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
                    }
                } else {
                    dateNaissanceFormatted = scannedData.dateNaissance;
                }
            }

            setFormData(prev => ({
                ...prev,
                nom: scannedData.nom || prev.nom,
                prenom: scannedData.prenom || prev.prenom,
                lieuNaissance: scannedData.lieuNaissance || prev.lieuNaissance,
                dateNaissance: dateNaissanceFormatted || prev.dateNaissance,
                nationalite: 'Tunisienne',
                numeroPiece: scannedData.numeroCarte || scannedData.cin || prev.numeroPiece,
                dateDelivrance: scannedData.dateDelivrance || '',
                lieuDelivrance: scannedData.lieuDelivrance || '',
                dateExpiration: scannedData.dateExpiration || '',
                adresse: scannedData.adresse || prev.adresse,
                ville: scannedData.ville || '',
                gouvernorat: scannedData.gouvernorat || '',
                profession: scannedData.profession || prev.profession,

                nomArabe: scannedData.nomArabe || scannedData.nomAr || '',
                prenomArabe: scannedData.prenomArabe || scannedData.prenomAr || '',
            }));
        }

        if (initialData) {
            setFormData(prev => ({ ...prev, ...initialData }));
        }
    }, [scannedData, initialData]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[name];
                return newErrors;
            });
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

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, fieldName: keyof STBFormData) => {
        const file = e.target.files?.[0] || null;
        setFormData(prev => ({ ...prev, [fieldName]: file }));
    };

    const validateForm = (): boolean => {
        const newErrors: Record<string, string> = {};
        if (!formData.nom) newErrors.nom = 'Nom requis';
        if (!formData.prenom) newErrors.prenom = 'Prénom requis';
        if (!formData.dateNaissance) newErrors.dateNaissance = 'Date de naissance requise';
        if (!formData.sexe) newErrors.sexe = 'Sexe requis';
        if (!formData.numeroPiece) newErrors.numeroPiece = 'Numéro CIN requis';
        if (!formData.adresse) newErrors.adresse = 'Adresse requise';
        if (!formData.mobile) newErrors.mobile = 'Mobile requis';
        if (!formData.email) newErrors.email = 'Email requis';
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateForm()) {
            const firstErrorField = Object.keys(errors)[0];
            document.querySelector(`[name="${firstErrorField}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
        setIsSubmitting(true);
        await new Promise(resolve => setTimeout(resolve, 1000));
        onSubmit(formData);
        setIsSubmitting(false);
    };

    // ─────────────────────────────────────────────────────────────
    //                     VERSION CORRIGÉE DU PDF
    // ─────────────────────────────────────────────────────────────
    const generatePDF = async () => {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;

    // Build HTML content with exact same simple styling as the image
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px; background: white; color: #000;">
            <h2 style="text-align: center; font-size: 16px; margin-bottom: 5px; font-weight: bold;">FORMULAIRE D'OUVERTURE DE COMPTE - STB</h2>
            <p style="text-align: center; font-size: 10px; margin-bottom: 20px;">Société Tunisienne de Banque</p>
            
            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">PARTIE RÉSERVÉE À LA BANQUE</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Agence : ${formData.agence || '.................................'}</div>
                    <div>Code agence : ${formData.codeAgence || '.................................'}</div>
                    <div>RIB : ${formData.rib.join(' ')}</div>
                    <div>N° de compte : ${formData.numeroCompte || '.................................'}</div>
                    <div>Date d'ouverture : ${formData.dateOuverture || '.................................'}</div>
                    <div>Type de compte : ${formData.typeCompte || '.................................'}</div>
                    <div>Nature du compte : ${formData.natureCompte || '.................................'}</div>
                    <div>Devise : ${formData.devise || '.................................'}</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">1. INFORMATIONS PERSONNELLES</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Nom : ${formData.nom || '.................................'}</div>
                    ${formData.nomArabe ? `<div style="text-align: right; direction: rtl; font-size: 12px; margin: 2px 0;">${formData.nomArabe}</div>` : ''}
                    <div>Prénom : ${formData.prenom || '.................................'}</div>
                    ${formData.prenomArabe ? `<div style="text-align: right; direction: rtl; font-size: 12px; margin: 2px 0;">${formData.prenomArabe}</div>` : ''}
                    <div>Date de naissance : ${formData.dateNaissance || '.................................'}</div>
                    <div>Lieu de naissance : ${formData.lieuNaissance || '.................................'}</div>
                    <div>Nationalité : Tunisienne</div>
                    <div>Sexe : ${formData.sexe === 'M' ? 'Masculin' : formData.sexe === 'F' ? 'Féminin' : '.................................'}</div>
                    <div>Situation familiale : ${formData.situationFamiliale || '.................................'}</div>
                    <div>CIN / Passeport N° : ${formData.numeroPiece || '.................................'}</div>
                    <div>Date de délivrance : ${formData.dateDelivrance || '.................................'}</div>
                    <div>Lieu de délivrance : ${formData.lieuDelivrance || '.................................'}</div>
                    <div>Date d'expiration : ${formData.dateExpiration || '.................................'}</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">2. ADRESSE ET COORDONNÉES</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Adresse complète : ${formData.adresse || '.................................'}</div>
                    <div>Ville : ${formData.ville || '.................................'}</div>
                    <div>Code postal : ${formData.codePostal || '.................................'}</div>
                    <div>Gouvernorat : ${formData.gouvernorat || '.................................'}</div>
                    <div>Téléphone : ${formData.telephone || '.................................'}</div>
                    <div>Mobile : ${formData.mobile || '.................................'}</div>
                    <div>Email : ${formData.email || '.................................'}</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">3. INFORMATIONS PROFESSIONNELLES</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Profession : ${formData.profession || '.................................'}</div>
                    <div>Secteur d'activité : ${formData.secteurActivite || '.................................'}</div>
                    <div>Employeur : ${formData.employeur || '.................................'}</div>
                    <div>Adresse employeur : ${formData.adresseEmployeur || '.................................'}</div>
                    <div>Téléphone professionnel : ${formData.telephoneProfessionnel || '.................................'}</div>
                    <div>Revenus mensuels estimés : ${formData.revenusMensuels || '......'} TND</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">4. INFORMATIONS COMPLÉMENTAIRES</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Statut : ${formData.statut === 'Résident' ? 'Résident' : formData.statut === 'Non Résident' ? 'Non Résident' : '.................................'}</div>
                    <div>Pays de résidence fiscale : ${formData.paysResidenceFiscale || '.................................'}</div>
                    <div>Disposez-vous d'autres comptes bancaires ? ${formData.autresComptes === 'Oui' ? 'Oui' : formData.autresComptes === 'Non' ? 'Non' : '.................................'}</div>
                    ${formData.autresComptes === 'Oui' ? `<div>Si oui, précisez : ${formData.autresComptesPrecisions || '.................................'}</div>` : '<div>Si oui, précisez : .................................</div>'}
                    <div>Objet de l'ouverture du compte : ${formData.objetOuverture || '.................................'}</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">5. SPÉCIMEN DE SIGNATURE</h3>
                <div style="font-size: 10px; line-height: 1.8;">
                    <div>Signature du client :</div>
                    <div style="margin-top: 5px;">.................................................................</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">DÉCLARATION</h3>
                <div style="font-size: 10px; line-height: 1.6;">
                    <p style="font-style: italic; margin-bottom: 15px;">Je soussigné(e), certifie l'exactitude des informations fournies ci-dessus et déclare accepter les conditions générales régissant l'ouverture et le fonctionnement du compte.</p>
                    <div style="line-height: 1.8;">
                        <div>Date : ${formData.dateOuverture || '.................................'}</div>
                        <div>Signature : .................................................</div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const tempDiv = document.createElement("div");
    tempDiv.style.cssText = `
        position: absolute;
        left: -9999px;
        width: ${contentWidth * 3.78}px;
        font-family: Arial, sans-serif;
        background: white;
    `;

    tempDiv.innerHTML = htmlContent;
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

    let yPosition = 20;
    const pageHeight = doc.internal.pageSize.getHeight();
    const remainingHeight = pageHeight - yPosition - 20;

    if (imgHeight > remainingHeight) {
        // Image needs multiple pages
        let srcY = 0;
        const pageContentHeight = pageHeight - 40; // margin top + bottom
        
        while (srcY < canvas.height) {
            const sliceHeight = Math.min(
                (pageContentHeight / imgWidth) * canvas.width,
                canvas.height - srcY
            );

            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = sliceHeight;
            const sliceCtx = sliceCanvas.getContext('2d');
            
            if (sliceCtx) {
                sliceCtx.drawImage(
                    canvas,
                    0, srcY,
                    canvas.width, sliceHeight,
                    0, 0,
                    canvas.width, sliceHeight
                );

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
        doc.addImage(imgData, "PNG", margin, yPosition, imgWidth, imgHeight);
    }

    const fileName = `Formulaire_STB_${(formData.nom || "client").replace(/[^a-zA-Z0-9]/g, "_")}_${(formData.prenom || "").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
    doc.save(fileName);
};

    const gouvernoratsTunisie = [
        'Tunis', 'Ariana', 'Ben Arous', 'La Manouba', 'Nabeul', 'Zaghouan', 'Bizerte',
        'Béja', 'Jendouba', 'Le Kef', 'Siliana', 'Sousse', 'Monastir', 'Mahdia',
        'Sfax', 'Kairouan', 'Kasserine', 'Sidi Bouzid', 'Gabès', 'Médenine',
        'Tataouine', 'Gafsa', 'Tozeur', 'Kébili'
    ];

    const RIBInput = () => (
        <div className="mt-2">
            <label className="block text-xs font-medium text-gray-700 mb-2">RIB (20 chiffres)</label>
            <div className="flex flex-wrap gap-1">
                {formData.rib.map((digit, index) => (
                    <input
                        key={index}
                        ref={el => ribInputs.current[index] = el}
                        type="text"
                        value={digit}
                        onChange={(e) => handleRIBChange(index, e.target.value)}
                        onKeyDown={(e) => handleRIBKeyDown(index, e)}
                        className="w-8 h-10 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 text-lg font-mono"
                        maxLength={1}
                        inputMode="numeric"
                    />
                ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">Saisissez les 20 chiffres de votre RIB</p>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 py-6">
            {/* EN-TÊTE STB */}
            <div className="mb-8 p-6 bg-gradient-to-r from-blue-900 to-blue-800 rounded-2xl text-white shadow-lg">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center p-2 shadow-md">
                            <img
                                src="/stb.jpg"
                                alt="STB"
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    target.style.display = 'none';
                                    if (target.parentElement) {
                                        target.parentElement.innerHTML = '<Building className="w-10 h-10 text-blue-800" />';
                                    }
                                }}
                            />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold">Societe Tunisienne de Banque</h1>
                            <p className="text-blue-200 text-sm">Formulaire d ouverture de compte - Version officielle</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-sm text-blue-200">Formulaire #STB-{new Date().getFullYear()}-{Math.floor(Math.random() * 1000)}</div>
                        <div className="text-xs text-blue-300">Version 2.1</div>
                    </div>
                </div>
            </div>

            <div className="mb-6 flex items-center justify-between bg-white p-3 rounded-lg shadow-sm border border-gray-200">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className={`p-2 rounded-md ${currentPage === 1 ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'}`}
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="px-4 py-1.5 bg-blue-100 text-blue-800 rounded-md font-medium text-sm">
                        Page {currentPage}/2
                    </span>
                    <button
                        onClick={() => setCurrentPage(Math.min(2, currentPage + 1))}
                        disabled={currentPage === 2}
                        className={`p-2 rounded-md ${currentPage === 2 ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'}`}
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
                <button
                    onClick={generatePDF}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 flex items-center gap-2 text-sm font-medium"
                >
                    <Download className="w-4 h-4" />
                    Telecharger PDF
                </button>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="bg-white rounded-xl shadow-md border border-gray-200 p-8 mb-6">
                    {currentPage === 1 && (
                        <div className="space-y-8">
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">Partie reservee a la banque</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Agence</label>
                                        <input type="text" name="agence" value={formData.agence} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Code agence</label>
                                        <input type="text" name="codeAgence" value={formData.codeAgence} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <RIBInput />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">N° de compte</label>
                                        <input type="text" name="numeroCompte" value={formData.numeroCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Date d ouverture</label>
                                        <input type="text" name="dateOuverture" value={formData.dateOuverture} onChange={handleChange} placeholder="JJ/MM/AAAA" className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Type de compte</label>
                                        <select name="typeCompte" value={formData.typeCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="Compte courant">Compte courant</option>
                                            <option value="Compte d epargne">Compte d epargne</option>
                                            <option value="Compte professionnel">Compte professionnel</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Nature du compte</label>
                                        <select name="natureCompte" value={formData.natureCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="Particulier">Particulier</option>
                                            <option value="Professionnel">Professionnel</option>
                                            <option value="Joint">Joint</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Devise</label>
                                        <select name="devise" value={formData.devise} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="TND">TND</option>
                                            <option value="EUR">EUR</option>
                                            <option value="USD">USD</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">1. Informations personnelles</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Nom *</label>
                                        <input
                                            type="text"
                                            name="nom"
                                            value={formData.nom}
                                            onChange={handleChange}
                                            className={`w-full p-2 border ${errors.nom ? 'border-red-500' : 'border-gray-300'} rounded-md uppercase`}
                                            placeholder="A taper en francais"
                                        />
                                        {errors.nom && <p className="text-xs text-red-600 mt-1">{errors.nom}</p>}
                                        {formData.nomArabe && (
                                            <p className="text-xs text-gray-500 mt-1">OCR: {formData.nomArabe}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Prenom *</label>
                                        <input
                                            type="text"
                                            name="prenom"
                                            value={formData.prenom}
                                            onChange={handleChange}
                                            className={`w-full p-2 border ${errors.prenom ? 'border-red-500' : 'border-gray-300'} rounded-md`}
                                            placeholder="A taper en francais"
                                        />
                                        {errors.prenom && <p className="text-xs text-red-600 mt-1">{errors.prenom}</p>}
                                        {formData.prenomArabe && (
                                            <p className="text-xs text-gray-500 mt-1">OCR: {formData.prenomArabe}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Date de naissance *</label>
                                        <input type="text" name="dateNaissance" value={formData.dateNaissance} onChange={handleChange} placeholder="JJ/MM/AAAA" className={`w-full p-2 border ${errors.dateNaissance ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.dateNaissance && <p className="text-xs text-red-600 mt-1">{errors.dateNaissance}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Lieu de naissance</label>
                                        <input type="text" name="lieuNaissance" value={formData.lieuNaissance} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Nationalite</label>
                                        <input type="text" name="nationalite" value={formData.nationalite} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Sexe *</label>
                                        <div className="flex items-center gap-4 mt-2">
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="sexe"
                                                    value="M"
                                                    checked={formData.sexe === 'M'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Masculin</span>
                                            </label>
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="sexe"
                                                    value="F"
                                                    checked={formData.sexe === 'F'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Feminin</span>
                                            </label>
                                        </div>
                                        {errors.sexe && <p className="text-xs text-red-600 mt-1">{errors.sexe}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Situation familiale</label>
                                        <select name="situationFamiliale" value={formData.situationFamiliale} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="Celibataire">Celibataire</option>
                                            <option value="Marie(e)">Marie(e)</option>
                                            <option value="Divorce(e)">Divorce(e)</option>
                                            <option value="Veuf(ve)">Veuf(ve)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">CIN / Passeport N° *</label>
                                        <input type="text" name="numeroPiece" value={formData.numeroPiece} onChange={handleChange} className={`w-full p-2 border ${errors.numeroPiece ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.numeroPiece && <p className="text-xs text-red-600 mt-1">{errors.numeroPiece}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Date de delivrance</label>
                                        <input type="text" name="dateDelivrance" value={formData.dateDelivrance} onChange={handleChange} placeholder="JJ/MM/AAAA" className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Lieu de delivrance</label>
                                        <input type="text" name="lieuDelivrance" value={formData.lieuDelivrance} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Date d expiration</label>
                                        <input type="text" name="dateExpiration" value={formData.dateExpiration} onChange={handleChange} placeholder="JJ/MM/AAAA" className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                </div>
                            </div>

                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">2. Adresse et coordonnees</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">Adresse complete *</label>
                                        <input type="text" name="adresse" value={formData.adresse} onChange={handleChange} className={`w-full p-2 border ${errors.adresse ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.adresse && <p className="text-xs text-red-600 mt-1">{errors.adresse}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Ville</label>
                                        <input type="text" name="ville" value={formData.ville} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Code postal</label>
                                        <input type="text" name="codePostal" value={formData.codePostal} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Gouvernorat</label>
                                        <select name="gouvernorat" value={formData.gouvernorat} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="">Selectionnez</option>
                                            {gouvernoratsTunisie.map(gov => <option key={gov} value={gov}>{gov}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Telephone</label>
                                        <input type="text" name="telephone" value={formData.telephone} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Mobile *</label>
                                        <input type="text" name="mobile" value={formData.mobile} onChange={handleChange} className={`w-full p-2 border ${errors.mobile ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.mobile && <p className="text-xs text-red-600 mt-1">{errors.mobile}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Email *</label>
                                        <input type="email" name="email" value={formData.email} onChange={handleChange} className={`w-full p-2 border ${errors.email ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {currentPage === 2 && (
                        <div className="space-y-8">
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">3. Informations professionnelles</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Profession</label>
                                        <input type="text" name="profession" value={formData.profession} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Secteur d activite</label>
                                        <select name="secteurActivite" value={formData.secteurActivite} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="Public">Public</option>
                                            <option value="Prive">Prive</option>
                                            <option value="Mixte">Mixte</option>
                                            <option value="Independant">Independant</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Employeur</label>
                                        <input type="text" name="employeur" value={formData.employeur} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">Adresse employeur</label>
                                        <input type="text" name="adresseEmployeur" value={formData.adresseEmployeur} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Telephone professionnel</label>
                                        <input type="text" name="telephoneProfessionnel" value={formData.telephoneProfessionnel} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Revenus mensuels estimes (TND)</label>
                                        <input type="number" name="revenusMensuels" value={formData.revenusMensuels} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                </div>
                            </div>

                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">4. Informations complementaires</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 mb-2">Statut</label>
                                        <div className="flex items-center gap-4">
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="statut"
                                                    value="Résident"
                                                    checked={formData.statut === 'Résident'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Resident</span>
                                            </label>
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="statut"
                                                    value="Non Résident"
                                                    checked={formData.statut === 'Non Résident'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Non Resident</span>
                                            </label>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">Pays de residence fiscale</label>
                                        <input type="text" name="paysResidenceFiscale" value={formData.paysResidenceFiscale} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700 mb-2">Disposez-vous d autres comptes bancaires ?</label>
                                        <div className="flex items-center gap-4">
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="autresComptes"
                                                    value="Oui"
                                                    checked={formData.autresComptes === 'Oui'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Oui</span>
                                            </label>
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="radio"
                                                    name="autresComptes"
                                                    value="Non"
                                                    checked={formData.autresComptes === 'Non'}
                                                    onChange={handleChange}
                                                    className="w-4 h-4"
                                                />
                                                <span className="text-sm">Non</span>
                                            </label>
                                        </div>
                                    </div>
                                    {formData.autresComptes === 'Oui' && (
                                        <div className="md:col-span-2">
                                            <label className="block text-xs font-medium text-gray-700">Si oui, precisez</label>
                                            <input type="text" name="autresComptesPrecisions" value={formData.autresComptesPrecisions} onChange={handleChange} placeholder="Banque(s), pays..." className="w-full p-2 border border-gray-300 rounded-md" />
                                        </div>
                                    )}
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">Objet de l ouverture du compte</label>
                                        <select name="objetOuverture" value={formData.objetOuverture} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="Gestion de salaire">Gestion de salaire</option>
                                            <option value="Epargne">Epargne</option>
                                            <option value="Professionnel">Professionnel</option>
                                            <option value="Investissement">Investissement</option>
                                            <option value="Autre">Autre</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">5. Specimen de signature</h3>
                                <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-700 mb-4">Signature du client :</p>
                                    <div className="border-b-2 border-gray-400 w-full h-16 mb-4"></div>
                                    <p className="text-xs text-gray-500 italic">.................................................................</p>
                                    <div className="mt-6">
                                        <label className="block text-xs font-medium text-gray-700 mb-2">Importer un fichier signature</label>
                                        <input type="file" onChange={(e) => handleFileChange(e, 'signature')} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                </div>
                            </div>

                            <div className="border-l-4 border-green-700 pl-4">
                                <h3 className="text-lg font-bold text-green-800 mb-4">Declaration</h3>
                                <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
                                    <p className="text-sm text-gray-700 italic leading-relaxed mb-6">
                                        "Je soussigne(e), certifie l exactitude des informations fournies ci-dessus et declare accepter les conditions generales regissant l ouverture et le fonctionnement du compte."
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 mb-2">Date</label>
                                            <input type="text" value={formData.dateOuverture || new Date().toLocaleDateString('fr-FR')} readOnly className="w-full p-2 border border-gray-300 rounded-md bg-gray-100" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 mb-2">Signature</label>
                                            <div className="border-b-2 border-gray-400 w-full h-10 mt-2"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex justify-between items-center bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    <button
                        type="button"
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="px-6 py-2.5 bg-gray-200 text-gray-700 rounded-lg font-medium disabled:opacity-50 hover:bg-gray-300"
                    >
                        <ChevronLeft className="w-4 h-4 inline mr-1" />
                        Page precedente
                    </button>

                    {currentPage < 2 ? (
                        <button
                            type="button"
                            onClick={() => setCurrentPage(currentPage + 1)}
                            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
                        >
                            Page suivante
                            <ChevronRight className="w-4 h-4 inline ml-1" />
                        </button>
                    ) : (
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="px-8 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50"
                        >
                            {isSubmitting ? 'Traitement...' : 'Soumettre le formulaire'}
                        </button>
                    )}
                </div>
            </form>
        </div>
    );
};

export default STBForm;