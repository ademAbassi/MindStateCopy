import React from "react";
import "./DeleteConversationModal.css";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteConversationModal({ isOpen, onClose, onConfirm }: Props) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-content">
        <h3>Supprimer cette conversation ?</h3>
        <p>Cette action est définitive. Vous ne pourrez pas récupérer cette conversation.</p>

        <div className="modal-actions">
          <button className="modal-btn cancel" onClick={onClose}>
            Annuler
          </button>

          <button className="modal-btn delete" onClick={onConfirm}>
            Supprimer
          </button>
        </div>
      </div>
    </div>
  );
}
