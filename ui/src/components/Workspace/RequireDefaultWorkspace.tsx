import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getDefaultWorkspace } from "../../api/workspaces";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

const LAST_USER_ID_SESSION_KEY = "mindstate:last-user-id";
const WORKSPACE_CREATE_PENDING_SESSION_KEY = "mindstate:workspace-create-pending";

function getLastUserIdInTab(): string | null {
  try {
    return sessionStorage.getItem(LAST_USER_ID_SESSION_KEY);
  } catch {
    return null;
  }
}

function setLastUserIdInTab(currentUserId: string): void {
  try {
    sessionStorage.setItem(LAST_USER_ID_SESSION_KEY, currentUserId);
  } catch {
    // no-op if storage is unavailable
  }
}

function isWorkspaceCreatePending(): boolean {
  try {
    return sessionStorage.getItem(WORKSPACE_CREATE_PENDING_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function clearWorkspaceCreatePending(): void {
  try {
    sessionStorage.removeItem(WORKSPACE_CREATE_PENDING_SESSION_KEY);
  } catch {
    // no-op if storage is unavailable
  }
}

const RequireDefaultWorkspace: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();
  const location = useLocation();

  const checkedUserRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasDefaultWorkspace, setHasDefaultWorkspace] = useState<boolean | null>(null);

  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
  const isWorkspaceDefaultPage = normalizedPath === "/workspacesDefault";

  useEffect(() => {
    if (isAuthenticated && userId) return;
    checkedUserRef.current = null;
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
      if (!isWorkspaceDefaultPage && isWorkspaceCreatePending()) {
        // A workspace was just created; force a fresh check before redirecting.
        clearWorkspaceCreatePending();
        checkedUserRef.current = null;
        setHasDefaultWorkspace(null);
        return;
      }
      setLastUserIdInTab(userId);
      if (!isWorkspaceDefaultPage) {
        navigate("/workspacesDefault", { replace: true });
      }
      return;
    }

    if (isWorkspaceDefaultPage) {
      setLastUserIdInTab(userId);
      navigate("/home", { replace: true });
      return;
    }

    const previousUserId = getLastUserIdInTab();
    const isDifferentUserInSameTab = Boolean(previousUserId && previousUserId !== userId);
    setLastUserIdInTab(userId);

    if (isDifferentUserInSameTab && normalizedPath !== "/home") {
      navigate("/home", { replace: true });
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
