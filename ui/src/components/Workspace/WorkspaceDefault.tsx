import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import keycloak from "../../auth/keycloak"; // adjust path if needed
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { createWorkspace } from "../../api/workspaces";

interface WorkspaceIn {
  name: string;
  description?: string;
  user_id: string;
  default?: boolean;
}

const WORKSPACE_CREATE_PENDING_SESSION_KEY = "mindstate:workspace-create-pending";

const WorkspaceDefault: React.FC = () => {
  const { userId, email, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return localStorage.getItem("selectedLanguage") || "Français";
  });

  const translations = {
    Français: {
      connectedAs: "Connecté en tant que",
      logout: "Se déconnecter",
      title: "Créer votre premier espace de travail",
      subtitle: "Un espace de travail pour structurer votre premier Agent et démarrer l'automatisation",
      nameLabel: "Nom de l'espace de travail",
      namePlaceholder: "Ex: Projet Marketing",
      descriptionLabel: "Description",
      descriptionPlaceholder: "Décrire brièvement l'objectif...",
      creating: "Création en cours...",
      create: "Créer un espace de travail",
      unauthenticated: "Utilisateur non authentifié.",
      nameRequired: "Le nom de l'espace de travail est requis",
      createError: "Erreur lors de la création de l'espace de travail",
    },
    English: {
      connectedAs: "Signed in as",
      logout: "Log out",
      title: "Create your first workspace",
      subtitle: "A workspace to structure your first Agent and start automation",
      nameLabel: "Workspace name",
      namePlaceholder: "Ex: Marketing Project",
      descriptionLabel: "Description",
      descriptionPlaceholder: "Briefly describe the goal...",
      creating: "Creating...",
      create: "Create a workspace",
      unauthenticated: "User not authenticated.",
      nameRequired: "Workspace name is required",
      createError: "Error while creating the workspace",
    },
    Espagnol: {
      connectedAs: "Conectado como",
      logout: "Cerrar sesión",
      title: "Cree su primer espacio de trabajo",
      subtitle: "Un espacio de trabajo para estructurar su primer Agente y comenzar la automatización",
      nameLabel: "Nombre del espacio de trabajo",
      namePlaceholder: "Ej.: Proyecto de Marketing",
      descriptionLabel: "Descripción",
      descriptionPlaceholder: "Describa brevemente el objetivo...",
      creating: "Creando...",
      create: "Crear un espacio de trabajo",
      unauthenticated: "Usuario no autenticado.",
      nameRequired: "Se requiere el nombre del espacio de trabajo",
      createError: "Error al crear el espacio de trabajo",
    },
    Deutsch: {
      connectedAs: "Angemeldet als",
      logout: "Abmelden",
      title: "Erstellen Sie Ihren ersten Arbeitsbereich",
      subtitle: "Ein Arbeitsbereich, um Ihren ersten Agenten zu strukturieren und die Automatisierung zu starten",
      nameLabel: "Name des Arbeitsbereichs",
      namePlaceholder: "Z. B. Marketingprojekt",
      descriptionLabel: "Beschreibung",
      descriptionPlaceholder: "Beschreiben Sie kurz das Ziel...",
      creating: "Wird erstellt...",
      create: "Arbeitsbereich erstellen",
      unauthenticated: "Benutzer nicht authentifiziert.",
      nameRequired: "Der Name des Arbeitsbereichs ist erforderlich",
      createError: "Fehler beim Erstellen des Arbeitsbereichs",
    },
  };

  const t = useMemo(
    () => translations[currentLanguage as keyof typeof translations] || translations.Français,
    [currentLanguage]
  );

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
      setError(t.unauthenticated);
      return;
    }

    if (!form.name.trim()) {
      setError(t.nameRequired);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      try {
        sessionStorage.setItem(WORKSPACE_CREATE_PENDING_SESSION_KEY, "1");
      } catch {
        // no-op if storage is unavailable
      }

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
      try {
        sessionStorage.removeItem(WORKSPACE_CREATE_PENDING_SESSION_KEY);
      } catch {
        // no-op if storage is unavailable
      }
      console.error("create workspace error:", err);
      setError(t.createError);
    } finally {
      setIsLoading(false);
    }
  };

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

  return (
    <div className="w-full min-h-screen bg-violet-400 flex flex-col justify-start items-center gap-24 overflow-hidden py-6">
      <div className="w-full max-w-[1920px] px-6 flex justify-between items-center">
        <div className="flex flex-col justify-start items-start gap-1">
          <div className="text-neutral-50 text-base font-semibold font-['Inter']">
            {t.connectedAs}
          </div>
          <div className="text-white text-base font-semibold font-['Inter']">
            {email}
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="text-neutral-50 text-base font-semibold font-['Inter'] hover:text-white transition-colors cursor-pointer"
        >
          {t.logout}
        </button>
      </div>

      <div className="flex flex-col justify-center items-center gap-12 px-6">
        <div className="flex flex-col justify-start items-center gap-2">
          <h1 className="text-center text-white text-5xl font-bold font-['Inter']">
            {t.title}
          </h1>
          <p className="max-w-[836px] text-center text-white text-xl font-semibold font-['Inter']">
            {t.subtitle}
          </p>
        </div>

        <div className="workspace-default-card p-6 bg-white rounded-2xl shadow-[0px_0px_20px_0px_rgba(0,0,0,0.25)] flex flex-col justify-center items-center gap-8">
          <div className="flex flex-col justify-end items-start gap-8">
            <div className="w-96 flex flex-col justify-start items-start gap-4">
              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <label className="self-stretch">
                  <span className="text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                    {t.nameLabel}{" "}
                  </span>
                  <span className="text-red-600 text-sm font-medium font-['Inter'] leading-5">
                    *
                  </span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={t.namePlaceholder}
                  className="self-stretch h-11 px-2 py-3 bg-white rounded-xl outline outline-[0.70px] outline-zinc-300 text-neutral-800 text-sm font-medium font-['Inter'] leading-4 placeholder:text-stone-300 focus:outline-purple-700 focus:outline-2"
                />
              </div>

              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <label className="self-stretch text-neutral-800 text-sm font-medium font-['Inter'] leading-5">
                  {t.descriptionLabel}
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={t.descriptionPlaceholder}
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
                  {isLoading ? t.creating : t.create}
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
