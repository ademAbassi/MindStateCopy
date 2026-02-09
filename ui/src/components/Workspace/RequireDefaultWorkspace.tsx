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
    if (!isAuthenticated || !userId || checkedRef.current) return;

    checkedRef.current = true;

    // Skip user lookup if userId is an email (temporary workaround)
    // The real user UUID will be available after proper onboarding
    if (userId.includes('@')) {
      console.log('[RequireDefaultWorkspace] Skipping user lookup for email-based userId');
      setLoading(false);
      return;
    }

    apiClient
      .get(`/users/${userId}`)
      .then((res) => {
        const hasDefaultWorkspace = !!res.data?.default_workspace_id;

        if (!hasDefaultWorkspace && !isWorkspaceDefaultPage) {
          navigate("/workspacesDefault", { replace: true });
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoading(false);
      });
  }, [isAuthenticated, userId, isWorkspaceDefaultPage, navigate]);

  // ✅ ALLOW the default workspace page to render ALWAYS
  if (isWorkspaceDefaultPage) {
    return <>{children}</>;
  }

  // ⛔ Block all other routes until check is done
  if (!isAuthenticated || loading) {
    return null; // or loader
  }

  return <>{children}</>;
};

export default RequireDefaultWorkspace;
