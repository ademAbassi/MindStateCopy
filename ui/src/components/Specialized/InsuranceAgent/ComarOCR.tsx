import { useState, useEffect, useRef } from "react";
import { BankBhFormData } from "../BankChat/bankForm.types";
import toast from "react-hot-toast";
import { PDFDocument, PDFFont, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

interface ComarFormData {
  // Identité du souscripteur (Page 1)
  nom_prenom_raison_sociale: string;
  profession_souscripteur: string;
  cin_passeport_num_souscripteur: string;
  cin_passeport_date_souscripteur: string;
  identifiant_unique: string;
  telephone_souscripteur: string;
  fax_souscripteur: string;
  email_souscripteur: string;
  adresse_souscripteur: string;
  ville_souscripteur: string;
  code_postal_souscripteur: string;

  // Identité de l'assuré (Page 1)
  nom_prenom_assure: string;
  residence_assure: string;
  ville_assure: string;
  code_postal_assure: string;
  date_naissance_assure: string;
  lieu_naissance_assure: string;
  profession_assure: string;
  cin_passeport_num_assure: string;
  cin_passeport_date_assure: string;
  numero_permis_conduire: string;
  permis_delivre_le: string;
  permis_delivre_a: string;
  telephone_assure: string;
  fax_assure: string;
  email_assure: string;

  // Situation familiale (Page 1)
  situation_familiale: "celibataire" | "marie" | "divorce" | "veuf" | "";
  nb_personnes_meme_toit: string;

  // Usage du véhicule (Page 1)
  usage_vehicule: string;
  transport_matieres_dangereuses: "oui" | "non" | "";
  nature_marchandises: string;
  type_emballage: string;
  frequence_voyages: string;
  quantite_par_voyage: string;

  // PARTIE A: Véhicule (Page 2)
  marque_type_vehicule: string;
  numero_serie_vehicule: string;
  numero_immatriculation_vehicule: string;
  genre_vehicule: string;
  nombre_places_vehicule: string;
  puissance_vehicule: string;
  poids_vide_vehicule: string;
  charge_utile_vehicule: string;
  ptac_vehicule: string;
  ptra_vehicule: string;
  date_mise_circulation_vehicule: string;
  valeur_neuf_vehicule: string;
  valeur_venale_vehicule: string;
  exoneration_fiscale: boolean;
  exoneration_douaniere: boolean;

  // PARTIE A: Remorque (Page 2)
  marque_type_remorque: string;
  numero_serie_remorque: string;
  numero_immatriculation_remorque: string;
  genre_remorque: string;
  nombre_places_remorque: string;
  puissance_remorque: string;
  poids_vide_remorque: string;
  charge_utile_remorque: string;
  ptac_remorque: string;
  ptra_remorque: string;
  date_mise_circulation_remorque: string;
  valeur_neuf_remorque: string;
  valeur_venale_remorque: string;

  // PARTIE B: Antécédents (Page 2)
  ancienne_compagnie: string;
  numero_contrat: string;
  nombre_accidents: string;
  nombre_accidents_responsable: string;
  motif_resiliation: string;
  classe_bonus_malus: string;
  autres_contrats: string;
  autres_contrats_details: string;

  // PARTIE D: Garanties Assistances (Page 2)
  assistance_tunisie_assure: "oui" | "non" | "";
  assistance_tunisie_assureur: string;
  assistance_tunisie_appels: string;
  assistance_etranger_assure: "oui" | "non" | "";
  assistance_etranger_assureur: string;
  assistance_etranger_appels: string;
  assistance_domicile_assure: "oui" | "non" | "";
  assistance_domicile_assureur: string;
  assistance_domicile_appels: string;

  // DII: Bénéficiaires (Page 2)
  beneficiaires: Array<{
    nomPrenom: string;
    sexe: string;
    dateNaissance: string;
    degreeParente: string;
  }>;

  // DIII: Habitation (Page 2)
  type_habitation: "maison" | "appartement" | "";
  nombre_pieces: string;
  etat_installations: "bonne" | "moyenne" | "mauvaise" | "";
  gardien: "oui" | "non" | "";
  nom_assureur_domicile: string;

  // Signature & Declaration
  dateSignature: string;
  signature?: string;
  declarationSanctionsConfirmee: boolean;
  signatureCanvas?: string;
}

interface ComarOCRProps {
  initialData?: Partial<BankBhFormData>;
  translations?: {
    french?: Partial<BankBhFormData>;
    arabic?: Partial<BankBhFormData>;
  };
  vehicleTranslations?: { french?: any; arabic?: any };
  permisTranslations?: { french?: any; arabic?: any };
  autoFilledFields?: string[];
}

// Helper function to parse dates from OCR (handles DD/MM/YYYY and YYYY/MM/DD formats)
const parseDateString = (dateStr: string | Date | undefined): string => {
  if (!dateStr) return "";
  if (dateStr instanceof Date) {
    return dateStr.toLocaleDateString("fr-FR");
  }

  const str = String(dateStr);
  // Handle DD/MM/YYYY format
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    return str;
  }
  // Handle YYYY/MM/DD format (convert to DD/MM/YYYY)
  if (/^\d{4}\/\d{2}\/\d{2,4}$/.test(str)) {
    const parts = str.split("/");
    const year = parts[0];
    const month = parts[1];
    const day = parts[2].padStart(2, "0");
    return `${day}/${month}/${year}`;
  }
  return str;
};
const normalizeDate = (dateStr: string): string => {
  if (!dateStr) return "";
  if (dateStr.includes("/")) return dateStr;
  const months: Record<string, string> = {
    janvier: "01",
    février: "02",
    mars: "03",
    avril: "04",
    mai: "05",
    juin: "06",
    juillet: "07",
    août: "08",
    septembre: "09",
    octobre: "10",
    novembre: "11",
    décembre: "12",
  };
  const parts = dateStr.toLowerCase().split(" ");
  if (parts.length === 3) {
    const day = parts[0].padStart(2, "0");
    const month = months[parts[1]] || "01";
    const year = parts[2];
    return `${day}/${month}/${year}`;
  }
  return dateStr;
};
const getInitialFormData = (
  ocrData?: Partial<BankBhFormData>,
): ComarFormData => ({
  // From OCR - Identité
  nom_prenom_raison_sociale:
    ocrData?.nameOrCompanyName && ocrData?.firstName
      ? `${ocrData.nameOrCompanyName} ${ocrData.firstName}`
      : "",
  profession_souscripteur: ocrData?.profession || "",
  cin_passeport_num_souscripteur: ocrData?.idNumber || "",
  cin_passeport_date_souscripteur: parseDateString(ocrData?.idIssueDate),
  identifiant_unique: "",
  telephone_souscripteur: "",
  fax_souscripteur: "",
  email_souscripteur: "",
  adresse_souscripteur: ocrData?.address || "",
  ville_souscripteur: "",
  code_postal_souscripteur: "",

  // Identité assuré
  nom_prenom_assure:
    ocrData?.nameOrCompanyName && ocrData?.firstName
      ? `${ocrData.nameOrCompanyName} ${ocrData.firstName}`
      : "",
  residence_assure: ocrData?.address || "",
  ville_assure: "",
  code_postal_assure: "",
  date_naissance_assure: parseDateString(ocrData?.dateOfBirth),
  lieu_naissance_assure: ocrData?.placeOfBirth || "",
  profession_assure: ocrData?.profession || "",
  cin_passeport_num_assure: ocrData?.idNumber || "",
  cin_passeport_date_assure: parseDateString(ocrData?.idIssueDate),
  numero_permis_conduire: "",
  permis_delivre_le: "",
  permis_delivre_a: "",
  telephone_assure: "",
  fax_assure: "",
  email_assure: "",

  // Situation familiale
  situation_familiale: "",
  nb_personnes_meme_toit: "",

  // Usage véhicule
  usage_vehicule: "",
  transport_matieres_dangereuses: "",
  nature_marchandises: "",
  type_emballage: "",
  frequence_voyages: "",
  quantite_par_voyage: "",

  // Véhicule
  marque_type_vehicule: "",
  numero_serie_vehicule: "",
  numero_immatriculation_vehicule: "",
  genre_vehicule: "",
  nombre_places_vehicule: "",
  puissance_vehicule: "",
  poids_vide_vehicule: "",
  charge_utile_vehicule: "",
  ptac_vehicule: "",
  ptra_vehicule: "",
  date_mise_circulation_vehicule: "",
  valeur_neuf_vehicule: "",
  valeur_venale_vehicule: "",
  exoneration_fiscale: false,
  exoneration_douaniere: false,

  // Remorque
  marque_type_remorque: "",
  numero_serie_remorque: "",
  numero_immatriculation_remorque: "",
  genre_remorque: "",
  nombre_places_remorque: "",
  puissance_remorque: "",
  poids_vide_remorque: "",
  charge_utile_remorque: "",
  ptac_remorque: "",
  ptra_remorque: "",
  date_mise_circulation_remorque: "",
  valeur_neuf_remorque: "",
  valeur_venale_remorque: "",

  // Antécédents
  ancienne_compagnie: "",
  numero_contrat: "",
  nombre_accidents: "",
  nombre_accidents_responsable: "",
  motif_resiliation: "",
  classe_bonus_malus: "",
  autres_contrats: "",
  autres_contrats_details: "",

  // Assistances
  assistance_tunisie_assure: "",
  assistance_tunisie_assureur: "",
  assistance_tunisie_appels: "",
  assistance_etranger_assure: "",
  assistance_etranger_assureur: "",
  assistance_etranger_appels: "",
  assistance_domicile_assure: "",
  assistance_domicile_assureur: "",
  assistance_domicile_appels: "",

  // Bénéficiaires
  beneficiaires: [
    {
      nomPrenom: "",
      sexe: "",
      dateNaissance: "",
      degreeParente: "Chef de famille",
    },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "Conjoint" },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "1er Enfant" },
    {
      nomPrenom: "",
      sexe: "",
      dateNaissance: "",
      degreeParente: "2ème Enfant",
    },
    {
      nomPrenom: "",
      sexe: "",
      dateNaissance: "",
      degreeParente: "3ème Enfant",
    },
    {
      nomPrenom: "",
      sexe: "",
      dateNaissance: "",
      degreeParente: "4ème Enfant",
    },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "Le père" },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "La mère" },
  ],

  // Habitation
  type_habitation: "",
  nombre_pieces: "",
  etat_installations: "",
  gardien: "",
  nom_assureur_domicile: "",

  dateSignature: new Date().toLocaleDateString("fr-FR"),
  signature: undefined,
  declarationSanctionsConfirmee: false,
  signatureCanvas: undefined,
});

export const ComarOCR: React.FC<ComarOCRProps> = ({
  initialData,
  translations,
  vehicleTranslations,
  permisTranslations,
  autoFilledFields = [],
}) => {
  const [formData, setFormData] = useState<ComarFormData>(
    getInitialFormData(initialData),
  );
  const [dataLanguage, setDataLanguage] = useState<"french" | "arabic">(
    translations?.french
      ? "french"
      : translations?.arabic
        ? "arabic"
        : "french",
  );
  console.log("permisTranslations:", permisTranslations);
  console.log("Received vehicle translations:", vehicleTranslations);
  const vehicleTranslationsRef = useRef(vehicleTranslations);
  vehicleTranslationsRef.current = vehicleTranslations;

  const permisTranslationsRef = useRef(permisTranslations);
  permisTranslationsRef.current = permisTranslations;

  const translationsRef = useRef(translations);
  const initialDataRef = useRef(initialData);
  translationsRef.current = translations;
  initialDataRef.current = initialData;

  useEffect(() => {
    const t = translationsRef.current;
    if (!t) {
      console.log("⚠️ No translations available");
      return;
    }

    // Get primary translation based on language
    const primary = dataLanguage === "arabic" ? t.arabic : t.french;
    // Get fallback translation
    const fallback = dataLanguage === "arabic" ? t.french : t.arabic;

    if (!primary) {
      console.log("⚠️ No primary translation for language:", dataLanguage);
      return;
    }

    console.log(
      "📥 Receiving OCR translation data (",
      dataLanguage,
      "):",
      primary,
    );

    setFormData((prev) => ({
      ...prev,
      // Merge: primary || fallback || prev
      nom_prenom_raison_sociale:
        primary.nom && primary.prenom
          ? `${primary.nom} ${primary.prenom}`
          : fallback?.nom && fallback?.prenom
            ? `${fallback.nom} ${fallback.prenom}`
            : prev.nom_prenom_raison_sociale,
      nom_prenom_assure:
        primary.nom && primary.prenom
          ? `${primary.nom} ${primary.prenom}`
          : fallback?.nom && fallback?.prenom
            ? `${fallback.nom} ${fallback.prenom}`
            : prev.nom_prenom_assure,
      date_naissance_assure:
        primary.dateNaissance ||
        fallback?.dateNaissance ||
        prev.date_naissance_assure,
      lieu_naissance_assure:
        primary.lieuNaissance ||
        fallback?.lieuNaissance ||
        prev.lieu_naissance_assure,
      cin_passeport_num_souscripteur:
        primary.numeroCarte ||
        fallback?.numeroCarte ||
        prev.cin_passeport_num_souscripteur,
      cin_passeport_num_assure:
        primary.numeroCarte ||
        fallback?.numeroCarte ||
        prev.cin_passeport_num_assure,
      cin_passeport_date_souscripteur:
        primary.dateEtablissement ||
        fallback?.dateEtablissement ||
        prev.cin_passeport_date_souscripteur,
      cin_passeport_date_assure:
        primary.dateEtablissement ||
        fallback?.dateEtablissement ||
        prev.cin_passeport_date_assure,
      adresse_souscripteur:
        primary.adresse || fallback?.adresse || prev.adresse_souscripteur,
      residence_assure:
        primary.adresse || fallback?.adresse || prev.residence_assure,
      profession_souscripteur:
        primary.profession ||
        fallback?.profession ||
        prev.profession_souscripteur,
      profession_assure:
        primary.profession || fallback?.profession || prev.profession_assure,
    }));

    const pt = permisTranslationsRef.current;
    if (pt) {
      const primary = dataLanguage === "arabic" ? pt.arabic : pt.french;
      const fallback = dataLanguage === "arabic" ? pt.french : pt.arabic;
      if (primary || fallback) {
        setFormData((prev) => ({
          ...prev,
          numero_permis_conduire:
            primary?.["Numéro Permis"] ||
            fallback?.["Numéro Permis"] ||
            prev.numero_permis_conduire,
          permis_delivre_le:
            normalizeDate(
              primary?.["Date Naissance"] || fallback?.["Date Naissance"] || "",
            ) || prev.permis_delivre_le,
          permis_delivre_a:
            primary?.["Lieu Naissance"] ||
            fallback?.["Lieu Naissance"] ||
            prev.permis_delivre_a,
          // Optional: If you want to override date_naissance_assure from permis "Date Naissance"
          // date_naissance_assure: normalizeDate(primary?.["Date Naissance"] || fallback?.["Date Naissance"] || '') || prev.date_naissance_assure,
        }));
      }
    }

    const vt = vehicleTranslationsRef.current;
    if (vt) {
      const vprimary = dataLanguage === "arabic" ? vt.arabic : vt.french;
      const vfallback = dataLanguage === "arabic" ? vt.french : vt.arabic;
      if (vprimary || vfallback) {
        setFormData((prev) => ({
          ...prev,
          marque_type_vehicule:
            vprimary?.["Marque"] ||
            vfallback?.["Marque"] ||
            prev.marque_type_vehicule,
          numero_immatriculation_vehicule:
            vprimary?.["Immatriculation"] ||
            vfallback?.["Immatriculation"] ||
            prev.numero_immatriculation_vehicule,
          date_mise_circulation_vehicule:
            normalizeDate(vprimary?.["DPMC"] || vfallback?.["DPMC"] || "") ||
            prev.date_mise_circulation_vehicule,
        }));
      }
    }
  }, [dataLanguage]);

  const handleInputChange = (field: keyof ComarFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleBeneficiaireChange = (
    index: number,
    field: string,
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      beneficiaires: prev.beneficiaires.map((ben, i) =>
        i === index ? { ...ben, [field]: value } : ben,
      ),
    }));
  };

  const downloadPDF = async () => {
    try {
      toast.loading("Préparation du PDF...");

      const templateUrl = "/comar_merged.pdf";
      const existingPdfBytes = await fetch(templateUrl).then((res) =>
        res.arrayBuffer(),
      );

      const pdfDoc = await PDFDocument.load(existingPdfBytes);
      pdfDoc.registerFontkit(fontkit);

      // Load font for Arabic support
      let font: PDFFont;
      try {
        const fontUrl = "/Rubik-VariableFont_wght.ttf";
        const fontBytes = await fetch(fontUrl).then((res) => res.arrayBuffer());
        font = await pdfDoc.embedFont(fontBytes, { subset: true });
      } catch {
        font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      }

      const pages = pdfDoc.getPages();
      const page1 = pages[0];
      const page2 = pages[1];
      const fontSize = 10;
      const textColor = rgb(0, 0, 0);

      // ═══ PAGE 1 ═══
      // Identité du souscripteur
      page1.drawText(formData.nom_prenom_raison_sociale, {
        x: 794,
        y: 635,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.profession_souscripteur, {
        x: 1099,
        y: 593,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.cin_passeport_num_souscripteur, {
        x: 944,
        y: 593,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.cin_passeport_date_souscripteur, {
        x: 985,
        y: 579,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.identifiant_unique, {
        x: 825,
        y: 592,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.telephone_souscripteur, {
        x: 693,
        y: 594,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.fax_souscripteur, {
        x: 699,
        y: 579,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.email_souscripteur, {
        x: 690,
        y: 565,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.adresse_souscripteur, {
        x: 901,
        y: 539,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.ville_souscripteur, {
        x: 1112,
        y: 521,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.code_postal_souscripteur, {
        x: 876,
        y: 518,
        size: fontSize,
        font,
        color: textColor,
      });

      // Identité de l'assuré
      page1.drawText(formData.nom_prenom_assure, {
        x: 737,
        y: 469,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.residence_assure, {
        x: 725,
        y: 452,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.ville_assure, {
        x: 1049,
        y: 437,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.code_postal_assure, {
        x: 813,
        y: 436,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.date_naissance_assure, {
        x: 800,
        y: 421,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.lieu_naissance_assure, {
        x: 1071,
        y: 420,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.profession_assure, {
        x: 1135,
        y: 383,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.cin_passeport_num_assure, {
        x: 997,
        y: 383,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.cin_passeport_date_assure, {
        x: 985,
        y: 367,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.numero_permis_conduire, {
        x: 843,
        y: 384,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.permis_delivre_le, {
        x: 830,
        y: 367,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.permis_delivre_a, {
        x: 820,
        y: 353,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.telephone_assure, {
        x: 699,
        y: 381,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.fax_assure, {
        x: 700,
        y: 368,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.email_assure, {
        x: 687,
        y: 353,
        size: fontSize,
        font,
        color: textColor,
      });

      // Situation familiale (checkboxes)
      if (formData.situation_familiale === "celibataire")
        page1.drawText("X", {
          x: 730,
          y: 308,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.situation_familiale === "marie")
        page1.drawText("X", {
          x: 858,
          y: 308,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.situation_familiale === "divorce")
        page1.drawText("X", {
          x: 1116,
          y: 308,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.situation_familiale === "veuf")
        page1.drawText("X", {
          x: 1000,
          y: 308,
          size: 12,
          font,
          color: textColor,
        });
      page1.drawText(formData.nb_personnes_meme_toit, {
        x: 915,
        y: 285,
        size: fontSize,
        font,
        color: textColor,
      });

      // Usage véhicule
      page1.drawText(formData.usage_vehicule, {
        x: 951,
        y: 242,
        size: fontSize,
        font,
        color: textColor,
      });
      if (formData.transport_matieres_dangereuses === "oui")
        page1.drawText("X", {
          x: 948,
          y: 195,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.transport_matieres_dangereuses === "non")
        page1.drawText("X", {
          x: 1000,
          y: 195,
          size: 12,
          font,
          color: textColor,
        });
      page1.drawText(formData.nature_marchandises, {
        x: 917,
        y: 163,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.type_emballage, {
        x: 917,
        y: 149,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.frequence_voyages, {
        x: 928,
        y: 133,
        size: fontSize,
        font,
        color: textColor,
      });
      page1.drawText(formData.quantite_par_voyage, {
        x: 927,
        y: 116,
        size: fontSize,
        font,
        color: textColor,
      });

      // ═══ PAGE 2 ═══
      // Partie A: Véhicule
      page2.drawText(formData.marque_type_vehicule, {
        x: 275,
        y: 795,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.numero_serie_vehicule, {
        x: 275,
        y: 776,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.numero_immatriculation_vehicule, {
        x: 275,
        y: 759,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.genre_vehicule, {
        x: 275,
        y: 742,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.nombre_places_vehicule, {
        x: 275,
        y: 725,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.puissance_vehicule, {
        x: 275,
        y: 709,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.poids_vide_vehicule, {
        x: 275,
        y: 690,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.charge_utile_vehicule, {
        x: 275,
        y: 672,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.ptac_vehicule, {
        x: 275,
        y: 657,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.ptra_vehicule, {
        x: 275,
        y: 640,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.date_mise_circulation_vehicule, {
        x: 275,
        y: 623,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.valeur_neuf_vehicule, {
        x: 275,
        y: 609,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.valeur_venale_vehicule, {
        x: 275,
        y: 590,
        size: fontSize,
        font,
        color: textColor,
      });

      // Partie A: Remorque
      page2.drawText(formData.marque_type_remorque, {
        x: 388,
        y: 790,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.numero_serie_remorque, {
        x: 388,
        y: 775,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.numero_immatriculation_remorque, {
        x: 388,
        y: 759,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.genre_remorque, {
        x: 388,
        y: 743,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.nombre_places_remorque, {
        x: 388,
        y: 725,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.puissance_remorque, {
        x: 388,
        y: 707,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.poids_vide_remorque, {
        x: 388,
        y: 692,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.charge_utile_remorque, {
        x: 388,
        y: 676,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.ptac_remorque, {
        x: 388,
        y: 657,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.ptra_remorque, {
        x: 388,
        y: 641,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.date_mise_circulation_remorque, {
        x: 388,
        y: 623,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.valeur_neuf_remorque, {
        x: 388,
        y: 606,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.valeur_venale_remorque, {
        x: 388,
        y: 591,
        size: fontSize,
        font,
        color: textColor,
      });

      // Exonérations
      if (formData.exoneration_fiscale)
        page2.drawText("X", {
          x: 416,
          y: 560,
          size: 12,
          font,
          color: textColor,
        });
      else
        page2.drawText("X", {
          x: 288,
          y: 560,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.exoneration_douaniere)
        page2.drawText("X", {
          x: 414,
          y: 549,
          size: 12,
          font,
          color: textColor,
        });
      else
        page2.drawText("X", {
          x: 288,
          y: 549,
          size: 12,
          font,
          color: textColor,
        });

      // Partie B: Antécédents
      page2.drawText(formData.ancienne_compagnie, {
        x: 370,
        y: 458,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.numero_contrat, {
        x: 311,
        y: 442,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.nombre_accidents, {
        x: 370,
        y: 412,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.nombre_accidents_responsable, {
        x: 370,
        y: 380,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.motif_resiliation, {
        x: 334,
        y: 363,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.classe_bonus_malus, {
        x: 350,
        y: 348,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.autres_contrats, {
        x: 350,
        y: 330,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.autres_contrats_details, {
        x: 315,
        y: 302,
        size: fontSize,
        font,
        color: textColor,
      });

      // Partie D: Assistances
      if (formData.assistance_tunisie_assure === "oui")
        page2.drawText("X", {
          x: 840,
          y: 760,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.assistance_tunisie_assure === "non")
        page2.drawText("X", {
          x: 840,
          y: 733,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.assistance_etranger_assure === "oui")
        page2.drawText("X", {
          x: 924,
          y: 760,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.assistance_etranger_assure === "non")
        page2.drawText("X", {
          x: 924,
          y: 733,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.assistance_domicile_assure === "oui")
        page2.drawText("X", {
          x: 1010,
          y: 760,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.assistance_domicile_assure === "non")
        page2.drawText("X", {
          x: 1010,
          y: 733,
          size: 12,
          font,
          color: textColor,
        });

      page2.drawText(formData.assistance_tunisie_assureur, {
        x: 836,
        y: 705,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.assistance_etranger_assureur, {
        x: 917,
        y: 706,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.assistance_domicile_assureur, {
        x: 1006,
        y: 706,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.assistance_tunisie_appels, {
        x: 836,
        y: 669,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.assistance_etranger_appels, {
        x: 917,
        y: 666,
        size: fontSize,
        font,
        color: textColor,
      });
      page2.drawText(formData.assistance_domicile_appels, {
        x: 1006,
        y: 666,
        size: fontSize,
        font,
        color: textColor,
      });

      // Bénéficiaires
      const benYPositions = [574, 557, 540, 524, 506, 488, 472, 455];
      formData.beneficiaires.forEach((ben, idx) => {
        const y = benYPositions[idx] - 5;
        if (y) {
          page2.drawText(ben.nomPrenom, {
            x: 876,
            y,
            size: fontSize,
            font,
            color: textColor,
          });
          page2.drawText(ben.sexe, {
            x: 774,
            y,
            size: fontSize,
            font,
            color: textColor,
          });
          page2.drawText(ben.dateNaissance, {
            x: 698,
            y,
            size: fontSize,
            font,
            color: textColor,
          });
        }
      });

      // Habitation
      if (formData.type_habitation === "maison")
        page2.drawText("X", {
          x: 923,
          y: 405,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.type_habitation === "appartement")
        page2.drawText("X", {
          x: 922,
          y: 387,
          size: 12,
          font,
          color: textColor,
        });
      page2.drawText(formData.nombre_pieces, {
        x: 920,
        y: 370,
        size: fontSize,
        font,
        color: textColor,
      });
      if (formData.etat_installations === "bonne")
        page2.drawText("X", {
          x: 920,
          y: 350,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.etat_installations === "moyenne")
        page2.drawText("X", {
          x: 920,
          y: 335,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.etat_installations === "mauvaise")
        page2.drawText("X", {
          x: 922,
          y: 315,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.gardien === "oui")
        page2.drawText("X", {
          x: 922,
          y: 297,
          size: 12,
          font,
          color: textColor,
        });
      if (formData.gardien === "non")
        page2.drawText("X", {
          x: 922,
          y: 280,
          size: 12,
          font,
          color: textColor,
        });
      page2.drawText(formData.nom_assureur_domicile, {
        x: 869,
        y: 247,
        size: fontSize,
        font,
        color: textColor,
      });

      // Signature & Declaration
      if (formData.signatureCanvas) {
        try {
          const signatureImage = await pdfDoc.embedPng(
            formData.signatureCanvas,
          );
          page2.drawImage(signatureImage, {
            x: 1045,
            y: 11,
            width: 80,
            height: 40,
          });
        } catch (err) {
          console.warn("Could not embed signature image:", err);
        }
      }

      // Signature date
      page2.drawText(formData.dateSignature, {
        x: 697,
        y: 56,
        size: fontSize,
        font,
        color: textColor,
      });

      // Save PDF
      const pdfBytes = await pdfDoc.save();
      const uint8 = new Uint8Array(pdfBytes);
      const blob = new Blob([uint8], { type: "application/pdf" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "Comar_Assurances_Complete.pdf";
      link.click();

      toast.dismiss();
      toast.success("PDF téléchargé avec succès!");
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.dismiss();
      toast.error("Erreur lors de la génération du PDF");
    }
  };

  const inp =
    "w-full bg-transparent border-b border-dotted border-gray-600 px-1 py-0.5 text-[10px] focus:outline-none focus:border-blue-600 transition";
  const lbl = "text-[9px] font-semibold text-gray-800";
  const lblAr = "text-[9px] text-gray-700 text-right";

  return (
    <>
      <style>{`
        @page { size: A4; margin: 10mm; }
        @media print {
          [data-pdf-hide="true"] { display: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* Language Toggle */}
      <div
        className="flex items-center justify-end gap-2 px-4 py-3 bg-gray-50"
        data-pdf-hide="true"
      >
        <span className="text-xs text-gray-600">Version données:</span>
        <div className="inline-flex rounded border border-gray-300 overflow-hidden">
          <button
            type="button"
            onClick={() => setDataLanguage("french")}
            disabled={!translations?.french && dataLanguage !== "french"}
            className={`px-3 py-1 text-xs font-medium transition-colors ${
              dataLanguage === "french"
                ? "bg-blue-600 text-white"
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
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            } ${!translations?.arabic ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            عربي
          </button>
        </div>
      </div>

      {/* Download Button */}
      <div
        className="flex justify-center gap-4 px-4 py-3 bg-gray-50 border-b border-gray-200"
        data-pdf-hide="true"
      >
        <button
          type="button"
          onClick={downloadPDF}
          className="px-5 py-2 text-sm rounded bg-blue-600 text-white hover:bg-blue-700 transition flex items-center gap-2 font-medium"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Télécharger PDF Complet
        </button>
      </div>

      <div className="max-w-6xl mx-auto p-6 space-y-8">
        {/* PAGE 1: Identité */}
        <div className="bg-white shadow-lg rounded-lg border border-gray-300 p-6">
          <h2 className="text-2xl font-bold text-blue-900 mb-6 pb-3 border-b-2 border-blue-900">
            Page 1 - Identité & Usage
          </h2>

          {/* Identité du souscripteur */}
          <Section title="Identité du souscripteur" titleAr="هوية المشترك">
            <div className="grid grid-cols-2 gap-4">
              <Field
                lbl="Nom et Prénom / Raison Sociale"
                lblAr="الاسم واللقب / الإسم الاجتماعي"
              >
                <input
                  type="text"
                  value={formData.nom_prenom_raison_sociale}
                  onChange={(e) =>
                    handleInputChange(
                      "nom_prenom_raison_sociale",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Profession" lblAr="المهنة">
                <input
                  type="text"
                  value={formData.profession_souscripteur}
                  onChange={(e) =>
                    handleInputChange("profession_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="CIN / Passeport N°" lblAr="رقم البطاقة / جواز السفر">
                <input
                  type="text"
                  value={formData.cin_passeport_num_souscripteur}
                  onChange={(e) =>
                    handleInputChange(
                      "cin_passeport_num_souscripteur",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Date de délivrance" lblAr="تاريخ الإصدار">
                <input
                  type="text"
                  value={formData.cin_passeport_date_souscripteur}
                  onChange={(e) =>
                    handleInputChange(
                      "cin_passeport_date_souscripteur",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Identifiant unique" lblAr="المعرف الفريد">
                <input
                  type="text"
                  value={formData.identifiant_unique}
                  onChange={(e) =>
                    handleInputChange("identifiant_unique", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Téléphone" lblAr="الهاتف">
                <input
                  type="text"
                  value={formData.telephone_souscripteur}
                  onChange={(e) =>
                    handleInputChange("telephone_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Fax" lblAr="الفاكس">
                <input
                  type="text"
                  value={formData.fax_souscripteur}
                  onChange={(e) =>
                    handleInputChange("fax_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Email" lblAr="البريد الإلكتروني">
                <input
                  type="email"
                  value={formData.email_souscripteur}
                  onChange={(e) =>
                    handleInputChange("email_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Adresse" lblAr="العنوان">
                <input
                  type="text"
                  value={formData.adresse_souscripteur}
                  onChange={(e) =>
                    handleInputChange("adresse_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Ville" lblAr="المدينة">
                <input
                  type="text"
                  value={formData.ville_souscripteur}
                  onChange={(e) =>
                    handleInputChange("ville_souscripteur", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Code Postal" lblAr="الرمز البريدي">
                <input
                  type="text"
                  value={formData.code_postal_souscripteur}
                  onChange={(e) =>
                    handleInputChange(
                      "code_postal_souscripteur",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>

          {/* Identité de l'assuré */}
          <Section title="Identité de l'assuré" titleAr="هوية المؤمن له">
            <div className="grid grid-cols-2 gap-4">
              <Field lbl="Nom et Prénom" lblAr="الاسم واللقب">
                <input
                  type="text"
                  value={formData.nom_prenom_assure}
                  onChange={(e) =>
                    handleInputChange("nom_prenom_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Résidence" lblAr="مكان الإقامة">
                <input
                  type="text"
                  value={formData.residence_assure}
                  onChange={(e) =>
                    handleInputChange("residence_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Ville" lblAr="المدينة">
                <input
                  type="text"
                  value={formData.ville_assure}
                  onChange={(e) =>
                    handleInputChange("ville_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Code Postal" lblAr="الرمز البريدي">
                <input
                  type="text"
                  value={formData.code_postal_assure}
                  onChange={(e) =>
                    handleInputChange("code_postal_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Date de naissance" lblAr="تاريخ الولادة">
                <input
                  type="text"
                  value={formData.date_naissance_assure}
                  onChange={(e) =>
                    handleInputChange("date_naissance_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Lieu de naissance" lblAr="مكان الولادة">
                <input
                  type="text"
                  value={formData.lieu_naissance_assure}
                  onChange={(e) =>
                    handleInputChange("lieu_naissance_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Profession" lblAr="المهنة">
                <input
                  type="text"
                  value={formData.profession_assure}
                  onChange={(e) =>
                    handleInputChange("profession_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="CIN / Passeport N°" lblAr="رقم البطاقة">
                <input
                  type="text"
                  value={formData.cin_passeport_num_assure}
                  onChange={(e) =>
                    handleInputChange(
                      "cin_passeport_num_assure",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Délivré le" lblAr="مسلم في">
                <input
                  type="text"
                  value={formData.cin_passeport_date_assure}
                  onChange={(e) =>
                    handleInputChange(
                      "cin_passeport_date_assure",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="N° Permis de conduire" lblAr="رقم رخصة السياقة">
                <input
                  type="text"
                  value={formData.numero_permis_conduire}
                  onChange={(e) =>
                    handleInputChange("numero_permis_conduire", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Délivré le" lblAr="مسلم في">
                <input
                  type="text"
                  value={formData.permis_delivre_le}
                  onChange={(e) =>
                    handleInputChange("permis_delivre_le", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="À" lblAr="في">
                <input
                  type="text"
                  value={formData.permis_delivre_a}
                  onChange={(e) =>
                    handleInputChange("permis_delivre_a", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Téléphone" lblAr="الهاتف">
                <input
                  type="text"
                  value={formData.telephone_assure}
                  onChange={(e) =>
                    handleInputChange("telephone_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Fax" lblAr="الفاكس">
                <input
                  type="text"
                  value={formData.fax_assure}
                  onChange={(e) =>
                    handleInputChange("fax_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Email" lblAr="البريد الإلكتروني">
                <input
                  type="email"
                  value={formData.email_assure}
                  onChange={(e) =>
                    handleInputChange("email_assure", e.target.value)
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>

          {/* Situation familiale */}
          <Section title="Situation familiale" titleAr="الحالة العائلية">
            <div className="flex gap-6 mb-4">
              {["celibataire", "marie", "divorce", "veuf"].map((status) => (
                <label
                  key={status}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="situation_familiale"
                    value={status}
                    checked={formData.situation_familiale === status}
                    onChange={(e) =>
                      handleInputChange("situation_familiale", e.target.value)
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-sm capitalize">{status}</span>
                </label>
              ))}
            </div>
            <Field
              lbl="Nombre de personnes vivant sous le même toit"
              lblAr="عدد الأشخاص تحت سقف واحد"
            >
              <input
                type="number"
                value={formData.nb_personnes_meme_toit}
                onChange={(e) =>
                  handleInputChange("nb_personnes_meme_toit", e.target.value)
                }
                className={inp}
              />
            </Field>
          </Section>

          {/* Usage du véhicule */}
          <Section title="Usage du véhicule" titleAr="استخدام المركبة">
            <div className="grid grid-cols-2 gap-4">
              <Field lbl="Type d'usage" lblAr="نوع الاستخدام">
                <input
                  type="text"
                  value={formData.usage_vehicule}
                  onChange={(e) =>
                    handleInputChange("usage_vehicule", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <div>
                <p className="text-xs mb-2">
                  Transport de matières dangereuses?
                </p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="matieres_dangereuses"
                      value="oui"
                      checked={
                        formData.transport_matieres_dangereuses === "oui"
                      }
                      onChange={(e) =>
                        handleInputChange(
                          "transport_matieres_dangereuses",
                          e.target.value,
                        )
                      }
                    />
                    <span className="text-sm">Oui</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="matieres_dangereuses"
                      value="non"
                      checked={
                        formData.transport_matieres_dangereuses === "non"
                      }
                      onChange={(e) =>
                        handleInputChange(
                          "transport_matieres_dangereuses",
                          e.target.value,
                        )
                      }
                    />
                    <span className="text-sm">Non</span>
                  </label>
                </div>
              </div>
              <Field lbl="Nature des marchandises" lblAr="طبيعة البضائع">
                <input
                  type="text"
                  value={formData.nature_marchandises}
                  onChange={(e) =>
                    handleInputChange("nature_marchandises", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Type d'emballage" lblAr="نوع التغليف">
                <input
                  type="text"
                  value={formData.type_emballage}
                  onChange={(e) =>
                    handleInputChange("type_emballage", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Fréquence des voyages" lblAr="تواتر الرحلات">
                <input
                  type="text"
                  value={formData.frequence_voyages}
                  onChange={(e) =>
                    handleInputChange("frequence_voyages", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="Quantité par voyage" lblAr="الكمية لكل رحلة">
                <input
                  type="text"
                  value={formData.quantite_par_voyage}
                  onChange={(e) =>
                    handleInputChange("quantite_par_voyage", e.target.value)
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>
        </div>

        {/* PAGE 2: Véhicule & Assistances */}
        <div className="bg-white shadow-lg rounded-lg border border-gray-300 p-6">
          <h2 className="text-2xl font-bold text-blue-900 mb-6 pb-3 border-b-2 border-blue-900">
            Page 2 - Véhicule & Assistances
          </h2>

          {/* Partie A: Véhicule & Remorque - Table Format */}
          <Section
            title="PARTIE A : Véhicule & Remorque"
            titleAr="الجزء أ: المركبة والمقطورة"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-blue-100">
                  <tr>
                    <th className="border border-gray-300 p-2 text-left">
                      Caractéristique
                    </th>
                    <th className="border border-gray-300 p-2">
                      Véhicule / العربة
                    </th>
                    <th className="border border-gray-300 p-2">
                      Remorque / المقطورة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <TableRow
                    label="Marque et Type / الصنع والنوع"
                    value1={formData.marque_type_vehicule}
                    onChange1={(v) =>
                      handleInputChange("marque_type_vehicule", v)
                    }
                    value2={formData.marque_type_remorque}
                    onChange2={(v) =>
                      handleInputChange("marque_type_remorque", v)
                    }
                  />
                  <TableRow
                    label="N° de série / رقم التسلسل"
                    value1={formData.numero_serie_vehicule}
                    onChange1={(v) =>
                      handleInputChange("numero_serie_vehicule", v)
                    }
                    value2={formData.numero_serie_remorque}
                    onChange2={(v) =>
                      handleInputChange("numero_serie_remorque", v)
                    }
                  />
                  <TableRow
                    label="N° Immatriculation / رقم التسجيل"
                    value1={formData.numero_immatriculation_vehicule}
                    onChange1={(v) =>
                      handleInputChange("numero_immatriculation_vehicule", v)
                    }
                    value2={formData.numero_immatriculation_remorque}
                    onChange2={(v) =>
                      handleInputChange("numero_immatriculation_remorque", v)
                    }
                  />
                  <TableRow
                    label="Genre / الصنف"
                    value1={formData.genre_vehicule}
                    onChange1={(v) => handleInputChange("genre_vehicule", v)}
                    value2={formData.genre_remorque}
                    onChange2={(v) => handleInputChange("genre_remorque", v)}
                  />
                  <TableRow
                    label="Nombre de places / عدد المقاعد"
                    value1={formData.nombre_places_vehicule}
                    onChange1={(v) =>
                      handleInputChange("nombre_places_vehicule", v)
                    }
                    value2={formData.nombre_places_remorque}
                    onChange2={(v) =>
                      handleInputChange("nombre_places_remorque", v)
                    }
                  />
                  <TableRow
                    label="Puissance / القوة"
                    value1={formData.puissance_vehicule}
                    onChange1={(v) =>
                      handleInputChange("puissance_vehicule", v)
                    }
                    value2={formData.puissance_remorque}
                    onChange2={(v) =>
                      handleInputChange("puissance_remorque", v)
                    }
                  />
                  <TableRow
                    label="Poids à vide / الوزن الفارغ"
                    value1={formData.poids_vide_vehicule}
                    onChange1={(v) =>
                      handleInputChange("poids_vide_vehicule", v)
                    }
                    value2={formData.poids_vide_remorque}
                    onChange2={(v) =>
                      handleInputChange("poids_vide_remorque", v)
                    }
                  />
                  <TableRow
                    label="Charge utile / الحمولة"
                    value1={formData.charge_utile_vehicule}
                    onChange1={(v) =>
                      handleInputChange("charge_utile_vehicule", v)
                    }
                    value2={formData.charge_utile_remorque}
                    onChange2={(v) =>
                      handleInputChange("charge_utile_remorque", v)
                    }
                  />
                  <TableRow
                    label="P.T.A.C / الوزن الإجمالي"
                    value1={formData.ptac_vehicule}
                    onChange1={(v) => handleInputChange("ptac_vehicule", v)}
                    value2={formData.ptac_remorque}
                    onChange2={(v) => handleInputChange("ptac_remorque", v)}
                  />
                  <TableRow
                    label="P.T.R.A / الوزن الطرقي"
                    value1={formData.ptra_vehicule}
                    onChange1={(v) => handleInputChange("ptra_vehicule", v)}
                    value2={formData.ptra_remorque}
                    onChange2={(v) => handleInputChange("ptra_remorque", v)}
                  />
                  <TableRow
                    label="Date de mise en circulation / تاريخ الدخول"
                    value1={formData.date_mise_circulation_vehicule}
                    onChange1={(v) =>
                      handleInputChange("date_mise_circulation_vehicule", v)
                    }
                    value2={formData.date_mise_circulation_remorque}
                    onChange2={(v) =>
                      handleInputChange("date_mise_circulation_remorque", v)
                    }
                  />
                  <TableRow
                    label="Valeur à neuf / القيمة الجديدة"
                    value1={formData.valeur_neuf_vehicule}
                    onChange1={(v) =>
                      handleInputChange("valeur_neuf_vehicule", v)
                    }
                    value2={formData.valeur_neuf_remorque}
                    onChange2={(v) =>
                      handleInputChange("valeur_neuf_remorque", v)
                    }
                  />
                  <TableRow
                    label="Valeur vénale / القيمة السوقية"
                    value1={formData.valeur_venale_vehicule}
                    onChange1={(v) =>
                      handleInputChange("valeur_venale_vehicule", v)
                    }
                    value2={formData.valeur_venale_remorque}
                    onChange2={(v) =>
                      handleInputChange("valeur_venale_remorque", v)
                    }
                  />
                </tbody>
              </table>
            </div>
            <div className="mt-4 space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.exoneration_fiscale}
                  onChange={(e) =>
                    handleInputChange("exoneration_fiscale", e.target.checked)
                  }
                />
                <span className="text-sm">
                  Exonérations fiscales / إعفاءات جبائية
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.exoneration_douaniere}
                  onChange={(e) =>
                    handleInputChange("exoneration_douaniere", e.target.checked)
                  }
                />
                <span className="text-sm">
                  Exonérations douanières / إعفاءات جمركية
                </span>
              </label>
            </div>
          </Section>

          {/* Partie B: Antécédents */}
          <Section
            title="PARTIE B : Antécédents du risque"
            titleAr="الجزء ب: سوابق الخطر"
          >
            <div className="space-y-4">
              <Field lbl="1- Ancienne compagnie" lblAr="الشركة السابقة">
                <input
                  type="text"
                  value={formData.ancienne_compagnie}
                  onChange={(e) =>
                    handleInputChange("ancienne_compagnie", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="N° du Contrat" lblAr="رقم العقد">
                <input
                  type="text"
                  value={formData.numero_contrat}
                  onChange={(e) =>
                    handleInputChange("numero_contrat", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field
                lbl="2- Nombre d'accidents déclarés"
                lblAr="عدد الحوادث المصرح بها"
              >
                <input
                  type="text"
                  value={formData.nombre_accidents}
                  onChange={(e) =>
                    handleInputChange("nombre_accidents", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field
                lbl="Nombre d'accidents dont responsable"
                lblAr="عدد الحوادث المسؤول عنها"
              >
                <input
                  type="text"
                  value={formData.nombre_accidents_responsable}
                  onChange={(e) =>
                    handleInputChange(
                      "nombre_accidents_responsable",
                      e.target.value,
                    )
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="3- Motif de résiliation" lblAr="سبب الفسخ">
                <input
                  type="text"
                  value={formData.motif_resiliation}
                  onChange={(e) =>
                    handleInputChange("motif_resiliation", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field lbl="4- Classe Bonus/Malus" lblAr="درجة المكافأة/العقوبة">
                <input
                  type="text"
                  value={formData.classe_bonus_malus}
                  onChange={(e) =>
                    handleInputChange("classe_bonus_malus", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field
                lbl="5- Autres contrats d'assurance"
                lblAr="عقود تأمين أخرى"
              >
                <input
                  type="text"
                  value={formData.autres_contrats}
                  onChange={(e) =>
                    handleInputChange("autres_contrats", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <Field
                lbl="Si oui, indiquer lesquels et auprès de quelle(s) compagnie(s)"
                lblAr="إذا نعم، حدد أيها والشركات"
              >
                <input
                  type="text"
                  value={formData.autres_contrats_details}
                  onChange={(e) =>
                    handleInputChange("autres_contrats_details", e.target.value)
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>

          {/* Partie D: Garanties Assistances */}
          <Section
            title="PARTIE D : Garanties Assistances"
            titleAr="الجزء د: ضمانات المساعدة"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="border border-gray-300 p-2">Question</th>
                    <th className="border border-gray-300 p-2">Tunisie</th>
                    <th className="border border-gray-300 p-2">Étranger</th>
                    <th className="border border-gray-300 p-2">Domicile</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-gray-300 p-2">
                      Le risque proposé a-t-il été déjà assuré?
                    </td>
                    <td className="border border-gray-300 p-2">
                      <div className="flex gap-2">
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_tunisie"
                            value="oui"
                            checked={
                              formData.assistance_tunisie_assure === "oui"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_tunisie_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Oui</span>
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_tunisie"
                            value="non"
                            checked={
                              formData.assistance_tunisie_assure === "non"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_tunisie_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Non</span>
                        </label>
                      </div>
                    </td>
                    <td className="border border-gray-300 p-2">
                      <div className="flex gap-2">
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_etranger"
                            value="oui"
                            checked={
                              formData.assistance_etranger_assure === "oui"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_etranger_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Oui</span>
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_etranger"
                            value="non"
                            checked={
                              formData.assistance_etranger_assure === "non"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_etranger_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Non</span>
                        </label>
                      </div>
                    </td>
                    <td className="border border-gray-300 p-2">
                      <div className="flex gap-2">
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_domicile"
                            value="oui"
                            checked={
                              formData.assistance_domicile_assure === "oui"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_domicile_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Oui</span>
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="radio"
                            name="assist_domicile"
                            value="non"
                            checked={
                              formData.assistance_domicile_assure === "non"
                            }
                            onChange={(e) =>
                              handleInputChange(
                                "assistance_domicile_assure",
                                e.target.value,
                              )
                            }
                          />
                          <span className="text-xs">Non</span>
                        </label>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2">
                      Si oui, indiquez par quel Assureur
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_tunisie_assureur}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_tunisie_assureur",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_etranger_assureur}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_etranger_assureur",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_domicile_assureur}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_domicile_assureur",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2">
                      Combien de fois avez-vous fait appel?
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_tunisie_appels}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_tunisie_appels",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_etranger_appels}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_etranger_appels",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <input
                        type="text"
                        value={formData.assistance_domicile_appels}
                        onChange={(e) =>
                          handleInputChange(
                            "assistance_domicile_appels",
                            e.target.value,
                          )
                        }
                        className={inp}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>

          {/* DII: Bénéficiaires */}
          <Section
            title="DII - Renseignements concernant le conjoint, les ascendants et les descendants"
            titleAr="د.2 - معلومات حول القرين والصاعدين والمتحدرين"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="border border-gray-300 p-2">
                      Degré de parenté / درجة القرابة
                    </th>
                    <th className="border border-gray-300 p-2">
                      Nom et prénom / الاسم واللقب
                    </th>
                    <th className="border border-gray-300 p-2">Sexe / الجنس</th>
                    <th className="border border-gray-300 p-2">
                      Date de naissance / تاريخ الولادة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {formData.beneficiaires.map((ben, idx) => (
                    <tr key={idx}>
                      <td className="border border-gray-300 p-2 text-center">
                        {ben.degreeParente}
                      </td>
                      <td className="border border-gray-300 p-2">
                        <input
                          type="text"
                          value={ben.nomPrenom}
                          onChange={(e) =>
                            handleBeneficiaireChange(
                              idx,
                              "nomPrenom",
                              e.target.value,
                            )
                          }
                          className={inp}
                        />
                      </td>
                      <td className="border border-gray-300 p-2">
                        <input
                          type="text"
                          value={ben.sexe}
                          onChange={(e) =>
                            handleBeneficiaireChange(
                              idx,
                              "sexe",
                              e.target.value,
                            )
                          }
                          className={inp}
                        />
                      </td>
                      <td className="border border-gray-300 p-2">
                        <input
                          type="text"
                          value={ben.dateNaissance}
                          onChange={(e) =>
                            handleBeneficiaireChange(
                              idx,
                              "dateNaissance",
                              e.target.value,
                            )
                          }
                          className={inp}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          {/* DIII: Habitation */}
          <Section
            title="DIII - Renseignements concernant l'habitation"
            titleAr="د.3 - معلومات حول المسكن"
          >
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs mb-2">Type d'habitation / نوع المسكن</p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="type_habitation"
                      value="maison"
                      checked={formData.type_habitation === "maison"}
                      onChange={(e) =>
                        handleInputChange("type_habitation", e.target.value)
                      }
                    />
                    <span className="text-sm">Maison</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="type_habitation"
                      value="appartement"
                      checked={formData.type_habitation === "appartement"}
                      onChange={(e) =>
                        handleInputChange("type_habitation", e.target.value)
                      }
                    />
                    <span className="text-sm">Appartement</span>
                  </label>
                </div>
              </div>
              <Field lbl="Nombre de pièces" lblAr="عدد الغرف">
                <input
                  type="text"
                  value={formData.nombre_pieces}
                  onChange={(e) =>
                    handleInputChange("nombre_pieces", e.target.value)
                  }
                  className={inp}
                />
              </Field>
              <div>
                <p className="text-xs mb-2">
                  État des installations / حالة التركيبات
                </p>
                <div className="flex gap-4">
                  {["bonne", "moyenne", "mauvaise"].map((etat) => (
                    <label key={etat} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="etat_installations"
                        value={etat}
                        checked={formData.etat_installations === etat}
                        onChange={(e) =>
                          handleInputChange(
                            "etat_installations",
                            e.target.value,
                          )
                        }
                      />
                      <span className="text-sm capitalize">{etat}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs mb-2">
                  Existe-t-il un gardien? / هل يوجد حارس؟
                </p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="gardien"
                      value="oui"
                      checked={formData.gardien === "oui"}
                      onChange={(e) =>
                        handleInputChange("gardien", e.target.value)
                      }
                    />
                    <span className="text-sm">Oui</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="gardien"
                      value="non"
                      checked={formData.gardien === "non"}
                      onChange={(e) =>
                        handleInputChange("gardien", e.target.value)
                      }
                    />
                    <span className="text-sm">Non</span>
                  </label>
                </div>
              </div>
              <Field lbl="Nom de l'Assureur domicile" lblAr="اسم المؤمن للمنزل">
                <input
                  type="text"
                  value={formData.nom_assureur_domicile}
                  onChange={(e) =>
                    handleInputChange("nom_assureur_domicile", e.target.value)
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>

          {/* Signature & Declaration */}
          <Section
            title="SIGNATURE & DÉCLARATION SUR L'HONNEUR"
            titleAr="التوقيع والإقرار"
          >
            <div className="space-y-6">
              {/* Legal Declaration Text */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-xs leading-relaxed text-gray-700 whitespace-pre-wrap">
                  Je soussigné(e) déclare sur l'honneur que je ne suis
                  actuellement pas inscrit(e) sur les listes de sanctions des
                  Nations Unies (UN), de l'Union européenne (EU), de la
                  Commission Nationale de Lutte contre le Terrorisme (CNLCT) ni
                  sur la liste des sanctions de l'OFAC (Office of Foreign Assets
                  Control). Je déclare également n'avoir jamais exercé de
                  fonction importante : fonction publique, au sein d'un parti
                  politique ou pour le compte d'une organisation internationale.
                </p>
              </div>

              {/* Confirmation Checkbox */}
              <div>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.declarationSanctionsConfirmee}
                    onChange={(e) =>
                      handleInputChange(
                        "declarationSanctionsConfirmee",
                        e.target.checked,
                      )
                    }
                    className="mt-1"
                  />
                  <span className="text-xs text-gray-700">
                    Je certifie que les informations ci-dessus sont exactes et
                    complètes
                  </span>
                </label>
              </div>

              {/* Signature Canvas */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Signature du souscripteur / توقيع المشترك
                </label>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <canvas
                      id="signatureCanvas"
                      width={300}
                      height={120}
                      className="border-2 border-dotted border-gray-400 bg-white rounded cursor-crosshair"
                      ref={(canvas) => {
                        if (canvas) {
                          // Setup canvas drawing
                          let isDrawing = false;
                          const ctx = canvas.getContext("2d");

                          canvas.addEventListener("mousedown", (e) => {
                            isDrawing = true;
                            if (ctx) {
                              const rect = canvas.getBoundingClientRect();
                              const x = e.clientX - rect.left;
                              const y = e.clientY - rect.top;
                              ctx.beginPath();
                              ctx.moveTo(x, y);
                            }
                          });

                          canvas.addEventListener("mousemove", (e) => {
                            if (!isDrawing) return;
                            const rect = canvas.getBoundingClientRect();
                            const x = e.clientX - rect.left;
                            const y = e.clientY - rect.top;
                            if (ctx) {
                              ctx.lineTo(x, y);
                              ctx.strokeStyle = "#000000";
                              ctx.lineWidth = 2;
                              ctx.lineCap = "round";
                              ctx.lineJoin = "round";
                              ctx.stroke();
                            }
                          });

                          canvas.addEventListener("mouseup", () => {
                            isDrawing = false;
                            // Save signature
                            if (canvas) {
                              const signatureData =
                                canvas.toDataURL("image/png");
                              handleInputChange(
                                "signatureCanvas",
                                signatureData,
                              );
                            }
                          });

                          canvas.addEventListener("mouseleave", () => {
                            isDrawing = false;
                          });
                        }
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const canvas = document.getElementById(
                          "signatureCanvas",
                        ) as HTMLCanvasElement;
                        if (canvas) {
                          const ctx = canvas.getContext("2d");
                          if (ctx) {
                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            handleInputChange("signatureCanvas", undefined);
                          }
                        }
                      }}
                      className="px-3 py-1 bg-red-500 text-white text-xs rounded hover:bg-red-600 transition"
                    >
                      Effacer
                    </button>
                  </div>
                </div>
              </div>

              {/* Date of Signature */}
              <Field lbl="Date de signature" lblAr="تاريخ التوقيع">
                <input
                  type="text"
                  value={formData.dateSignature}
                  onChange={(e) =>
                    handleInputChange("dateSignature", e.target.value)
                  }
                  className={inp}
                />
              </Field>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
};

/* Helper Components */
function Section({
  title,
  titleAr,
  children,
}: {
  title: string;
  titleAr: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-8 border border-gray-200 rounded-lg p-4 bg-gray-50">
      <h3 className="text-lg font-bold text-blue-900 mb-4 pb-2 border-b-2 border-blue-200">
        {title} / {titleAr}
      </h3>
      {children}
    </div>
  );
}

function Field({
  lbl,
  lblAr,
  children,
}: {
  lbl: string;
  lblAr: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-gray-700">
        {lbl} / <span className="text-gray-500">{lblAr}</span>
      </label>
      {children}
    </div>
  );
}

function TableRow({
  label,
  value1,
  onChange1,
  value2,
  onChange2,
}: {
  label: string;
  value1: string;
  onChange1: (v: string) => void;
  value2: string;
  onChange2: (v: string) => void;
}) {
  const inp =
    "w-full bg-transparent border-b border-dotted border-gray-400 px-1 py-1 text-xs focus:outline-none";
  return (
    <tr>
      <td className="border border-gray-300 p-2 bg-gray-50 font-semibold text-xs">
        {label}
      </td>
      <td className="border border-gray-300 p-2">
        <input
          type="text"
          value={value1}
          onChange={(e) => onChange1(e.target.value)}
          className={inp}
        />
      </td>
      <td className="border border-gray-300 p-2">
        <input
          type="text"
          value={value2}
          onChange={(e) => onChange2(e.target.value)}
          className={inp}
        />
      </td>
    </tr>
  );
}
