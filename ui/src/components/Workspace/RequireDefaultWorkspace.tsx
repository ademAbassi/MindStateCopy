import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getDefaultWorkspace } from "../../api/workspaces";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

const RequireDefaultWorkspace: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();
  const location = useLocation();

  const checkedUserRef = useRef<string | null>(null);
  const forcedInitialRouteRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasDefaultWorkspace, setHasDefaultWorkspace] = useState<boolean | null>(null);

  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
  const isWorkspaceDefaultPage = normalizedPath === "/workspacesDefault";

  useEffect(() => {
    if (isAuthenticated && userId) return;
    checkedUserRef.current = null;
    forcedInitialRouteRef.current = null;
    setHasDefaultWorkspace(null);
    setLoading(false);
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;

    const shouldCheck =
      checkedUserRef.current !== userId ||
      (hasDefaultWorkspace === false && !isWorkspaceDefaultPage);

    if (!shouldCheck) return;

    let isActive = true;
    setLoading(true);

    getDefaultWorkspace(userId)
      .then((workspace) => {
        if (!isActive) return;
        setHasDefaultWorkspace(Boolean(workspace?.id));
        checkedUserRef.current = userId;
      })
      .catch((err) => {
        if (!isActive) return;
        console.error("default workspace check failed:", err);
        setHasDefaultWorkspace(false);
        checkedUserRef.current = userId;
      })
      .finally(() => {
        if (!isActive) return;
        setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [isAuthenticated, userId, hasDefaultWorkspace, isWorkspaceDefaultPage]);

  useEffect(() => {
    if (!isAuthenticated || !userId || loading || hasDefaultWorkspace === null) return;

    if (!hasDefaultWorkspace) {
      forcedInitialRouteRef.current = userId;
      if (!isWorkspaceDefaultPage) {
        navigate("/workspacesDefault", { replace: true });
      }
      return;
    }

    if (isWorkspaceDefaultPage) {
      navigate("/home", { replace: true });
      return;
    }

    // Force a canonical first destination after each login/user switch.
    if (forcedInitialRouteRef.current !== userId) {
      forcedInitialRouteRef.current = userId;
      if (normalizedPath !== "/home") {
        navigate("/home", { replace: true });
      }
    }
  }, [
    isAuthenticated,
    userId,
    loading,
    hasDefaultWorkspace,
    isWorkspaceDefaultPage,
    normalizedPath,
    navigate,
  ]);

  // Always allow the setup page to render; redirect logic above will move users
  // with an existing default workspace back to /home once the check completes.
  if (isWorkspaceDefaultPage) {
    return <>{children}</>;
  }

  if (!isAuthenticated || loading || hasDefaultWorkspace === null) {
    return null;
  }

  return <>{children}</>;
};

export default RequireDefaultWorkspace;
