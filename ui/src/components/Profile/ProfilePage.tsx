import { useState, useEffect } from "react";
import "./profile.css";
import keycloak from "../../auth/keycloak";
import { KeycloakTokenParsed } from "keycloak-js";
import back from "./back.jpg"; // ✅ PHOTO BACKGROUND

interface ProfilePageProps {
    userId: string;
}

export default function ProfilePage({ userId }: ProfilePageProps) {
    const [isLoading, setIsLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [profile, setProfile] = useState<KeycloakTokenParsed | undefined>();
    const [editedProfile, setEditedProfile] = useState<KeycloakTokenParsed | undefined>();

    useEffect(() => {
        loadProfile();
    }, [userId]);

    const loadProfile = async () => {
        try {
            setIsLoading(true);

            console.log("Parsed token:", JSON.stringify(keycloak.tokenParsed, null, 2));

            setProfile(keycloak.tokenParsed);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleLogout = () => {
        keycloak.logout({ redirectUri: window.location.origin });
    };

    const handleEdit = () => {
        setIsEditing(true);
        setEditedProfile({ ...profile! });
    };

    const handleCancel = () => {
        setIsEditing(false);
        setEditedProfile(undefined);
    };

    const handleSave = async () => {
        if (!editedProfile) return;
        try {
            setIsSaving(true);
            // TODO: Save to backend
            setProfile(editedProfile);
            setIsEditing(false);
            setEditedProfile(undefined);
        } catch (err) {
            console.error(err);
        } finally {
            setIsSaving(false);
        }
    };

    const handleChange = (field: string, value: any) => {
        setEditedProfile(prev => ({ ...prev!, [field]: value }));
    };

    if (isLoading) {
        return (
            <div className="profile-loading">
                <div className="loading-cover"></div>
                <div className="loading-header">
                    <div className="loading-avatar"></div>
                    <div className="loading-info">
                        <div className="loading-name"></div>
                    </div>
                </div>
            </div>
        );
    }

    if (!profile) return null;

    const currentProfile = isEditing ? editedProfile! : profile;

    return (
        <div className="profile-page">
            {/* ✅ PHOTO BACKGROUND back.png */}
            <div className="profile-cover-section">
                <div 
                    className="cover-photo" 
                    style={{ backgroundImage: `url(${back})` }}
                ></div>
                <div className="cover-overlay"></div>
                <div className="profile-pic-container">
                    <div className="profile-pic">
                        <div className="profile-initials">
                            {profile.given_name?.charAt(0).toUpperCase()}
                            {profile.family_name?.charAt(0).toUpperCase()}
                        </div>
                    </div>
                </div>
            </div>

            {/* Profile info + buttons */}
            <div className="profile-info-section">
                <div className="profile-left">
                    <div className="profile-name-row">
                        <h1 className="profile-name">
                            {profile.given_name} {profile.family_name}
                        </h1>
                    </div>
                    <div className="profile-bio">
                        <span className="username">@{profile.preferred_username}</span>
                        <span className="dot">•</span>
                        <span className="email">{profile.email}</span>
                    </div>
                </div>

                <div className="profile-buttons">
                    {isEditing ? (
                        <>
                            <button className="btn btn-blue large" onClick={handleCancel}>
                                Cancel
                            </button>
                            <button className="btn btn-blue large" onClick={handleSave} disabled={isSaving}>
                                {isSaving ? 'Saving...' : 'Save'}
                            </button>
                        </>
                    ) : (
                        <>
                            <button className="btn btn-blue large" onClick={handleEdit}>
                                <svg viewBox="0 0 24 24" className="btn-icon">
                                    <path d="M14.3 5.7a1 1 0 0 0-1.4 0l-9 9L3 20l4.3-1.9 9-9a1 1 0 0 0 0-1.4l-2-2zM6.2 17.8L4.1 18.9 5 17.1l8.5-8.5 2.1 2.1-8.5 8.5z" />
                                </svg>
                                Edit Profile
                            </button>
                            <button className="btn btn-blue large" onClick={handleLogout}>
                                Log Out
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="profile-content">
                {/* Identity Card */}
                <div className="profile-card">
                    <div className="card-header">
                        <h3>Account Information</h3>
                    </div>
                    <div className="info-grid">
                        <div className="info-row">
                            <div className="info-label">User ID</div>
                            <div className="info-value">
                                <code>{profile.user_id}</code>
                                <button className="copy-btn" title="Copy ID">📋</button>
                            </div>
                        </div>
                        <div className="info-row">
                            <div className="info-label">Username</div>
                            <div className="info-value">{profile.preferred_username}</div>
                        </div>
                        <div className="info-row">
                            <div className="info-label">Email</div>
                            <div className="info-value">{profile.email || "Not provided"}</div>
                        </div>
                        <div className="info-row full-width">
                            <div className="info-label">Roles</div>
                            <div className="info-value roles">
                                {(profile.realm_access?.roles || []).map((role, i) => (
                                    <span key={i} className="role-badge">{role}</span>
                                )) || <span className="no-roles">No roles</span>}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Settings Card */}
                <div className="profile-card">
                    <div className="card-header">
                        <h3>Preferences & Settings</h3>
                    </div>
                    <div className="settings-grid">
                        <div className="setting-group">
                            <label className="setting-label">Language</label>
                            {isEditing ? (
                                <select
                                    className="form-select"
                                    value={currentProfile.locale || ""}
                                    onChange={e => handleChange("locale", e.target.value)}
                                >
                                    <option value="">Choose language</option>
                                    <option value="en-US">English (US)</option>
                                    <option value="en-GB">English (UK)</option>
                                    <option value="es-ES">Español</option>
                                    <option value="fr-FR">Français</option>
                                    <option value="de-DE">Deutsch</option>
                                </select>
                            ) : (
                                <div className="setting-value">{currentProfile.locale || "Not set"}</div>
                            )}
                        </div>

                        <div className="setting-group">
                            <label className="setting-label">Default AI Model</label>
                            {isEditing ? (
                                <select
                                    className="form-select"
                                    value={currentProfile.default_model || ""}
                                    onChange={e => handleChange('default_model', e.target.value)}
                                >
                                    <option value="">Choose model</option>
                                    <option value="gpt-4-turbo">GPT-4 Turbo</option>
                                    <option value="gpt-4">GPT-4</option>
                                    <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                                    <option value="claude-3-sonnet">Claude 3 Sonnet</option>
                                </select>
                            ) : (
                                <div className="setting-value">{currentProfile.default_model || "Not set"}</div>
                            )}
                        </div>

                        <div className="setting-group full-width">
                            <label className="setting-label">Default Workspace</label>
                            {isEditing ? (
                                <input
                                    type="text"
                                    className="form-input"
                                    value={currentProfile.default_workspace_id || ''}
                                    onChange={e => handleChange('default_workspace_id', e.target.value)}
                                    placeholder="Enter workspace ID"
                                />
                            ) : (
                                <div className="setting-value">{currentProfile.default_workspace_id || "Not set"}</div>
                            )}
                        </div>

                        <div className="setting-group full-width">
                            <label className="setting-label">Default Agent</label>
                            {isEditing ? (
                                <input
                                    type="text"
                                    className="form-input"
                                    value={currentProfile.default_agent_id || ''}
                                    onChange={e => handleChange('default_agent_id', e.target.value)}
                                    placeholder="Enter agent ID"
                                />
                            ) : (
                                <div className="setting-value">{currentProfile.default_agent_id || "Not set"}</div>
                            )}
                        </div>

                        <div className="setting-group full-width">
                            <label className="setting-label">Notifications</label>
                            <div className="toggle-row">
                                <span className="toggle-label">Email notifications</span>
                                <label className="toggle-switch">
                                    <input
                                        type="checkbox"
                                        checked={currentProfile.notifications_enabled || false}
                                        onChange={e => handleChange('notifications_enabled', e.target.checked)}
                                        disabled={!isEditing}
                                    />
                                    <span className="toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}