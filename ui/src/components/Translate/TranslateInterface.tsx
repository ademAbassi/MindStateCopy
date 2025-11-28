import React, { useState, useRef, ChangeEvent, DragEvent } from "react";
import { translateText,translateFiles  } from "../../api/translate";
import type { TranslatePayload } from "../../api/translate";
import  "./translate.css";
import "../styles.css";
import Header from "../Header";
import { jsPDF } from "jspdf";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const TranslatorInterface: React.FC = () => {
  const [sourceLang, setSourceLang] = useState("fr");
  const [targetLang, setTargetLang] = useState("en");
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadSectionRef = useRef<HTMLDivElement>(null);

  // Handle file selection
 const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (file) {
    setUploadedFiles([file]);   // overwrite previous file
    setSourceText("");          // optional: clear text when file is chosen
  }
};
  const stripMarkdown = (text: string) => {
  return text
    .replace(/(\*\*|__)(.*?)\1/g, "$2")      // bold
    .replace(/(\*|_)(.*?)\1/g, "$2")        // italic
    .replace(/`{1,3}([^`]+)`{1,3}/g, "$1")  // inline code
    .replace(/^#+\s*(.*)$/gm, "$1")         // titles
    .replace(/^\s*[-*+]\s+/gm, "")          // bullet lists
    .replace(/^\s*\d+\.\s+/gm, "")          // numbered lists
    .replace(/!\[.*?\]\(.*?\)/g, "")        // images
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1") // links
    .trim();
};
  // Handle drag and drop
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    uploadSectionRef.current?.classList.add("drag-over");
  };

  const handleDragLeave = () => {
    uploadSectionRef.current?.classList.remove("drag-over");
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
  e.preventDefault();
  uploadSectionRef.current?.classList.remove("drag-over");

  const file = e.dataTransfer.files?.[0];
  if (file) {
    setUploadedFiles([file]);   // overwrite previous file
    setSourceText("");          // optional: clear text when file is dropped
  }
};

  const removeFile = (_index: number) => {
  setUploadedFiles([]);
};

  // Swap source and target languages
  const swapLanguages = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  };
  
  // Dummy translate handler (replace with API call later)
 // Translate handler: text OR files
const handleTranslate = async () => {
  // Nothing to translate
  if (!sourceText.trim() && uploadedFiles.length === 0) return;

  setLoading(true);
  setError(null);
  setTranslatedText(""); // reset output

  try {
    let result;

    // If user uploaded files and no manual text => translate files
    if (uploadedFiles.length > 0 && !sourceText.trim()) {
      result = await translateFiles(uploadedFiles, {
        source_lang: sourceLang,
        target_lang: targetLang,
      });
    } else {
      // Default: translate the textarea text
      const payload: TranslatePayload = {
        text: sourceText,
        source_lang: sourceLang,
        target_lang: targetLang,
      };
      result = await translateText(payload);
    }

    setTranslatedText(stripMarkdown(result.translated || ""));
  } catch (err: any) {
    setError(err.message || "Translation failed");
  } finally {
    setLoading(false);
  }
};
   const downloadPDF = async (text: string) => {
  const clean = stripMarkdown(text);

  // Create PDF
  const pdfDoc = await PDFDocument.create();

  const pageWidth = 595.28;  // A4
  const pageHeight = 841.89; // A4

  const margin = 40;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 18;

  // FIX #1: Embed a Standard Font that supports \n properly
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const fontSize = 12;

  // Create first page
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  // Split lines BY \n first (fix WinAnsi error)
  const paragraphs = clean.split(/\r?\n/);

  for (const paragraph of paragraphs) {
    if (paragraph.trim().length === 0) {
      y -= lineHeight;

      if (y < margin) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      continue;
    }

    // Word wrap
    const words = paragraph.split(" ");
    let line = "";

    for (const word of words) {
      const testLine = line.length === 0 ? word : line + " " + word;
      const width = font.widthOfTextAtSize(testLine, fontSize);

      if (width > maxWidth) {
        page.drawText(line, {
          x: margin,
          y,
          size: fontSize,
          font,
          color: rgb(0, 0, 0),
        });

        y -= lineHeight;
        line = word;

        // New page when needed
        if (y < margin) {
          page = pdfDoc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
      } else {
        line = testLine;
      }
    }

    if (line.trim().length > 0) {
      page.drawText(line, {
        x: margin,
        y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
      y -= lineHeight;

      if (y < margin) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
    }
  }

  // FIX #2: Ensure pdfBytes is Uint8Array for TypeScript
  const pdfBytes = await pdfDoc.save(); // already Uint8Array

  const blob = new Blob([pdfBytes.buffer], { type: "application/pdf" });

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "traduction.pdf";
  link.click();
};



  const getFileIcon = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    const icons: Record<string, string> = {
      pdf: "📕",
      doc: "📘",
      docx: "📘",
      txt: "📄",
      xls: "📗",
      xlsx: "📗",
      ppt: "📙",
      pptx: "📙",
    };
    return icons[ext || ""] || "📄";
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`;
  };

  return (
    <div>
    <div className="page-header">
      <h1>Traducteur IA</h1>
      <p>Traduction professionnelle multilingue avec adaptation culturelle</p>
    </div>
    <div className="translator-container">
      <div className="translator-interface">
        {/* Language Selector */}
        <div className="language-selector">
          <select
            className="lang-select"
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
          >
            <option value="fr">Français</option>
            <option value="en">Anglais</option>
            <option value="ar">Arabe</option>
            <option value="es">Espagnol</option>
            <option value="de">Allemand</option>
            <option value="it">Italien</option>
            <option value="zh">Chinois</option>
            <option value="ja">Japonais</option>
          </select>

          <button className="swap-btn" onClick={swapLanguages}>
            ⇄
          </button>

          <select
            className="lang-select"
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
          >
            <option value="en">Anglais</option>
            <option value="fr">Français</option>
            <option value="ar">Arabe</option>
            <option value="es">Espagnol</option>
            <option value="de">Allemand</option>
            <option value="it">Italien</option>
            <option value="zh">Chinois</option>
            <option value="ja">Japonais</option>
          </select>
        </div>

        {/* Text Areas */}
        <div className="translation-area">
          <div className="text-panel">
            <label className="panel-label">Texte source</label>
            <textarea
  className="text-area"
  placeholder={
    uploadedFiles.length > 0
      ? "Le texte est désactivé car un fichier est téléchargé. Supprimez le fichier pour saisir du texte."
      : "Entrez votre texte à traduire..."
  }
  value={sourceText}
  onChange={(e) => setSourceText(e.target.value)}
  disabled={uploadedFiles.length > 0}
/>
          </div>

          <div className="text-panel">
            <label className="panel-label">Traduction</label>
            <textarea
              className="text-area"
              disabled
              placeholder="La traduction apparaîtra ici..."
              value={translatedText}
              readOnly
            />
          </div>
          
        </div>
        {translatedText && (
  <button
    className="download-btn"
    onClick={() => downloadPDF(translatedText)}
  >
    📥 Télécharger en PDF
  </button>
)}
        <button className="translate-btn" onClick={handleTranslate}>
          {loading ? "⏳ Traduction en cours..." : "🌐 Traduire"}
        </button>

        {/* File Upload Section */}
        <div
          className="upload-section"
          ref={uploadSectionRef}
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest(".remove-file")) {
              fileInputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            type="file"
            ref={fileInputRef}
            className="file-input"
            accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx"
            onChange={handleFileChange}
          />
          <div className="upload-icon">📁</div>
          <div className="upload-text">
            Glissez un fichier ici ou cliquez pour parcourir
          </div>
          <div className="upload-hint">
            Formats supportés: PDF, Word, Excel, PowerPoint, TXT
          </div>

          {uploadedFiles.map((file, index) => (
            <div key={index} className="uploaded-file">
              <div className="file-icon">{getFileIcon(file.name)}</div>
              <div className="file-info">
                <div className="file-name">{file.name}</div>
                <div className="file-size">{formatFileSize(file.size)}</div>
              </div>
              <button
                className="remove-file"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(index);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        {/* Features Section */}
        <div className="features-list">
          <div className="feature">
            <div className="feature-icon">🎯</div>
            <span className="feature-text">Traduction contextuelle</span>
          </div>
          <div className="feature">
            <div className="feature-icon">🌍</div>
            <span className="feature-text">50+ langues supportées</span>
          </div>
          <div className="feature">
            <div className="feature-icon">💼</div>
            <span className="feature-text">Terminologie métier</span>
          </div>
          <div className="feature">
            <div className="feature-icon">⚡</div>
            <span className="feature-text">Traduction instantanée</span>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};

export default TranslatorInterface;
