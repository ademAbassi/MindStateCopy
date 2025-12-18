import React, { useState, useRef, ChangeEvent, DragEvent } from "react";
import { translateText, translateFiles } from "../../api/translate";
import type { TranslatePayload } from "../../api/translate";
import { jsPDF } from "jspdf";
import "./translate.css";

const TranslatorInterface: React.FC = () => {
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState("fr");
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalDragOver, setModalDragOver] = useState(false);

  const modalFileInputRef = useRef<HTMLInputElement>(null);
  const directFileInputRef = useRef<HTMLInputElement>(null);
  const leftPanelRef = useRef<HTMLDivElement>(null);

  const openModal = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setModalDragOver(false);
  };

  const handleFileSelect = (file: File | null) => {
    if (file) {
      setUploadedFiles([file]);
      setSourceText("");
      closeModal();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    handleFileSelect(file || null);
  };

  const handlePanelDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    leftPanelRef.current?.classList.add("drag-over");
  };
  const handlePanelDragLeave = () => leftPanelRef.current?.classList.remove("drag-over");
  const handlePanelDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    leftPanelRef.current?.classList.remove("drag-over");
    const file = e.dataTransfer.files?.[0];
    handleFileSelect(file || null);
  };

  const handleModalDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setModalDragOver(true);
  };
  const handleModalDragLeave = () => setModalDragOver(false);
  const handleModalDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setModalDragOver(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelect(file || null);
  };

  const removeFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setUploadedFiles([]);
  };

  const swapLanguages = () => {
    if (sourceLang === "auto") {
      setSourceLang(targetLang);
      setTargetLang("auto");
    } else {
      setSourceLang(targetLang);
      setTargetLang(sourceLang);
    }
  };

  const handleTranslate = async () => {
    if (!sourceText.trim() && uploadedFiles.length === 0) return;
    setLoading(true);
    setTranslatedText("");

    try {
      let result;
      if (uploadedFiles.length > 0 && !sourceText.trim()) {
        result = await translateFiles(uploadedFiles, {
          source_lang: sourceLang === "auto" ? undefined : sourceLang,
          target_lang: targetLang,
        });
      } else {
        const payload: TranslatePayload = {
          text: sourceText,
          source_lang: sourceLang === "auto" ? undefined : sourceLang,
          target_lang: targetLang,
        };
        result = await translateText(payload);
      }

      const clean = (result.translated || "")
        .replace(/(\*\*|__)(.*?)\1/g, "$2")
        .replace(/(\*|_)(.*?)\1/g, "$2")
        .replace(/`{1,3}([^`]+)`{1,3}/g, "$1")
        .replace(/^#+\s*(.*)$/gm, "$1")
        .replace(/^\s*[-*+]\s+/gm, "")
        .replace(/^\s*\d+\.\s+/gm, "")
        .replace(/!\[.*?\]\(.*?\)/g, "")
        .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1")
        .trim();

      setTranslatedText(clean);
    } catch (err: any) {
      alert(err.message || "Erreur de traduction");
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = async () => {
    if (!translatedText) return;

    // Detect if text contains Arabic characters
    const isArabic = /[\u0600-\u06FF]/.test(translatedText);

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;

// ------------------ REPLACE START ------------------
// Add logo + copyright on same line (centered as a group)
try {
  const logoImg = new Image();
  logoImg.crossOrigin = "anonymous";
  logoImg.src = "/MSAI.png";

  await new Promise<void>((resolve) => {
    logoImg.onload = () => {
      try {
        // Choose a visual height in mm that pairs well with the font (not too small, not too big).
        // 6 mm is a good default for a small header icon next to 9pt text.
        const logoHeightMM = 6;

        // Preserve aspect ratio based on natural image dimensions
        const aspect = (logoImg.naturalWidth || logoImg.width) / (logoImg.naturalHeight || logoImg.height || 1);
        const logoWidthMM = logoHeightMM * aspect;

        // Create canvas at higher pixel scale for quality, then export PNG
        const scale = 3;
        const canvas = document.createElement("canvas");
        const drawW = (logoImg.naturalWidth || logoImg.width) || 300;
        const drawH = (logoImg.naturalHeight || logoImg.height) || 150;
        canvas.width = Math.max(1, Math.round(drawW * scale));
        canvas.height = Math.max(1, Math.round(drawH * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // draw the SVG image scaled to canvas size
          ctx.drawImage(logoImg, 0, 0, canvas.width, canvas.height);
        }
        const pngDataUrl = canvas.toDataURL("image/png");

        // Prepare copyright text and measure width
        doc.setFontSize(9);
        doc.setTextColor(107, 114, 128);
        const copyrightText = "© Ce document a été traduit par MindState AI - The Agentic AI Platform";
        const textWidth = doc.getTextWidth(copyrightText);

        // spacing between logo and text (mm)
        const spacing = 2;

        // total group width and starting X to center it
        const totalWidth = logoWidthMM + spacing + textWidth;
        const groupX = (pageWidth - totalWidth) / 2;

        // Choose Y (top of group). Adjust as needed; 18mm looks good with your layout
        const groupYTop = 18;

        // Add the image then the text, keeping vertical alignment.
        // Because jsPDF text baseline isn't exact pixel-perfect for vertical centering,
        // we approximate baseline by offsetting the text a bit so it visually centers with the icon.
        const textBaselineOffset = logoHeightMM * 0.7; // tweakable if you want tighter vertical centering

        doc.addImage(pngDataUrl, "PNG", groupX, groupYTop, logoWidthMM, logoHeightMM);
        doc.text(copyrightText, groupX + logoWidthMM + spacing, groupYTop + textBaselineOffset);
      } catch (e) {
        console.log("Logo conversion failed:", e);
        
      }
      resolve();
    };
    logoImg.onerror = () => {
      // On image load error fallback to centered text
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      const copyrightText = "© Ce document a été traduit par MindState AI - The Agentic AI Platform";
      const copyrightWidth = doc.getTextWidth(copyrightText);
      doc.text(copyrightText, (pageWidth - copyrightWidth) / 2, 30);
      resolve();
    };
  });
} catch (e) {
  // Continue without logo if it fails
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  const copyrightText = "© Ce document a été traduit par MindState AI - The Agentic AI Platform";
  const copyrightWidth = doc.getTextWidth(copyrightText);
  doc.text(copyrightText, (pageWidth - copyrightWidth) / 2, 30);
}
// ------------------ REPLACE END ------------------


   

    // Add separator line
    doc.setDrawColor(229, 231, 235);
    doc.line(margin, 35, pageWidth - margin, 35);

    // Configure font for content
    let startY = 45;

    if (isArabic) {
      // For Arabic text, we need to use a special approach
      // jsPDF doesn't natively support Arabic, so we'll use html2canvas approach
      // or embed the text with proper RTL handling
      
      // Create a temporary div to render Arabic text
      const tempDiv = document.createElement("div");
      tempDiv.style.cssText = `
        position: absolute;
        left: -9999px;
        width: ${contentWidth * 3.78}px;
        font-family: 'Arial', 'Tahoma', sans-serif;
        font-size: 14px;
        line-height: 1.8;
        direction: rtl;
        text-align: right;
        padding: 30px;
        background: white;
      `;
      tempDiv.innerHTML = translatedText.split("\n").map(line => 
        `<p style="margin: 0 0 10px 0;">${line || "&nbsp;"}</p>`
      ).join("");
      document.body.appendChild(tempDiv);

      // Use html2canvas to capture the Arabic text
      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(tempDiv, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
      });
      
      document.body.removeChild(tempDiv);

      // Calculate dimensions
      const imgData = canvas.toDataURL("image/png");
      const imgWidth = contentWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      // Check if content fits on one page
      const availableHeight = pageHeight - startY - margin;
      
      if (imgHeight <= availableHeight) {
        doc.addImage(imgData, "PNG", margin, startY, imgWidth, imgHeight);
      } else {
        // Multi-page handling for long Arabic content
        let remainingHeight = imgHeight;
        let sourceY = 0;
        let currentPage = 1;
        
        while (remainingHeight > 0) {
          if (currentPage > 1) {
            doc.addPage();
            startY = margin;
          }
          
          const sliceHeight = Math.min(remainingHeight, availableHeight);
          const sliceCanvas = document.createElement("canvas");
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = (sliceHeight / imgWidth) * canvas.width;
          
          const ctx = sliceCanvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(
              canvas,
              0, sourceY * (canvas.width / imgWidth),
              canvas.width, sliceCanvas.height,
              0, 0,
              sliceCanvas.width, sliceCanvas.height
            );
            
            const sliceData = sliceCanvas.toDataURL("image/png");
            doc.addImage(sliceData, "PNG", margin, startY, imgWidth, sliceHeight);
          }
          
          sourceY += sliceHeight;
          remainingHeight -= sliceHeight;
          currentPage++;
        }
      }
    } else {
      // For non-Arabic text (French, English, etc.)
      doc.setFontSize(12);
      doc.setTextColor(38, 38, 38);
      
      const lines = doc.splitTextToSize(translatedText, contentWidth);
      const lineHeight = 7;
      let y = startY;
      
      for (let i = 0; i < lines.length; i++) {
        if (y + lineHeight > pageHeight - margin) {
          doc.addPage();
          y = margin;
        }
        doc.text(lines[i], margin, y);
        y += lineHeight;
      }
    }

    doc.save("traduction.pdf");
  };

  const langNames: Record<string, string> = {
    auto: "Détecter la langue",
    fr: "Français",
    en: "Anglais",
    ar: "Arabe",
    es: "Espagnol",
    de: "Allemand",
    it: "Italien",
    zh: "Chinois",
    ja: "Japonais",
  };

  const getFileTypeIcon = (name: string) => {
    const ext = name.split(".").pop()?.toLowerCase();
    switch (ext) {
      case "pdf": return "📄";
      case "doc":
      case "docx": return "📄";
      case "txt": return "📄";
      case "xls":
      case "xlsx": return "📄";
      case "ppt":
      case "pptx": return "📄";
      default: return "📄";
    }
  };

  const formatFileSize = (bytes: number) => {
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = bytes === 0 ? 0 : Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  return (
    <>
      <div className="translator-page">
        <div className="translator-card">
          <h1 className="main-title">Traducteur IA</h1>
          <h2 className="subtitle">Traduction texte</h2>

          <div className="language-bar">
            <div className="lang-selector">
              <span className="lang-label">{langNames[sourceLang]}</span>
              <svg className="dropdown-arrow" viewBox="0 0 20 20"><path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
              <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)} className="lang-select-overlay">
                <option value="auto">Détecter la langue</option>
                <option value="fr">Français</option>
                <option value="en">Anglais</option>
                <option value="ar">Arabe</option>
                <option value="es">Espagnol</option>
                <option value="de">Allemand</option>
                <option value="it">Italien</option>
                <option value="zh">Chinois</option>
                <option value="ja">Japonais</option>
              </select>
            </div>

            <button className="swap-btn" onClick={swapLanguages}>
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
                <g clipPath="url(#clip0_219_1187)">
                  <path d="M24.5 19.834H3.5" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M7 11.666L3.5 8.16602L7 4.66602" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M3.5 8.16602H24.5" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M21 23.334L24.5 19.834L21 16.334" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                </g>
                <defs>
                  <clipPath id="clip0_219_1187">
                    <rect width="28" height="28" fill="white"/>
                  </clipPath>
                </defs>
              </svg>
            </button>

            <div className="lang-selector">
              <span className="lang-label">{langNames[targetLang]}</span>
              <svg className="dropdown-arrow" viewBox="0 0 20 20"><path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
              <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="lang-select-overlay">
                <option value="fr">Français</option>
                <option value="en">Anglais</option>
                <option value="ar">Arabe</option>
                <option value="es">Espagnol</option>
                <option value="de">Allemand</option>
                <option value="it">Italien</option>
                <option value="zh">Chinois</option>
                <option value="ja">Japonais</option>
              </select>
            </div>

            <button className="translate-btn" onClick={handleTranslate} disabled={loading}>
              {loading ? "Traduction..." : "Traduire"}
            </button>
          </div>

          <div className="panels-container">
            <div className="panel left-panel" ref={leftPanelRef} onDragOver={handlePanelDragOver} onDragLeave={handlePanelDragLeave} onDrop={handlePanelDrop}>
              <input type="file" ref={directFileInputRef} className="hidden-input" accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx" onChange={handleFileChange} />

              {/* Structure modifiée pour un meilleur alignement */}
              {uploadedFiles.length > 0 && (
                <div className="uploaded-file-elegant">
                  <div className="file-icon-elegant">{getFileTypeIcon(uploadedFiles[0].name)}</div>
                  <div className="file-info-elegant">
                    <div className="file-name-elegant">{uploadedFiles[0].name}</div>
                    <div className="file-size-elegant">{formatFileSize(uploadedFiles[0].size)}</div>
                  </div>
                  <button className="remove-file-elegant" onClick={removeFile}>×</button>
                </div>
              )}

              {/* Contenu principal aligné verticalement */}
              <div className="panel-content-wrapper">
                <div className="placeholder-text-area">
                  <div className="placeholder-text">
                    Ajouter du texte à traduire ou{" "}
                    <span className="upload-link" onClick={openModal} role="button" tabIndex={0}>
                      Télécharger un fichier
                    </span>
                  </div>
                  
                  <div className="textarea-container">
                    <textarea
                      className="source-textarea aligned-textarea"
                      placeholder="Entrez votre texte ici..."
                      value={sourceText}
                      onChange={(e) => setSourceText(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      disabled={uploadedFiles.length > 0}
                      style={{
                        opacity: uploadedFiles.length > 0 ? 0.5 : 1,
                        cursor: uploadedFiles.length > 0 ? 'not-allowed' : 'text'
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="char-counter">{sourceText.length}/5000</div>
            </div>

            <div className="panel right-panel">
              <div className="panel-content-wrapper">
                {translatedText ? (
                  <>
                    <div className="output-header">
                      <button className="download-pdf-btn" onClick={downloadPDF}>
                        📥 Télécharger en PDF
                      </button>
                    </div>
                    <div className="textarea-container output-textarea-container">
                      <div 
                        className="translated-text aligned-textarea"
                        style={{
                          direction: /[\u0600-\u06FF]/.test(translatedText) ? 'rtl' : 'ltr',
                          textAlign: /[\u0600-\u06FF]/.test(translatedText) ? 'right' : 'left'
                        }}
                      >
                        {translatedText}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="empty-output aligned-textarea">
                    <div className="empty-placeholder">
                      La traduction apparaîtra ici...
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODALE */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="upload-modal-pixel" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-pixel" onClick={closeModal}>×</button>

            <h3 className="modal-title-pixel">Télécharger un fichier à traduire</h3>

            <div className={`modal-drop-zone-pixel ${modalDragOver ? "drag-over" : ""}`} onDragOver={handleModalDragOver} onDragLeave={handleModalDragLeave} onDrop={handleModalDrop} onClick={() => modalFileInputRef.current?.click()}>
              <input type="file" ref={modalFileInputRef} className="hidden-input" accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx" onChange={handleFileChange} />

              <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
                <g clipPath="url(#clip0_219_883)">
                  <path d="M24 4L24.234 4.014C24.6804 4.06665 25.0961 4.26816 25.414 4.58602C25.7318 4.90389 25.9334 5.31957 25.986 5.766L26 6V14L26.01 14.3C26.0816 15.2523 26.4915 16.1477 27.1657 16.8241C27.8399 17.5005 28.7339 17.9133 29.686 17.988L30 18H38L38.234 18.014C38.6804 18.0666 39.0961 18.2682 39.414 18.586C39.7318 18.9039 39.9334 19.3196 39.986 19.766L40 20V38C40.0001 39.5304 39.4153 41.003 38.3654 42.1165C37.3155 43.23 35.8798 43.9002 34.352 43.99L34 44H14C12.4696 44.0001 10.997 43.4153 9.88348 42.3654C8.76999 41.3155 8.09978 39.8798 8.01 38.352L8 38V10C7.99991 8.46958 8.58465 6.99697 9.63457 5.88348C10.6845 4.76999 12.1202 4.09978 13.648 4.01L14 4H24ZM24 22L23.82 22.008L23.704 22.022L23.468 22.072L23.258 22.142L23.032 22.25L22.81 22.392C22.7306 22.451 22.6558 22.5159 22.586 22.586L17.586 27.586C17.2111 27.9611 17.0004 28.4697 17.0004 29C17.0004 29.5303 17.2111 30.0389 17.586 30.414L17.774 30.58C18.1588 30.8785 18.6393 31.0263 19.1254 30.9958C19.6114 30.9652 20.0696 30.7584 20.414 30.414L22 28.828V36C22 36.5304 22.2107 37.0391 22.5858 37.4142C22.9609 37.7893 23.4696 38 24 38C24.5304 38 25.0391 37.7893 25.4142 37.4142C25.7893 37.0391 26 36.5304 26 36V28.83L27.586 30.414C27.9632 30.7783 28.4684 30.9799 28.9928 30.9753C29.5172 30.9708 30.0188 30.7605 30.3896 30.3896C30.7605 30.0188 30.9708 29.5172 30.9753 28.9928C30.9799 28.4684 30.7783 27.9632 30.414 27.586L25.414 22.586L25.25 22.44L25.042 22.292L24.846 22.188L24.626 22.1L24.402 22.04L24.15 22.006L24 22Z" fill="#9C49E4"/>
                  <path d="M38 14H30L29.998 5.99805L38 14Z" fill="#9C49E4"/>
                </g>
                <defs>
                  <clipPath id="clip0_219_883">
                    <rect width="48" height="48" fill="white"/>
                  </clipPath>
                </defs>
              </svg>

              <div className="upload-text-pixel">
                Glissez un fichier ici ou <span className="click-link-pixel">Cliquez pour parcourir</span>
              </div>
              <div className="upload-hint-pixel">
                Formats supportés : PDF, Word, Excel, PPT, TXT
              </div>
            </div>

            <div className="modal-actions-pixel">
              <button className="cancel-btn-pixel" onClick={closeModal}>Annuler</button>
              <button className="continue-btn-pixel" onClick={closeModal} disabled={uploadedFiles.length === 0}>Continuer</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default TranslatorInterface;