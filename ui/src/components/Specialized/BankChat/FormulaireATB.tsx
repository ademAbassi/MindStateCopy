import React, { useEffect, useMemo, useRef, useState } from "react";
import countries from "i18n-iso-countries";
import frLocale from "i18n-iso-countries/langs/fr.json";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { ocrService, type OCRResponseData, type IdentityFormData } from "../../../api/ocrService";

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
    initialData?: Partial<IdentityFormData>; // ✅ données FR (comme bank generic)
};


export default function FormulaireATB({ scannedData, initialData }: FormulaireATBProps) {
    const PDF_MARGIN_MM = 8;
    const EXPORT_FORM_WIDTH_MM = 210 - PDF_MARGIN_MM * 2;

    const [form, setForm] = useState<FormState>(initialState);
    const [isExporting, setIsExporting] = useState(false);
    const [isOcrLoading, setIsOcrLoading] = useState(false);
    const [ocrMessage, setOcrMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
    const formRef = useRef<HTMLDivElement | null>(null);
    const ocrInputRef = useRef<HTMLInputElement | null>(null);

    const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((p) => ({ ...p, [key]: value }));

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
        // 1) Meilleure source (log): frenchData.date_realisation = "15 octobre 2020 Tunis en"
        const fr = data.frenchData as Record<string, any> | undefined;

        let rawFromFr = "";

        if (fr && typeof fr.date_realisation === "string") {
            rawFromFr = fr.date_realisation;
        } else if (fr && typeof fr["date de délivrance"] === "string") {
            rawFromFr = fr["date de délivrance"];
        }

        const rawDate = (data.dateDelivrance || data.dateEtablissement || rawFromFr || "").trim();

        // Date ISO
        const date = toISODate(rawDate);

        // 2) Lieu explicite déjà fourni ?
        if (data.lieuDelivrance?.trim()) {
            return { date, place: data.lieuDelivrance.trim() };
        }

        // 3) Extraire le lieu du texte "15 octobre 2020 Tunis en" => "Tunis"
        let place = rawDate
            .replace(/^\s*\d{1,2}\s+[^\s\d]+\s+\d{4}\s*/u, "") // "15 octobre 2020 "
            .replace(/^\s*\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\s*/u, "")
            .replace(/(^|\s)(في|فى|ÙÙŠ|ÙÙ‰)(?=\s|$)/g, " ")
            .replace(/\b(en)\b/gi, " ") // supprime "en" résiduel vu dans le log
            .replace(/\s+/g, " ")
            .trim();

        // Normalisation courte (optionnelle)
        if (/^tunis\b/i.test(place)) place = "Tunis";

        return { date, place };
    };


    // Appliquer les données OCR au formulaire
    const applyOCRData = (data: OCRResponseData) => {
        const delivery = extractDeliveryDateAndPlace(data);

        // heuristique pays naissance depuis le log (Kairouan/Tunis + nationalité Tunisienne)
        const shouldSetTunisiaBirthCountry =
            !form.paysNaissance &&
            (
                (data.nationalite || "").toLowerCase().includes("tunis") ||
                (data.lieuNaissance || "").toLowerCase().includes("kairouan") ||
                (data.lieuNaissance || "").toLowerCase().includes("tunis")
            );

        setForm((prev) => ({
            ...prev,

            nomFamille: data.nom || prev.nomFamille,
            prenom: data.prenom || prev.prenom,

            pieceIdentite: "CIN",
            numeroPiece: data.numeroCarte || prev.numeroPiece,

            dateNaissance: toISODate(data.dateNaissance || "") || prev.dateNaissance,

            // ✅ ici: on utilise delivery.date (et pas data.dateEtablissement directement)
            dateDelivrance: delivery.date || toISODate(data.dateEtablissement || "") || prev.dateDelivrance,

            // ✅ ici: on remplit lieuDelivrance depuis delivery.place
            lieuDelivrance: delivery.place || prev.lieuDelivrance,

            // ✅ autres champs (log)
            lieuNaissance: data.lieuNaissance || prev.lieuNaissance,
            nationalite: data.nationalite || prev.nationalite || "Tunisienne",
            profession: data.profession || prev.profession,
            nomMere: data.nomMere || prev.nomMere,

            // ✅ pays de naissance
            paysNaissance: shouldSetTunisiaBirthCountry ? "Tunisie" : prev.paysNaissance,

            residencePrincipale: {
                ...prev.residencePrincipale,
                adresse: data.adresse || prev.residencePrincipale.adresse,
            },
        }));
    };


    // ✅ Appliquer les données "bank generic" (FR) au formulaire ATB
    const applyInitialData = (data: Partial<IdentityFormData>) => {
        if (!data) return;

        const deliveryISO = toISODate(data.dateEtablissement || data.dateDelivrance || "");

        // petit fallback “Tunisie” si lieuNaissance tunisien + vide
        const shouldSetTunisiaBirthCountry =
            !form.paysNaissance &&
            (
                (data.nationalite || "").toLowerCase().includes("tunis") ||
                (data.lieuNaissance || "").toLowerCase().includes("kairouan") ||
                (data.lieuNaissance || "").toLowerCase().includes("tunis")
            );

        setForm((prev) => ({
            ...prev,

            nomFamille: data.nom || prev.nomFamille,
            prenom: data.prenom || prev.prenom,

            dateNaissance: toISODate(data.dateNaissance || "") || prev.dateNaissance,
            lieuNaissance: data.lieuNaissance || prev.lieuNaissance,
            nationalite: data.nationalite || prev.nationalite || "Tunisienne",

            paysNaissance: shouldSetTunisiaBirthCountry ? "Tunisie" : prev.paysNaissance,

            pieceIdentite: "CIN",
            numeroPiece: data.numeroCarte || prev.numeroPiece,

            dateDelivrance: deliveryISO || prev.dateDelivrance,

            profession: data.profession || prev.profession,
            nomMere: data.nomMere || prev.nomMere,

            residencePrincipale: {
                ...prev.residencePrincipale,
                adresse: data.adresse || prev.residencePrincipale.adresse,
            },
        }));
    };

    useEffect(() => {
        if (scannedData) {
            applyOCRData(scannedData);
            setOcrMessage({ text: "Données intégrées depuis le scan", type: "success" });
            return;
        }

        if (initialData) {
            applyInitialData(initialData);
            setOcrMessage({ text: "Données (FR) intégrées", type: "success" });
        }
    }, [scannedData, initialData]);


    // Upload et traitement OCR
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
            // Keep text/date/number/etc. native inputs for export to preserve baseline alignment.
            return;
        });

        // Keep native select rendering for better vertical alignment in exported canvas.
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

    // Helper: vérifie si une ligne horizontale du canvas est "blanche" (vide)
    const isRowBlank = (ctx: CanvasRenderingContext2D, width: number, y: number, threshold = 250) => {
        const rowData = ctx.getImageData(0, y, width, 1).data;
        for (let x = 0; x < width * 4; x += 4) {
            const r = rowData[x], g = rowData[x + 1], b = rowData[x + 2];
            if (r < threshold || g < threshold || b < threshold) return false;
        }
        return true;
    };

    // Helper: trouve le meilleur point de coupure (ligne blanche) en remontant
    const findBestBreak = (
        ctx: CanvasRenderingContext2D,
        width: number,
        idealCut: number,
        maxSearchUp: number,
        canvasHeight: number
    ) => {
        // Si idealCut dépasse le canvas, pas besoin de chercher
        if (idealCut >= canvasHeight) return canvasHeight;

        // Chercher une bande de lignes blanches consécutives en remontant
        const minBlankRows = 3; // au moins 3 lignes blanches consécutives = un vrai gap
        for (let y = idealCut; y >= idealCut - maxSearchUp; y--) {
            if (y < 0) break;
            let allBlank = true;
            for (let row = y; row < y + minBlankRows && row < canvasHeight; row++) {
                if (!isRowBlank(ctx, width, row)) {
                    allBlank = false;
                    break;
                }
            }
            if (allBlank) return y; // couper ici
        }
        // Pas de gap trouvé → couper à la position idéale
        return idealCut;
    };

    // Helper: découper le grand canvas en pages A4 (en pixels), via ctx.drawImage
    const canvasToA4Pages = (canvas: HTMLCanvasElement, pdf: jsPDF, marginMm: number) => {
        const pageWmm = pdf.internal.pageSize.getWidth();   // 210
        const pageHmm = pdf.internal.pageSize.getHeight();  // 297

        const printableWmm = pageWmm - marginMm * 2;
        const printableHmm = pageHmm - marginMm * 2;

        // px par mm (largeur)
        const pxPerMm = canvas.width / printableWmm;

        // hauteur EXACTE (en px) qui rentre dans 1 page imprimable
        const pageSlicePx = Math.floor(printableHmm * pxPerMm);

        // Zone de recherche pour trouver un gap blanc (environ 15% de la page)
        const searchRange = Math.floor(pageSlicePx * 0.15);

        // Contexte du canvas source pour lire les pixels
        const srcCtx = canvas.getContext("2d");
        if (!srcCtx) return;

        let yPx = 0;
        let pageIndex = 0;

        while (yPx < canvas.height) {
            const remaining = canvas.height - yPx;

            let sliceHeightPx: number;
            if (remaining <= pageSlicePx) {
                // Dernière page : on prend tout le reste
                sliceHeightPx = remaining;
            } else {
                // Chercher un point de coupure intelligent
                const idealCut = yPx + pageSlicePx;
                const bestCut = findBestBreak(srcCtx, canvas.width, idealCut, searchRange, canvas.height);
                sliceHeightPx = bestCut - yPx;
                // Sécurité : au moins 50% d'une page
                if (sliceHeightPx < pageSlicePx * 0.5) {
                    sliceHeightPx = Math.min(pageSlicePx, remaining);
                }
            }

            // morceau de canvas = 1 page max
            const pageCanvas = document.createElement("canvas");
            pageCanvas.width = canvas.width;
            pageCanvas.height = sliceHeightPx;

            const ctx = pageCanvas.getContext("2d");
            if (!ctx) break;

            // fond blanc
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

            // crop
            ctx.drawImage(
                canvas,
                0,
                yPx,
                canvas.width,
                sliceHeightPx,
                0,
                0,
                canvas.width,
                sliceHeightPx
            );

            const imgData = pageCanvas.toDataURL("image/png");

            if (pageIndex > 0) pdf.addPage();

            // mm exacts (conversion px -> mm)
            const imgWmm = printableWmm;
            const imgHmm = sliceHeightPx / pxPerMm;

            pdf.addImage(imgData, "PNG", marginMm, marginMm, imgWmm, imgHmm, undefined, "FAST");

            // avance exactement d'une page complète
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

            {/* En-t&#234;te */}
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

                {/* Ligne 1 */}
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

                {/* Ligne 2 */}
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

                {/* Ligne 3 */}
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

                {/* Ligne 4 */}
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

                {/* Ligne 5 */}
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

                {/* Ligne 6 */}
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

                {/* Ligne 7 */}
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
                                    <Input value={form.residencePrincipale.adresse} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, adresse: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Code postal</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.residencePrincipale.codePostal} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, codePostal: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Ville</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.residencePrincipale.ville} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, ville: v })} />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Gouvernorat / Région</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.residencePrincipale.gouvernoratRegion} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, gouvernoratRegion: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Pays</FieldLabel>
                                <div className="atb-w60">
                                    <Select value={form.residencePrincipale.pays} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, pays: v })} options={["", ...COUNTRIES_FR]} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Boite postale</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.residencePrincipale.boitePostale} onChange={(v) => set("residencePrincipale", { ...form.residencePrincipale, boitePostale: v })} />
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
                                    <Input value={form.detailsContact.telPortable} onChange={(v) => set("detailsContact", { ...form.detailsContact, telPortable: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>E-mail personnel</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.detailsContact.emailPersonnel} onChange={(v) => set("detailsContact", { ...form.detailsContact, emailPersonnel: v })} type="email" />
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
                                    <Input value={form.adresseCorrespondance.adresse} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, adresse: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Code postal</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseCorrespondance.codePostal} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, codePostal: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-3">
                            <div className="atb-row">
                                <FieldLabel required>Ville</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseCorrespondance.ville} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, ville: v })} />
                                </div>
                            </div>
                        </Cell>
                    </div>

                    <div className="atb-grid12">
                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Gouvernorat / Région</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseCorrespondance.gouvernoratRegion} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, gouvernoratRegion: v })} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel required>Pays</FieldLabel>
                                <div className="atb-w60">
                                    <Select value={form.adresseCorrespondance.pays} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, pays: v })} options={["", ...COUNTRIES_FR]} />
                                </div>
                            </div>
                        </Cell>

                        <Cell className="atb-col-4">
                            <div className="atb-row">
                                <FieldLabel>Boite postale</FieldLabel>
                                <div className="atb-w60">
                                    <Input value={form.adresseCorrespondance.boitePostale} onChange={(v) => set("adresseCorrespondance", { ...form.adresseCorrespondance, boitePostale: v })} />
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
                        <div>. . . . . . . . . . . . . . . . . . . . le . . . . . / . . . . . / . . . . . . . . . .</div>
                        <div className="atb-bold">Signature du client</div>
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
                                                        type="text"
                                                        className="atb-bankAccountCell"
                                                        maxLength={1}
                                                        value={form.bankAccountNumbers[blockIdx]?.[rowIdx]?.[cellIdx] ?? ""}
                                                        onChange={(e) => {
                                                            const nextChar = e.target.value.slice(0, 1);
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
                            <div className="atb-bankSignLabel">Nom du Chargé Clientèle :</div>
                            <div className="atb-bankSignValue">Signature :</div>
                            <div className="atb-bankSignLabel">Nom du Directeur d’Agence :</div>
                            <div className="atb-bankSignValue">Signature :</div>
                        </div>
                    </div>
                </div>

                {/* Notes (1..6) */}
                <div className="atb-mt2 atb-border atb-pad2 atb-text11">
                    <div className="atb-noteLine">
                        <span className="atb-required">1</span>
                        <span>Si le client est mineur, le parent ou tuteur légal doit remplir le formulaire « Informations complémentaires pour les particuliers - parent – tuteur légal »</span>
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
                    <button type="button" className="atb-btn" onClick={() => setForm(initialState)}>
                        Réinitialiser
                    </button>

                    <button type="button" className="atb-btn atb-btnPrimary" onClick={() => void exportPDF()}>
                        Exporter en PDF
                    </button>

                    <input
                        ref={ocrInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/heic,application/pdf"
                        onChange={handleOCRUpload}
                        style={{ display: "none" }}
                    />
                </div>

                {ocrMessage && (
                    <div className={cx("atb-ocrMsg", ocrMessage.type === "success" ? "atb-ocrSuccess" : "atb-ocrError", isExporting && "atb-hidden")}>
                        {ocrMessage.text}
                    </div>
                )}
            </div>

            {/* ✅ Pendant export on cache les actions via CSS .atb-hidden */}
        </div>
    );
}
