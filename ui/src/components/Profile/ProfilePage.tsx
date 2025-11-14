import { useState, useEffect } from "react";
import "./profile.css";
import keycloak from "../../auth/keycloak";
import { KeycloakTokenParsed } from "keycloak-js";

interface ProfilePageProps {
    userId: string;
}

export default function ProfilePage({ userId }: ProfilePageProps) {
    const [isLoading, setIsLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [profile, setProfile] = useState<KeycloakTokenParsed | undefined>();
    const [editedProfile, setEditedProfile] = useState<KeycloakTokenParsed | undefined>();

    useEffect(() => {
        loadProfile();
    }, [userId]);

    const loadProfile = async () => {
        try {
            setIsLoading(true);
            setError(null);
            setProfile(keycloak.tokenParsed);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load profile");
        } finally {
            setIsLoading(false);
        }
    };

    const handleLogout = () => {
        keycloak.logout({ redirectUri: window.location.origin });
    };

    const handleEdit = () => {
        setIsEditing(true);
        setEditedProfile(profile);
    };

    const handleCancel = () => {
        setIsEditing(false);
        setEditedProfile(undefined);
        setError(null);
    };

    const handleSave = async () => {
        if (!editedProfile) return;

        try {
            setIsSaving(true);

            // TODO call your backend
            setProfile(editedProfile);

            setIsEditing(false);
            setEditedProfile(undefined);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to save profile");
        } finally {
            setIsSaving(false);
        }
    };

    const handleChange = (field: string, value: any) => {
        setEditedProfile(prev => ({ ...prev!, [field]: value }));
    };

    // Loading view
    if (isLoading) {
        return (
            <div className="profile-container">
                <div className="profile-card">
                    <div className="loading-container">
                        <div className="loading-spinner"></div>
                        <p>Loading profile...</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!profile) return null;

    const currentProfile = isEditing ? editedProfile! : profile;

    return (
        <div className="profile-container">
            <div className="profile-card">

                {/* Logout */}
                <div className="logout-container">
                    <button className="btn btn-secondary" onClick={handleLogout}>
                        Logout
                    </button>
                </div>

                {/* Header */}
                <div className="profile-header">
                    <div className="profile-avatar">
                        <div className="avatar-circle">
                            {profile.given_name?.charAt(0).toUpperCase()}
                            {profile.family_name?.charAt(0).toUpperCase()}
                        </div>
                    </div>

                    <div className="profile-title">
                        <h1>{profile.given_name} {profile.family_name}</h1>
                        <p className="profile-subtitle">User Profile : identity and account settings</p>
                    </div>
                </div>

                {/* Keycloak Identity */}
                <div className="profile-section">
                    <h2>Identity</h2>

                    <div className="profile-field readonly">
                        <label>User ID</label>
                        <div className="field-value">{profile.sub}</div>
                    </div>

                    <div className="profile-field readonly">
                        <label>Username</label>
                        <div className="field-value">{profile.preferred_username}</div>
                    </div>

                    <div className="profile-field readonly">
                        <label>Email</label>
                        <div className="field-value">{profile.email || "Not provided"}</div>
                    </div>

                    <div className="profile-field readonly">
                        <label>Full Name</label>
                        <div className="field-value">
                            {(profile.given_name || "") + " " + (profile.family_name || "")}
                        </div>
                    </div>

                    <div className="profile-field readonly">
                        <label>Realm Roles</label>
                        <div className="field-value">
                            {(profile.realm_access?.roles || []).join(", ") || "None"}
                        </div>
                    </div>
                </div>

                {/* Editable sections */}
                <div className="profile-section">
                    <div className="section-header"><h2>Preferences</h2></div>

                    <div className="profile-field">
                        <label htmlFor="locale">Locale</label>
                        {isEditing ? (
                            <select
                                className="profile-select"
                                value={currentProfile.locale || ""}
                                onChange={e => handleChange("locale", e.target.value)}
                            >
                                <option value="">Select locale</option>
                                <option value="en-US">English (US)</option>
                                <option value="en-GB">English (UK)</option>
                                <option value="es-ES">Español</option>
                                <option value="fr-FR">Français</option>
                                <option value="de-DE">Deutsch</option>
                                <option value="ja-JP">日本語</option>
                                <option value="zh-CN">中文</option>
                            </select>
                        ) : (
                            <div className="field-value">{currentProfile.locale || "Not set"}</div>
                        )}
                    </div>
                </div>

                {/* Preferences */}
                <div className="profile-section">

                    {/* Action Buttons */}
                    <div className="profile-actions">
                        {isEditing ? (
                            <>
                                <button
                                    className="btn btn-secondary"
                                    onClick={handleCancel}
                                    disabled={isSaving}
                                >
                                    Cancel
                                </button>
                                <button
                                    className="btn btn-primary"
                                    onClick={handleSave}
                                    disabled={isSaving}
                                >
                                    {isSaving ? 'Saving...' : 'Save Changes'}
                                </button>
                            </>
                        ) : (
                            <button className="btn btn-primary" onClick={handleEdit}>
                                Edit Profile
                            </button>
                        )}
                    </div>

                    <div className="section-header">
                        <h2>Preferences</h2>
                    </div>

                    <div className="profile-field">
                        <label htmlFor="notifications">Notifications</label>
                        <div className="toggle-container">
                            <label className="toggle-switch">
                                <input
                                    id="notifications"
                                    type="checkbox"
                                    checked={currentProfile.notifications_enabled || false}
                                    onChange={(e) => handleChange('notifications_enabled', e.target.checked)}
                                    disabled={!isEditing}
                                />
                                <span className="toggle-slider"></span>
                            </label>
                            <span className="toggle-label">
                                    {currentProfile.notifications_enabled ? 'Enabled' : 'Disabled'}
                                </span>
                        </div>
                    </div>
                </div>

                {/* Default Settings */}
                <div className="profile-section">
                    <div className="section-header">
                        <h2>Default Settings</h2>
                    </div>

                    <div className="profile-field">
                        <label htmlFor="workspace">Default Workspace</label>
                        {isEditing ? (
                            <input
                                id="workspace"
                                type="text"
                                className="profile-input"
                                value={currentProfile.default_workspace_id || ''}
                                onChange={(e) => handleChange('default_workspace_id', e.target.value)}
                                placeholder="Enter workspace ID"
                            />
                        ) : (
                            <div className="field-value">{currentProfile.default_workspace_id || 'Not set'}</div>
                        )}
                    </div>

                    <div className="profile-field">
                        <label htmlFor="agent">Default Agent</label>
                        {isEditing ? (
                            <input
                                id="agent"
                                type="text"
                                className="profile-input"
                                value={currentProfile.default_agent_id || ''}
                                onChange={(e) => handleChange('default_agent_id', e.target.value)}
                                placeholder="Enter agent ID"
                            />
                        ) : (
                            <div className="field-value">{currentProfile.default_agent_id || 'Not set'}</div>
                        )}
                    </div>

                    <div className="profile-field">
                        <label htmlFor="model">Default Model</label>
                        {isEditing ? (
                            <select
                                id="model"
                                className="profile-select"
                                value={currentProfile.default_model || ''}
                                onChange={(e) => handleChange('default_model', e.target.value)}
                            >
                                <option value="">Select model</option>
                                <option value="gpt-4-turbo">GPT-4 Turbo</option>
                                <option value="gpt-4">GPT-4</option>
                                <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                                <option value="claude-3-opus">Claude 3 Opus</option>
                                <option value="claude-3-sonnet">Claude 3 Sonnet</option>
                            </select>
                        ) : (
                            <div className="field-value">{currentProfile.default_model || 'Not set'}</div>
                        )}
                    </div>
                </div>
            </div>

        </div>
    );
}
