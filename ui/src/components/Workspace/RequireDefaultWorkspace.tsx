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
    return null;
  }

  return <>{children}</>;
};

export default RequireDefaultWorkspace;
