import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import "./DeleteConversationModal.css";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteConversationModal({ isOpen, onClose, onConfirm }: Props) {
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return localStorage.getItem("selectedLanguage") || "Français";
  });

  const translations = {
    Français: {
      title: "Supprimer cette conversation ?",
      description: "Cette action est définitive. Vous ne pourrez pas récupérer cette conversation.",
      cancel: "Annuler",
      confirm: "Supprimer",
    },
    English: {
      title: "Delete this conversation?",
      description: "This action is final. You will not be able to recover this conversation.",
      cancel: "Cancel",
      confirm: "Delete",
    },
    Espagnol: {
      title: "¿Eliminar esta conversación?",
      description: "Esta acción es definitiva. No podrá recuperar esta conversación.",
      cancel: "Cancelar",
      confirm: "Eliminar",
    },
    Deutsch: {
      title: "Diese Unterhaltung löschen?",
      description: "Diese Aktion ist endgültig. Sie können diese Unterhaltung nicht wiederherstellen.",
      cancel: "Abbrechen",
      confirm: "Löschen",
    },
  };

  const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

  useEffect(() => {
    const handleStorageChange = () => {
      const lang = localStorage.getItem("selectedLanguage") || "Français";
      setCurrentLanguage(lang);
    };

    window.addEventListener("storage", handleStorageChange);

    const interval = setInterval(() => {
      const lang = localStorage.getItem("selectedLanguage") || "Français";
      if (lang !== currentLanguage) {
        setCurrentLanguage(lang);
      }
    }, 500);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(interval);
    };
  }, [currentLanguage]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop">
      <div className="delete-conversation-modal" role="dialog" aria-modal="true" aria-labelledby="delete-conversation-title">
        <div className="delete-conversation-modal__icon">
          <AlertTriangle size={22} strokeWidth={2.1} />
        </div>

        <div className="delete-conversation-modal__copy">
          <h3 id="delete-conversation-title">{t.title}</h3>
          <p>{t.description}</p>
        </div>

        <div className="delete-conversation-modal__actions">
          <button className="delete-conversation-modal__btn delete-conversation-modal__btn--cancel" onClick={onClose}>
            {t.cancel}
          </button>

          <button className="delete-conversation-modal__btn delete-conversation-modal__btn--delete" onClick={onConfirm}>
            {t.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
