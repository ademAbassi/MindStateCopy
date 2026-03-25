import React, { useEffect, useMemo, useRef, useState } from "react";
import countries from "i18n-iso-countries";
import frLocale from "i18n-iso-countries/langs/fr.json";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { ocrService, type OCRResponseData } from "../../../api/ocrService";

import { PDFDocument, PDFFont, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

import "./FormulaireATB.css";

countries.registerLocale(frLocale);

type OuiNon = "Oui" | "Non" | "";
type Segment = "Compte particulier" | "Professionnel" | "";
type Devise = "TND" | "USD" | "EUR" | "DTC" | "Autre";
type CompteType = "Chèque" | "Courant" | "Epargne";

type FormState = {
    agence: string;
    date: string;
    bnDuClient: string;
    segment: Segment;

    sexe: string;
    civilite: string;
    dateNaissance: string;

    prenom: string;
    prenomPere: string;
    lieuNaissance: string;
    paysNaissance: string;

    prenomGrandPere: string;
    nomFamille: string;

    indicateurResidence: string;
    nomMere: string;
    nationalite: string;
    pieceIdentite: string;

    autreNationalite: string;

    numeroPiece: string;
    dateDelivrance: string;
    lieuDelivrance: string;
    dateExpiration: string;

    citoyenAmericain: OuiNon;
    ppe: OuiNon;
    greenCard: OuiNon;
    residentUS: OuiNon;
    beneficiaireReel: OuiNon;
    contribuableUS: OuiNon;
    procuration: OuiNon;

    residencePrincipale: {
        adresse: string;
        codePostal: string;
        ville: string;
        gouvernoratRegion: string;
        pays: string;
        boitePostale: string;
    };

    detailsContact: {
        tel: string;
        telPortable: string;
        emailPersonnel: string;
    };

    adresseCorrespondanceChoix: string;
    adresseCorrespondance: {
        adresse: string;
        codePostal: string;
        ville: string;
        gouvernoratRegion: string;
        pays: string;
        boitePostale: string;
    };

    recevoirReleves: OuiNon;

    etatCivil: string;
    typeResidence: string;
    proprietaireVoiture: OuiNon;

    nomPrenomConjoint: string;
    nbPersonnesCharge: string;
    nbEnfants: string;

    profession: string;
    telProfessionnel: string;

    nomEmployeur: string;
    telPortableProfessionnel: string;

    dateEmbauche: string;
    sourceRevenu: string;
    fax: string;

    revenuMensuelNet: string;
    emailProfessionnel: string;

    adresseProfessionnelle: {
        adresse: string;
        codePostal: string;
        ville: string;
        gouvernoratRegion: string;
        pays: string;
        boitePostale: string;
    };

    autresSourcesRevenus: string;
    montantAutresRevenus: string;

    reservePro: {
        nomCommercial: string;
        secteurActivite: string;
        dateDebutActivite: string;
        matriculeFiscale: string;
        nbEmployes: string;
        dateEnregistrement: string;
        chiffreAffaire: string;
        lieuEnregistrement: string;
    };

    relationAutresBanques: OuiNon;
    raisonRelationAutresBanques: string;
    nomsBanques: string;

    comptes: Array<{
        typeCompte: CompteType;
        selected: boolean;
        devise: Devise;
        nombre: string;
    }>;

    servicesRattaches: {
        atbMessenger: boolean;
        atbnetMobile: boolean;
        cartesBancaires: boolean;
        mobilink: boolean;
    };

    bankAccountNumbers: string[][][];
    bankApproval: {
        chargeClientele: string;
        directeurAgence: string;
    };

    signatureLieu: string;
    signatureDate: string;

    signatures: {
        client1: string;
        client2: string;
        chargeClientele: string;
        directeurAgence: string;
    };

};

const SEXE_OPTIONS = ["Choisissez un élément", "Masculin", "Féminin"] as const;
const CIVILITE_OPTIONS = ["Choisissez un élément", "Monsieur", "Madame"] as const;
const PIECE_IDENTITE_OPTIONS = ["Choisissez un élément", "CIN", "Passeport", "Carte de séjour"] as const;
const ETAT_CIVIL_OPTIONS = ["Choisissez un élément", "Célibataire", "Marié(e)", "Divorcé(e)", "Veuf(ve)"] as const;
const DROPDOWN_GENERIC = ["Choisissez un élément", "Option 1", "Option 2", "Option 3"] as const;

const BANK_ACCOUNT_BLOCKS = [4, 5, 4] as const;
const createBankAccountNumbers = () =>
    BANK_ACCOUNT_BLOCKS.map((cellsCount) => Array.from({ length: 3 }, () => Array.from({ length: cellsCount }, () => "")));

const initialState: FormState = {
    agence: "",
    date: "",
    bnDuClient: "",
    segment: "",

    sexe: "Choisissez un élément",
    civilite: "Choisissez un élément",
    dateNaissance: "",

    prenom: "",
    prenomPere: "",
    lieuNaissance: "",
    paysNaissance: "",

    prenomGrandPere: "",
    nomFamille: "",

    indicateurResidence: "Choisissez un élément",
    nomMere: "",
    nationalite: "",
    pieceIdentite: "Choisissez un élément",

    autreNationalite: "",

    numeroPiece: "",
    dateDelivrance: "",
    lieuDelivrance: "",
    dateExpiration: "",

    citoyenAmericain: "",
    ppe: "",
    greenCard: "",
    residentUS: "",
    beneficiaireReel: "",
    contribuableUS: "",
    procuration: "",

    residencePrincipale: {
        adresse: "",
        codePostal: "",
        ville: "",
        gouvernoratRegion: "",
        pays: "",
        boitePostale: "",
    },

    detailsContact: {
        tel: "",
        telPortable: "",
        emailPersonnel: "",
    },

    adresseCorrespondanceChoix: "Choisissez un élément",
    adresseCorrespondance: {
        adresse: "",
        codePostal: "",
        ville: "",
        gouvernoratRegion: "",
        pays: "",
        boitePostale: "",
    },

    recevoirReleves: "",

    etatCivil: "Choisissez un élément",
    typeResidence: "Choisissez un élément",
    proprietaireVoiture: "",

    nomPrenomConjoint: "",
    nbPersonnesCharge: "",
    nbEnfants: "",

    profession: "",
    telProfessionnel: "",

    nomEmployeur: "",
    telPortableProfessionnel: "",

    dateEmbauche: "",
    sourceRevenu: "",
    fax: "",

    revenuMensuelNet: "",
    emailProfessionnel: "",

    adresseProfessionnelle: {
        adresse: "",
        codePostal: "",
        ville: "",
        gouvernoratRegion: "",
        pays: "",
        boitePostale: "",
    },

    autresSourcesRevenus: "Choisissez un élément",
    montantAutresRevenus: "",

    reservePro: {
        nomCommercial: "",
        secteurActivite: "",
        dateDebutActivite: "",
        matriculeFiscale: "",
        nbEmployes: "",
        dateEnregistrement: "",
        chiffreAffaire: "",
        lieuEnregistrement: "",
    },

    relationAutresBanques: "",
    raisonRelationAutresBanques: "Choisissez un élément",
    nomsBanques: "",

    comptes: [
        { typeCompte: "Chèque", selected: false, devise: "TND", nombre: "" },
        { typeCompte: "Courant", selected: false, devise: "TND", nombre: "" },
        { typeCompte: "Epargne", selected: false, devise: "TND", nombre: "" },
    ],

    servicesRattaches: {
        atbMessenger: false,
        atbnetMobile: false,
        cartesBancaires: false,
        mobilink: false,
    },

    bankAccountNumbers: createBankAccountNumbers(),


    bankApproval: {
        chargeClientele: "",
        directeurAgence: "",
    },

    signatureLieu: "",
    signatureDate: "",

    signatures: {
        client1: "",
        client2: "",
        chargeClientele: "",
        directeurAgence: "",
    },




};

function cx(...classes: Array<string | false | undefined | null>) {
    return classes.filter(Boolean).join(" ");
}

function FieldLabel({
    children,
    required,
    footnote,
}: {
    children: React.ReactNode;
    required?: boolean;
    footnote?: string;
}) {
    return (
        <span className="atb-label">
            {children}
            {required ? <span className="atb-required"> *</span> : null}
            {footnote ? <sup className="atb-footnote">{footnote}</sup> : null}
        </span>
    );
}

function SignaturePad({
    value,
    onChange,
}: {
    value: string;
    onChange: (dataUrl: string) => void;
}) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const drawing = useRef(false);

    const getPos = (e: React.PointerEvent) => {
        const canvas = canvasRef.current!;
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const start = (e: React.PointerEvent) => {
        drawing.current = true;
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d")!;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
    };

    const move = (e: React.PointerEvent) => {
        if (!drawing.current) return;
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d")!;
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    };

    const end = () => {
        drawing.current = false;
        const canvas = canvasRef.current!;
        onChange(canvas.toDataURL("image/png"));
    };

    const clear = () => {
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        onChange("");
    };

    useEffect(() => {
        // si tu veux recharger une signature existante dans le canvas
        if (!value) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        img.src = value;
    }, []);

    return (
        <div className="atb-signPad">
            <canvas
                ref={canvasRef}
                width={320}
                height={90}
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={end}
                onPointerLeave={end}
                className="atb-signCanvas"
            />
            <button type="button" className="atb-btn" onClick={clear}>Effacer</button>
        </div>
    );
}


function Cell({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={cx("atb-cell", className)}>{children}</div>;
}

function Input({
    value,
    onChange,
    type = "text",
    disabled = false,
}: {
    value: string;
    onChange: (v: string) => void;
    type?: React.HTMLInputTypeAttribute;
    disabled?: boolean;
}) {
    return (
        <input
            className={cx("atb-input", disabled && "atb-inputDisabled")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            type={type}
            disabled={disabled}
        />
    );
}

function Select({
    value,
    onChange,
    options,
    disabled = false,
}: {
    value: string;
    onChange: (v: string) => void;
    options: Array<string>;
    disabled?: boolean;
}) {
    return (
        <select
            className={cx("atb-select", disabled && "atb-inputDisabled")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
        >
            {options.map((o) => (
                <option key={o} value={o}>
                    {o}
                </option>
            ))}
        </select>
    );
}

function RadioOuiNon({ value, onChange }: { value: OuiNon; onChange: (v: OuiNon) => void }) {
    return (
        <div className="atb-radioRow">
            {(["Oui", "Non"] as const).map((opt) => (
                <label key={opt} className="atb-radioLabel">
                    <input type="radio" className="atb-radio" checked={value === opt} onChange={() => onChange(opt)} />
                    <span>{opt}</span>
                </label>
            ))}
        </div>
    );
}

function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
    return (
        <label className="atb-checkLabel">
            <input type="checkbox" className="atb-check" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            <span>{label}</span>
        </label>
    );
}

function SectionBar({ title }: { title: string }) {
    return <div className="atb-section">{title}</div>;
}

function SubSectionTitle({ title }: { title: string }) {
    return <div className="atb-subSection">{title}</div>;
}

type FormulaireATBProps = {
    scannedData?: OCRResponseData;
};

export default function FormulaireATB({ scannedData }: FormulaireATBProps) {
    const PDF_MARGIN_MM = 8;
    const EXPORT_FORM_WIDTH_MM = 210 - PDF_MARGIN_MM * 2;

    const [form, setForm] = useState<FormState>(initialState);
    const [isExporting, setIsExporting] = useState(false);
    const [isOcrLoading, setIsOcrLoading] = useState(false);
    const [ocrMessage, setOcrMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
    const formRef = useRef<HTMLDivElement | null>(null);
    const ocrInputRef = useRef<HTMLInputElement | null>(null);

    const gridRefs = useRef<Array<Array<Array<HTMLInputElement | null>>>>(
        BANK_ACCOUNT_BLOCKS.map((cellsCount) => Array.from({ length: 3 }, () => Array.from({ length: cellsCount }, () => null)))
    );

    const focusCell = (b: number, r: number, c: number) => {
        gridRefs.current?.[b]?.[r]?.[c]?.focus();
    };

    const nextCell = (b: number, r: number, c: number) => {
        const cols = BANK_ACCOUNT_BLOCKS[b];
        if (c + 1 < cols) return { b, r, c: c + 1 };
        if (r + 1 < 3) return { b, r: r + 1, c: 0 };
        if (b + 1 < BANK_ACCOUNT_BLOCKS.length) return { b: b + 1, r: 0, c: 0 };
        return null;
    };

    const prevCell = (b: number, r: number, c: number) => {
        if (c - 1 >= 0) return { b, r, c: c - 1 };
        if (r - 1 >= 0) return { b, r: r - 1, c: BANK_ACCOUNT_BLOCKS[b] - 1 };
        if (b - 1 >= 0) return { b: b - 1, r: 2, c: BANK_ACCOUNT_BLOCKS[b - 1] - 1 };
        return null;
    };


    const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((p) => ({ ...p, [key]: value }));

    // =========================
    // PDF TEMPLATE DOWNLOAD (MODIF: EXACT STYLE + PAGE=0 + COORDS DIRECTES + SANS TOAST)
    // =========================
    const ATB_TEMPLATE_URL = "/atb_template.pdf";
    const ATB_FONT_URL = "/Rubik-VariableFont_wght.ttf";

    const formatISOToFR = (iso: string) => {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
        const [y, m, d] = iso.split("-");
        return `${d}/${m}/${y}`;
    };

    type Coord = { page: number; x: number; y: number; width: number; height: number };

    const COORDS = {

        // En-tête
        agence: { page: 1, x: 121, y: 795, width: 89, height: 15 },
        dateHeader: { page: 1, x: 240, y: 795, width: 84, height: 12 },
        bnClient: { page: 1, x: 378, y: 794, width: 71, height: 14 },

        segment_particulier: { page: 1, x: 171, y: 784, width: 14, height: 12 },
        segment_professionnel: { page: 1, x: 342, y: 783, width: 12, height: 13 },


        // Page 1 - Identité
        prenom: { page: 1, x: 57, y: 726, width: 94, height: 10 },
        nom: { page: 1, x: 225, y: 710, width: 65, height: 12 },
        dateNaissance: { page: 1, x: 369, y: 739, width: 141, height: 10 },
        lieuNaissance: { page: 1, x: 361, y: 725, width: 61, height: 10 },
        prenomGrandPere: { page: 1, x: 99, y: 712, width: 59, height: 10 },
        nomMere: { page: 1, x: 78, y: 697, width: 77, height: 11 },
        nationalite: { page: 1, x: 211, y: 698, width: 67, height: 8 },
        indicateurResidence: { page: 1, x: 384, y: 712, width: 139, height: 10 },
        pieceIdentite: { page: 1, x: 355, y: 699, width: 136, height: 7 },
        sexe: { page: 1, x: 45, y: 739, width: 87, height: 10 },
        civilite: { page: 1, x: 177, y: 739, width: 100, height: 10 },
        paysNaissance: { page: 1, x: 497, y: 726, width: 65, height: 10 },

        numeroPiece: { page: 1, x: 328, y: 684, width: 87, height: 12 },
        dateDelivrance: { page: 1, x: 491, y: 682, width: 68, height: 14 },
        lieuDelivrance: { page: 1, x: 361, y: 668, width: 56, height: 12 },
        dateExpiration: { page: 1, x: 484, y: 669, width: 72, height: 10 },

        // Résidence principale
        res_adresse: { page: 1, x: 54, y: 559, width: 87, height: 15 },
        res_codePostal: { page: 1, x: 209, y: 569, width: 54, height: 9 },
        res_gouv: { page: 1, x: 239, y: 555, width: 77, height: 9 },
        res_ville: { page: 1, x: 302, y: 569, width: 138, height: 9 },
        res_pays: { page: 1, x: 366, y: 556, width: 64, height: 10 },
        res_bp: { page: 1, x: 506, y: 556, width: 53, height: 10 },

        // Contact
        tel: { page: 1, x: 53, y: 528, width: 92, height: 11 },
        telPortable: { page: 1, x: 235, y: 529, width: 94, height: 9 },
        emailPerso: { page: 1, x: 410, y: 529, width: 99, height: 9 },

        // Adresse correspondance
        corr_adresse: { page: 1, x: 55, y: 492, width: 92, height: 16 },
        corr_codePostal: { page: 1, x: 207, y: 503, width: 54, height: 9 },
        corr_gouv: { page: 1, x: 237, y: 489, width: 91, height: 10 },
        corr_ville: { page: 1, x: 296, y: 501, width: 121, height: 12 },
        corr_pays: { page: 1, x: 366, y: 490, width: 69, height: 9 },
        corr_bp: { page: 1, x: 506, y: 490, width: 50, height: 9 },

        // Social
        etatCivil: { page: 1, x: 55, y: 449, width: 75, height: 12 },
        typeResidence: { page: 1, x: 230, y: 449, width: 109, height: 11 },
        conjoint: { page: 1, x: 114, y: 434, width: 99, height: 12 },
        nbCharge: { page: 1, x: 345, y: 434, width: 56, height: 13 },
        nbEnfants: { page: 1, x: 475, y: 434, width: 72, height: 12 },

        // Pro
        profession: { page: 1, x: 64, y: 406, width: 178, height: 10 },
        telPro: { page: 1, x: 431, y: 406, width: 90, height: 11 },
        employeur: { page: 1, x: 91, y: 395, width: 126, height: 10 },
        telPortablePro: { page: 1, x: 463, y: 395, width: 85, height: 9 },
        dateEmbauche: { page: 1, x: 81, y: 380, width: 84, height: 11 },
        sourceRevenu: { page: 1, x: 254, y: 380, width: 87, height: 11 },
        fax: { page: 1, x: 385, y: 381, width: 120, height: 10 },
        revenuMensuel: { page: 1, x: 155, y: 368, width: 131, height: 10 },
        emailPro: { page: 1, x: 429, y: 368, width: 107, height: 10 },

        // Adresse pro
        pro_adresse: { page: 1, x: 54, y: 331, width: 98, height: 18 },
        pro_codePostal: { page: 1, x: 206, y: 341, width: 64, height: 9 },
        pro_gouv: { page: 1, x: 236, y: 329, width: 92, height: 9 },
        pro_ville: { page: 1, x: 294, y: 341, width: 128, height: 10 },
        pro_pays: { page: 1, x: 359, y: 329, width: 78, height: 9 },
        pro_bp: { page: 1, x: 504, y: 329, width: 62, height: 10 },

        autresRevenus: { page: 1, x: 107, y: 316, width: 163, height: 9 },
        montantAutres: { page: 1, x: 462, y: 316, width: 97, height: 9 },

        // Reserve pro
        nomCommercial: { page: 1, x: 80, y: 288, width: 148, height: 10 },
        secteurActivite: { page: 1, x: 362, y: 288, width: 146, height: 10 },
        dateDebutActivite: { page: 1, x: 91, y: 274, width: 127, height: 12 },
        matriculeFiscale: { page: 1, x: 361, y: 276, width: 126, height: 8 },
        nbEmployes: { page: 1, x: 89, y: 262, width: 130, height: 11 },
        dateEnregistrement: { page: 1, x: 377, y: 262, width: 125, height: 10 },
        chiffreAffaire: { page: 1, x: 76, y: 250, width: 130, height: 11 },
        lieuEnregistrement: { page: 1, x: 374, y: 249, width: 122, height: 12 },

        // Relation autres banques
        nomsBanques: { page: 1, x: 120, y: 209, width: 177, height: 9 },
        raisonAutresBanques: { page: 1, x: 450, y: 222, width: 99, height: 10 },

        // RADIOS - Page1
        citoyenUS_yes: { page: 1, x: 168, y: 654, width: 13, height: 9 },
        citoyenUS_no: { page: 1, x: 209, y: 654, width: 10, height: 9 },

        green_yes: { page: 1, x: 168, y: 641, width: 13, height: 10 },
        green_no: { page: 1, x: 208, y: 641, width: 12, height: 10 },

        beneficiaire_yes: { page: 1, x: 488, y: 626, width: 14, height: 11 },
        beneficiaire_no: { page: 1, x: 529, y: 626, width: 14, height: 10 },

        ppe_yes: { page: 1, x: 489, y: 647, width: 12, height: 12 },
        ppe_no: { page: 1, x: 530, y: 647, width: 11, height: 12 },

        resident_yes: { page: 1, x: 167, y: 625, width: 15, height: 12 },
        resident_no: { page: 1, x: 207, y: 626, width: 14, height: 10 },

        contribuable_yes: { page: 1, x: 167, y: 613, width: 15, height: 9 },
        contribuable_no: { page: 1, x: 207, y: 612, width: 12, height: 10 },

        procuration_yes: { page: 1, x: 488, y: 612, width: 14, height: 12 },
        procuration_no: { page: 1, x: 527, y: 611, width: 16, height: 12 },

        recevoir_yes: { page: 1, x: 152, y: 477, width: 16, height: 10 },
        recevoir_no: { page: 1, x: 195, y: 477, width: 16, height: 11 },

        voiture_yes: { page: 1, x: 493, y: 449, width: 13, height: 12 },
        voiture_no: { page: 1, x: 528, y: 449, width: 14, height: 12 },

        relationBanques_yes: { page: 1, x: 171, y: 222, width: 20, height: 12 },
        relationBanques_no: { page: 1, x: 235, y: 222, width: 14, height: 11 },

        // Page 2 - Type compte
        type_cheque: { page: 2, x: 23, y: 782, width: 11, height: 12 },
        type_courant: { page: 2, x: 22, y: 769, width: 14, height: 12 },
        type_epargne: { page: 2, x: 23, y: 755, width: 12, height: 11 },

        // Page 2 - Devise (par ligne)
        cheque_tnd: { page: 2, x: 88, y: 782, width: 15, height: 11 },
        cheque_usd: { page: 2, x: 138, y: 783, width: 15, height: 9 },
        cheque_eur: { page: 2, x: 188, y: 782, width: 14, height: 12 },
        cheque_dtc: { page: 2, x: 239, y: 783, width: 12, height: 10 },
        cheque_autre: { page: 2, x: 287, y: 783, width: 14, height: 10 },

        courant_tnd: { page: 2, x: 87, y: 768, width: 18, height: 12 },
        courant_usd: { page: 2, x: 137, y: 769, width: 17, height: 12 },
        courant_eur: { page: 2, x: 189, y: 768, width: 13, height: 12 },
        courant_dtc: { page: 2, x: 239, y: 768, width: 13, height: 12 },
        courant_autre: { page: 2, x: 287, y: 768, width: 13, height: 12 },

        epargne_tnd: { page: 2, x: 88, y: 754, width: 15, height: 13 },
        epargne_usd: { page: 2, x: 138, y: 755, width: 15, height: 12 },
        epargne_eur: { page: 2, x: 188, y: 755, width: 14, height: 11 },
        epargne_dtc: { page: 2, x: 238, y: 755, width: 13, height: 10 },
        epargne_autre: { page: 2, x: 287, y: 755, width: 14, height: 12 },


        // Page 2 - Services rattachés (checkbox)
        svc_messenger: { page: 2, x: 19, y: 718, width: 14, height: 12 },
        svc_atbnet: { page: 2, x: 139, y: 718, width: 16, height: 12 },
        svc_cartes: { page: 2, x: 263, y: 719, width: 16, height: 12 },
        svc_mobilink: { page: 2, x: 391, y: 718, width: 15, height: 12 },
        g1_r1_c1: { page: 2, x: 160, y: 503, width: 23, height: 11 },
        g1_r1_c2: { page: 2, x: 183, y: 503, width: 23, height: 11 },
        g1_r1_c3: { page: 2, x: 206, y: 504, width: 26, height: 10 },
        g1_r1_c4: { page: 2, x: 230, y: 504, width: 31, height: 9 },

        g1_r2_c1: { page: 2, x: 160, y: 491, width: 23, height: 10 },
        g1_r2_c2: { page: 2, x: 182, y: 491, width: 25, height: 9 },
        g1_r2_c3: { page: 2, x: 206, y: 491, width: 25, height: 9 },
        g1_r2_c4: { page: 2, x: 230, y: 491, width: 31, height: 11 },

        g1_r3_c1: { page: 2, x: 160, y: 479, width: 23, height: 9 },
        g1_r3_c2: { page: 2, x: 182, y: 478, width: 25, height: 11 },
        g1_r3_c3: { page: 2, x: 206, y: 479, width: 25, height: 10 },
        g1_r3_c4: { page: 2, x: 231, y: 478, width: 30, height: 11 },

        // ===== Grille 2 (5 colonnes) =====
        g2_r1_c1: { page: 2, x: 275, y: 503, width: 23, height: 11 },
        g2_r1_c2: { page: 2, x: 297, y: 503, width: 26, height: 11 },
        g2_r1_c3: { page: 2, x: 322, y: 504, width: 24, height: 11 },
        g2_r1_c4: { page: 2, x: 345, y: 504, width: 25, height: 10 },
        g2_r1_c5: { page: 2, x: 368, y: 504, width: 23, height: 11 },

        g2_r2_c1: { page: 2, x: 274, y: 491, width: 25, height: 11 },
        g2_r2_c2: { page: 2, x: 298, y: 491, width: 25, height: 9 },
        g2_r2_c3: { page: 2, x: 322, y: 491, width: 23, height: 10 },
        g2_r2_c4: { page: 2, x: 345, y: 491, width: 23, height: 10 },
        g2_r2_c5: { page: 2, x: 367, y: 491, width: 25, height: 9 },

        g2_r3_c1: { page: 2, x: 275, y: 478, width: 24, height: 10 },
        g2_r3_c2: { page: 2, x: 298, y: 478, width: 25, height: 11 },
        g2_r3_c3: { page: 2, x: 321, y: 478, width: 25, height: 10 },
        g2_r3_c4: { page: 2, x: 345, y: 479, width: 24, height: 9 },
        g2_r3_c5: { page: 2, x: 368, y: 478, width: 25, height: 10 }, // (tu avais un doublon 3,4 -> ici c’est 3,5)

        // ===== Grille 3 (4 colonnes) =====
        g3_r1_c1: { page: 2, x: 414, y: 503, width: 25, height: 10 },
        g3_r1_c2: { page: 2, x: 438, y: 504, width: 24, height: 9 },
        g3_r1_c3: { page: 2, x: 460, y: 504, width: 23, height: 10 },
        g3_r1_c4: { page: 2, x: 483, y: 503, width: 24, height: 10 },

        g3_r2_c1: { page: 2, x: 413, y: 491, width: 26, height: 11 },
        g3_r2_c2: { page: 2, x: 437, y: 491, width: 25, height: 10 },
        g3_r2_c3: { page: 2, x: 460, y: 491, width: 24, height: 10 },
        g3_r2_c4: { page: 2, x: 483, y: 491, width: 23, height: 10 },

        g3_r3_c1: { page: 2, x: 414, y: 478, width: 26, height: 10 },
        g3_r3_c2: { page: 2, x: 439, y: 478, width: 23, height: 11 },
        g3_r3_c3: { page: 2, x: 460, y: 479, width: 25, height: 10 },
        g3_r3_c4: { page: 2, x: 484, y: 478, width: 23, height: 11 },

        nombre_cheque: { page: 2, x: 448, y: 780, width: 125, height: 12 },
        nombre_courant: { page: 2, x: 448, y: 766, width: 125, height: 12 },
        nombre_epargne: { page: 2, x: 448, y: 752, width: 125, height: 12 },

        // PAGE 2 - Contrôlé et approuvé par ✅
        chargeClientele: { page: 2, x: 109, y: 442, width: 128, height: 17 },
        directeurAgence: { page: 2, x: 115, y: 421, width: 124, height: 17 },

        signatureLieu: { page: 2, x: 31, y: 560, width: 68, height: 14 },

        signatureJour: { page: 2, x: 96, y: 559, width: 21, height: 18 },
        signatureMois: { page: 2, x: 117, y: 560, width: 22, height: 15 },

        // ✅ à ajuster si tu me donnes la vraie coord année
        signatureAnnee: { page: 2, x: 144, y: 560, width: 44, height: 14 },
        signature_client_1: { page: 1, x: 128, y: 105, width: 152, height: 31 },
        signature_client_2: { page: 2, x: 287, y: 544, width: 124, height: 33 },
        signature_charge: { page: 2, x: 391, y: 445, width: 112, height: 19 },
        signature_directeur: { page: 2, x: 377, y: 421, width: 120, height: 20 },



    } satisfies Record<string, Coord>;

    const GRID_COORDS: Coord[][][] = [
        // grille 1 (3x4)
        [
            [
                { page: 2, x: 160, y: 503, width: 23, height: 11 },
                { page: 2, x: 183, y: 503, width: 23, height: 11 },
                { page: 2, x: 206, y: 504, width: 26, height: 10 },
                { page: 2, x: 230, y: 504, width: 31, height: 9 },
            ],
            [
                { page: 2, x: 160, y: 491, width: 23, height: 10 },
                { page: 2, x: 182, y: 491, width: 25, height: 9 },
                { page: 2, x: 206, y: 491, width: 25, height: 9 },
                { page: 2, x: 230, y: 491, width: 31, height: 11 },
            ],
            [
                { page: 2, x: 160, y: 479, width: 23, height: 9 },
                { page: 2, x: 182, y: 478, width: 25, height: 11 },
                { page: 2, x: 206, y: 479, width: 25, height: 10 },
                { page: 2, x: 231, y: 478, width: 30, height: 11 },
            ],
        ],

        // grille 2 (3x5)
        [
            [
                { page: 2, x: 275, y: 503, width: 23, height: 11 },
                { page: 2, x: 297, y: 503, width: 26, height: 11 },
                { page: 2, x: 322, y: 504, width: 24, height: 11 },
                { page: 2, x: 345, y: 504, width: 25, height: 10 },
                { page: 2, x: 368, y: 504, width: 23, height: 11 },
            ],
            [
                { page: 2, x: 274, y: 491, width: 25, height: 11 },
                { page: 2, x: 298, y: 491, width: 25, height: 9 },
                { page: 2, x: 322, y: 491, width: 23, height: 10 },
                { page: 2, x: 345, y: 491, width: 23, height: 10 },
                { page: 2, x: 367, y: 491, width: 25, height: 9 },
            ],
            [
                { page: 2, x: 275, y: 478, width: 24, height: 10 },
                { page: 2, x: 298, y: 478, width: 25, height: 11 },
                { page: 2, x: 321, y: 478, width: 25, height: 10 },
                { page: 2, x: 345, y: 479, width: 24, height: 9 },
                { page: 2, x: 368, y: 478, width: 25, height: 10 }, // (3,5)
            ],
        ],

        // grille 3 (3x4)
        [
            [
                { page: 2, x: 414, y: 503, width: 25, height: 10 },
                { page: 2, x: 438, y: 504, width: 24, height: 9 },
                { page: 2, x: 460, y: 504, width: 23, height: 10 },
                { page: 2, x: 483, y: 503, width: 24, height: 10 },
            ],
            [
                { page: 2, x: 413, y: 491, width: 26, height: 11 },
                { page: 2, x: 437, y: 491, width: 25, height: 10 },
                { page: 2, x: 460, y: 491, width: 24, height: 10 },
                { page: 2, x: 483, y: 491, width: 23, height: 10 },
            ],
            [
                { page: 2, x: 414, y: 478, width: 26, height: 10 },
                { page: 2, x: 439, y: 478, width: 23, height: 11 },
                { page: 2, x: 460, y: 479, width: 25, height: 10 },
                { page: 2, x: 484, y: 478, width: 23, height: 11 },
            ],
        ],
    ];


    const isPlaceholder = (v: string) =>
        !v || v.trim() === "" || v.trim() === "Choisissez un élément";



    const fitText = (font: PDFFont, text: string, maxWidth: number, baseSize: number) => {
        let size = baseSize;
        const clean = (text ?? "").trim();
        while (size > 5 && font.widthOfTextAtSize(clean, size) > maxWidth) size -= 0.5;
        return { text: clean, size };
    };

    const drawTextBox = (
        page: any,
        font: PDFFont,
        value: string,
        coord: Coord,
        baseSize = 8,
        opts?: {
            align?: "left" | "center";   // X
            valign?: "middle" | "bottom"; // Y
            paddingX?: number;
            paddingY?: number;
        }
    ) => {
        if (!value || isPlaceholder(value)) return;

        const paddingX = opts?.paddingX ?? 1.5;
        const paddingY = opts?.paddingY ?? 0;

        const clean = (value ?? "").trim();
        const maxW = Math.max(0, coord.width - paddingX * 2);

        // fit text
        let size = baseSize;
        while (size > 5 && font.widthOfTextAtSize(clean, size) > maxW) size -= 0.5;

        const textW = font.widthOfTextAtSize(clean, size);
        const textH = font.heightAtSize(size);

        // X
        const x =
            (opts?.align ?? "left") === "center"
                ? coord.x + (coord.width - textW) / 2
                : coord.x + paddingX;

        // Y (coord.y = bottom)
        const y =
            (opts?.valign ?? "middle") === "middle"
                ? coord.y + (coord.height - textH) / 2
                : coord.y + paddingY;

        page.drawText(clean, { x, y, size, font, color: rgb(0, 0, 0) });
    };

    const drawSignatureImage = async (
        pdfDoc: PDFDocument,
        page: any,
        dataUrl: string,
        coord: Coord
    ) => {
        if (!dataUrl) return;

        // dataUrl: "data:image/png;base64,...."
        const base64 = dataUrl.split(",")[1];
        if (!base64) return;

        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const png = await pdfDoc.embedPng(bytes);

        // Option simple: on "stretch" à la box
        page.drawImage(png, {
            x: coord.x,
            y: coord.y,
            width: coord.width,
            height: coord.height,
        });
    };


    const drawGridCell = (page: any, font: PDFFont, value: string, coord: Coord, baseSize = 10) => {
        if (!value) return;
        const clean = value.trim().slice(0, 1);
        if (!clean) return;

        // taille
        let size = baseSize;
        while (size > 6 && font.widthOfTextAtSize(clean, size) > coord.width - 2) size -= 0.5;

        // centrage dans la case
        const textW = font.widthOfTextAtSize(clean, size);
        const x = coord.x + (coord.width - textW) / 2;
        const y = coord.y + (coord.height - size) / 2 + 1; // petit ajustement visuel

        page.drawText(clean, { x, y, size, font, color: rgb(0, 0, 0) });
    };


    const drawDot = (page: any, coord: Coord) => {
        // centre du "carré" coord
        const cx = coord.x + coord.width / 2;
        const cy = coord.y + coord.height / 2;
        page.drawCircle({ x: cx, y: cy, size: Math.min(coord.width, coord.height) / 3, color: rgb(0, 0, 0) });
    };

    const drawOuiNon = (page: any, value: OuiNon, yesCoord: Coord, noCoord: Coord) => {
        if (value === "Oui") drawDot(page, yesCoord);
        if (value === "Non") drawDot(page, noCoord);
    };


    const drawCheck = (page: any, checked: boolean, coord: Coord) => {
        if (!checked) return;
        // check = petit rond noir (safe visuellement)
        drawDot(page, coord);
    };

    const drawCenteredChar = (page: any, font: PDFFont, value: string, coord: Coord, baseSize = 9) => {
        const v = (value ?? "").slice(0, 1);
        if (!v.trim()) return;

        const maxW = Math.max(0, coord.width - 2);
        const { text, size } = fitText(font, v, maxW, baseSize);
        const textW = font.widthOfTextAtSize(text, size);

        const x = coord.x + (coord.width - textW) / 2;
        const y = coord.y + (coord.height - size) / 2 + 1;

        page.drawText(text, { x, y, size, font, color: rgb(0, 0, 0) });
    };

    const splitISODate = (iso: string) => {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { d: "", m: "", y: "" };
        const [y, m, d] = iso.split("-");
        return { d, m, y };
    };




    const downloadATBTemplatePDF = async () => {
        try {
            const templateUrl = ATB_TEMPLATE_URL;
            const existingPdfBytes = await fetch(templateUrl).then((res) => res.arrayBuffer());

            const pdfDoc = await PDFDocument.load(existingPdfBytes);

            // ✅ embed font (TTF) fallback Helvetica
            let font: PDFFont;
            try {
                pdfDoc.registerFontkit(fontkit);
                const fontBytes = await fetch(ATB_FONT_URL).then((res) => res.arrayBuffer());
                font = await pdfDoc.embedFont(fontBytes, { subset: true });
            } catch {
                console.warn("TTF font not loaded; using fallback Helvetica.");
                font = await pdfDoc.embedFont(StandardFonts.Helvetica);
            }

            // ✅ page 0
            const page1 = pdfDoc.getPage(0);
            const page2 = pdfDoc.getPage(1);

            drawTextBox(page2, font, form.signatureLieu, COORDS.signatureLieu, 9);

            const { d, m, y } = splitISODate(form.signatureDate);
            drawTextBox(page2, font, d, COORDS.signatureJour, 9, { centerX: true });
            drawTextBox(page2, font, m, COORDS.signatureMois, 9, { centerX: true });
            drawTextBox(page2, font, y, COORDS.signatureAnnee, 9, { centerX: true });





            const fontSize = 8;
            const textColor = rgb(0, 0, 0);

            drawTextBox(page1, font, form.agence, COORDS.agence, 8, { align: "center", valign: "middle" });
            drawTextBox(page1, font, formatISOToFR(form.date), COORDS.dateHeader, 8, { align: "center", valign: "middle" });
            drawTextBox(page1, font, form.bnDuClient, COORDS.bnClient, 8, { align: "center", valign: "middle" });

            if (form.segment === "Compte particulier") drawDot(page1, COORDS.segment_particulier);
            if (form.segment === "Professionnel") drawDot(page1, COORDS.segment_professionnel);


            drawTextBox(page1, font, form.prenom, COORDS.prenom, fontSize);
            drawTextBox(page1, font, form.nomFamille, COORDS.nom, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.dateNaissance), COORDS.dateNaissance, fontSize);
            drawTextBox(page1, font, form.lieuNaissance, COORDS.lieuNaissance, fontSize);

            drawTextBox(page1, font, form.prenomGrandPere, COORDS.prenomGrandPere, fontSize);
            drawTextBox(page1, font, form.nomMere, COORDS.nomMere, fontSize);
            drawTextBox(page1, font, form.nationalite, COORDS.nationalite, fontSize);

            drawTextBox(page1, font, form.sexe, COORDS.sexe, fontSize);
            drawTextBox(page1, font, form.civilite, COORDS.civilite, fontSize);
            drawTextBox(page1, font, form.paysNaissance, COORDS.paysNaissance, fontSize);

            drawTextBox(page1, font, form.indicateurResidence, COORDS.indicateurResidence, fontSize);
            drawTextBox(page1, font, form.pieceIdentite, COORDS.pieceIdentite, fontSize);

            drawTextBox(page1, font, form.numeroPiece, COORDS.numeroPiece, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.dateDelivrance), COORDS.dateDelivrance, fontSize);
            drawTextBox(page1, font, form.lieuDelivrance, COORDS.lieuDelivrance, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.dateExpiration), COORDS.dateExpiration, fontSize);

            // Résidence principale
            drawTextBox(page1, font, form.residencePrincipale.adresse, COORDS.res_adresse, 6.5);
            drawTextBox(page1, font, form.residencePrincipale.codePostal, COORDS.res_codePostal, fontSize);
            drawTextBox(page1, font, form.residencePrincipale.gouvernoratRegion, COORDS.res_gouv, fontSize);
            drawTextBox(page1, font, form.residencePrincipale.ville, COORDS.res_ville, fontSize);
            drawTextBox(page1, font, form.residencePrincipale.pays, COORDS.res_pays, fontSize);
            drawTextBox(page1, font, form.residencePrincipale.boitePostale, COORDS.res_bp, fontSize);

            // Contact
            drawTextBox(page1, font, form.detailsContact.tel, COORDS.tel, fontSize);
            drawTextBox(page1, font, form.detailsContact.telPortable, COORDS.telPortable, fontSize);
            drawTextBox(page1, font, form.detailsContact.emailPersonnel, COORDS.emailPerso, 7);

            // Correspondance
            drawTextBox(page1, font, form.adresseCorrespondance.adresse, COORDS.corr_adresse, 6.5);
            drawTextBox(page1, font, form.adresseCorrespondance.codePostal, COORDS.corr_codePostal, fontSize);
            drawTextBox(page1, font, form.adresseCorrespondance.gouvernoratRegion, COORDS.corr_gouv, fontSize);
            drawTextBox(page1, font, form.adresseCorrespondance.ville, COORDS.corr_ville, fontSize);
            drawTextBox(page1, font, form.adresseCorrespondance.pays, COORDS.corr_pays, fontSize);
            drawTextBox(page1, font, form.adresseCorrespondance.boitePostale, COORDS.corr_bp, fontSize);

            // Social
            drawTextBox(page1, font, form.etatCivil, COORDS.etatCivil, fontSize);
            drawTextBox(page1, font, form.typeResidence, COORDS.typeResidence, fontSize);
            drawTextBox(page1, font, form.nomPrenomConjoint, COORDS.conjoint, fontSize);
            drawTextBox(page1, font, form.nbPersonnesCharge, COORDS.nbCharge, fontSize);
            drawTextBox(page1, font, form.nbEnfants, COORDS.nbEnfants, fontSize);

            // Pro
            drawTextBox(page1, font, form.profession, COORDS.profession, fontSize);
            drawTextBox(page1, font, form.telProfessionnel, COORDS.telPro, fontSize);
            drawTextBox(page1, font, form.nomEmployeur, COORDS.employeur, fontSize);
            drawTextBox(page1, font, form.telPortableProfessionnel, COORDS.telPortablePro, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.dateEmbauche), COORDS.dateEmbauche, fontSize);
            drawTextBox(page1, font, form.sourceRevenu, COORDS.sourceRevenu, fontSize);
            drawTextBox(page1, font, form.fax, COORDS.fax, fontSize);
            drawTextBox(page1, font, form.revenuMensuelNet, COORDS.revenuMensuel, fontSize);
            drawTextBox(page1, font, form.emailProfessionnel, COORDS.emailPro, 7);

            // Adresse pro
            drawTextBox(page1, font, form.adresseProfessionnelle.adresse, COORDS.pro_adresse, 6.5);
            drawTextBox(page1, font, form.adresseProfessionnelle.codePostal, COORDS.pro_codePostal, fontSize);
            drawTextBox(page1, font, form.adresseProfessionnelle.gouvernoratRegion, COORDS.pro_gouv, fontSize);
            drawTextBox(page1, font, form.adresseProfessionnelle.ville, COORDS.pro_ville, fontSize);
            drawTextBox(page1, font, form.adresseProfessionnelle.pays, COORDS.pro_pays, fontSize);
            drawTextBox(page1, font, form.adresseProfessionnelle.boitePostale, COORDS.pro_bp, fontSize);

            drawTextBox(page1, font, form.autresSourcesRevenus, COORDS.autresRevenus, fontSize);
            drawTextBox(page1, font, form.montantAutresRevenus, COORDS.montantAutres, fontSize);

            // Réservé pro
            drawTextBox(page1, font, form.reservePro.nomCommercial, COORDS.nomCommercial, fontSize);
            drawTextBox(page1, font, form.reservePro.secteurActivite, COORDS.secteurActivite, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.reservePro.dateDebutActivite), COORDS.dateDebutActivite, fontSize);
            drawTextBox(page1, font, form.reservePro.matriculeFiscale, COORDS.matriculeFiscale, fontSize);
            drawTextBox(page1, font, form.reservePro.nbEmployes, COORDS.nbEmployes, fontSize);
            drawTextBox(page1, font, formatISOToFR(form.reservePro.dateEnregistrement), COORDS.dateEnregistrement, fontSize);
            drawTextBox(page1, font, form.reservePro.chiffreAffaire, COORDS.chiffreAffaire, fontSize);
            drawTextBox(page1, font, form.reservePro.lieuEnregistrement, COORDS.lieuEnregistrement, fontSize);

            // Relation autres banques
            drawTextBox(page1, font, form.nomsBanques, COORDS.nomsBanques, fontSize);
            drawTextBox(page1, font, form.raisonRelationAutresBanques, COORDS.raisonAutresBanques, fontSize);

            // --- PAGE 1 : RADIOS OUI/NON (petit rond) ---
            drawOuiNon(page1, form.citoyenAmericain, COORDS.citoyenUS_yes, COORDS.citoyenUS_no);
            drawOuiNon(page1, form.greenCard, COORDS.green_yes, COORDS.green_no);
            drawOuiNon(page1, form.beneficiaireReel, COORDS.beneficiaire_yes, COORDS.beneficiaire_no);
            drawOuiNon(page1, form.ppe, COORDS.ppe_yes, COORDS.ppe_no);
            drawOuiNon(page1, form.residentUS, COORDS.resident_yes, COORDS.resident_no);
            drawOuiNon(page1, form.contribuableUS, COORDS.contribuable_yes, COORDS.contribuable_no);
            drawOuiNon(page1, form.procuration, COORDS.procuration_yes, COORDS.procuration_no);
            drawOuiNon(page1, form.recevoirReleves, COORDS.recevoir_yes, COORDS.recevoir_no);
            drawOuiNon(page1, form.proprietaireVoiture, COORDS.voiture_yes, COORDS.voiture_no);
            drawOuiNon(page1, form.relationAutresBanques, COORDS.relationBanques_yes, COORDS.relationBanques_no);

            // --- PAGE 2 : comptes (checkbox type + radio devise) ---
            const rowCheque = form.comptes.find((c) => c.typeCompte === "Chèque");
            const rowCourant = form.comptes.find((c) => c.typeCompte === "Courant");
            const rowEpargne = form.comptes.find((c) => c.typeCompte === "Epargne");

            // typeCompte (checkbox -> dot)
            if (rowCheque?.selected) drawCheck(page2, true, COORDS.type_cheque);
            if (rowCourant?.selected) drawCheck(page2, true, COORDS.type_courant);
            if (rowEpargne?.selected) drawCheck(page2, true, COORDS.type_epargne);

            // devise (radio -> dot seulement si la ligne est sélectionnée)
            const markDevise = (row: any, map: Record<string, Coord>) => {
                if (!row?.selected) return;
                const key = row.devise?.toLowerCase?.() || "";
                const coord =
                    key === "tnd" ? map.tnd :
                        key === "usd" ? map.usd :
                            key === "eur" ? map.eur :
                                key === "dtc" ? map.dtc :
                                    map.autre;
                drawDot(page2, coord);
            };

            const drawNombre = (row: any, coord: Coord) => {
                if (!row?.selected) return;
                drawTextBox(page2, font, String(row.nombre ?? ""), coord, 8);
            };

            drawNombre(rowCheque, COORDS.nombre_cheque);
            drawNombre(rowCourant, COORDS.nombre_courant);
            drawNombre(rowEpargne, COORDS.nombre_epargne);



            GRID_COORDS.forEach((grid, gIdx) => {
                grid.forEach((row, rIdx) => {
                    row.forEach((cellCoord, cIdx) => {
                        const v = form.bankAccountNumbers?.[gIdx]?.[rIdx]?.[cIdx] ?? "";
                        drawCenteredChar(page2, font, v, cellCoord, 9);
                    });
                });
            });


            markDevise(rowCheque, {
                tnd: COORDS.cheque_tnd, usd: COORDS.cheque_usd, eur: COORDS.cheque_eur, dtc: COORDS.cheque_dtc, autre: COORDS.cheque_autre,
            });
            markDevise(rowCourant, {
                tnd: COORDS.courant_tnd, usd: COORDS.courant_usd, eur: COORDS.courant_eur, dtc: COORDS.courant_dtc, autre: COORDS.courant_autre,
            });
            markDevise(rowEpargne, {
                tnd: COORDS.epargne_tnd, usd: COORDS.epargne_usd, eur: COORDS.epargne_eur, dtc: COORDS.epargne_dtc, autre: COORDS.epargne_autre,
            });

            // --- PAGE 2 : services rattachés (checkbox -> dot) ---
            drawCheck(page2, !!form.servicesRattaches.atbMessenger, COORDS.svc_messenger);
            drawCheck(page2, !!form.servicesRattaches.atbnetMobile, COORDS.svc_atbnet);
            drawCheck(page2, !!form.servicesRattaches.cartesBancaires, COORDS.svc_cartes);
            drawCheck(page2, !!form.servicesRattaches.mobilink, COORDS.svc_mobilink);

            const drawGrid = (gridIdx: number, rows: number, cols: number, prefix: "g1" | "g2" | "g3") => {
                for (let r = 1; r <= rows; r++) {
                    for (let c = 1; c <= cols; c++) {
                        const v = form.bankAccountNumbers[gridIdx]?.[r - 1]?.[c - 1] ?? "";
                        const key = `${prefix}_r${r}_c${c}` as keyof typeof COORDS;
                        drawGridCell(page2, font, v, COORDS[key]);
                    }
                }
            };

            drawGrid(0, 3, 4, "g1");
            drawGrid(1, 3, 5, "g2");
            drawGrid(2, 3, 4, "g3");

            // ===== PAGE 2 : Contrôlé et approuvé par =====
            drawTextBox(page2, font, form.bankApproval.chargeClientele, COORDS.chargeClientele, 8, { valign: "middle" });
            drawTextBox(page2, font, form.bankApproval.directeurAgence, COORDS.directeurAgence, 8, { valign: "middle" });

            // ===== SIGNATURES (images) =====
            await drawSignatureImage(pdfDoc, page1, form.signatures.client1, COORDS.signature_client_1);
            await drawSignatureImage(pdfDoc, page2, form.signatures.client2, COORDS.signature_client_2);
            await drawSignatureImage(pdfDoc, page2, form.signatures.chargeClientele, COORDS.signature_charge);
            await drawSignatureImage(pdfDoc, page2, form.signatures.directeurAgence, COORDS.signature_directeur);


            // ✅ Save + download
            const pdfBytes = await pdfDoc.save();
            const uint8 = new Uint8Array(pdfBytes);
            const blob = new Blob([uint8], { type: "application/pdf" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = `ATB_Template_Filled_${new Date().toISOString().slice(0, 10)}.pdf`;
            link.click();
        } catch (error) {
            console.error("Error generating ATB PDF:", error);
            alert("Erreur lors de la génération du PDF ATB (voir console).");
        }
    };


    // =========================
    // OCR + EXISTING EXPORT LOGIC (INCHANGÉ)
    // =========================
    const OCR_MONTHS: Record<string, string> = {
        janvier: "01",
        fevrier: "02",
        mars: "03",
        avril: "04",
        mai: "05",
        juin: "06",
        juillet: "07",
        aout: "08",
        septembre: "09",
        octobre: "10",
        novembre: "11",
        decembre: "12",
        "جانفي": "01",
        "يناير": "01",
        "فيفري": "02",
        "فبراير": "02",
        "مارس": "03",
        "افريل": "04",
        "أفريل": "04",
        "ابريل": "04",
        "أبريل": "04",
        "ماي": "05",
        "مايو": "05",
        "جوان": "06",
        "يونيو": "06",
        "جويلية": "07",
        "يوليو": "07",
        "أوت": "08",
        "اوت": "08",
        "أغسطس": "08",
        "اغسطس": "08",
        "سبتمبر": "09",
        "أكتوبر": "10",
        "اكتوبر": "10",
        "نوفمبر": "11",
        "ديسمبر": "12",
        "Ø£ÙƒØªÙˆØ¨Ø±": "10",
    };

    const normalizeMonthToken = (value: string): string =>
        value
            .toLowerCase()
            .trim()
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[إأآٱ]/g, "ا")
            .replace(/[^\p{L}]/gu, "");

    const toISODate = (d: string): string => {
        if (!d) return "";
        const value = d.replace(/\s+/g, " ").trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

        const slash = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (slash) return `${slash[3]}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;

        const dashOrDot = value.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/);
        if (dashOrDot) return `${dashOrDot[3]}-${dashOrDot[2].padStart(2, "0")}-${dashOrDot[1].padStart(2, "0")}`;

        const monthWord = value.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{4})/u);
        if (monthWord) {
            const month = OCR_MONTHS[normalizeMonthToken(monthWord[2])];
            if (month) return `${monthWord[3]}-${month}-${monthWord[1].padStart(2, "0")}`;
        }

        return "";
    };

    const extractDeliveryDateAndPlace = (data: OCRResponseData): { date: string; place: string } => {
        const rawDate = (data.dateDelivrance || data.dateEtablissement || "").trim();
        const date = toISODate(rawDate);

        if (data.lieuDelivrance?.trim()) {
            return { date, place: data.lieuDelivrance.trim() };
        }

        const place = rawDate
            .replace(/^\s*\d{1,2}\s+[^\s\d]+\s+\d{4}\s*/u, "")
            .replace(/^\s*\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\s*/u, "")
            .replace(/(^|\s)(في|فى|ÙÙŠ|ÙÙ‰)(?=\s|$)/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        return { date, place };
    };

    const applyOCRData = (data: OCRResponseData) => {
        const delivery = extractDeliveryDateAndPlace(data);

        setForm((prev) => ({
            ...prev,
            nomFamille: data.nom || prev.nomFamille,
            prenom: data.prenom || prev.prenom,
            dateNaissance: toISODate(data.dateNaissance) || prev.dateNaissance,
            lieuNaissance: data.lieuNaissance || prev.lieuNaissance,
            nationalite: data.nationalite || prev.nationalite,
            numeroPiece: data.numeroCarte || prev.numeroPiece,
            profession: data.profession || prev.profession,
            nomMere: data.nomMere || prev.nomMere,
            dateDelivrance: delivery.date || prev.dateDelivrance,
            lieuDelivrance: delivery.place || prev.lieuDelivrance,
            pieceIdentite: data.numeroCarte ? "CIN" : prev.pieceIdentite,
            residencePrincipale: {
                ...prev.residencePrincipale,
                adresse: data.adresse || prev.residencePrincipale.adresse,
            },
        }));
    };

    useEffect(() => {
        if (!scannedData) return;
        applyOCRData(scannedData);
        setOcrMessage({ text: "Données OCR intégrées depuis le scan", type: "success" });
    }, [scannedData]);

    const handleOCRUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const validation = ocrService.validateFile(file);
        if (!validation.isValid) {
            setOcrMessage({ text: validation.error!, type: "error" });
            return;
        }

        setIsOcrLoading(true);
        setOcrMessage(null);

        try {
            const result = await ocrService.uploadDocument(file);
            if (result.success && result.data) {
                applyOCRData(result.data);
                setOcrMessage({ text: "Données extraites avec succès", type: "success" });
            } else {
                setOcrMessage({ text: result.message || "Échec de l'extraction", type: "error" });
            }
        } catch {
            setOcrMessage({ text: "Erreur lors du traitement OCR", type: "error" });
        } finally {
            setIsOcrLoading(false);
            if (ocrInputRef.current) ocrInputRef.current.value = "";
        }
    };

    const COUNTRIES_FR = useMemo(() => {
        const names = countries.getNames("fr", { select: "official" });
        const list = Object.values(names).filter(Boolean) as string[];
        list.sort((a, b) => a.localeCompare(b, "fr"));
        return list;
    }, []);

    const inlineComputedStyles = (root: HTMLElement) => {
        const nodes = Array.from(root.querySelectorAll<HTMLElement>("*"));
        nodes.unshift(root);

        const PROPS: Array<keyof CSSStyleDeclaration> = [
            "display",
            "position",
            "top",
            "right",
            "bottom",
            "left",
            "zIndex",
            "boxSizing",
            "width",
            "minWidth",
            "maxWidth",
            "marginTop",
            "marginRight",
            "marginBottom",
            "marginLeft",
            "paddingTop",
            "paddingRight",
            "paddingBottom",
            "paddingLeft",
            "borderTopWidth",
            "borderRightWidth",
            "borderBottomWidth",
            "borderLeftWidth",
            "borderTopStyle",
            "borderRightStyle",
            "borderBottomStyle",
            "borderLeftStyle",
            "borderTopColor",
            "borderRightColor",
            "borderBottomColor",
            "borderLeftColor",
            "borderRadius",
            "outlineWidth",
            "outlineStyle",
            "outlineColor",
            "gridTemplateColumns",
            "gridTemplateRows",
            "gridColumnGap",
            "gridRowGap",
            "columnGap",
            "rowGap",
            "gap",
            "alignItems",
            "justifyContent",
            "justifyItems",
            "alignContent",
            "flexDirection",
            "flexWrap",
            "flexGrow",
            "flexShrink",
            "flexBasis",
            "fontFamily",
            "fontSize",
            "fontWeight",
            "fontStyle",
            "lineHeight",
            "letterSpacing",
            "textAlign",
            "textTransform",
            "textDecoration",
            "textDecorationColor",
            "whiteSpace",
            "color",
            "backgroundColor",
            "caretColor",
            "opacity",
            "boxShadow",
        ];

        for (const node of nodes) {
            const cs = window.getComputedStyle(node);
            let cssText = "";
            for (const p of PROPS) {
                const v = cs[p];
                if (!v) continue;
                if (v === "initial" || v === "unset" || v === "normal") continue;
                cssText += `${String(p).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}:${v};`;
            }
            node.setAttribute("style", cssText);
        }
    };

    const replaceFormControlsForExport = (root: HTMLElement) => {
        const doc = root.ownerDocument;

        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea").forEach((el) => {
            const input = el as HTMLInputElement;
            const type = (input.type || "").toLowerCase();

            if (type === "checkbox" || type === "radio") {
                const span = doc.createElement("span");
                const checked = input.checked;

                span.textContent = type === "checkbox" ? (checked ? "☑" : "☐") : checked ? "●" : "○";

                const cs = window.getComputedStyle(input);
                span.style.display = "inline-block";
                span.style.width = cs.width;
                span.style.minWidth = cs.width;
                span.style.height = cs.height;
                span.style.lineHeight = cs.height;
                span.style.fontSize = "14px";
                span.style.color = "#111827";
                span.style.textAlign = "center";
                span.style.verticalAlign = "middle";

                input.style.display = "none";
                input.parentElement?.insertBefore(span, input.nextSibling);
                return;
            }

            if (input.classList.contains("atb-bankAccountCell")) {
                const cs = window.getComputedStyle(input);
                const cell = doc.createElement("div");
                cell.className = `${input.className} atb-bankAccountCellExport`;
                cell.style.width = cs.width;
                cell.style.minWidth = cs.width;
                cell.style.height = cs.height;
                cell.style.marginTop = cs.marginTop;
                cell.style.marginRight = cs.marginRight;
                cell.style.marginBottom = cs.marginBottom;
                cell.style.marginLeft = cs.marginLeft;
                cell.style.padding = "0";
                cell.style.boxSizing = cs.boxSizing;

                const value = input.value ?? "";
                if (value) {
                    const svgNs = "http://www.w3.org/2000/svg";
                    const svg = doc.createElementNS(svgNs, "svg");
                    const text = doc.createElementNS(svgNs, "text");

                    svg.setAttribute("class", "atb-bankAccountCellSvg");
                    svg.setAttribute("viewBox", "0 0 34 22");
                    svg.setAttribute("width", "100%");
                    svg.setAttribute("height", "100%");
                    svg.setAttribute("preserveAspectRatio", "none");

                    text.setAttribute("x", "17");
                    text.setAttribute("y", "11");
                    text.setAttribute("text-anchor", "middle");
                    text.setAttribute("dominant-baseline", "central");
                    text.setAttribute("font-size", cs.fontSize);
                    text.setAttribute("font-family", cs.fontFamily);
                    text.setAttribute("font-weight", cs.fontWeight);
                    text.setAttribute("fill", cs.color || "#111827");
                    text.textContent = value;

                    svg.appendChild(text);
                    cell.appendChild(svg);
                }

                input.replaceWith(cell);
                return;
            }

            return;
        });
    };

    const enforceBankGridCenteringForExport = (root: HTMLElement) => {
        root.querySelectorAll<HTMLElement>(".atb-bankAccountCellExport").forEach((cell) => {
            cell.style.display = "block";
            cell.style.padding = "0";
            cell.style.overflow = "hidden";
        });

        root.querySelectorAll<SVGSVGElement>(".atb-bankAccountCellSvg").forEach((svg) => {
            svg.style.display = "block";
            svg.style.width = "100%";
            svg.style.height = "100%";
        });
    };

    const isRowBlank = (ctx: CanvasRenderingContext2D, width: number, y: number, threshold = 250) => {
        const rowData = ctx.getImageData(0, y, width, 1).data;
        for (let x = 0; x < width * 4; x += 4) {
            const r = rowData[x],
                g = rowData[x + 1],
                b = rowData[x + 2];
            if (r < threshold || g < threshold || b < threshold) return false;
        }
        return true;
    };

    const findBestBreak = (
        ctx: CanvasRenderingContext2D,
        width: number,
        idealCut: number,
        maxSearchUp: number,
        canvasHeight: number
    ) => {
        if (idealCut >= canvasHeight) return canvasHeight;

        const minBlankRows = 3;
        for (let y = idealCut; y >= idealCut - maxSearchUp; y--) {
            if (y < 0) break;
            let allBlank = true;
            for (let row = y; row < y + minBlankRows && row < canvasHeight; row++) {
                if (!isRowBlank(ctx, width, row)) {
                    allBlank = false;
                    break;
                }
            }
            if (allBlank) return y;
        }
        return idealCut;
    };

    const canvasToA4Pages = (canvas: HTMLCanvasElement, pdf: jsPDF, marginMm: number) => {
        const pageWmm = pdf.internal.pageSize.getWidth();
        const pageHmm = pdf.internal.pageSize.getHeight();

        const printableWmm = pageWmm - marginMm * 2;
        const printableHmm = pageHmm - marginMm * 2;

        const pxPerMm = canvas.width / printableWmm;
        const pageSlicePx = Math.floor(printableHmm * pxPerMm);

        const searchRange = Math.floor(pageSlicePx * 0.15);

        const srcCtx = canvas.getContext("2d");
        if (!srcCtx) return;

        let yPx = 0;
        let pageIndex = 0;

        while (yPx < canvas.height) {
            const remaining = canvas.height - yPx;

            let sliceHeightPx: number;
            if (remaining <= pageSlicePx) {
                sliceHeightPx = remaining;
            } else {
                const idealCut = yPx + pageSlicePx;
                const bestCut = findBestBreak(srcCtx, canvas.width, idealCut, searchRange, canvas.height);
                sliceHeightPx = bestCut - yPx;

                if (sliceHeightPx < pageSlicePx * 0.5) {
                    sliceHeightPx = Math.min(pageSlicePx, remaining);
                }
            }

            const pageCanvas = document.createElement("canvas");
            pageCanvas.width = canvas.width;
            pageCanvas.height = sliceHeightPx;

            const ctx = pageCanvas.getContext("2d");
            if (!ctx) break;

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

            ctx.drawImage(canvas, 0, yPx, canvas.width, sliceHeightPx, 0, 0, canvas.width, sliceHeightPx);

            const imgData = pageCanvas.toDataURL("image/png");

            if (pageIndex > 0) pdf.addPage();

            const imgWmm = printableWmm;
            const imgHmm = sliceHeightPx / pxPerMm;

            pdf.addImage(imgData, "PNG", marginMm, marginMm, imgWmm, imgHmm, undefined, "FAST");

            yPx += sliceHeightPx;
            pageIndex += 1;
        }
    };

    async function exportPDF() {
        try {
            const el = formRef.current;
            if (!el) return;

            setIsExporting(true);
            await (document as any).fonts?.ready;
            await new Promise((r) => setTimeout(r, 60));

            const canvas = await html2canvas(el, {
                scale: 1.5,
                backgroundColor: "#ffffff",
                useCORS: true,
                scrollX: 0,
                scrollY: 0,
                windowWidth: el.scrollWidth,
                windowHeight: el.scrollHeight,
                onclone: (clonedDoc) => {
                    const target =
                        (clonedDoc.body.querySelector('[data-export-root="true"]') as HTMLElement | null) ??
                        (clonedDoc.body.firstElementChild as HTMLElement | null);

                    if (!target) return;

                    clonedDoc.documentElement.style.background = "#fff";
                    clonedDoc.body.style.background = "#fff";
                    target.style.background = "#fff";

                    replaceFormControlsForExport(target);
                    inlineComputedStyles(target);
                    enforceBankGridCenteringForExport(target);
                },
            });

            const pdf = new jsPDF("p", "mm", "a4");
            canvasToA4Pages(canvas, pdf, PDF_MARGIN_MM);
            pdf.save(`Formulaire_ATB_${new Date().toISOString().slice(0, 10)}.pdf`);
        } catch (e) {
            console.error("Export PDF error:", e);
            alert("Erreur export PDF (voir console).");
        } finally {
            setIsExporting(false);
        }
    }

    // =========================
    // UI RENDER
    // =========================
    return (
        <div
            ref={formRef}
            data-export-root="true"
            className={cx("atb-root", isExporting && "atb-exportPdfLayout")}
            style={isExporting ? { width: `${EXPORT_FORM_WIDTH_MM}mm`, margin: "0 auto" } : undefined}
        >
            {/* Titre avec logo */}
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 8 }}>
                <img src="/atblogo.png" alt="ATB" style={{ height: 96, objectFit: "contain" }} />
                <div className="atb-title" style={{ marginBottom: 0, flex: 1, fontSize: 20, lineHeight: 1.3 }}>
                    Formulaire d&#39;ouverture de compte / mise &#224; jour des donn&#233;es pour Personne Physique
                </div>
            </div>

            {/* En-tête */}
            <div className="atb-grid12 atb-gap2 atb-border atb-pad2">
                <div className="atb-col-3">
                    <div className="atb-headerLabel">Agence</div>
                    <Input value={form.agence} onChange={(v) => set("agence", v)} />
                </div>

                <div className="atb-col-3">
                    <div className="atb-headerLabel">Date</div>
                    <Input value={form.date} onChange={(v) => set("date", v)} type="date" />
                </div>

                <div className="atb-col-3">
                    <div className="atb-headerLabel">BN du client</div>
                    <Input value={form.bnDuClient} onChange={(v) => set("bnDuClient", v)} />
                </div>

                <div className="atb-col-3">
                    <div className="atb-headerLabel">Segment</div>
                    <div className="atb-radioRow">
                        {(["Compte particulier", "Professionnel"] as const).map((opt) => (
                            <label key={opt} className="atb-radioLabel">
                                <input type="radio" className="atb-radio" checked={form.segment === opt} onChange={() => set("segment", opt)} />
                                <span>{opt}</span>
                            </label>
                        ))}
                    </div>
                </div>
            </div>

            {/* Informations personnelles */}
            <div className="atb-mt3">
                <SectionBar title="Informations personnelles" />

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Sexe</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.sexe} onChange={(v) => set("sexe", v)} options={Array.from(SEXE_OPTIONS)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Civilité</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.civilite} onChange={(v) => set("civilite", v)} options={Array.from(CIVILITE_OPTIONS)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required footnote="1">Date de naissance</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.dateNaissance} onChange={(v) => set("dateNaissance", v)} type="date" />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Prénom</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.prenom} onChange={(v) => set("prenom", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Prénom du père</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.prenomPere} onChange={(v) => set("prenomPere", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Lieu de naissance</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.lieuNaissance} onChange={(v) => set("lieuNaissance", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Pays de naissance</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.paysNaissance} onChange={(v) => set("paysNaissance", v)} options={["", ...COUNTRIES_FR]} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Prénom du grand-père</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.prenomGrandPere} onChange={(v) => set("prenomGrandPere", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Nom de famille</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.nomFamille} onChange={(v) => set("nomFamille", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Indicateur de Résidence</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.indicateurResidence} onChange={(v) => set("indicateurResidence", v)} options={Array.from(DROPDOWN_GENERIC)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Nom de la mère</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.nomMere} onChange={(v) => set("nomMere", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Nationalité</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.nationalite} onChange={(v) => set("nationalite", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Pièce d'identité</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.pieceIdentite} onChange={(v) => set("pieceIdentite", v)} options={Array.from(PIECE_IDENTITE_OPTIONS)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-8">
                        <div className="atb-row">
                            <FieldLabel>Etes-vous porteur d'une autre nationalité ? la mentionner</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.autreNationalite} onChange={(v) => set("autreNationalite", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Numéro</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.numeroPiece} onChange={(v) => set("numeroPiece", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Date de délivrance</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.dateDelivrance} onChange={(v) => set("dateDelivrance", v)} type="date" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Lieu de délivrance</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.lieuDelivrance} onChange={(v) => set("lieuDelivrance", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Date d'expiration</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.dateExpiration} onChange={(v) => set("dateExpiration", v)} type="date" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-8">
                        <div className="atb-grid12 atb-gap2">
                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="2">Etes-vous un citoyen américain ?</FieldLabel>
                                    <RadioOuiNon value={form.citoyenAmericain} onChange={(v) => set("citoyenAmericain", v)} />
                                </div>
                            </div>

                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="3">
                                        Etes-vous ou quelqu'un de votre famille ou vos associés une personnalité politiquement exposée ?
                                    </FieldLabel>
                                    <RadioOuiNon value={form.ppe} onChange={(v) => set("ppe", v)} />
                                </div>
                            </div>

                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="2">Possédez-vous la Green Card américaine ?</FieldLabel>
                                    <RadioOuiNon value={form.greenCard} onChange={(v) => set("greenCard", v)} />
                                </div>
                            </div>

                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="2">Etes-vous résident aux Etats-Unis ?</FieldLabel>
                                    <RadioOuiNon value={form.residentUS} onChange={(v) => set("residentUS", v)} />
                                </div>
                            </div>

                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="4">Etes-vous le bénéficiaire réel du compte ?</FieldLabel>
                                    <RadioOuiNon value={form.beneficiaireReel} onChange={(v) => set("beneficiaireReel", v)} />
                                </div>
                            </div>

                            <div className="atb-col-6">
                                <div className="atb-row">
                                    <FieldLabel required footnote="2">Etes-vous un contribuable américain ?</FieldLabel>
                                    <RadioOuiNon value={form.contribuableUS} onChange={(v) => set("contribuableUS", v)} />
                                </div>
                            </div>

                            <div className="atb-col-12">
                                <div className="atb-row">
                                    <FieldLabel footnote="5">Souhaitez-vous mettre en place une procuration sur le compte ?</FieldLabel>
                                    <RadioOuiNon value={form.procuration} onChange={(v) => set("procuration", v)} />
                                </div>
                            </div>
                        </div>
                    </Cell>
                </div>
            </div>

            {/* Adresses et détails de contact */}
            <div className="atb-mt3">
                <SectionBar title="Adresses et détails de contact" />

                <div className="atb-borderX atb-borderB">
                    <SubSectionTitle title="Résidence principale" />

                    <div className="atb-grid12">
                        <Cell className="atb-col-6">
                            <div className="atb-row">
                                <FieldLabel required>Adresse</FieldLabel>
                                <div className="atb-w65">
                                    <Input
                                        value={form.residencePrincipale.adresse}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, adresse: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Code postal</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.residencePrincipale.codePostal}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, codePostal: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Ville</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.residencePrincipale.ville}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, ville: v })}
                                    />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Gouvernorat / Région</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.residencePrincipale.gouvernoratRegion}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, gouvernoratRegion: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Pays</FieldLabel>
                                <div className="atb-w60">
                                    <Select
                                        value={form.residencePrincipale.pays}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, pays: v })}
                                        options={["", ...COUNTRIES_FR]}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Boite postale</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.residencePrincipale.boitePostale}
                                        onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, boitePostale: v })}
                                    />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <SubSectionTitle title="Détails de contact" />

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>N° Tel.</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.detailsContact.tel} onChange={(v) => set("detailsContact", { ...form.detailsContact, tel: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>N° Tel. portable</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.detailsContact.telPortable}
                                        onChange={(v) => set("detailsContact", { ...form.detailsContact, telPortable: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>E-mail personnel</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.detailsContact.emailPersonnel}
                                        onChange={(v) => set("detailsContact", { ...form.detailsContact, emailPersonnel: v })}
                                        type="email"
                                    />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <SubSectionTitle title="Adresse de correspondance" />

                    <div className="atb-grid12">
                        <Cell className="atb-col-12">
                            <div className="atb-inlineRow">
                                <span className="atb-text12">Adresse de correspondance</span>
                                <div className="atb-w260">
                                    <Select value={form.adresseCorrespondanceChoix} onChange={(v) => set("adresseCorrespondanceChoix", v)} options={Array.from(DROPDOWN_GENERIC)} />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-6">
                            <div className="atb-row">
                                <FieldLabel required>Adresse</FieldLabel>
                                <div className="atb-w65">
                                    <Input
                                        value={form.adresseCorrespondance.adresse}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, adresse: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Code postal</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.adresseCorrespondance.codePostal}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, codePostal: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Ville</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.adresseCorrespondance.ville}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, ville: v })}
                                    />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Gouvernorat / Région</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.adresseCorrespondance.gouvernoratRegion}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, gouvernoratRegion: v })}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Pays</FieldLabel>
                                <div className="atb-w60">
                                    <Select
                                        value={form.adresseCorrespondance.pays}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, pays: v })}
                                        options={["", ...COUNTRIES_FR]}
                                    />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Boite postale</FieldLabel>
                                <div className="atb-w60">
                                    <Input
                                        value={form.adresseCorrespondance.boitePostale}
                                        onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, boitePostale: v })}
                                    />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-12">
                            <div className="atb-inlineRow atb-text12">
                                <span>Souhaitez-vous recevoir vos relevés ?</span>
                                <RadioOuiNon value={form.recevoirReleves} onChange={(v) => set("recevoirReleves", v)} />
                            </div>
                        </Cell>
                    </div>
                </div>
            </div>

            {/* Informations sociales du client */}
            <div className="atb-mt3">
                <SectionBar title="Informations sociales du client" />

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Etat civil</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.etatCivil} onChange={(v) => set("etatCivil", v)} options={Array.from(ETAT_CIVIL_OPTIONS)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Type de la résidence</FieldLabel>
                            <div className="atb-w60">
                                <Select value={form.typeResidence} onChange={(v) => set("typeResidence", v)} options={Array.from(DROPDOWN_GENERIC)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel required>Etes-vous propriétaire d'une voiture ?</FieldLabel>
                            <RadioOuiNon value={form.proprietaireVoiture} onChange={(v) => set("proprietaireVoiture", v)} />
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel required>Nom & Prénom du conjoint</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.nomPrenomConjoint} onChange={(v) => set("nomPrenomConjoint", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-3">
                        <div className="atb-row">
                            <FieldLabel>Nombre de personnes à charge</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.nbPersonnesCharge} onChange={(v) => set("nbPersonnesCharge", v)} type="number" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-3">
                        <div className="atb-row">
                            <FieldLabel>Nombre d'enfants</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.nbEnfants} onChange={(v) => set("nbEnfants", v)} type="number" />
                            </div>
                        </div>
                    </Cell>
                </div>
            </div>

            {/* Informations professionnelles / détails des revenus */}
            <div className="atb-mt3">
                <SectionBar title="Informations professionnelles / détails des revenus" />

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel required>Profession</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.profession} onChange={(v) => set("profession", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>N° Tel. professionnel</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.telProfessionnel} onChange={(v) => set("telProfessionnel", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel required>Nom de l'employeur</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.nomEmployeur} onChange={(v) => set("nomEmployeur", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>N° Tel. portable professionnel</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.telPortableProfessionnel} onChange={(v) => set("telPortableProfessionnel", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Date d'embauche</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.dateEmbauche} onChange={(v) => set("dateEmbauche", v)} type="date" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Source de revenu</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.sourceRevenu} onChange={(v) => set("sourceRevenu", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>N° fax</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.fax} onChange={(v) => set("fax", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel required>Montant et devise du revenu mensuel net</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.revenuMensuelNet} onChange={(v) => set("revenuMensuelNet", v)} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>E-mail professionnel</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.emailProfessionnel} onChange={(v) => set("emailProfessionnel", v)} type="email" />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-borderX atb-borderB">
                    <SubSectionTitle title="Adresse professionnelle" />

                    <div className="atb-grid12">
                        <Cell className="atb-col-6">
                            <div className="atb-row">
                                <FieldLabel>Adresse</FieldLabel>
                                <div className="atb-w65">
                                    <Input value={form.adresseProfessionnelle.adresse} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, adresse: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel>Code postal</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseProfessionnelle.codePostal} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, codePostal: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel>Ville</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseProfessionnelle.ville} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, ville: v })} />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Gouvernorat / Région</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseProfessionnelle.gouvernoratRegion} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, gouvernoratRegion: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Pays</FieldLabel>
                                <div className="atb-w60">
                                    <Select value={form.adresseProfessionnelle.pays} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, pays: v })} options={["", ...COUNTRIES_FR]} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Boite postale</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseProfessionnelle.boitePostale} onChange={(v) => set("adresseProfessionnelle", { ...form.adresseProfessionnelle, boitePostale: v })} />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-6">
                            <div className="atb-row">
                                <FieldLabel>Autres sources de revenus</FieldLabel>
                                <div className="atb-w65">
                                    <Select value={form.autresSourcesRevenus} onChange={(v) => set("autresSourcesRevenus", v)} options={Array.from(DROPDOWN_GENERIC)} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-6">
                            <div className="atb-row">
                                <FieldLabel>Montant et devise des autres sources de revenus net</FieldLabel>
                                <div className="atb-w65">
                                    <Input value={form.montantAutresRevenus} onChange={(v) => set("montantAutresRevenus", v)} />
                                </div>
                            </div>
                        </Cell>
                    </div>
                </div>
            </div>

            {/* Réservé aux professionnels */}
            <div className="atb-mt3">
                <SectionBar title="Réservé aux professionnels" />

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>Nom commercial</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.reservePro.nomCommercial} onChange={(v) => set("reservePro", { ...form.reservePro, nomCommercial: v })} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>Secteur d'activité</FieldLabel>
                            <div className="atb-w65">
                                <Input value={form.reservePro.secteurActivite} onChange={(v) => set("reservePro", { ...form.reservePro, secteurActivite: v })} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Date début d'activité</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.dateDebutActivite} onChange={(v) => set("reservePro", { ...form.reservePro, dateDebutActivite: v })} type="date" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Matricule Fiscale</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.matriculeFiscale} onChange={(v) => set("reservePro", { ...form.reservePro, matriculeFiscale: v })} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Nombre d'employés</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.nbEmployes} onChange={(v) => set("reservePro", { ...form.reservePro, nbEmployes: v })} type="number" />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Date d'enregistrement</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.dateEnregistrement} onChange={(v) => set("reservePro", { ...form.reservePro, dateEnregistrement: v })} type="date" />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Chiffre d'affaire</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.chiffreAffaire} onChange={(v) => set("reservePro", { ...form.reservePro, chiffreAffaire: v })} />
                            </div>
                        </div>
                    </Cell>

                    <Cell className="atb-col-4">
                        <div className="atb-row">
                            <FieldLabel>Lieu d'enregistrement</FieldLabel>
                            <div className="atb-w60">
                                <Input value={form.reservePro.lieuEnregistrement} onChange={(v) => set("reservePro", { ...form.reservePro, lieuEnregistrement: v })} />
                            </div>
                        </div>
                    </Cell>
                </div>
            </div>

            {/* Relation avec d'autres banques */}
            <div className="atb-mt3">
                <SectionBar title="Relation avec d'autres banques" />

                <div className="atb-grid12">
                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel required>Etes-vous en relation avec d'autres banques ?</FieldLabel>
                            <RadioOuiNon value={form.relationAutresBanques} onChange={(v) => set("relationAutresBanques", v)} />
                        </div>
                    </Cell>

                    <Cell className="atb-col-6">
                        <div className="atb-row">
                            <FieldLabel>Raison(s) de la relation avec d'autres banques</FieldLabel>
                            <div className="atb-w65">
                                <Select value={form.raisonRelationAutresBanques} onChange={(v) => set("raisonRelationAutresBanques", v)} options={Array.from(DROPDOWN_GENERIC)} />
                            </div>
                        </div>
                    </Cell>
                </div>

                <div className="atb-grid12">
                    <Cell className="atb-col-12">
                        <div className="atb-row">
                            <FieldLabel>Nom(s) de la (des) banque(s)</FieldLabel>
                            <div className="atb-w70">
                                <Input value={form.nomsBanques} onChange={(v) => set("nomsBanques", v)} />
                            </div>
                        </div>
                    </Cell>
                </div>
            </div>

            {/* Informations sur le(s) compte(s) */}
            <div className="atb-mt3">
                <SectionBar title="Informations sur le(s) compte(s)" />

                <div className="atb-grid12 atb-border">
                    <div className="atb-col-4 atb-th atb-borderR">Type de compte</div>
                    <div className="atb-col-5 atb-th atb-borderR">Devise</div>
                    <div className="atb-col-3 atb-th">Nombre</div>

                    {form.comptes.map((row, idx) => (
                        <React.Fragment key={row.typeCompte}>
                            <div className="atb-col-4 atb-td atb-borderT atb-borderR">
                                <label className="atb-checkLabel">
                                    <input
                                        type="checkbox"
                                        className="atb-check"
                                        checked={form.comptes[idx].selected}
                                        onChange={(e) =>
                                            set(
                                                "comptes",
                                                form.comptes.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r))
                                            )
                                        }
                                    />
                                    <span>{row.typeCompte}</span>
                                </label>
                            </div>

                            <div className="atb-col-5 atb-td atb-borderT atb-borderR">
                                <div className="atb-radioRow atb-wrap">
                                    {(["TND", "USD", "EUR", "DTC", "Autre"] as const).map((d) => (
                                        <label key={d} className="atb-radioLabel">
                                            <input
                                                type="radio"
                                                className="atb-radio"
                                                disabled={!form.comptes[idx].selected}
                                                checked={form.comptes[idx].devise === d}
                                                onChange={() =>
                                                    set(
                                                        "comptes",
                                                        form.comptes.map((r, i) => (i === idx ? { ...r, devise: d } : r))
                                                    )
                                                }
                                            />
                                            <span className={cx(!form.comptes[idx].selected && "atb-muted")}>{d}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="atb-col-3 atb-td atb-borderT">
                                <Input
                                    value={form.comptes[idx].nombre}
                                    onChange={(v) =>
                                        set(
                                            "comptes",
                                            form.comptes.map((r, i) => (i === idx ? { ...r, nombre: v } : r))
                                        )
                                    }
                                    type="number"
                                    disabled={!form.comptes[idx].selected}
                                />
                            </div>
                        </React.Fragment>
                    ))}
                </div>

                {/* Services rattachés */}
                <div className="atb-mt2 atb-border">
                    <div className="atb-sectionRow">
                        <span>Services rattachés au compte</span> <sup className="atb-required">6</sup>
                    </div>

                    <div className="atb-services">
                        <Checkbox checked={form.servicesRattaches.atbMessenger} onChange={(v) => set("servicesRattaches", { ...form.servicesRattaches, atbMessenger: v })} label="ATB MESSENGER" />
                        <Checkbox checked={form.servicesRattaches.atbnetMobile} onChange={(v) => set("servicesRattaches", { ...form.servicesRattaches, atbnetMobile: v })} label="ATBNET / ATB Mobile" />
                        <Checkbox checked={form.servicesRattaches.cartesBancaires} onChange={(v) => set("servicesRattaches", { ...form.servicesRattaches, cartesBancaires: v })} label="Carte(s) bancaire(s)" />
                        <Checkbox checked={form.servicesRattaches.mobilink} onChange={(v) => set("servicesRattaches", { ...form.servicesRattaches, mobilink: v })} label="MOBILINK" />
                    </div>

                    <div className="atb-noteSmall">
                        <span className="atb-required">6</span> Pour chaque service coché, remplir le « Formulaire de service » dédié
                    </div>
                </div>

                {/* Déclarations / signature */}
                <div className="atb-mt2 atb-border atb-pad2 atb-text11 atb-leading">
                    <p className="atb-mb2">
                        Pour les comptes chèque et les comptes de dépôt, j'ai pris connaissance de la convention concernant le fonctionnement des comptes et des services bancaires et électroniques spécifiques et en vigueur dans la banque et j'ai bien assimilé son contenu, et je confirme en avoir reçu une copie.
                    </p>
                    <p className="atb-mb2">
                        L'apposition de ma signature sur la présente demande vaut mon acceptation de son contenu sans abroger à la banque son droit d'en modifier à tout moment une partie ou l'intégralité. Les modifications me sont opposables dès mon information par la banque par courrier à mon adresse figurant sur la présente demande. La déclaration de la banque concernant l'envoi du courrier m'oblige.
                    </p>
                    <p className="atb-mb2 atb-bold">
                        Déclaration d'Information et de Consentement / Traitement et Transmission des Données Personnelles
                    </p>
                    <p className="atb-mb2">
                        En application de la loi n°2004-63 du 27/07/2004 portant sur la protection des données à caractère personnel, le client est informé que la collecte de ses données à caractère personnel et leur traitement par la banque sont nécessaires pour l'ouverture et la gestion de son compte, la réalisation de ses transactions et la gestion du risque.
                    </p>
                    <p className="atb-mb2">
                        Le client autorise expressément la banque à procéder au traitement de ses données à caractère personnel et ceci conformément aux termes de l'article 6 de la loi sus-indiquée.
                    </p>
                    <p className="atb-mb2">
                        Le client est avisé que le traitement des données à caractère personnel a été déclaré par la banque à l'Instance Nationale de Protection des Données à Caractère Personnel sous la référence 10/02-10.
                    </p>
                    <p className="atb-mb2">
                        Le client consent à ce que ses informations soient communiquées à des tiers tels que les avocats, experts, courtiers et assureurs, chargés d'exécuter des travaux au profit de la banque et autorise expressément à cette dernière à les partager avec toutes les entités appartenant à son groupe ATB.
                    </p>
                    <p className="atb-mb2">
                        Le client autorise également à ce que ses données à caractère personnel soient partagées avec le groupe « Arab Bank plc » en sa qualité du principal actionnaire, et de les transférer à son siège social en Jordanie, à des fins de gestion du risque ou en cas de mise en commun de moyens techniques et / ou humains.
                    </p>
                    <p className="atb-mb2">
                        Le client est informé que la banque est responsable du traitement de ses données à caractère personnel et s'engage à assurer la protection de ses informations par tous les moyens dont elle dispose.
                    </p>

                    <div className="atb-signRow">
                        <div className="atb-signFields">
                            <input
                                className="atb-signLieu"
                                placeholder="Lieu"
                                value={form.signatureLieu}
                                onChange={(e) => set("signatureLieu", e.target.value)}
                            />

                            <span className="atb-signText">le</span>

                            <input
                                className="atb-signDate"
                                type="date"
                                value={form.signatureDate}
                                onChange={(e) => set("signatureDate", e.target.value)}
                            />
                        </div>

                        <div className="atb-bold">Signature du client</div>
                        <SignaturePad
                            value={form.signatures.client1}
                            onChange={(png) => set("signatures", { ...form.signatures, client1: png })}
                        />
                    </div>
                </div>
            </div>

            {/* Réservé à la banque */}
            <div className="atb-mt2 atb-border">
                <div className="atb-sectionRow">Réservé à la banque</div>

                <div className="atb-bankReservedBody">
                    <div className="atb-bankNumbersRow">
                        <div className="atb-bankNumbersLabel">Les numéros de compte</div>

                        <div className="atb-bankNumbersGrid">
                            {BANK_ACCOUNT_BLOCKS.map((cellsCount, blockIdx) => (
                                <div key={blockIdx} className="atb-bankAccountBlock">
                                    {Array.from({ length: 3 }).map((_, rowIdx) => (
                                        <div key={rowIdx} className="atb-bankAccountRow">
                                            {Array.from({ length: cellsCount }).map((_, cellIdx) => (
                                                <input
                                                    key={cellIdx}
                                                    ref={(el) => {
                                                        if (!gridRefs.current[blockIdx]) return;
                                                        if (!gridRefs.current[blockIdx][rowIdx]) return;
                                                        gridRefs.current[blockIdx][rowIdx][cellIdx] = el;
                                                    }}
                                                    type="text"
                                                    inputMode="numeric"
                                                    className="atb-bankAccountCell"
                                                    maxLength={1}
                                                    value={form.bankAccountNumbers[blockIdx]?.[rowIdx]?.[cellIdx] ?? ""}
                                                    onChange={(e) => {
                                                        const nextChar = (e.target.value ?? "").slice(0, 1);

                                                        set(
                                                            "bankAccountNumbers",
                                                            form.bankAccountNumbers.map((block, bIdx) =>
                                                                block.map((row, rIdx) =>
                                                                    row.map((cell, cIdx) =>
                                                                        bIdx === blockIdx && rIdx === rowIdx && cIdx === cellIdx ? nextChar : cell
                                                                    )
                                                                )
                                                            )
                                                        );

                                                        // ✅ Auto-next si on a saisi un char
                                                        if (nextChar) {
                                                            const n = nextCell(blockIdx, rowIdx, cellIdx);
                                                            if (n) focusCell(n.b, n.r, n.c);
                                                        }
                                                    }}
                                                    onKeyDown={(e) => {
                                                        const currentValue = form.bankAccountNumbers[blockIdx]?.[rowIdx]?.[cellIdx] ?? "";

                                                        if (e.key === "Backspace" && !currentValue) {
                                                            const p = prevCell(blockIdx, rowIdx, cellIdx);
                                                            if (p) {
                                                                e.preventDefault();
                                                                focusCell(p.b, p.r, p.c);
                                                            }
                                                        }

                                                        if (e.key === "ArrowRight") {
                                                            const n = nextCell(blockIdx, rowIdx, cellIdx);
                                                            if (n) {
                                                                e.preventDefault();
                                                                focusCell(n.b, n.r, n.c);
                                                            }
                                                        }
                                                        if (e.key === "ArrowLeft") {
                                                            const p = prevCell(blockIdx, rowIdx, cellIdx);
                                                            if (p) {
                                                                e.preventDefault();
                                                                focusCell(p.b, p.r, p.c);
                                                            }
                                                        }
                                                    }}
                                                />

                                            ))}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="atb-bankApprovalTitle">Contrôlé et approuvé par</div>

                    <div className="atb-bankSignatures">
                        {/* Chargé clientèle */}
                        <div className="atb-bankSignRow atb-bankSignRowWithSig">
                            <div className="atb-bankSignLabel">Nom du Chargé Clientèle :</div>

                            <div className="atb-bankSignInput">
                                <Input
                                    value={form.bankApproval.chargeClientele}
                                    onChange={(v) =>
                                        set("bankApproval", { ...form.bankApproval, chargeClientele: v })
                                    }
                                />
                            </div>

                            {/* ✅ signature collée à côté */}
                            <div className="atb-bankSignSigInline">
                                <span className="atb-bankSignSigText">Signature :</span>
                                <SignaturePad
                                    value={form.signatures.chargeClientele}
                                    onChange={(png) =>
                                        set("signatures", { ...form.signatures, chargeClientele: png })
                                    }
                                />
                            </div>
                        </div>

                        {/* Directeur agence */}
                        <div className="atb-bankSignRow atb-bankSignRowWithSig">
                            <div className="atb-bankSignLabel">Nom du Directeur d’Agence :</div>

                            <div className="atb-bankSignInput">
                                <Input
                                    value={form.bankApproval.directeurAgence}
                                    onChange={(v) =>
                                        set("bankApproval", { ...form.bankApproval, directeurAgence: v })
                                    }
                                />
                            </div>

                            {/* ✅ signature collée à côté */}
                            <div className="atb-bankSignSigInline">
                                <span className="atb-bankSignSigText">Signature :</span>
                                <SignaturePad
                                    value={form.signatures.directeurAgence}
                                    onChange={(png) =>
                                        set("signatures", { ...form.signatures, directeurAgence: png })
                                    }
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Notes (1..6) */}
            <div className="atb-mt2 atb-border atb-pad2 atb-text11">
                <div className="atb-noteLine">
                    <span className="atb-required">1</span>
                    <span>
                        Si le client est mineur, le parent ou tuteur légal doit remplir le formulaire « Informations complémentaires pour les particuliers - parent – tuteur légal »
                    </span>
                </div>
                <div className="atb-noteLine atb-mt1">
                    <span className="atb-required">2</span>
                    <span>Si la réponse est Oui, remplir le formulaire « W9 et Autorisation de divulgation »</span>
                </div>
                <div className="atb-noteLine atb-mt1">
                    <span className="atb-required">3</span>
                    <span>Si la réponse est Oui, remplir le formulaire « Informations complémentaires : Personnalité politiquement exposée »</span>
                </div>
                <div className="atb-noteLine atb-mt1">
                    <span className="atb-required">4</span>
                    <span>Si la réponse est Non, remplir le formulaire « Informations complémentaires : Bénéficiaire réel du compte »</span>
                </div>
                <div className="atb-noteLine atb-mt1">
                    <span className="atb-required">5</span>
                    <span>Si la réponse est Oui, remplir le formulaire « Informations complémentaires pour les particuliers : Procuration »</span>
                </div>
                <div className="atb-noteLine atb-mt1">
                    <span className="atb-required">6</span>
                    <span>Pour chaque service coché, remplir le « Formulaire de service » dédié</span>
                </div>
            </div>

            {/* Actions */}
            <div className={cx("atb-actions", isExporting && "atb-hidden")}>




                <button type="button" className="atb-btn atb-btnPrimary" onClick={() => void downloadATBTemplatePDF()}>
                    Télécharger le formulaire
                </button>


            </div>


        </div>
    );
}
