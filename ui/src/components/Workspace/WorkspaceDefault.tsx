import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getKeycloak } from "../../auth/keycloak-singleton.ts";

const keycloak = getKeycloak();  // ← shared instance
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { createWorkspace } from "../../api/workspaces";

interface WorkspaceIn {
  name: string;
  description?: string;
  user_id: string;
  default?: boolean;
}

const WorkspaceDefault: React.FC = () => {
  const { userId, email, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    description: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogout = () => {
    // Use keycloak logout (will redirect to kc logout page)
    keycloak.logout();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!userId) {
      setError("Utilisateur non authentifié.");
      return;
    }

    if (!form.name.trim()) {
      setError("Le nom de l'espace de travail est requis");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const payload: WorkspaceIn = {
        name: form.name.trim(),
        description: form.description?.trim(),
        user_id: userId,
        default: true, // set as default at creation
      };

      await createWorkspace(payload);

      // Navigate to /home after successful creation
      navigate("/home", { replace: true });
    } catch (err) {
      console.error("create workspace error:", err);
      setError("Erreur lors de la création de l'espace de travail");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-violet-400 flex flex-col justify-start items-center gap-24 overflow-hidden py-6">
      <div className="w-full max-w-[1920px] px-6 flex justify-between items-center">
        <div className="flex flex-col justify-start items-start gap-1">
          <div className="text-neutral-50 text-base font-semibold font-['Inter']">
            Connecté en tant que
          </div>
          <div className="text-white text-base font-semibold font-['Inter']">
            {email}
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="text-neutral-50 text-base font-semibold font-['Inter'] hover:text-white transition-colors cursor-pointer"
        >
          Se déconnecter
        </button>
      </div>

      <div className="flex flex-col justify-center items-center gap-12 px-6">
        <div className="flex flex-col justify-start items-center gap-2">
          <h1 className="text-center text-white text-5xl font-bold font-['Inter']">
            Créer votre premier espace de travail
          </h1>
          <p className="max-w-[836px] text-center text-white text-xl font-semibold font-['Inter']">
            Un espace de travail pour structurer votre premier Agent et démarrer l'automatisation
          </p>
        </div>

        <div className="p-6 bg-white rounded-2xl shadow-[0px_0px_20px_0px_rgba(0,0,0,0.25)] flex flex-col justify-center items-center gap-8">
          <div className="flex flex-col justify-end items-start gap-8">
            <div className="w-96 flex flex-col justify-start items-start gap-4">
              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <label className="self-stretch">
                  <span className="text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                    Nom de l'espace de travail{' '}
                  </span>
                  <span className="text-red-600 text-sm font-medium font-['Inter'] leading-5">
                    *
                  </span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Projet Marketing"
                  className="self-stretch h-11 px-2 py-3 bg-white rounded-xl outline outline-[0.70px] outline-zinc-300 text-neutral-800 text-sm font-medium font-['Inter'] leading-4 placeholder:text-stone-300 focus:outline-purple-700 focus:outline-2"
                />
              </div>

              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <label className="self-stretch text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                  Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Décrire brièvement l'objectif..."
                  className="self-stretch h-28 px-2 py-3 bg-white rounded-xl outline outline-[0.70px] outline-zinc-300 text-neutral-800 text-sm font-medium font-['Inter'] leading-4 placeholder:text-stone-300 focus:outline-purple-700 focus:outline-2 resize-none"
                />
              </div>
            </div>

            {error && (
              <div className="w-96 text-red-600 text-sm font-medium font-['Inter']">
                {error}
              </div>
            )}

            <div className="w-96 flex flex-col justify-start items-start gap-4">
              <button
                onClick={handleSubmit}
                disabled={isLoading}
                className="self-stretch p-3 bg-purple-700 rounded-xl flex justify-center items-center gap-2.5 hover:bg-purple-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-white text-base font-semibold font-['Inter']">
                  {isLoading ? 'Création en cours...' : 'Créer un espace de travail'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkspaceDefault;