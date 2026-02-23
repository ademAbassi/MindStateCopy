import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { apiClient } from "../../api/client/apiClient";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

const RequireDefaultWorkspace: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();
  const location = useLocation();

  const checkedRef = useRef(false);
  const [loading, setLoading] = useState(true);

  const isWorkspaceDefaultPage = location.pathname === "/workspacesDefault";

  useEffect(() => {
    // If we're already on the default workspace page, we don't need to check anything.
    if (isWorkspaceDefaultPage) return;

    if (!isAuthenticated || !userId || checkedRef.current) return;

    checkedRef.current = true;

    apiClient
      .get(`/users/${userId}`)
      .then((res) => {
        const hasDefaultWorkspace = !!res.data?.default_workspace_id;

        if (!hasDefaultWorkspace) {
          navigate("/workspacesDefault", { replace: true });
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoading(false);
      });
  }, [isAuthenticated, userId, isWorkspaceDefaultPage, navigate]);

  // ✅ ALLOW the default workspace page to render ALWAYS
  // We can skip loading state here because this page is static/form and doesn't depend on the check.
  if (isWorkspaceDefaultPage) {
    return <>{children}</>;
  }

  // ⛔ Block all other routes until check is done
  if (!isAuthenticated || loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50">
  <div className="relative w-24 h-24 mb-8">
    <div className="absolute inset-0 rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-purple-600 animate-spin shadow-xl shadow-sky-200/50 blur-sm opacity-80"></div>
    <div className="absolute inset-0 w-20 h-20 mx-auto my-auto bg-white rounded-full shadow-2xl border-4 border-white/50"></div>
  </div>
  <div className="flex items-center space-x-3">
    <div className="w-3 h-3 bg-gradient-to-r from-gray-400 to-gray-600 rounded-full shadow-md animate-bounce [animation-delay:-0.16s]"></div>
    <div className="w-3 h-3 bg-gradient-to-r from-gray-400 to-gray-600 rounded-full shadow-md animate-bounce [animation-delay:-0.08s]"></div>
    <div className="w-3 h-3 bg-gradient-to-r from-gray-400 to-gray-600 rounded-full shadow-md animate-bounce"></div>
  </div>
  <p className="mt-6 text-2xl font-bold bg-gradient-to-r from-gray-800 via-gray-700 to-slate-800 bg-clip-text text-transparent drop-shadow-lg">
    Loading...
  </p>
</div>
    );
  }

  return <>{children}</>;
};

export default RequireDefaultWorkspace;
