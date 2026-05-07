import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AgentConfig } from "../../types";
import { updateAgent } from "../../api/agents";
import { FiX } from "react-icons/fi";
import toast from "react-hot-toast";

interface EditAgentModalProps {
  agent: AgentConfig | null;
  onClose: () => void;
  onSubmit: (updatedData: Partial<AgentConfig>) => void;
}

const EditAgentModal: React.FC<EditAgentModalProps> = ({ agent, onClose, onSubmit }) => {
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    basePrompt: "",
    temperature: 0.7,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (agent) {
      setFormData({
        name: agent.name || "",
        description: agent.description || "",
        basePrompt: agent.basePrompt || "",
        temperature: agent.temperature ?? 0.7,
      });
    }
  }, [agent]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === "temperature" ? parseFloat(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agent?.id) return;

    setIsSubmitting(true);
    try {
      const numericId = Number(agent.id);
      if (Number.isNaN(numericId)) throw new Error("ID invalide");

      const payload = {
        name: formData.name,
        description: formData.description,
        base_prompt: formData.basePrompt,
        temperature: formData.temperature,
        workspace_id: agent.workspaceId,
      };

      await updateAgent(numericId, payload);
      onSubmit(formData);
      onClose();
      toast.success("Agent modifié avec succès !");
    } catch (err: any) {
      toast.error(err?.message || "Erreur lors de la mise à jour");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!agent) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 overflow-hidden">
      {/* Overlay avec overflow hidden pour empêcher tout scroll */}
      <div 
        className="fixed inset-0" 
        onClick={onClose}
      />
      
      {/* Modal centrée sans scroll */}
      <div
        className="relative w-[480px] max-h-[85vh] bg-white rounded-2xl shadow-[0px_0px_20px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 flex flex-col mx-4"
        onClick={(e) => e.stopPropagation()}
        style={{
          height: "auto",
          overflow: "visible",
        }}
      >
        {/* Header */}
        <div className="px-6 py-5 flex items-center justify-between border-b border-zinc-200">
          <div className="text-neutral-800 text-2xl font-semibold font-['Inter']">
            Modifier l'agent
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <FiX size={24} />
          </button>
        </div>

        {/* Contenu complet sans scroll */}
        <div className="px-6 py-5 flex-1">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Nom */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <span className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                  Nom de l'agent
                </span>
                <span className="text-red-400 text-sm font-medium font-['Inter'] leading-5">*</span>
              </div>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                placeholder="Entrer le nom de l'agent"
                className="w-full h-11 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Description */}
            <div className="flex flex-col gap-3">
              <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                Description
              </div>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={3}
                placeholder="Entrer la description"
                className="w-full min-h-20 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] resize-none text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Invite système */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <span className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                  Prompt
                </span>
                <span className="text-red-400 text-sm font-medium font-['Inter'] leading-5">*</span>
              </div>
              <textarea
                name="basePrompt"
                value={formData.basePrompt}
                onChange={handleChange}
                required
                rows={3}
                placeholder="Entrer l'invite"
                className="w-full min-h-20 px-2 py-3 bg-white rounded-xl outline outline-1 outline-zinc-300 focus:outline-[var(--brand-accent)] resize-none text-neutral-800 text-sm font-medium font-['Inter'] leading-4"
              />
            </div>

            {/* Créativité */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-5">
                  Créativité
                </div>
                <div className="text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                  {formData.temperature.toFixed(1)}
                </div>
              </div>
              <div className="w-full h-5 bg-neutral-100 rounded-full relative overflow-hidden">
                {/* Barre mauve */}
                <div
                  className="absolute inset-y-0 left-0 bg-[var(--brand-primary)] rounded-full transition-all duration-200"
                  style={{ width: `${formData.temperature * 100}%` }}
                />
                {/* Cercle blanc */}
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-8 h-8 bg-white rounded-full shadow-[0px_0px_4px_0px_rgba(0,0,0,0.25)] pointer-events-none transition-all duration-200"
                  style={{
                    left: `calc(${formData.temperature * 100}% - 16px)`,
                  }}
                />
                {/* Input invisible pour le drag */}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  name="temperature"
                  value={formData.temperature}
                  onChange={handleChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
              </div>
            </div>

            {/* Boutons */}
            <div className="flex gap-3 pt-4 mt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 bg-neutral-50 rounded-2xl outline outline-[0.50px] outline-offset-[-0.25px] outline-zinc-300 flex justify-center items-center text-zinc-700 text-base font-semibold font-['Inter'] transition-all duration-200 hover:bg-neutral-100"
                style={{ borderRadius: "16px" }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !formData.name.trim() || !formData.basePrompt.trim()}
                className="flex-1 px-4 py-3 rounded-2xl flex justify-center items-center text-white text-base font-semibold font-['Inter'] disabled:opacity-50 transition-all duration-200"
                style={{
                  borderRadius: "16px",
                  backgroundColor: "var(--brand-primary, #C43A92)",
                  opacity: (formData.name.trim() && formData.basePrompt.trim()) ? 1 : 0.5
                }}
              >
                {isSubmitting ? "En cours..." : "Enregistrer"}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* CSS pour empêcher le scroll du body */}
      <style>{`
        body {
          overflow: hidden !important;
        }
      `}</style>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default EditAgentModal;
