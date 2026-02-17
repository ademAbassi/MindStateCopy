import { useState, useEffect, useRef } from "react";
import { BankBhFormData } from "../BankChat/bankForm.types";
import toast from "react-hot-toast";
import {PDFDocument, PDFFont, rgb, StandardFonts} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
interface ComarFormData {
  // PARTIE A: Véhicule
  marqueType: string;
  numeroSerie: string;
  numeroImmatriculation: string;
  genre: string;
  nombrePlaces: string;
  puissance: string;
  poidsVide: string;
  chargeUtile: string;
  ptac: string;
  ptra: string;
  dateMiseCirculation: string;
  valeurNeuf: string;
  valeurVenale: string;
  exonerationsFiscales: boolean;
  exonerationsDouanieres: boolean;
  
  // PARTIE A: Remorque
  remorqueMarqueType: string;
  remorqueNumeroSerie: string;
  remorqueNumeroImmatriculation: string;
  remorqueGenre: string;
  remorquePoidsVide: string;
  remorqueChargeUtile: string;
  remorquePtac: string;
  remorquePtra: string;
  
  // PARTIE B: Antécédents
  ancienneCompagnie: string;
  numeroContrat: string;
  nombreAccidents: string;
  nombreAccidentsResponsable: string;
  motifResiliation: string;
  classeBonusMalus: string;
  autresContrats: string;
  
  // PARTIE C: Identité (from OCR)
  nomPrenom: string;
  dateNaissance: string;
  sexe: string;
  nationalite: string;
  lieuNaissance: string;
  pieceIdentiteNumero: string;
  pieceIdentiteType: string;
  pieceIdentiteDate: string;
  adresse: string;
  profession: string;
  
  // PARTIE D: Garanties Assistances
  assistanceTunisieAssure: string;
  assistanceTunisieAssureur: string;
  assistanceTunisieAppels: string;
  assistanceEtrangerAssure: string;
  assistanceEtrangerAssureur: string;
  assistanceEtrangerAppels: string;
  assistanceDomicileAssure: string;
  assistanceDomicileAssureur: string;
  assistanceDomicileAppels: string;
  
  // DII: Bénéficiaires
  beneficiaires: Array<{
    nomPrenom: string;
    sexe: string;
    dateNaissance: string;
    degreeParente: string;
  }>;
  
  // DIII: Habitation
  typeHabitation: string;
  nombrePieces: string;
  etatInstallations: string;
  gardien: string;
  assureurDomicile: string;
  
  // Signature
  dateSignature: string;
  signature?: string;
}

interface ComarOCRProps {
  initialData?: Partial<BankBhFormData>;
  translations?: {
    french?: Partial<BankBhFormData>;
    arabic?: Partial<BankBhFormData>;
  };
  autoFilledFields?: string[];
}

const getInitialFormData = (ocrData?: Partial<BankBhFormData>): ComarFormData => ({
  // Vehicle data
  marqueType: "",
  numeroSerie: "",
  numeroImmatriculation: "",
  genre: "",
  nombrePlaces: "",
  puissance: "",
  poidsVide: "",
  chargeUtile: "",
  ptac: "",
  ptra: "",
  dateMiseCirculation: "",
  valeurNeuf: "",
  valeurVenale: "",
  exonerationsFiscales: false,
  exonerationsDouanieres: false,
  
  // Remorque
  remorqueMarqueType: "",
  remorqueNumeroSerie: "",
  remorqueNumeroImmatriculation: "",
  remorqueGenre: "",
  remorquePoidsVide: "",
  remorqueChargeUtile: "",
  remorquePtac: "",
  remorquePtra: "",
  
  // Antécédents
  ancienneCompagnie: "",
  numeroContrat: "",
  nombreAccidents: "",
  nombreAccidentsResponsable: "",
  motifResiliation: "",
  classeBonusMalus: "",
  autresContrats: "",
  
  // Identity from OCR
  nomPrenom: ocrData?.nameOrCompanyName && ocrData?.firstName 
    ? `${ocrData.nameOrCompanyName} ${ocrData.firstName}` 
    : "",
  dateNaissance: ocrData?.dateOfBirth instanceof Date 
    ? ocrData.dateOfBirth.toLocaleDateString('fr-FR')
    : "",
  sexe: ocrData?.gender || "",
  nationalite: ocrData?.nationality || "",
  lieuNaissance: ocrData?.placeOfBirth || "",
  pieceIdentiteNumero: ocrData?.idNumber || "",
  pieceIdentiteType: ocrData?.idType || "CIN",
  pieceIdentiteDate: ocrData?.idIssueDate instanceof Date
    ? ocrData.idIssueDate.toLocaleDateString('fr-FR')
    : "",
  adresse: ocrData?.address || "",
  profession: ocrData?.profession || "",
  
  // Garanties
  assistanceTunisieAssure: "",
  assistanceTunisieAssureur: "",
  assistanceTunisieAppels: "",
  assistanceEtrangerAssure: "",
  assistanceEtrangerAssureur: "",
  assistanceEtrangerAppels: "",
  assistanceDomicileAssure: "",
  assistanceDomicileAssureur: "",
  assistanceDomicileAppels: "",
  
  // Bénéficiaires
  beneficiaires: [
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "Chef de famille" },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "Conjoint" },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "1er Enfant" },
    { nomPrenom: "", sexe: "", dateNaissance: "", degreeParente: "2ème Enfant" },
  ],
  
  // Habitation
  typeHabitation: "",
  nombrePieces: "",
  etatInstallations: "",
  gardien: "",
  assureurDomicile: "",
  
  dateSignature: new Date().toLocaleDateString('fr-FR'),
  signature: undefined,
});

export const ComarOCR: React.FC<ComarOCRProps> = ({
  initialData,
  translations,
  autoFilledFields = [],
}) => {
  const [formData, setFormData] = useState<ComarFormData>(getInitialFormData(initialData));
  const [dataLanguage, setDataLanguage] = useState<"french" | "arabic">(
    translations?.french ? "french" : translations?.arabic ? "arabic" : "french"
  );

  const rectoRef = useRef<HTMLDivElement>(null);
  const versoRef = useRef<HTMLDivElement>(null);
  
  const translationsRef = useRef(translations);
  const initialDataRef = useRef(initialData);
  translationsRef.current = translations;
  initialDataRef.current = initialData;

  useEffect(() => {
    const t = translationsRef.current;
    const d = initialDataRef.current;
    const next = dataLanguage === "arabic" ? t?.arabic || t?.french || d : t?.french || d;

    if (next) {
      console.log("📥 Receiving OCR data (", dataLanguage, "):", next);
      setFormData(prev => ({
        ...prev,
        nomPrenom: next.nameOrCompanyName && next.firstName 
          ? `${next.nameOrCompanyName} ${next.firstName}` 
          : prev.nomPrenom,
        dateNaissance: next.dateOfBirth instanceof Date 
          ? next.dateOfBirth.toLocaleDateString('fr-FR')
          : prev.dateNaissance,
        sexe: next.gender || prev.sexe,
        nationalite: next.nationality || prev.nationalite,
        lieuNaissance: next.placeOfBirth || prev.lieuNaissance,
        pieceIdentiteNumero: next.idNumber || prev.pieceIdentiteNumero,
        pieceIdentiteType: next.idType || prev.pieceIdentiteType,
        pieceIdentiteDate: next.idIssueDate instanceof Date
          ? next.idIssueDate.toLocaleDateString('fr-FR')
          : prev.pieceIdentiteDate,
        adresse: next.address || prev.adresse,
        profession: next.profession || prev.profession,
      }));
    }
  }, [dataLanguage]);

  const handleInputChange = (field: keyof ComarFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleBeneficiaireChange = (index: number, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      beneficiaires: prev.beneficiaires.map((ben, i) => 
        i === index ? { ...ben, [field]: value } : ben
      )
    }));
  };

  const downloadRectoPDF = async () => {
    try {
      toast.loading("Préparation du PDF Recto...");

      // Fetch template
      const templateUrl = '/comar_merged.pdf';
      const existingPdfBytes = await fetch(templateUrl).then(res => res.arrayBuffer());
      
      // Load PDF
      const pdfDoc = await PDFDocument.load(existingPdfBytes);
      pdfDoc.registerFontkit(fontkit);
      // Get form if fillable
      const form = pdfDoc.getForm();

      // Log all field names to console for debugging (check browser console after triggering download)
      const fields = form.getFields();
      fields.forEach((field) => {
        console.log('PDF Field Name:', field.getName());
      });

      // Embed font for Arabic support (adjust path; use Helvetica as fallback)
      let font: PDFFont;
      const fontUrl = '/Rubik-VariableFont_wght.ttf';
      const fontBytes = await fetch(fontUrl).then(res => res.arrayBuffer());
      font = await pdfDoc.embedFont(fontBytes, { subset: true });

      // Map from formData (populated via OCR mappings and language toggle)
      const fullName = formData.nomPrenom; // From OCR: nameOrCompanyName + firstName
      const dateOfBirth = formData.dateNaissance;
      const gender = formData.sexe; // If OCR has gender; otherwise empty
      const nationality = formData.nationalite;
      const placeOfBirth = formData.lieuNaissance;
      const idNumber = formData.pieceIdentiteNumero;
      const idType = formData.pieceIdentiteType;
      const idIssueDate = formData.pieceIdentiteDate;
      const address = formData.adresse;
      const profession = formData.profession;

      // Try filling form fields (adjust names based on console logs)
      let filled = true;
      try {
        form.getTextField('nomPrenom').setText(fullName); // Nom et Prénom / Raison Social
        form.getTextField('dateNaissance').setText(dateOfBirth);
        form.getTextField('sexe').setText(gender);
        form.getTextField('nationalite').setText(nationality);
        form.getTextField('lieuNaissance').setText(placeOfBirth);
        form.getTextField('pieceIdentiteNumero').setText(idNumber);
        form.getTextField('pieceIdentiteType').setText(idType);
        form.getTextField('pieceIdentiteDate').setText(idIssueDate);
        form.getTextField('adresse').setText(address);
        form.getTextField('profession').setText(profession);

        // Add other fields if your PDF has them (e.g., vehicle data)
        // form.getTextField('marqueType').setText(formData.marqueType);

        // For checkboxes (example; adjust based on your formData)
        // if (formData.exonerationsFiscales) form.getCheckBox('exonerationsFiscales').check();

        form.flatten(); // Make fields non-editable
      } catch (error) {
        console.warn('Form filling failed (no fields or mismatch); using text drawing fallback.', error);
        filled = false;
      }

      // Fallback: Draw text if no fields or filling failed
      if (!filled) {
        const page = pdfDoc.getPage(0); // Assume data on first page
        const fontSize = 10;
        const textColor = rgb(0, 0, 0);

        // Draw each field (adjust x/y based on your PDF; y=0 is bottom, x=0 is left)
        // How to measure: Open PDF in Adobe Acrobat (free trial) or online tool (e.g., PDF24 Tools ruler).
        // 1. Note page size (e.g., A4: 595x842 points).
        // 2. Measure from bottom-left: x = horizontal from left, y = vertical from bottom.
        // Example placeholders (replace with real measurements):
        page.drawText(fullName, { x: 794, y: 635, size: fontSize, font, color: textColor }); // Nom et Prénom pos 1
      page.drawText(fullName, { x: 737, y: 469, size: fontSize, font, color: textColor }); // Nom et Prénom pos 2
        page.drawText(dateOfBirth, { x: 800, y: 421, size: fontSize, font, color: textColor });
        page.drawText(gender, { x: 120, y: 750 - 60, size: fontSize, font, color: textColor });
        page.drawText(nationality, { x: 120, y: 750 - 80, size: fontSize, font, color: textColor });
        page.drawText(placeOfBirth, { x: 1071, y: 420, size: fontSize, font, color: textColor });
        page.drawText(idNumber, { x: 944, y: 593, size: fontSize, font, color: textColor }); // Numero CIN
        page.drawText(idNumber, { x: 997, y: 383, size: fontSize, font, color: textColor });
        page.drawText(idType, { x: 120, y: 750 - 140, size: fontSize, font, color: textColor });
        page.drawText(idIssueDate, { x: 985, y: 579, size: fontSize, font, color: textColor }); // Délivré le
         page.drawText(idIssueDate, { x: 985, y: 367, size: fontSize, font, color: textColor });
        page.drawText(address, { x: 725, y: 452, size: fontSize, font, color: textColor }); // Résidence
        page.drawText(profession, { x: 1099, y: 593, size: fontSize, font, color: textColor });
        page.drawText(profession, { x: 1135, y: 383, size: fontSize, font, color: textColor });
      }

      // Save and download
      const pdfBytes = await pdfDoc.save();
      // Ensure we pass a proper ArrayBufferView (Uint8Array backed by ArrayBuffer)
      const uint8 = new Uint8Array(pdfBytes);
      const blob = new Blob([uint8], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'Comar_Assurances_Recto_Verso.pdf';
      link.click();

      toast.dismiss();
      toast.success("PDF Recto-Verso téléchargé avec succès!");
    } catch (error) {
      console.error("Error generating recto PDF:", error);
      toast.dismiss();
      toast.error("Erreur lors de la génération du PDF Recto");
    }
  };
  const downloadVersoPDF = async () => {
    if (!versoRef.current) return;
    try {
      toast.loading("Préparation du PDF Verso...");
      await generatePDF(versoRef.current, "Comar_Assurance_Verso.pdf");
      toast.dismiss();
      toast.success("PDF Verso téléchargé avec succès!");
    } catch (error) {
      console.error("Error generating verso PDF:", error);
      toast.dismiss();
      toast.error("Erreur lors de la génération du PDF Verso");
    }
  };

  const generatePDF = async (element: HTMLElement, filename: string) => {
    if (document.fonts?.ready) await document.fonts.ready;

    const styleSheets: string[] = [];
    document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
      styleSheets.push((link as HTMLLinkElement).outerHTML);
    });
    document.querySelectorAll("style").forEach((style) => {
      styleSheets.push(style.outerHTML);
    });

    const clone = element.cloneNode(true) as HTMLElement;

    const origInputs = element.querySelectorAll("input");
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

    const origSelects = element.querySelectorAll("select");
    const cloneSelects = clone.querySelectorAll("select");
    origSelects.forEach((orig, i) => {
      const cl = cloneSelects[i];
      if (!cl) return;
      Array.from(cl.options).forEach((opt, oi) => {
        if (oi === orig.selectedIndex) opt.setAttribute("selected", "selected");
        else opt.removeAttribute("selected");
      });
    });

    const origTextareas = element.querySelectorAll("textarea");
    const cloneTextareas = clone.querySelectorAll("textarea");
    origTextareas.forEach((orig, i) => {
      const cl = cloneTextareas[i];
      if (cl) cl.textContent = orig.value;
    });

    const origCanvases = element.querySelectorAll("canvas");
    const cloneCanvases = clone.querySelectorAll("canvas");
    origCanvases.forEach((orig, i) => {
      const cl = cloneCanvases[i];
      if (!cl) return;
      try {
        const dataUrl = orig.toDataURL("image/png");
        const img = document.createElement("img");
        img.src = dataUrl;
        img.style.width = "100%";
        img.style.height = cl.style.height || "80px";
        img.style.objectFit = "contain";
        img.style.border = "1px solid #000";
        img.style.background = "#fff";
        cl.parentNode?.replaceChild(img, cl);
      } catch {}
    });

    clone.querySelectorAll('[data-pdf-hide="true"]').forEach((el) => el.remove());
    clone.style.boxShadow = "none";
    clone.style.margin = "0 auto";

    const printHTML = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${filename}</title>
  ${styleSheets.join("\n  ")}
  <style>
    @page { size: A4; margin: 8mm; }
    html, body {
      margin: 0; padding: 0; background: #fff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body { display: flex; justify-content: center; padding: 0; }
    [data-pdf-root="true"] {
      box-shadow: none !important;
      border: 1px solid #000;
      max-width: 820px;
      width: 100%;
      margin: 0 auto;
    }
    @media print {
      html, body { width: 210mm; }
      [data-pdf-root="true"] { border: 1px solid #000; box-shadow: none !important; }
    }
  </style>
</head>
<body>
  ${clone.outerHTML}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 500);
    };
    window.onafterprint = function() { window.close(); };
  </script>
</body>
</html>`;

    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      toast.error("Veuillez autoriser les popups pour télécharger le PDF");
      return;
    }

    printWindow.document.open();
    printWindow.document.write(printHTML);
    printWindow.document.close();
  };

  const inp = "w-full bg-transparent border-b border-dotted border-gray-600 px-1 py-0.5 text-[10px] focus:outline-none focus:border-blue-600 transition";
  const lbl = "text-[9px] font-semibold text-gray-800";
  const lblAr = "text-[9px] text-gray-700 text-right";

  return (
    <>
      <style>{`
        @page { size: A4; margin: 10mm; }
        @media print {
          [data-pdf-hide="true"] { display: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          [data-pdf-root="true"] { box-shadow: none !important; border: 1px solid #000; }
        }
      `}</style>

      {/* Language Toggle */}
      <div className="flex items-center justify-end gap-2 px-4 py-3 bg-gray-50" data-pdf-hide="true">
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

      {/* Download Buttons */}
      <div className="flex justify-center gap-4 px-4 py-3 bg-gray-50 border-b border-gray-200" data-pdf-hide="true">
        <button
          type="button"
          onClick={downloadRectoPDF}
          className="px-5 py-2 text-sm rounded bg-blue-600 text-white hover:bg-blue-700 transition flex items-center gap-2 font-medium"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Télécharger PDF Recto
        </button>
        <button
          type="button"
          onClick={downloadVersoPDF}
          className="px-5 py-2 text-sm rounded bg-green-600 text-white hover:bg-green-700 transition flex items-center gap-2 font-medium"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Télécharger PDF Verso
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 p-4">
        {/* RECTO */}
        <div
          ref={rectoRef}
          data-pdf-root="true"
          className="max-w-[820px] mx-auto bg-white shadow-lg border-2 border-gray-800"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b-4 border-blue-900">
            <div className="text-center flex-1">
              <h1 className="text-2xl font-bold text-blue-900">Assurance Automobile</h1>
            </div>
            <div className="w-32 h-16 bg-blue-900 flex items-center justify-center">
              <span className="text-white text-lg font-bold">COMAR</span>
            </div>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-blue-900 text-white text-center py-1.5 px-2">
              <span className="text-sm font-bold">جزء أ : معلومات تخص الوسيلة</span>
              <span className="mx-2">|</span>
              <span className="text-sm font-bold">PARTIE A : Renseignements concernant le véhicule</span>
            </div>
            
            <div className="grid grid-cols-2 border-b border-gray-300">
              <div className="border-r-2 border-gray-800 p-3 space-y-2">
                <div className="text-center bg-gray-100 py-1 border border-gray-300">
                  <span className="font-bold text-xs">العربة / VEHICULE</span>
                </div>
                
                <Row lbl="Marque et Type" lblAr="الصنع و النوع">
                  <input type="text" value={formData.marqueType} onChange={(e) => handleInputChange("marqueType", e.target.value)} className={inp} />
                </Row>
                <Row lbl="N° de série" lblAr="عدد التسلسل">
                  <input type="text" value={formData.numeroSerie} onChange={(e) => handleInputChange("numeroSerie", e.target.value)} className={inp} />
                </Row>
                <Row lbl="N° Immatriculation" lblAr="رقم التسجيل">
                  <input type="text" value={formData.numeroImmatriculation} onChange={(e) => handleInputChange("numeroImmatriculation", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Genre" lblAr="الصنف">
                  <input type="text" value={formData.genre} onChange={(e) => handleInputChange("genre", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Nombre de places" lblAr="عدد المقاعد">
                  <input type="text" value={formData.nombrePlaces} onChange={(e) => handleInputChange("nombrePlaces", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Puissance" lblAr="قوة محرك بالحصان">
                  <input type="text" value={formData.puissance} onChange={(e) => handleInputChange("puissance", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids à vide" lblAr="الوزن الفارغ">
                  <input type="text" value={formData.poidsVide} onChange={(e) => handleInputChange("poidsVide", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Charge utile" lblAr="الحمولة">
                  <input type="text" value={formData.chargeUtile} onChange={(e) => handleInputChange("chargeUtile", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids total à charge (P.T.A.C)" lblAr="الوزن الجملي المرخص فيه">
                  <input type="text" value={formData.ptac} onChange={(e) => handleInputChange("ptac", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids total routier autorisé (P.T.R.A)" lblAr="الوزن الجملي الطرقي المرخص فيه">
                  <input type="text" value={formData.ptra} onChange={(e) => handleInputChange("ptra", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Date de première mise en circulation" lblAr="تاريخ أول دخول بالجولان">
                  <input type="text" value={formData.dateMiseCirculation} onChange={(e) => handleInputChange("dateMiseCirculation", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Valeur à neuf « catalogue » à ce jour (*)" lblAr="القيمة الشرائية بالكتالوك">
                  <input type="text" value={formData.valeurNeuf} onChange={(e) => handleInputChange("valeurNeuf", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Valeur vénale estimée (marchande) (*)" lblAr="القيمة التسويقية">
                  <input type="text" value={formData.valeurVenale} onChange={(e) => handleInputChange("valeurVenale", e.target.value)} className={inp} />
                </Row>
                
                <div className="space-y-1 pt-2">
                  <div className="flex items-center gap-2">
                    <span className={lbl}>Le propriétaire du véhicule bénéficie-t-il:</span>
                    <span className={lblAr}>: هل يتمتع صاحب الوسيلة</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[9px]">- D'exonérations fiscales :</span>
                    <span className="text-[9px] mr-2">بإعفاءات جبائية -</span>
                    <div className="flex gap-2">
                      <label className="flex items-center gap-1">
                        <span className="text-[8px]">Non</span>
                        <input type="checkbox" checked={!formData.exonerationsFiscales} onChange={(e) => handleInputChange("exonerationsFiscales", !e.target.checked)} />
                        <span className="text-[8px]">لا</span>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-[8px]">Oui</span>
                        <input type="checkbox" checked={formData.exonerationsFiscales} onChange={(e) => handleInputChange("exonerationsFiscales", e.target.checked)} />
                        <span className="text-[8px]">نعم</span>
                      </label>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[9px]">- D'exonérations douanières :</span>
                    <span className="text-[9px] mr-2">بإعفاءات ديوانية -</span>
                    <div className="flex gap-2">
                      <label className="flex items-center gap-1">
                        <span className="text-[8px]">Non</span>
                        <input type="checkbox" checked={!formData.exonerationsDouanieres} onChange={(e) => handleInputChange("exonerationsDouanieres", !e.target.checked)} />
                        <span className="text-[8px]">لا</span>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-[8px]">Oui</span>
                        <input type="checkbox" checked={formData.exonerationsDouanieres} onChange={(e) => handleInputChange("exonerationsDouanieres", e.target.checked)} />
                        <span className="text-[8px]">نعم</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div className="text-center bg-gray-100 py-1 border border-gray-300">
                  <span className="font-bold text-xs">المقطورة / REMORQUE</span>
                </div>
                
                <Row lbl="Marque et Type" lblAr="الصنع و النوع">
                  <input type="text" value={formData.remorqueMarqueType} onChange={(e) => handleInputChange("remorqueMarqueType", e.target.value)} className={inp} />
                </Row>
                <Row lbl="N° de série" lblAr="عدد التسلسل">
                  <input type="text" value={formData.remorqueNumeroSerie} onChange={(e) => handleInputChange("remorqueNumeroSerie", e.target.value)} className={inp} />
                </Row>
                <Row lbl="N° Immatriculation" lblAr="رقم التسجيل">
                  <input type="text" value={formData.remorqueNumeroImmatriculation} onChange={(e) => handleInputChange("remorqueNumeroImmatriculation", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Genre" lblAr="الصنف">
                  <input type="text" value={formData.remorqueGenre} onChange={(e) => handleInputChange("remorqueGenre", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids à vide" lblAr="الوزن الفارغ">
                  <input type="text" value={formData.remorquePoidsVide} onChange={(e) => handleInputChange("remorquePoidsVide", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Charge utile" lblAr="الحمولة">
                  <input type="text" value={formData.remorqueChargeUtile} onChange={(e) => handleInputChange("remorqueChargeUtile", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids total à charge (P.T.A.C)" lblAr="الوزن الجملي المرخص فيه">
                  <input type="text" value={formData.remorquePtac} onChange={(e) => handleInputChange("remorquePtac", e.target.value)} className={inp} />
                </Row>
                <Row lbl="Poids total routier autorisé (P.T.R.A)" lblAr="الوزن الجملي الطرقي المرخص فيه">
                  <input type="text" value={formData.remorquePtra} onChange={(e) => handleInputChange("remorquePtra", e.target.value)} className={inp} />
                </Row>
              </div>
            </div>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-blue-900 text-white text-center py-1.5 px-2">
              <span className="text-sm font-bold">جزء ب : سوابق الخطر</span>
              <span className="mx-2">|</span>
              <span className="text-sm font-bold">PARTIE B : Antécédents du risque</span>
            </div>
            
            <div className="p-4 space-y-2.5">
              <Row lbl="1 - Auprès de quelle compagnie, le véhicule a-t-il été garanti durant les deux dernières années ?" 
                   lblAr="1- لدى أي شركة كانت الوسيلة مؤمّنة لديها خلال العامين الماضيين ؟">
                <input type="text" value={formData.ancienneCompagnie} onChange={(e) => handleInputChange("ancienneCompagnie", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="N° du Contrat" lblAr="عدد العقد">
                <input type="text" value={formData.numeroContrat} onChange={(e) => handleInputChange("numeroContrat", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="2 - Quel est le nombre d'accidents que l'assuré a déclaré à son assureur durant les 2 dernières années ?"
                   lblAr="2- كم عدد الحوادث التي صرّح بها المؤمّن له خلال العامين الماضيين ؟">
                <input type="text" value={formData.nombreAccidents} onChange={(e) => handleInputChange("nombreAccidents", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="Quel est le nombre d'accidents dont il a été partiellement ou totalement responsable?"
                   lblAr="كم عدد الحوادث التي كان فيها مسؤولاً بنسبة كاملة أو بنسبة جزئية ؟">
                <input type="text" value={formData.nombreAccidentsResponsable} onChange={(e) => handleInputChange("nombreAccidentsResponsable", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="3 - Si l'ancien contrat est résilié, indiquer le motif"
                   lblAr="3- اذا وقع فسخ العقد الماضي بيّن الأسباب">
                <input type="text" value={formData.motifResiliation} onChange={(e) => handleInputChange("motifResiliation", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="4 - Quelle est la classe Bonus/Malus de l'assuré ?"
                   lblAr="4- ما هو رمز سلم المكافأة ؟">
                <input type="text" value={formData.classeBonusMalus} onChange={(e) => handleInputChange("classeBonusMalus", e.target.value)} className={inp} />
              </Row>
              
              <Row lbl="5 - L'assuré est il titulaire d'autres contrats d'assurance ?"
                   lblAr="5- هل في حوزة المؤمن له عقود أخرى ؟">
                <input type="text" value={formData.autresContrats} onChange={(e) => handleInputChange("autresContrats", e.target.value)} className={inp} />
              </Row>
            </div>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-blue-900 text-white text-center py-1.5 px-2">
              <span className="text-sm font-bold">جزء ج : وثائق الإثبات</span>
              <span className="mx-2">|</span>
              <span className="text-sm font-bold">PARTIE C: Justificatifs</span>
            </div>
            
            <div className="p-4">
              <p className={lbl + " mb-2"}>Prière fournir une copie de (04 نسخ يُرجى توفير):</p>
              <ul className="text-[9px] space-y-1 list-disc list-inside">
                <li>La pièce d'identité du souscripteur (بطاقة تعريف المكتتب)</li>
                <li>Passeport (جواز السفر)</li>
                <li>La carte grise du véhicule et de la remorque (البطاقة الرمادية الخاصة بالعربة و بالمقطورة)</li>
                <li>Le permis de conduire de l'assuré (رخصة سياقة المؤمن له)</li>
                <li>Le relevé Bonus/Malus (كشف رمز سلم المكافأة)</li>
                <li>L'attestation de leasing (s'il y a lieu) (شهادة الإيجار المالي (في حالة وجوده))</li>
                <li>La carte d'identification fiscale (بطاقة التعريف الجبائي)</li>
                <li>Quittance de Paiement de la taxe de circulation (Vignette) (وصل خلاص معلوم الجولان)</li>
                <li>Attestation de la visite technique (شهادة الفحص الفني)</li>
              </ul>
            </div>
          </div>

          <div className="p-4 border-t-2 border-gray-800 space-y-3">
            <p className="text-[9px] leading-relaxed">
              <span className="font-bold">أنا المعني السلام، أشهد أنّ الإجابات المرفوقة بطلب هذا البطاقة متكاملة وأنني أجبت بصفة دقيقة وذات نية حسنة على جميع الأسئلة المطروحة.</span>
              إنّ كلّ إخفاء أو تصريح خاطئ متعمّد من طرفي يُعرضني للعقوبات المنصوص عليها بالفصل 8 من مجلة التأمين.
            </p>
            <p className="text-[9px] leading-relaxed">
              Je soussigné, atteste que les réponses consignées dans le présent formulaire sont complètes et que j'ai répondu avec loyauté et
              précision à toutes les questions posées. Toute omission ou mauvaise déclaration intentionnelle de ma part m'expose aux
              sanctions prévues à l'article 8 du Code des Assurances.
            </p>
            <p className="text-[9px] leading-relaxed font-semibold">
              Je soussigné(e) déclare sur l'honneur que je ne suis actuellement pas inscrit(e) sur les listes de sanctions
              des Nations Unies (UN), de l'Union européenne (EU), de la Commission Nationale de Lutte contre le
              Terrorisme (CNLCT) ni sur la liste des sanctions de l'OFAC (Office of Foreign Assets Control). Je déclare
              également n'avoir jamais exercé de fonction importante : fonction publique, au sein d'un parti politique ou
              pour le compte d'une organisation internationale.
            </p>
            
            <div className="flex items-end justify-between pt-4">
              <div>
                <p className="text-[9px] mb-1">Le ......................................................... بتاريخ</p>
                <input type="text" value={formData.dateSignature} onChange={(e) => handleInputChange("dateSignature", e.target.value)} className={inp + " w-48"} />
              </div>
              <div>
                <p className="text-[9px] mb-1 text-center">Signature du souscripteur / إمضاء المكتتب</p>
                <SignaturePad
                  value={formData.signature}
                  onChange={(data) => handleInputChange("signature", data)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* VERSO */}
        <div
          ref={versoRef}
          data-pdf-root="true"
          className="max-w-[820px] mx-auto bg-white shadow-lg border-2 border-gray-800"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b-4 border-blue-900">
            <div className="text-center flex-1">
              <h1 className="text-xl font-bold text-blue-900">PARTIE D : Garanties Assistances</h1>
              <p className="text-sm text-gray-700">جزء د : ضمانات المساعدة</p>
            </div>
            <div className="w-32 h-16 bg-blue-900 flex items-center justify-center">
              <span className="text-white text-lg font-bold">COMAR</span>
            </div>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-gray-200 text-gray-900 text-center py-1 px-2">
              <span className="text-xs font-bold">DI - السوابق المتعلقة بالأخطار / Antécédents des risques</span>
            </div>
            
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-400 p-1">السوابق المتعلقة بالخطر<br/>Antécédents du risque</th>
                  <th className="border border-gray-400 p-1">مساعدة بتونس<br/>Assistance en Tunisie</th>
                  <th className="border border-gray-400 p-1">مساعدة بالخارج<br/>Assistance à l'Etranger</th>
                  <th className="border border-gray-400 p-1">مساعدة بالمنزل<br/>Assistance au Domicile</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-gray-400 p-2">هل كان الخطر المطلوب تأمينه مؤمناً من قبل ؟<br/>Le risque proposé a-t-il été déjà assuré?</td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceTunisieAssure} onChange={(e) => handleInputChange("assistanceTunisieAssure", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceEtrangerAssure} onChange={(e) => handleInputChange("assistanceEtrangerAssure", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceDomicileAssure} onChange={(e) => handleInputChange("assistanceDomicileAssure", e.target.value)} className={inp} />
                  </td>
                </tr>
                <tr>
                  <td className="border border-gray-400 p-2">Si oui, indiquez par quel Assureur :<br/>في صورة الإجابة بنعم، اذكر اسم المؤمن :</td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceTunisieAssureur} onChange={(e) => handleInputChange("assistanceTunisieAssureur", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceEtrangerAssureur} onChange={(e) => handleInputChange("assistanceEtrangerAssureur", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceDomicileAssureur} onChange={(e) => handleInputChange("assistanceDomicileAssureur", e.target.value)} className={inp} />
                  </td>
                </tr>
                <tr>
                  <td className="border border-gray-400 p-2">كم مرة الجأت لخدمات المساعدة ؟<br/>Combien de fois vous avez fait appel à la Compagnie d'assurance ou service d'assistance?</td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceTunisieAppels} onChange={(e) => handleInputChange("assistanceTunisieAppels", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceEtrangerAppels} onChange={(e) => handleInputChange("assistanceEtrangerAppels", e.target.value)} className={inp} />
                  </td>
                  <td className="border border-gray-400 p-2">
                    <input type="text" value={formData.assistanceDomicileAppels} onChange={(e) => handleInputChange("assistanceDomicileAppels", e.target.value)} className={inp} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-gray-200 text-gray-900 text-center py-1 px-2">
              <span className="text-xs font-bold">د.2 - معلومات حول القرين والصاعدين والمتحدرين / DII - Renseignements concernant le conjoint, les ascendants et les descendants</span>
            </div>
            
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-400 p-1">درجة القرابة<br/>Degré de parenté</th>
                  <th className="border border-gray-400 p-1">اسم ولقب المستفيد<br/>Nom et prénom du bénéficiaire</th>
                  <th className="border border-gray-400 p-1">الجنس<br/>Sexe</th>
                  <th className="border border-gray-400 p-1">تاريخ الولادة<br/>Date de naissance</th>
                </tr>
              </thead>
              <tbody>
                {formData.beneficiaires.map((ben, idx) => (
                  <tr key={idx}>
                    <td className="border border-gray-400 p-1 text-center">{ben.degreeParente}</td>
                    <td className="border border-gray-400 p-1">
                      <input 
                        type="text" 
                        value={ben.nomPrenom} 
                        onChange={(e) => handleBeneficiaireChange(idx, "nomPrenom", e.target.value)} 
                        className={inp} 
                      />
                    </td>
                    <td className="border border-gray-400 p-1">
                      <input 
                        type="text" 
                        value={ben.sexe} 
                        onChange={(e) => handleBeneficiaireChange(idx, "sexe", e.target.value)} 
                        className={inp} 
                      />
                    </td>
                    <td className="border border-gray-400 p-1">
                      <input 
                        type="text" 
                        value={ben.dateNaissance} 
                        onChange={(e) => handleBeneficiaireChange(idx, "dateNaissance", e.target.value)} 
                        className={inp} 
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-b-2 border-gray-300">
            <div className="bg-gray-200 text-gray-900 text-center py-1 px-2">
              <span className="text-xs font-bold">د.3 - معلومات حول المسكن / DIII - Renseignements concernant l'habitation</span>
            </div>
            
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className={lbl + " mb-1"}>نوع المسكن / Type d'habitation :</p>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1">
                      <input type="radio" name="typeHabitation" value="maison" checked={formData.typeHabitation === "maison"} onChange={(e) => handleInputChange("typeHabitation", e.target.value)} />
                      <span className="text-[9px]">منزل مستقل / Maison</span>
                    </label>
                    <label className="flex items-center gap-1">
                      <input type="radio" name="typeHabitation" value="appartement" checked={formData.typeHabitation === "appartement"} onChange={(e) => handleInputChange("typeHabitation", e.target.value)} />
                      <span className="text-[9px]">شقة / Appartement</span>
                    </label>
                  </div>
                </div>
                
                <Row lbl="Nombre de pièces" lblAr="عدد غرف الروبية">
                  <input type="text" value={formData.nombrePieces} onChange={(e) => handleInputChange("nombrePieces", e.target.value)} className={inp} />
                </Row>
              </div>

              <div>
                <p className={lbl + " mb-1"}>حالة التجهيزات الصحية والكهربائية / Etat des installations sanitaires et électriques :</p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1">
                    <input type="radio" name="etatInstallations" value="bonne" checked={formData.etatInstallations === "bonne"} onChange={(e) => handleInputChange("etatInstallations", e.target.value)} />
                    <span className="text-[9px]">حسنة / Bonne</span>
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="radio" name="etatInstallations" value="moyenne" checked={formData.etatInstallations === "moyenne"} onChange={(e) => handleInputChange("etatInstallations", e.target.value)} />
                    <span className="text-[9px]">متوسطة / Moyenne</span>
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="radio" name="etatInstallations" value="mauvaise" checked={formData.etatInstallations === "mauvaise"} onChange={(e) => handleInputChange("etatInstallations", e.target.value)} />
                    <span className="text-[9px]">سيئة / Mauvaise</span>
                  </label>
                </div>
              </div>

              <div>
                <p className={lbl + " mb-1"}>هل يوجد حارس للمنزل ؟ / Existe-t-il un gardien ?</p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1">
                    <input type="radio" name="gardien" value="oui" checked={formData.gardien === "oui"} onChange={(e) => handleInputChange("gardien", e.target.value)} />
                    <span className="text-[9px]">نعم / Oui</span>
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="radio" name="gardien" value="non" checked={formData.gardien === "non"} onChange={(e) => handleInputChange("gardien", e.target.value)} />
                    <span className="text-[9px]">لا / Non</span>
                  </label>
                </div>
              </div>

              <Row lbl="Le nom de l'Assureur si le domicile est assuré contre l'incendie et les risques d'habitation"
                   lblAr="اسم شركة التأمين إذا كان المسكن مؤمّناً ضدّ الحريق وأخطار السكن">
                <input type="text" value={formData.assureurDomicile} onChange={(e) => handleInputChange("assureurDomicile", e.target.value)} className={inp} />
              </Row>
            </div>
          </div>

          <div className="p-4 bg-gray-50 border-t-2 border-gray-800">
            <div className="bg-blue-100 border-2 border-blue-900 p-3 rounded">
              <p className="text-xs font-bold text-blue-900 mb-2 text-center">معلومات المكتتب (من البطاقة) / Informations du souscripteur (from ID card)</p>
              <div className="grid grid-cols-2 gap-2 text-[9px]">
                <div><span className="font-semibold">الاسم واللقب / Nom et Prénom:</span> {formData.nomPrenom}</div>
                <div><span className="font-semibold">تاريخ الولادة / Date de naissance:</span> {formData.dateNaissance}</div>
                <div><span className="font-semibold">الجنس / Sexe:</span> {formData.sexe}</div>
                <div><span className="font-semibold">الجنسية / Nationalité:</span> {formData.nationalite}</div>
                <div><span className="font-semibold">مكان الولادة / Lieu de naissance:</span> {formData.lieuNaissance}</div>
                <div><span className="font-semibold">نوع الوثيقة / Type de pièce:</span> {formData.pieceIdentiteType}</div>
                <div><span className="font-semibold">رقم الوثيقة / N° pièce d'identité:</span> {formData.pieceIdentiteNumero}</div>
                <div><span className="font-semibold">تاريخ الإصدار / Date de délivrance:</span> {formData.pieceIdentiteDate}</div>
                <div className="col-span-2"><span className="font-semibold">العنوان / Adresse:</span> {formData.adresse}</div>
                <div><span className="font-semibold">المهنة / Profession:</span> {formData.profession}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

function Row({ lbl, lblAr, children }: { lbl: string; lblAr: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <div className="shrink-0 min-w-0">
        <p className="text-[9px] text-gray-700 leading-tight text-right">{lblAr}</p>
        <p className="text-[9px] font-medium text-gray-900 leading-tight">{lbl}</p>
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function SignaturePad({ value, onChange }: { value?: string; onChange: (data: string | undefined) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#000";

    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = value;
    }
  };

  useEffect(() => {
    initCanvas();
  }, [value]);

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
    }
    return { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    isDrawing.current = true;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL("image/png"));
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onChange(undefined);
  };

  return (
    <div className="relative group">
      <canvas
        ref={canvasRef}
        className="w-full h-20 border border-gray-800 cursor-crosshair bg-white touch-none"
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={endDraw}
      />
      {value && (
        <button
          type="button"
          onClick={clearCanvas}
          className="absolute top-1 right-1 bg-white/80 hover:bg-red-50 text-red-500 rounded p-0.5 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
          title="Effacer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}
      {!value && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-gray-400 text-[8px]">Signature ici</span>
        </div>
      )}
    </div>
  );
}