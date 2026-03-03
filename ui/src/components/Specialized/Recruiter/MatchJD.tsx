import React, { useState, useRef, useMemo } from 'react';
import { uploadJDAndMatch, createJDFromTextAndMatch } from '../../../api/recruiter/jobDescription';
import { JDMatchResponse } from './types';
import ProfileMatchResults from './ProfileMatchResults';
import './MatchJD.css';
import { useRecruiterLanguage } from './recruiterI18n';

const matchJdTranslations = {
  Français: {
    headerTitle: "Importez une description de poste et trouvez les meilleurs candidats",
    unsupportedFormat: "Format non pris en charge. Veuillez télécharger un PDF, DOCX ou TXT.",
    minTextError: "Veuillez télécharger un fichier ou coller au moins 50 caractères de description.",
    matchError: "Une erreur s'est produite lors de l'analyse.",
    uploadTitle: "Glissez une description de poste ici ou cliquez pour parcourir",
    uploadSubtitle: "Formats pris en charge : PDF, DOCX, TXT (10 Mo max)",
    textSectionTitle: "Coller la description de l'offre",
    textSectionSubtitle: "Saisissez ou collez directement le texte de la description du poste",
    textPlaceholder:
      "Exemple :\n\nNous recherchons un Développeur Full Stack Senior ayant plus de 5 ans d'expérience en React, Node.js et PostgreSQL. " +
      "Le candidat idéal doit posséder de solides compétences en résolution de problèmes et une expérience avec les plateformes cloud telles qu'AWS ou Azure...",
    charCount: "{count} / 50 caractères minimum",
    clearText: "Effacer le texte",
    sliderLabel: "Nombre de meilleurs candidats",
    sliderDescription: "L'IA va identifier les {count} meilleurs candidats pour ce poste",
    analyzing: "Analyse en cours",
    startAnalysis: "Lancer l'analyse",
  },
  English: {
    headerTitle: "Import a job description and find the best candidates",
    unsupportedFormat: "Unsupported format. Please upload a PDF, DOCX, or TXT.",
    minTextError: "Please upload a file or paste at least 50 characters of description.",
    matchError: "An error occurred during analysis.",
    uploadTitle: "Drop a job description here or click to browse",
    uploadSubtitle: "Supported formats: PDF, DOCX, TXT (max 10 MB)",
    textSectionTitle: "Paste the job description",
    textSectionSubtitle: "Type or paste the job description text directly",
    textPlaceholder:
      "Example:\n\nWe are looking for a Senior Full Stack Developer with 5+ years of experience in React, Node.js, and PostgreSQL. " +
      "The ideal candidate has strong problem-solving skills and experience with cloud platforms such as AWS or Azure...",
    charCount: "{count} / 50 characters minimum",
    clearText: "Clear text",
    sliderLabel: "Number of top candidates",
    sliderDescription: "The AI will identify the top {count} candidates for this role",
    analyzing: "Analysis in progress",
    startAnalysis: "Start analysis",
  },
  Espagnol: {
    headerTitle: "Importa una descripción de puesto y encuentra los mejores candidatos",
    unsupportedFormat: "Formato no compatible. Sube un PDF, DOCX o TXT.",
    minTextError: "Sube un archivo o pega al menos 50 caracteres de descripción.",
    matchError: "Ocurrió un error durante el análisis.",
    uploadTitle: "Arrastra una descripción de puesto aquí o haz clic para buscar",
    uploadSubtitle: "Formatos compatibles: PDF, DOCX, TXT (máx. 10 MB)",
    textSectionTitle: "Pegar la descripción de la oferta",
    textSectionSubtitle: "Escribe o pega directamente el texto de la descripción del puesto",
    textPlaceholder:
      "Ejemplo:\n\nBuscamos un Desarrollador Full Stack Senior con más de 5 años de experiencia en React, Node.js y PostgreSQL. " +
      "El candidato ideal debe tener sólidas habilidades de resolución de problemas y experiencia con plataformas en la nube como AWS o Azure...",
    charCount: "{count} / 50 caracteres mínimo",
    clearText: "Borrar texto",
    sliderLabel: "Número de mejores candidatos",
    sliderDescription: "La IA identificará a los {count} mejores candidatos para este puesto",
    analyzing: "Análisis en curso",
    startAnalysis: "Iniciar análisis",
  },
  Deutsch: {
    headerTitle: "Stellenbeschreibung importieren und die besten Kandidaten finden",
    unsupportedFormat: "Nicht unterstütztes Format. Bitte laden Sie ein PDF, DOCX oder TXT hoch.",
    minTextError: "Bitte laden Sie eine Datei hoch oder fügen Sie mindestens 50 Zeichen Beschreibung ein.",
    matchError: "Bei der Analyse ist ein Fehler aufgetreten.",
    uploadTitle: "Stellenbeschreibung hier ablegen oder klicken, um auszuwählen",
    uploadSubtitle: "Unterstützte Formate: PDF, DOCX, TXT (max. 10 MB)",
    textSectionTitle: "Stellenbeschreibung einfügen",
    textSectionSubtitle: "Geben Sie den Text der Stellenbeschreibung direkt ein oder fügen Sie ihn ein",
    textPlaceholder:
      "Beispiel:\n\nWir suchen einen Senior Full Stack Developer mit mehr als 5 Jahren Erfahrung in React, Node.js und PostgreSQL. " +
      "Der ideale Kandidat besitzt starke Problemlösungsfähigkeiten und Erfahrung mit Cloud-Plattformen wie AWS oder Azure...",
    charCount: "{count} / 50 Zeichen mindestens",
    clearText: "Text löschen",
    sliderLabel: "Anzahl der Top-Kandidaten",
    sliderDescription: "Die KI identifiziert die besten {count} Kandidaten für diese Position",
    analyzing: "Analyse läuft",
    startAnalysis: "Analyse starten",
  },
};

const getMatchJdTranslations = (language: string) => {
  return matchJdTranslations[language as keyof typeof matchJdTranslations] || matchJdTranslations.Français;
};

const MatchJD: React.FC<{ onReset: () => void }> = ({ onReset }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getMatchJdTranslations(currentLanguage), [currentLanguage]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [jobText, setJobText] = useState<string>('');
  const [topN, setTopN] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [matchResults, setMatchResults] = useState<JDMatchResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const MIN_CANDIDATES = 1;
  const MAX_CANDIDATES = 10;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    // Don't allow file drop if text is present
  if (jobText.trim().length > 0) {
    return;
  }
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      validateAndSetFile(file);
    }
  };

  const handleZoneClick = () => {
    if (jobText.trim().length > 0) {
    return;
  }
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      validateAndSetFile(file);
    }
    if (e.target.value) e.target.value = '';
  };

  const validateAndSetFile = (file: File) => {
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    
    if (allowedTypes.includes(file.type)) {
      setSelectedFile(file);
      setError('');
    } else {
      setError(t.unsupportedFormat);
    }
  };

  const handleMatch = async (e: React.MouseEvent) => {
    e.stopPropagation();
    
    // Determine which API to call based on what's available
    if (!selectedFile && (!jobText.trim() || jobText.trim().length < 50)) {
      setError(t.minTextError);
      return;
    }

    try {
      setLoading(true);
      setError('');
      
      let results;
      if (selectedFile) {
        // Prioritize file upload if both are present
        results = await uploadJDAndMatch(selectedFile, topN);
      } else {
        // Use text if no file is uploaded
        results = await createJDFromTextAndMatch(jobText, topN);
      }
      
      setMatchResults(results);
    } catch (err: any) {
      setError(err.response?.data?.detail || t.matchError);
      console.error('Match error:', err);
    } finally {
      setLoading(false);
    }
  };
  const handleClearText = () => {
  setJobText('');
};

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedFile(null);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setJobText('');
    setMatchResults(null);
    setError('');
    setTopN(10);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const getSliderBackground = () => {
    const percentage = ((topN - MIN_CANDIDATES) / (MAX_CANDIDATES - MIN_CANDIDATES)) * 100;
    return `linear-gradient(to right, rgba(156, 73, 228, 1) ${percentage}%, #e0e0e0 ${percentage}%)`;
  };

  if (matchResults) {
    return (
      <div className="match-jd-wrapper">
        <ProfileMatchResults results={matchResults} onReset={handleReset} />
      </div>
    );
  }

  return (
    <div className="match-jd-wrapper">
      <div className="jd-header">
        <button className="back-button" onClick={onReset}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <h1>{t.headerTitle}</h1>
      </div>

      <div className="jd-card">
        
        {/* Upload Zone */}
        <div 
  className={`upload-zone ${dragActive ? 'drag-active' : ''} ${jobText.trim().length > 0 ? 'disabled' : ''}`}
  onDragEnter={jobText.trim().length > 0 ? undefined : handleDrag}
  onDragLeave={jobText.trim().length > 0 ? undefined : handleDrag}
  onDragOver={jobText.trim().length > 0 ? undefined : handleDrag}
  onDrop={jobText.trim().length > 0 ? undefined : handleDrop}
  onClick={jobText.trim().length > 0 ? undefined : handleZoneClick}
>
          <input
            type="file"
            ref={fileInputRef}
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={handleFileChange}
            className="hidden-input"
          />

          {!selectedFile ? (
            <div className="upload-empty-state">
              <div className="upload-icon">
                <svg width="27" height="34" viewBox="0 0 27 34" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M13.3333 0L13.5283 0.0116666C13.9004 0.0555397 14.2468 0.223465 14.5116 0.488352C14.7765 0.753238 14.9445 1.09964 14.9883 1.47167L15 1.66667V8.33333L15.0083 8.58333C15.068 9.37695 15.4096 10.123 15.9714 10.6867C16.5333 11.2504 17.2782 11.5944 18.0717 11.6567L18.3333 11.6667H25L25.195 11.6783C25.567 11.7222 25.9134 11.8901 26.1783 12.155C26.4432 12.4199 26.6111 12.7663 26.655 13.1383L26.6667 13.3333V28.3333C26.6667 29.6087 26.1795 30.8359 25.3045 31.7638C24.4296 32.6917 23.2332 33.2502 21.96 33.325L21.6667 33.3333H5C3.72465 33.3334 2.49748 32.8461 1.56957 31.9712C0.641655 31.0963 0.0831541 29.8998 0.00833353 28.6267L7.76741e-09 28.3333V5C-7.10362e-05 3.72465 0.487209 2.49748 1.36214 1.56957C2.23707 0.641655 3.43351 0.0831541 4.70667 0.00833352L5 0H13.3333ZM9.16667 13.3333C8.0616 13.3333 7.00179 13.7723 6.22039 14.5537C5.43899 15.3351 5 16.3949 5 17.5V22.5C5 23.6051 5.43899 24.6649 6.22039 25.4463C7.00179 26.2277 8.0616 26.6667 9.16667 26.6667C10.2717 26.6667 11.3315 26.2277 12.1129 25.4463C12.8943 24.6649 13.3333 23.6051 13.3333 22.5C13.3333 22.058 13.1577 21.634 12.8452 21.3215C12.5326 21.0089 12.1087 20.8333 11.6667 20.8333C11.2246 20.8333 10.8007 21.0089 10.4882 21.3215C10.1756 21.634 10 22.058 10 22.5C10 22.721 9.9122 22.933 9.75592 23.0893C9.59964 23.2455 9.38768 23.3333 9.16667 23.3333C8.94565 23.3333 8.73369 23.2455 8.57741 23.0893C8.42113 22.933 8.33333 22.721 8.33333 22.5V17.5C8.33333 17.279 8.42113 17.067 8.57741 16.9107C8.73369 16.7545 8.94565 16.6667 9.16667 16.6667C9.38768 16.6667 9.59964 16.7545 9.75592 16.9107C9.9122 17.067 10 17.279 10 17.5C10 17.942 10.1756 18.3659 10.4882 18.6785C10.8007 18.9911 11.2246 19.1667 11.6667 19.1667C12.1087 19.1667 12.5326 18.9911 12.8452 18.6785C13.1577 18.3659 13.3333 17.942 13.3333 17.5C13.3333 16.9528 13.2256 16.411 13.0162 15.9055C12.8068 15.4 12.4999 14.9406 12.1129 14.5537C11.726 14.1668 11.2667 13.8599 10.7612 13.6505C10.2557 13.4411 9.71384 13.3333 9.16667 13.3333ZM20.405 13.3833C19.9762 13.2759 19.5224 13.3433 19.1432 13.5705C18.7641 13.7977 18.4908 14.1662 18.3833 14.595L17.5 18.1267L16.6167 14.595C16.5648 14.3813 16.4711 14.1801 16.3411 14.0028C16.211 13.8255 16.0472 13.6757 15.859 13.562C15.6708 13.4482 15.462 13.3729 15.2446 13.3403C15.0271 13.3076 14.8054 13.3183 14.5921 13.3717C14.3788 13.4252 14.1782 13.5203 14.0019 13.6516C13.8255 13.7829 13.6768 13.9478 13.5645 14.1368C13.4521 14.3258 13.3783 14.5351 13.3472 14.7528C13.3161 14.9704 13.3284 15.1921 13.3833 15.405L15.8833 25.405C16.3033 27.0883 18.6967 27.0883 19.1167 25.405L21.6167 15.405C21.7241 14.9762 21.6567 14.5224 21.4295 14.1432C21.2023 13.7641 20.8338 13.4908 20.405 13.3833ZM18.3317 1.665L25 8.33333H18.3333L18.3317 1.665Z" fill="#BB8DFE"/>
                </svg>
              </div>
              <h3>{t.uploadTitle}</h3>
              <p>{t.uploadSubtitle}</p>
            </div>
          ) : (
            <div className="file-selected-state" onClick={(e) => e.stopPropagation()}>
              <div className="pdf-icon">
                <svg width="42" height="42" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3.59961 3.6C3.59961 2.64522 3.97889 1.72955 4.65402 1.05442C5.32916 0.379285 6.24483 0 7.19961 0L21.5996 0L32.3996 10.8V32.4C32.3996 33.3548 32.0203 34.2705 31.3452 34.9456C30.6701 35.6207 29.7544 36 28.7996 36H7.19961C6.24483 36 5.32916 35.6207 4.65402 34.9456C3.97889 34.2705 3.59961 33.3548 3.59961 32.4V3.6Z" fill="#D92D20"/>
                  <path opacity="0.3" d="M21.5996 0L32.3996 10.8H25.1996C24.2448 10.8 23.3292 10.4207 22.654 9.74558C21.9789 9.07045 21.5996 8.15478 21.5996 7.2V0Z" fill="white"/>
                  <path d="M22.5673 22.675C21.6682 22.675 20.5441 22.8316 20.1769 22.8865C18.6541 21.2971 18.2212 20.3935 18.124 20.1523C18.5137 19.0994 18.7354 17.9918 18.781 16.87C18.8125 16.042 18.637 15.4219 18.2599 15.0295C18.1352 14.8991 17.9859 14.7947 17.8206 14.7223C17.6553 14.6498 17.4773 14.6108 17.2969 14.6074C16.8379 14.6074 16.0684 14.8396 16.0684 16.3921C16.0684 17.7403 16.6966 19.1704 16.8703 19.5394C15.955 22.2034 14.9731 24.0277 14.7643 24.403C11.0869 25.7872 10.7998 27.1264 10.7998 27.5053C10.7998 28.1875 11.2858 28.5943 12.0985 28.5943C14.074 28.5943 15.8776 25.2769 16.1755 24.7009C17.5795 24.142 19.4569 23.7955 19.9348 23.7127C21.3046 25.0177 22.8877 25.3651 23.5456 25.3651C24.0406 25.3651 25.1998 25.3651 25.1998 24.1735C25.1998 23.0665 23.7814 22.675 22.5673 22.675ZM22.4719 23.4571C23.5384 23.4571 23.821 23.8099 23.821 23.9971C23.821 24.1141 23.776 24.4957 23.2045 24.4957C22.6915 24.4957 21.8059 24.1987 20.9347 23.5561C21.4444 23.4894 21.9579 23.4563 22.4719 23.4571ZM17.2402 15.3661C17.3374 15.3661 17.4022 15.3967 17.4544 15.4705C17.7613 15.8962 17.5138 17.2885 17.2132 18.3775C16.9216 17.4433 16.7038 16.0105 17.0107 15.5065C17.071 15.4075 17.1394 15.3661 17.2402 15.3661ZM16.7218 23.7019C17.1088 22.9207 17.5408 21.7831 17.7775 21.1405C18.2491 21.9298 18.8845 22.6642 19.2517 23.0611C18.1087 23.3023 17.242 23.5435 16.7218 23.7019ZM11.5684 27.6097C11.5432 27.5791 11.5387 27.5152 11.5585 27.4387C11.5981 27.2794 11.9059 26.4847 14.1289 25.4911C13.8112 25.9924 13.3135 26.7088 12.7663 27.2443C12.382 27.6043 12.0823 27.787 11.8753 27.787C11.8015 27.787 11.6998 27.7672 11.5684 27.6097Z" fill="white"/>
                </svg>
              </div>
              <div className="file-details">
                <span className="file-name">{selectedFile.name}</span>
                <span className="file-size">{formatFileSize(selectedFile.size)}</span>
              </div>
              <button className="delete-file-btn" onClick={handleDelete}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M19 7L18.1327 19.1425C18.0579 20.1891 17.187 21 16.1378 21H7.86224C6.81296 21 5.94208 20.1891 5.86732 19.1425L5 7M10 11V17M14 11V17M15 7V4C15 3.44772 14.5523 3 14 3H10C9.44772 3 9 3.44772 9 4V7M4 7H20" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Text Input Section */}
        <div className="text-input-section">
          <h3 className="section-title">{t.textSectionTitle}</h3>
          <p className="section-subtitle">{t.textSectionSubtitle}</p>
          
          <div className="text-area-container">
            <textarea
  className="text-input-area"
  placeholder={t.textPlaceholder}
  value={jobText}
  onChange={(e) => setJobText(e.target.value)}
  rows={8}
  onClick={(e) => e.stopPropagation()}
  disabled={selectedFile !== null}
/>
            <div className="char-count">
              {t.charCount.replace("{count}", String(jobText.length))}
            </div>
            {jobText.trim().length > 0 && (
  <button className="clear-text-btn" onClick={handleClearText}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    <span>{t.clearText}</span>
  </button>
)}
          </div>
        </div>

        {error && <div className="error-text">{error}</div>}

        {/* Controls Footer */}
        <div className="controls-footer">
          
          <div className="slider-group">
            <div className="slider-text">
              <span className="slider-label">{t.sliderLabel}</span>
              <p className="slider-description">{t.sliderDescription.replace("{count}", String(topN))}</p>
            </div>
            <div className="slider-container-inline">
              <input
                type="range"
                min={MIN_CANDIDATES}
                max={MAX_CANDIDATES}
                value={topN}
                onChange={(e) => setTopN(Number(e.target.value))}
                className="custom-range"
                style={{ background: getSliderBackground() }}
                onClick={(e) => e.stopPropagation()} 
              />
            </div>
            <div className="slider-value-badge">{topN}</div>
          </div>
          
          <div className="action-container">
            <button 
              className={`analyze-btn ${(selectedFile || (jobText.trim().length >= 50)) ? 'active' : ''} ${loading ? 'loading' : ''}`}
              onClick={handleMatch}
              disabled={(!selectedFile && (!jobText.trim() || jobText.trim().length < 50)) || loading}
            >
              {loading && <div className="loader2"></div>}
              <span>{loading ? t.analyzing : t.startAnalysis}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default MatchJD;
