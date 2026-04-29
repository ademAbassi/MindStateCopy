import React from "react";
import "./BootSplash.css";

/**
 * Branded loading splash shown by KeycloakProvider while the post-login
 * onboarding API call is in flight. Visually identical to the inline
 * splash in index.html so there is no visible flicker when React takes
 * over from the static splash.
 */
const BootSplash: React.FC<{ message?: string }> = ({ message }) => (
    <div className="boot-splash" role="status" aria-live="polite">
        <div className="boot-spinner" />
        <h1 className="boot-logo">Intelligo!</h1>
        <div className="boot-progress" />
        <div className="boot-tagline">{message || "by MindState AI"}</div>
    </div>
);

export default BootSplash;
