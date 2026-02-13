import React, { useState, useEffect, useRef, useCallback } from 'react';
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
    FileSignature,
    Eraser,
    PenTool,
    Trash2,
    Save,
    Upload
} from 'lucide-react';

// ─── Traductions pour STBForm ──────────────────────────────────────────────
type STBTranslations = {
    // En-tête
    bankName: string;
    formTitle: string;
    formSubtitle: string;
    formVersion: string;
    formNumber: string;

    // Navigation
    page: string;
    of: string;
    previousPage: string;
    nextPage: string;
    downloadPdf: string;

    // Sections
    bankSection: string;
    personalInfoSection: string;
    addressSection: string;
    professionalSection: string;
    additionalInfoSection: string;
    signatureSection: string;
    declarationSection: string;

    // Champs partie banque
    agency: string;
    agencyCode: string;
    rib: string;
    ribDigits: string;
    accountNumber: string;
    openingDate: string;
    accountType: string;
    accountNature: string;
    currency: string;

    // Types de comptes
    currentAccount: string;
    savingsAccount: string;
    professionalAccount: string;

    // Natures de compte
    individual: string;
    professional: string;
    joint: string;

    // Informations personnelles
    lastName: string;
    firstName: string;
    lastNamePlaceholder: string;
    firstNamePlaceholder: string;
    birthDate: string;
    birthPlace: string;
    nationality: string;
    gender: string;
    male: string;
    female: string;
    maritalStatus: string;
    single: string;
    married: string;
    divorced: string;
    widowed: string;
    idNumber: string;
    issueDate: string;
    issuePlace: string;
    expiryDate: string;

    // Adresse
    fullAddress: string;
    city: string;
    postalCode: string;
    governorate: string;
    selectGovernorate: string;
    phone: string;
    mobile: string;
    email: string;

    // Professionnel
    profession: string;
    activitySector: string;
    public: string;
    private: string;
    mixed: string;
    selfEmployed: string;
    employer: string;
    employerAddress: string;
    professionalPhone: string;
    monthlyIncome: string;

    // Complémentaires
    status: string;
    resident: string;
    nonResident: string;
    taxResidenceCountry: string;
    otherAccounts: string;
    yes: string;
    no: string;
    ifYesSpecify: string;
    accountPurpose: string;
    salaryManagement: string;
    savings: string;
    investment: string;
    other: string;

    // Signature
    drawSignature: string;
    signatureSaved: string;
    drawYourSignature: string;
    signatureRequired: string;

    // Déclaration
    declarationText: string;
    date: string;
    accountHolderSignature: string;

    // Boutons
    clear: string;
    import: string;
    save: string;
    toolPen: string;
    toolEraser: string;
    color: string;
    size: string;

    // Messages d'erreur
    fieldRequired: (field: string) => string;
    lastNameRequired: string;
    firstNameRequired: string;
    birthDateRequired: string;
    genderRequired: string;
    idNumberRequired: string;
    addressRequired: string;
    mobileRequired: string;
    emailRequired: string;
    signatureRequired: string;

    // PDF Labels
    pdfLabels: Record<string, string>;
};

const stbTranslations: Record<string, STBTranslations> = {
    Français: {
        // En-tête
        bankName: "Société Tunisienne de Banque",
        formTitle: "Formulaire d'ouverture de compte",
        formSubtitle: "Version officielle",
        formVersion: "Version 2.1",
        formNumber: "Formulaire",

        // Navigation
        page: "Page",
        of: "sur",
        previousPage: "Page précédente",
        nextPage: "Page suivante",
        downloadPdf: "Télécharger le PDF",

        // Sections
        bankSection: "Partie réservée à la banque",
        personalInfoSection: "1. Informations personnelles",
        addressSection: "2. Adresse et coordonnées",
        professionalSection: "3. Informations professionnelles",
        additionalInfoSection: "4. Informations complémentaires",
        signatureSection: "5. Spécimen de signature",
        declarationSection: "Déclaration",

        // Champs partie banque
        agency: "Agence",
        agencyCode: "Code agence",
        rib: "RIB (20 chiffres)",
        ribDigits: "Saisissez les 20 chiffres de votre RIB",
        accountNumber: "N° de compte",
        openingDate: "Date d'ouverture",
        accountType: "Type de compte",
        accountNature: "Nature du compte",
        currency: "Devise",

        // Types de comptes
        currentAccount: "Compte courant",
        savingsAccount: "Compte d'épargne",
        professionalAccount: "Compte professionnel",

        // Natures de compte
        individual: "Particulier",
        professional: "Professionnel",
        joint: "Joint",

        // Informations personnelles
        lastName: "Nom",
        firstName: "Prénom",
        lastNamePlaceholder: "À taper en français",
        firstNamePlaceholder: "À taper en français",
        birthDate: "Date de naissance",
        birthPlace: "Lieu de naissance",
        nationality: "Nationalité",
        gender: "Sexe",
        male: "Masculin",
        female: "Féminin",
        maritalStatus: "Situation familiale",
        single: "Célibataire",
        married: "Marié(e)",
        divorced: "Divorcé(e)",
        widowed: "Veuf(ve)",
        idNumber: "CIN / Passeport N°",
        issueDate: "Date de délivrance",
        issuePlace: "Lieu de délivrance",
        expiryDate: "Date d'expiration",

        // Adresse
        fullAddress: "Adresse complète",
        city: "Ville",
        postalCode: "Code postal",
        governorate: "Gouvernorat",
        selectGovernorate: "Sélectionnez",
        phone: "Téléphone",
        mobile: "Mobile",
        email: "Email",

        // Professionnel
        profession: "Profession",
        activitySector: "Secteur d'activité",
        public: "Public",
        private: "Privé",
        mixed: "Mixte",
        selfEmployed: "Indépendant",
        employer: "Employeur",
        employerAddress: "Adresse employeur",
        professionalPhone: "Téléphone professionnel",
        monthlyIncome: "Revenus mensuels estimés (TND)",

        // Complémentaires
        status: "Statut",
        resident: "Résident",
        nonResident: "Non Résident",
        taxResidenceCountry: "Pays de résidence fiscale",
        otherAccounts: "Disposez-vous d'autres comptes bancaires ?",
        yes: "Oui",
        no: "Non",
        ifYesSpecify: "Si oui, précisez",
        accountPurpose: "Objet de l'ouverture du compte",
        salaryManagement: "Gestion de salaire",
        savings: "Épargne",
        investment: "Investissement",
        other: "Autre",

        // Signature
        drawSignature: "Dessinez votre signature dans la zone ci-dessous :",
        signatureSaved: "Signature enregistrée",
        drawYourSignature: "Dessinez votre signature",
        signatureRequired: "Signature requise",

        // Déclaration
        declarationText: "\"Je soussigné(e), certifie l'exactitude des informations fournies ci-dessus et déclare accepter les conditions générales régissant l'ouverture et le fonctionnement du compte.\"",
        date: "Date",
        accountHolderSignature: "Signature du titulaire",

        // Boutons
        clear: "Effacer",
        import: "Importer",
        save: "Sauvegarder",
        toolPen: "Stylo",
        toolEraser: "Gomme",
        color: "Couleur",
        size: "Taille",

        // Messages d'erreur
        fieldRequired: (field: string) => `${field} requis`,
        lastNameRequired: "Nom requis",
        firstNameRequired: "Prénom requis",
        birthDateRequired: "Date de naissance requise",
        genderRequired: "Sexe requis",
        idNumberRequired: "Numéro CIN requis",
        addressRequired: "Adresse requise",
        mobileRequired: "Mobile requis",
        emailRequired: "Email requis",
        signatureRequired: "Signature requise",

        // PDF Labels
        pdfLabels: {
            agency: "Agence",
            agencyCode: "Code agence",
            rib: "RIB",
            accountNumber: "N° de compte",
            openingDate: "Date d'ouverture",
            accountType: "Type de compte",
            accountNature: "Nature du compte",
            currency: "Devise",
            lastName: "Nom",
            firstName: "Prénom",
            lastNameArabic: "Nom (Arabe)",
            firstNameArabic: "Prénom (Arabe)",
            birthDate: "Date de naissance",
            birthPlace: "Lieu de naissance",
            nationality: "Nationalité",
            gender: "Sexe",
            maritalStatus: "Situation familiale",
            idNumber: "CIN / Passeport N°",
            issueDate: "Date de délivrance",
            issuePlace: "Lieu de délivrance",
            expiryDate: "Date d'expiration",
            address: "Adresse complète",
            city: "Ville",
            postalCode: "Code postal",
            governorate: "Gouvernorat",
            phone: "Téléphone",
            mobile: "Mobile",
            email: "Email",
            profession: "Profession",
            activitySector: "Secteur d'activité",
            employer: "Employeur",
            employerAddress: "Adresse employeur",
            professionalPhone: "Téléphone professionnel",
            monthlyIncome: "Revenus mensuels",
            status: "Statut",
            taxResidenceCountry: "Pays de résidence fiscale",
            otherAccounts: "Autres comptes",
            otherAccountsDetails: "Précisions",
            accountPurpose: "Objet d'ouverture",
            date: "Date",
            signature: "Signature"
        }
    },
    English: {
        // Header
        bankName: "Société Tunisienne de Banque",
        formTitle: "Account Opening Form",
        formSubtitle: "Official version",
        formVersion: "Version 2.1",
        formNumber: "Form",

        // Navigation
        page: "Page",
        of: "of",
        previousPage: "Previous page",
        nextPage: "Next page",
        downloadPdf: "Download PDF",

        // Sections
        bankSection: "Bank use only",
        personalInfoSection: "1. Personal Information",
        addressSection: "2. Address and Contact",
        professionalSection: "3. Professional Information",
        additionalInfoSection: "4. Additional Information",
        signatureSection: "5. Signature Specimen",
        declarationSection: "Declaration",

        // Bank fields
        agency: "Agency",
        agencyCode: "Agency code",
        rib: "RIB (20 digits)",
        ribDigits: "Enter the 20 digits of your RIB",
        accountNumber: "Account number",
        openingDate: "Opening date",
        accountType: "Account type",
        accountNature: "Account nature",
        currency: "Currency",

        // Account types
        currentAccount: "Current account",
        savingsAccount: "Savings account",
        professionalAccount: "Professional account",

        // Account natures
        individual: "Individual",
        professional: "Professional",
        joint: "Joint",

        // Personal information
        lastName: "Last name",
        firstName: "First name",
        lastNamePlaceholder: "Type in French",
        firstNamePlaceholder: "Type in French",
        birthDate: "Date of birth",
        birthPlace: "Place of birth",
        nationality: "Nationality",
        gender: "Gender",
        male: "Male",
        female: "Female",
        maritalStatus: "Marital status",
        single: "Single",
        married: "Married",
        divorced: "Divorced",
        widowed: "Widowed",
        idNumber: "ID / Passport N°",
        issueDate: "Issue date",
        issuePlace: "Issue place",
        expiryDate: "Expiry date",

        // Address
        fullAddress: "Full address",
        city: "City",
        postalCode: "Postal code",
        governorate: "Governorate",
        selectGovernorate: "Select",
        phone: "Phone",
        mobile: "Mobile",
        email: "Email",

        // Professional
        profession: "Profession",
        activitySector: "Activity sector",
        public: "Public",
        private: "Private",
        mixed: "Mixed",
        selfEmployed: "Self-employed",
        employer: "Employer",
        employerAddress: "Employer address",
        professionalPhone: "Professional phone",
        monthlyIncome: "Estimated monthly income (TND)",

        // Additional
        status: "Status",
        resident: "Resident",
        nonResident: "Non-resident",
        taxResidenceCountry: "Tax residence country",
        otherAccounts: "Do you have other bank accounts?",
        yes: "Yes",
        no: "No",
        ifYesSpecify: "If yes, specify",
        accountPurpose: "Account opening purpose",
        salaryManagement: "Salary management",
        savings: "Savings",
        investment: "Investment",
        other: "Other",

        // Signature
        drawSignature: "Draw your signature in the area below:",
        signatureSaved: "Signature saved",
        drawYourSignature: "Draw your signature",
        signatureRequired: "Signature required",

        // Declaration
        declarationText: "\"I the undersigned, certify the accuracy of the information provided above and declare that I accept the general conditions governing the opening and operation of the account.\"",
        date: "Date",
        accountHolderSignature: "Account holder's signature",

        // Buttons
        clear: "Clear",
        import: "Import",
        save: "Save",
        toolPen: "Pen",
        toolEraser: "Eraser",
        color: "Color",
        size: "Size",

        // Error messages
        fieldRequired: (field: string) => `${field} required`,
        lastNameRequired: "Last name required",
        firstNameRequired: "First name required",
        birthDateRequired: "Date of birth required",
        genderRequired: "Gender required",
        idNumberRequired: "ID number required",
        addressRequired: "Address required",
        mobileRequired: "Mobile required",
        emailRequired: "Email required",
        signatureRequired: "Signature required",

        // PDF Labels
        pdfLabels: {
            agency: "Agency",
            agencyCode: "Agency code",
            rib: "RIB",
            accountNumber: "Account number",
            openingDate: "Opening date",
            accountType: "Account type",
            accountNature: "Account nature",
            currency: "Currency",
            lastName: "Last name",
            firstName: "First name",
            lastNameArabic: "Last name (Arabic)",
            firstNameArabic: "First name (Arabic)",
            birthDate: "Date of birth",
            birthPlace: "Place of birth",
            nationality: "Nationality",
            gender: "Gender",
            maritalStatus: "Marital status",
            idNumber: "ID number",
            issueDate: "Issue date",
            issuePlace: "Issue place",
            expiryDate: "Expiry date",
            address: "Address",
            city: "City",
            postalCode: "Postal code",
            governorate: "Governorate",
            phone: "Phone",
            mobile: "Mobile",
            email: "Email",
            profession: "Profession",
            activitySector: "Activity sector",
            employer: "Employer",
            employerAddress: "Employer address",
            professionalPhone: "Professional phone",
            monthlyIncome: "Monthly income",
            status: "Status",
            taxResidenceCountry: "Tax residence country",
            otherAccounts: "Other accounts",
            otherAccountsDetails: "Details",
            accountPurpose: "Purpose",
            date: "Date",
            signature: "Signature"
        }
    }
};

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const getSTBTranslations = (language: string): STBTranslations => {
    return stbTranslations[language as keyof typeof stbTranslations] || stbTranslations.Français;
};

// ────────────────────────────────────────────────────────────────────────────
// ─── SignaturePad Component (unchanged but with translations) ──────────────
// ────────────────────────────────────────────────────────────────────────────

interface SignaturePadProps {
    onSignatureChange: (signatureDataUrl: string | null) => void;
    initialSignature?: string | null;
    t: STBTranslations;
}

const SignaturePad: React.FC<SignaturePadProps> = ({ onSignatureChange, initialSignature, t }) => {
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
    }, []);

    // Mise à jour des styles de dessin
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
        ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
    }, [penColor, penSize, tool]);

    // Gestion du redimensionnement SANS VIBRATION
    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        let resizeTimeout: NodeJS.Timeout;

        const resizeCanvas = () => {
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            // Sauvegarder l'état actuel
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

            // Redimensionner
            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;

            // Restaurer la configuration
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : penColor;
            ctx.lineWidth = tool === 'eraser' ? penSize * 2 : penSize;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            // Restaurer l'image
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

    // Dessin optimisé avec requestAnimationFrame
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
            {/* Barre d'outils Paint */}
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
                        title={t.toolPen}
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
                        title={t.toolEraser}
                    >
                        <Eraser className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex items-center gap-2 bg-white p-2 rounded-md shadow-sm border border-gray-200">
                    <label className="text-xs font-medium text-gray-600">{t.color}:</label>
                    <input
                        type="color"
                        value={penColor}
                        onChange={handlePenColorChange}
                        className="w-8 h-8 rounded cursor-pointer"
                        disabled={tool === 'eraser'}
                    />
                </div>

                <div className="flex items-center gap-2 bg-white p-2 rounded-md shadow-sm border border-gray-200">
                    <label className="text-xs font-medium text-gray-600">{t.size}:</label>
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
                        title={t.clear}
                    >
                        <Trash2 className="w-4 h-4" />
                        <span className="hidden sm:inline">{t.clear}</span>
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
                            <span className="hidden sm:inline">{t.import}</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Zone de signature - DIMENSIONS FIXES */}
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
                            <span className="text-green-700">{t.signatureSaved}</span>
                        </>
                    ) : (
                        <>
                            <AlertCircle className="w-4 h-4 text-amber-600" />
                            <span className="text-amber-700">{t.drawYourSignature}</span>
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
                    {t.save}
                </button>
            </div>
        </div>
    );
};

// ────────────────────────────────────────────────────────────────────────────
// ─── STBForm Component with translations ───────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────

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
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = getSTBTranslations(currentLanguage);

    const ribInputs = useRef<(HTMLInputElement | null)[]>([]);

    const [formData, setFormData] = useState<STBFormData>({
        // PARTIE BANQUE
        agence: '',
        codeAgence: '',
        rib: Array(20).fill(''),
        numeroCompte: '',
        dateOuverture: '',
        typeCompte: t.currentAccount,
        natureCompte: t.individual,
        devise: 'TND',

        // 1. INFORMATIONS PERSONNELLES
        nom: '',
        prenom: '',
        dateNaissance: '',
        lieuNaissance: '',
        nationalite: 'Tunisienne',
        sexe: '',
        situationFamiliale: t.single,
        numeroPiece: '',
        dateDelivrance: '',
        lieuDelivrance: '',
        dateExpiration: '',

        // OCR - Arabe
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
        secteurActivite: t.private,
        employeur: '',
        adresseEmployeur: '',
        telephoneProfessionnel: '',
        revenusMensuels: '',

        // 4. COMPLÉMENTAIRES
        statut: '',
        paysResidenceFiscale: 'Tunisie',
        autresComptes: '',
        autresComptesPrecisions: '',
        objetOuverture: t.salaryManagement,

        // 5. SIGNATURE
        signature: null,

        // DOCUMENTS
        cinRecto: null,
        cinVerso: null,
        justificatifDomicile: null,
        justificatifRevenu: null,
        photoIdentite: null,
    });

    const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    // Mise à jour du formulaire quand la langue change
    useEffect(() => {
        // Mettre à jour les valeurs qui dépendent de la langue
        setFormData(prev => ({
            ...prev,
            typeCompte: prev.typeCompte === 'Compte courant' || prev.typeCompte === 'Current account'
                ? t.currentAccount
                : prev.typeCompte === 'Compte d\'épargne' || prev.typeCompte === 'Savings account'
                    ? t.savingsAccount
                    : prev.typeCompte === 'Compte professionnel' || prev.typeCompte === 'Professional account'
                        ? t.professionalAccount
                        : t.currentAccount,
            natureCompte: prev.natureCompte === 'Particulier' || prev.natureCompte === 'Individual'
                ? t.individual
                : prev.natureCompte === 'Professionnel' || prev.natureCompte === 'Professional'
                    ? t.professional
                    : prev.natureCompte === 'Joint' || prev.natureCompte === 'Joint'
                        ? t.joint
                        : t.individual,
            situationFamiliale: prev.situationFamiliale === 'Célibataire' || prev.situationFamiliale === 'Single'
                ? t.single
                : prev.situationFamiliale === 'Marié(e)' || prev.situationFamiliale === 'Married'
                    ? t.married
                    : prev.situationFamiliale === 'Divorcé(e)' || prev.situationFamiliale === 'Divorced'
                        ? t.divorced
                        : prev.situationFamiliale === 'Veuf(ve)' || prev.situationFamiliale === 'Widowed'
                            ? t.widowed
                            : t.single,
            secteurActivite: prev.secteurActivite === 'Public' || prev.secteurActivite === 'Public'
                ? t.public
                : prev.secteurActivite === 'Privé' || prev.secteurActivite === 'Private'
                    ? t.private
                    : prev.secteurActivite === 'Mixte' || prev.secteurActivite === 'Mixed'
                        ? t.mixed
                        : prev.secteurActivite === 'Indépendant' || prev.secteurActivite === 'Self-employed'
                            ? t.selfEmployed
                            : t.private,
            objetOuverture: prev.objetOuverture === 'Gestion de salaire' || prev.objetOuverture === 'Salary management'
                ? t.salaryManagement
                : prev.objetOuverture === 'Épargne' || prev.objetOuverture === 'Savings'
                    ? t.savings
                    : prev.objetOuverture === 'Investissement' || prev.objetOuverture === 'Investment'
                        ? t.investment
                        : prev.objetOuverture === 'Autre' || prev.objetOuverture === 'Other'
                            ? t.other
                            : t.salaryManagement
        }));
    }, [currentLanguage, t]);

    // Écouter les changements de langue
    useEffect(() => {
        const handleStorageChange = () => {
            const lang = getSelectedLanguage();
            setCurrentLanguage(prev => (prev === lang ? prev : lang));
        };

        window.addEventListener('storage', handleStorageChange);
        const interval = setInterval(() => {
            const lang = getSelectedLanguage();
            setCurrentLanguage(prev => (prev === lang ? prev : lang));
        }, 500);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            clearInterval(interval);
        };
    }, []);

    // ✅ EXTRACTION OCR
    useEffect(() => {
        if (scannedData) {
            console.log("📄 Données OCR reçues:", scannedData);

            // Convertir les dates au format YYYY-MM-DD pour input type="date"
            const formatDateForInput = (dateStr: string): string => {
                if (!dateStr) return '';

                // Si c'est déjà au format YYYY-MM-DD
                if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    return dateStr;
                }

                // Si c'est au format JJ/MM/AAAA
                if (dateStr.includes('/')) {
                    const parts = dateStr.split('/');
                    if (parts.length === 3) {
                        return `${parts[2]}-${parts[1]}-${parts[0]}`;
                    }
                }

                // Si c'est au format AAAA-MM-JJ
                if (dateStr.includes('-')) {
                    const parts = dateStr.split('-');
                    if (parts.length === 3) {
                        return `${parts[0]}-${parts[1]}-${parts[2]}`;
                    }
                }

                return dateStr;
            };

            setFormData(prev => ({
                ...prev,
                nom: scannedData.nom || prev.nom,
                prenom: scannedData.prenom || prev.prenom,
                lieuNaissance: scannedData.lieuNaissance || prev.lieuNaissance,
                dateNaissance: formatDateForInput(scannedData.dateNaissance) || prev.dateNaissance,
                nationalite: 'Tunisienne',
                numeroPiece: scannedData.numeroCarte || scannedData.cin || prev.numeroPiece,
                dateDelivrance: formatDateForInput(scannedData.dateDelivrance) || '',
                lieuDelivrance: scannedData.lieuDelivrance || '',
                dateExpiration: formatDateForInput(scannedData.dateExpiration) || '',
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

    const handleSignatureChange = (signatureDataUrl: string | null) => {
        setSignatureDataUrl(signatureDataUrl);

        if (signatureDataUrl) {
            fetch(signatureDataUrl)
                .then(res => res.blob())
                .then(blob => {
                    const file = new File([blob], "signature.png", { type: "image/png" });
                    setFormData(prev => ({ ...prev, signature: file }));
                });
        } else {
            setFormData(prev => ({ ...prev, signature: null }));
        }
    };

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
        if (!formData.nom) newErrors.nom = t.lastNameRequired;
        if (!formData.prenom) newErrors.prenom = t.firstNameRequired;
        if (!formData.dateNaissance) newErrors.dateNaissance = t.birthDateRequired;
        if (!formData.sexe) newErrors.sexe = t.genderRequired;
        if (!formData.numeroPiece) newErrors.numeroPiece = t.idNumberRequired;
        if (!formData.adresse) newErrors.adresse = t.addressRequired;
        if (!formData.mobile) newErrors.mobile = t.mobileRequired;
        if (!formData.email) newErrors.email = t.emailRequired;
        if (!signatureDataUrl) newErrors.signature = t.signatureRequired;

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateForm()) {
            const firstErrorField = Object.keys(errors)[0];
            if (firstErrorField === 'signature') {
                document.getElementById('signature-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } else {
                document.querySelector(`[name="${firstErrorField}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }
        setIsSubmitting(true);
        await new Promise(resolve => setTimeout(resolve, 1000));
        onSubmit(formData);
        setIsSubmitting(false);
    };

    // Fonction pour formater une date du format YYYY-MM-DD vers JJ/MM/AAAA pour l'affichage
    const formatDateForDisplay = (dateStr: string): string => {
        if (!dateStr) return '.................................';

        // Si c'est au format YYYY-MM-DD
        if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
            const parts = dateStr.split('-');
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        return dateStr;
    };

    // Obtenir la date du jour au format JJ/MM/AAAA pour le PDF
    const getCurrentDateForPDF = (): string => {
        const today = new Date();
        const day = String(today.getDate()).padStart(2, '0');
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const year = today.getFullYear();
        return `${day}/${month}/${year}`;
    };

    // ─────────────────────────────────────────────────────────────
    //                     GÉNÉRATION PDF AVEC SIGNATURE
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

        const currentDatePDF = getCurrentDateForPDF();

        // Utiliser les labels traduits pour le PDF
        const pdfLabels = t.pdfLabels;

        const htmlContent = `
            <div style="font-family: Arial, sans-serif; padding: 20px; background: white; color: #000;">
                <h2 style="text-align: center; font-size: 16px; margin-bottom: 5px; font-weight: bold;">${t.bankName} - ${t.formTitle}</h2>
                <p style="text-align: center; font-size: 10px; margin-bottom: 20px;">${t.formSubtitle}</p>
                
                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.bankSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${pdfLabels.agency} : ${formData.agence || '.................................'}</div>
                        <div>${pdfLabels.agencyCode} : ${formData.codeAgence || '.................................'}</div>
                        <div>${pdfLabels.rib} : ${formData.rib.join(' ')}</div>
                        <div>${pdfLabels.accountNumber} : ${formData.numeroCompte || '.................................'}</div>
                        <div>${pdfLabels.openingDate} : ${formatDateForDisplay(formData.dateOuverture) || '.................................'}</div>
                        <div>${pdfLabels.accountType} : ${formData.typeCompte || '.................................'}</div>
                        <div>${pdfLabels.accountNature} : ${formData.natureCompte || '.................................'}</div>
                        <div>${pdfLabels.currency} : ${formData.devise || '.................................'}</div>
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.personalInfoSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${pdfLabels.lastName} : ${formData.nom || '.................................'}</div>
                        ${formData.nomArabe ? `<div style="text-align: right; direction: rtl; font-size: 12px; margin: 2px 0;">${formData.nomArabe}</div>` : ''}
                        <div>${pdfLabels.firstName} : ${formData.prenom || '.................................'}</div>
                        ${formData.prenomArabe ? `<div style="text-align: right; direction: rtl; font-size: 12px; margin: 2px 0;">${formData.prenomArabe}</div>` : ''}
                        <div>${pdfLabels.birthDate} : ${formatDateForDisplay(formData.dateNaissance) || '.................................'}</div>
                        <div>${pdfLabels.birthPlace} : ${formData.lieuNaissance || '.................................'}</div>
                        <div>${pdfLabels.nationality} : Tunisienne</div>
                        <div>${pdfLabels.gender} : ${formData.sexe === 'M' ? t.male : formData.sexe === 'F' ? t.female : '.................................'}</div>
                        <div>${pdfLabels.maritalStatus} : ${formData.situationFamiliale || '.................................'}</div>
                        <div>${pdfLabels.idNumber} : ${formData.numeroPiece || '.................................'}</div>
                        <div>${pdfLabels.issueDate} : ${formatDateForDisplay(formData.dateDelivrance) || '.................................'}</div>
                        <div>${pdfLabels.issuePlace} : ${formData.lieuDelivrance || '.................................'}</div>
                        <div>${pdfLabels.expiryDate} : ${formatDateForDisplay(formData.dateExpiration) || '.................................'}</div>
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.addressSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${pdfLabels.address} : ${formData.adresse || '.................................'}</div>
                        <div>${pdfLabels.city} : ${formData.ville || '.................................'}</div>
                        <div>${pdfLabels.postalCode} : ${formData.codePostal || '.................................'}</div>
                        <div>${pdfLabels.governorate} : ${formData.gouvernorat || '.................................'}</div>
                        <div>${pdfLabels.phone} : ${formData.telephone || '.................................'}</div>
                        <div>${pdfLabels.mobile} : ${formData.mobile || '.................................'}</div>
                        <div>${pdfLabels.email} : ${formData.email || '.................................'}</div>
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.professionalSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${pdfLabels.profession} : ${formData.profession || '.................................'}</div>
                        <div>${pdfLabels.activitySector} : ${formData.secteurActivite || '.................................'}</div>
                        <div>${pdfLabels.employer} : ${formData.employeur || '.................................'}</div>
                        <div>${pdfLabels.employerAddress} : ${formData.adresseEmployeur || '.................................'}</div>
                        <div>${pdfLabels.professionalPhone} : ${formData.telephoneProfessionnel || '.................................'}</div>
                        <div>${pdfLabels.monthlyIncome} : ${formData.revenusMensuels || '......'} TND</div>
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.additionalInfoSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${pdfLabels.status} : ${formData.statut === 'Résident' ? t.resident : formData.statut === 'Non Résident' ? t.nonResident : '.................................'}</div>
                        <div>${pdfLabels.taxResidenceCountry} : ${formData.paysResidenceFiscale || '.................................'}</div>
                        <div>${pdfLabels.otherAccounts} : ${formData.autresComptes === 'Oui' ? t.yes : formData.autresComptes === 'Non' ? t.no : '.................................'}</div>
                        ${formData.autresComptes === 'Oui' ? `<div>${pdfLabels.otherAccountsDetails} : ${formData.autresComptesPrecisions || '.................................'}</div>` : '<div>.................................</div>'}
                        <div>${pdfLabels.accountPurpose} : ${formData.objetOuverture || '.................................'}</div>
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.signatureSection}</h3>
                    <div style="font-size: 10px; line-height: 1.8;">
                        <div>${t.accountHolderSignature} :</div>
                        ${signatureDataUrl ?
            `<div style="margin: 10px 0; text-align: center;">
                                <img src="${signatureDataUrl}" style="max-width: 200px; max-height: 60px;" />
                            </div>` :
            `<div style="margin-top: 5px;">.................................................................</div>`
        }
                    </div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 11px; font-weight: bold; margin-bottom: 10px;">${t.declarationSection}</h3>
                    <div style="font-size: 10px; line-height: 1.6;">
                        <p style="font-style: italic; margin-bottom: 15px;">${t.declarationText}</p>
                        <div style="line-height: 1.8;">
                            <div>${pdfLabels.date} : ${currentDatePDF}</div>
                            <div>${t.accountHolderSignature} : 
                                ${signatureDataUrl ?
            `<div style="margin-top: 5px;"><img src="${signatureDataUrl}" style="max-width: 150px; max-height: 40px;" /></div>` :
            '.................................................'
        }
                            </div>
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
            let srcY = 0;
            const pageContentHeight = pageHeight - 40;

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

        const fileName = `STB_${(formData.nom || "client").replace(/[^a-zA-Z0-9]/g, "_")}_${(formData.prenom || "").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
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
            <label className="block text-xs font-medium text-gray-700 mb-2">{t.rib}</label>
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
            <p className="text-xs text-gray-500 mt-1">{t.ribDigits}</p>
        </div>
    );

    // Language switcher component
    const LanguageSwitcher = () => (
        <div className="flex items-center justify-end gap-4 p-4 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-xl mb-6">
            <span className="text-sm font-medium text-gray-700">Langue / Language:</span>
            <div className="flex items-center gap-2 bg-white rounded-lg p-1 shadow-sm border border-gray-200">
                <button
                    type="button"
                    onClick={() => {
                        localStorage.setItem('selectedLanguage', 'Français');
                        setCurrentLanguage('Français');
                    }}
                    className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        currentLanguage === 'Français'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100'
                    }`}
                >
                    Français
                </button>
                <button
                    type="button"
                    onClick={() => {
                        localStorage.setItem('selectedLanguage', 'English');
                        setCurrentLanguage('English');
                    }}
                    className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        currentLanguage === 'English'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100'
                    }`}
                >
                    Arabe
                </button>
            </div>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 py-6">
            {/* Language Switcher */}
            <LanguageSwitcher />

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
                            <h1 className="text-2xl font-bold">{t.bankName}</h1>
                            <p className="text-blue-200 text-sm">{t.formTitle} - {t.formSubtitle}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-sm text-blue-200">{t.formNumber} #STB-{new Date().getFullYear()}-{Math.floor(Math.random() * 1000)}</div>
                        <div className="text-xs text-blue-300">{t.formVersion}</div>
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
                        {t.page} {currentPage}/2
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
                    {t.downloadPdf}
                </button>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="bg-white rounded-xl shadow-md border border-gray-200 p-8 mb-6">
                    {currentPage === 1 && (
                        <div className="space-y-8">
                            {/* PARTIE BANQUE */}
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">{t.bankSection}</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.agency}</label>
                                        <input type="text" name="agence" value={formData.agence} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.agencyCode}</label>
                                        <input type="text" name="codeAgence" value={formData.codeAgence} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <RIBInput />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.accountNumber}</label>
                                        <input type="text" name="numeroCompte" value={formData.numeroCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.openingDate}</label>
                                        <input
                                            type="date"
                                            name="dateOuverture"
                                            value={formData.dateOuverture}
                                            onChange={handleChange}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.accountType}</label>
                                        <select name="typeCompte" value={formData.typeCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value={t.currentAccount}>{t.currentAccount}</option>
                                            <option value={t.savingsAccount}>{t.savingsAccount}</option>
                                            <option value={t.professionalAccount}>{t.professionalAccount}</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.accountNature}</label>
                                        <select name="natureCompte" value={formData.natureCompte} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value={t.individual}>{t.individual}</option>
                                            <option value={t.professional}>{t.professional}</option>
                                            <option value={t.joint}>{t.joint}</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.currency}</label>
                                        <select name="devise" value={formData.devise} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="TND">TND</option>
                                            <option value="EUR">EUR</option>
                                            <option value="USD">USD</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* INFORMATIONS PERSONNELLES */}
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">{t.personalInfoSection}</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.lastName} *</label>
                                        <input
                                            type="text"
                                            name="nom"
                                            value={formData.nom}
                                            onChange={handleChange}
                                            className={`w-full p-2 border ${errors.nom ? 'border-red-500' : 'border-gray-300'} rounded-md uppercase`}
                                            placeholder={t.lastNamePlaceholder}
                                        />
                                        {errors.nom && <p className="text-xs text-red-600 mt-1">{errors.nom}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.firstName} *</label>
                                        <input
                                            type="text"
                                            name="prenom"
                                            value={formData.prenom}
                                            onChange={handleChange}
                                            className={`w-full p-2 border ${errors.prenom ? 'border-red-500' : 'border-gray-300'} rounded-md`}
                                            placeholder={t.firstNamePlaceholder}
                                        />
                                        {errors.prenom && <p className="text-xs text-red-600 mt-1">{errors.prenom}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.birthDate} *</label>
                                        <input
                                            type="date"
                                            name="dateNaissance"
                                            value={formData.dateNaissance}
                                            onChange={handleChange}
                                            className={`w-full p-2 border ${errors.dateNaissance ? 'border-red-500' : 'border-gray-300'} rounded-md`}
                                        />
                                        {errors.dateNaissance && <p className="text-xs text-red-600 mt-1">{errors.dateNaissance}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.birthPlace}</label>
                                        <input type="text" name="lieuNaissance" value={formData.lieuNaissance} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.nationality}</label>
                                        <input type="text" name="nationalite" value={formData.nationalite} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.gender} *</label>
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
                                                <span className="text-sm">{t.male}</span>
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
                                                <span className="text-sm">{t.female}</span>
                                            </label>
                                        </div>
                                        {errors.sexe && <p className="text-xs text-red-600 mt-1">{errors.sexe}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.maritalStatus}</label>
                                        <select name="situationFamiliale" value={formData.situationFamiliale} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value={t.single}>{t.single}</option>
                                            <option value={t.married}>{t.married}</option>
                                            <option value={t.divorced}>{t.divorced}</option>
                                            <option value={t.widowed}>{t.widowed}</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.idNumber} *</label>
                                        <input type="text" name="numeroPiece" value={formData.numeroPiece} onChange={handleChange} className={`w-full p-2 border ${errors.numeroPiece ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.numeroPiece && <p className="text-xs text-red-600 mt-1">{errors.numeroPiece}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.issueDate}</label>
                                        <input
                                            type="date"
                                            name="dateDelivrance"
                                            value={formData.dateDelivrance}
                                            onChange={handleChange}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.issuePlace}</label>
                                        <input type="text" name="lieuDelivrance" value={formData.lieuDelivrance} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.expiryDate}</label>
                                        <input
                                            type="date"
                                            name="dateExpiration"
                                            value={formData.dateExpiration}
                                            onChange={handleChange}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* ADRESSE ET COORDONNÉES */}
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">{t.addressSection}</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">{t.fullAddress} *</label>
                                        <input type="text" name="adresse" value={formData.adresse} onChange={handleChange} className={`w-full p-2 border ${errors.adresse ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.adresse && <p className="text-xs text-red-600 mt-1">{errors.adresse}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.city}</label>
                                        <input type="text" name="ville" value={formData.ville} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.postalCode}</label>
                                        <input type="text" name="codePostal" value={formData.codePostal} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.governorate}</label>
                                        <select name="gouvernorat" value={formData.gouvernorat} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value="">{t.selectGovernorate}</option>
                                            {gouvernoratsTunisie.map(gov => <option key={gov} value={gov}>{gov}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.phone}</label>
                                        <input type="text" name="telephone" value={formData.telephone} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.mobile} *</label>
                                        <input type="text" name="mobile" value={formData.mobile} onChange={handleChange} className={`w-full p-2 border ${errors.mobile ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.mobile && <p className="text-xs text-red-600 mt-1">{errors.mobile}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.email} *</label>
                                        <input type="email" name="email" value={formData.email} onChange={handleChange} className={`w-full p-2 border ${errors.email ? 'border-red-500' : 'border-gray-300'} rounded-md`} />
                                        {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {currentPage === 2 && (
                        <div className="space-y-8">
                            {/* INFORMATIONS PROFESSIONNELLES */}
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">{t.professionalSection}</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.profession}</label>
                                        <input type="text" name="profession" value={formData.profession} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.activitySector}</label>
                                        <select name="secteurActivite" value={formData.secteurActivite} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value={t.public}>{t.public}</option>
                                            <option value={t.private}>{t.private}</option>
                                            <option value={t.mixed}>{t.mixed}</option>
                                            <option value={t.selfEmployed}>{t.selfEmployed}</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.employer}</label>
                                        <input type="text" name="employeur" value={formData.employeur} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">{t.employerAddress}</label>
                                        <input type="text" name="adresseEmployeur" value={formData.adresseEmployeur} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.professionalPhone}</label>
                                        <input type="text" name="telephoneProfessionnel" value={formData.telephoneProfessionnel} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.monthlyIncome}</label>
                                        <input type="number" name="revenusMensuels" value={formData.revenusMensuels} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                </div>
                            </div>

                            {/* INFORMATIONS COMPLÉMENTAIRES */}
                            <div className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4">{t.additionalInfoSection}</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 mb-2">{t.status}</label>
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
                                                <span className="text-sm">{t.resident}</span>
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
                                                <span className="text-sm">{t.nonResident}</span>
                                            </label>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700">{t.taxResidenceCountry}</label>
                                        <input type="text" name="paysResidenceFiscale" value={formData.paysResidenceFiscale} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700 mb-2">{t.otherAccounts}</label>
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
                                                <span className="text-sm">{t.yes}</span>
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
                                                <span className="text-sm">{t.no}</span>
                                            </label>
                                        </div>
                                    </div>
                                    {formData.autresComptes === 'Oui' && (
                                        <div className="md:col-span-2">
                                            <label className="block text-xs font-medium text-gray-700">{t.ifYesSpecify}</label>
                                            <input type="text" name="autresComptesPrecisions" value={formData.autresComptesPrecisions} onChange={handleChange} placeholder={`${t.otherAccounts}, ${t.taxResidenceCountry}...`} className="w-full p-2 border border-gray-300 rounded-md" />
                                        </div>
                                    )}
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-medium text-gray-700">{t.accountPurpose}</label>
                                        <select name="objetOuverture" value={formData.objetOuverture} onChange={handleChange} className="w-full p-2 border border-gray-300 rounded-md">
                                            <option value={t.salaryManagement}>{t.salaryManagement}</option>
                                            <option value={t.savings}>{t.savings}</option>
                                            <option value={t.investment}>{t.investment}</option>
                                            <option value={t.other}>{t.other}</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* SIGNATURE */}
                            <div id="signature-section" className="border-l-4 border-blue-800 pl-4">
                                <h3 className="text-lg font-bold text-blue-900 mb-4 flex items-center gap-2">
                                    <FileSignature className="w-5 h-5" />
                                    {t.signatureSection}
                                </h3>
                                <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-700 mb-4">
                                        {t.drawSignature}
                                    </p>

                                    <SignaturePad
                                        onSignatureChange={handleSignatureChange}
                                        initialSignature={signatureDataUrl}
                                        t={t}
                                    />

                                    {errors.signature && (
                                        <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
                                            <AlertCircle className="w-3 h-3" />
                                            {errors.signature}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* DÉCLARATION */}
                            <div className="border-l-4 border-green-700 pl-4">
                                <h3 className="text-lg font-bold text-green-800 mb-4">{t.declarationSection}</h3>
                                <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
                                    <p className="text-sm text-gray-700 italic leading-relaxed mb-6">
                                        {t.declarationText}
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 mb-2">{t.date}</label>
                                            <input
                                                type="text"
                                                value={getCurrentDateForPDF()}
                                                readOnly
                                                className="w-full p-2 border border-gray-300 rounded-md bg-gray-100"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 mb-2">
                                                {t.accountHolderSignature}
                                            </label>
                                            {signatureDataUrl ? (
                                                <div className="border border-gray-300 rounded-md p-2 bg-white">
                                                    <img
                                                        src={signatureDataUrl}
                                                        alt="Signature"
                                                        className="max-h-16 object-contain"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="border-b-2 border-gray-400 w-full h-10 mt-2"></div>
                                            )}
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
                        {t.previousPage}
                    </button>

                    {currentPage < 2 ? (
                        <button
                            type="button"
                            onClick={() => setCurrentPage(currentPage + 1)}
                            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
                        >
                            {t.nextPage}
                            <ChevronRight className="w-4 h-4 inline ml-1" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={generatePDF}
                            className="px-8 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700"
                        >
                            <Download className="w-4 h-4 inline mr-1" />
                            {t.downloadPdf}
                        </button>
                    )}
                </div>
            </form>
        </div>
    );
};

export default STBForm;