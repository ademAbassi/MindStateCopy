import React, { useState, useRef, ChangeEvent, DragEvent } from "react";
import { translateText } from "../../api/translate";
import type { TranslatePayload } from "../../api/translate";
import  "./translate.css";
import "../styles.css";
import Header from "../Header";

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
    if (e.target.files) {
      setUploadedFiles([...uploadedFiles, ...Array.from(e.target.files)]);
    }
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
    if (e.dataTransfer.files) {
      setUploadedFiles([...uploadedFiles, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  // Swap source and target languages
  const swapLanguages = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  };

  // Dummy translate handler (replace with API call later)
  const handleTranslate = async () => {
    if (!sourceText.trim()) return;

    setLoading(true);
    setError(null);
    setTranslatedText(""); // reset

    try {
      const payload: TranslatePayload = {
        text: sourceText,
        source_lang: sourceLang,
        target_lang: targetLang,
      };

      const result = await translateText(payload);
      setTranslatedText(result.translated || "(no translation returned)");
    } catch (err: any) {
      setError(err.message || "Translation failed");
    } finally {
      setLoading(false);
    }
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
      <Header />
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
              placeholder="Entrez votre texte à traduire..."
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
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

        <button className="translate-btn" onClick={handleTranslate}>
          🌐 Traduire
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
            multiple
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
