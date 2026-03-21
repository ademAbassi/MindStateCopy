import React, { useState, useEffect, useRef, useCallback } from "react";
import { getUserQuota, QuotaData } from "../../api/usage";
import "./QuotaIndicator.css";

interface QuotaIndicatorProps {
    userId: string;
    refreshTrigger?: number;
    onQuotaChange?: (percentageUsed: number) => void;
}

const QuotaIndicator: React.FC<QuotaIndicatorProps> = ({ userId, refreshTrigger, onQuotaChange }) => {
    const [quota, setQuota] = useState<QuotaData | null>(null);
    const [showDetails, setShowDetails] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Fetch quota on mount and after each message
    useEffect(() => {
        if (!userId) return;
        getUserQuota(userId)
            .then((data) => {
                setQuota(data);
                onQuotaChange?.(data.percentage_used);
            })
            .catch((err) => console.error("[QuotaIndicator] Failed to fetch quota:", err));
    }, [userId, refreshTrigger]);

    // Close popover on outside click
    const handleClickOutside = useCallback((e: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
            setShowDetails(false);
        }
    }, []);

    useEffect(() => {
        if (showDetails) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [showDetails, handleClickOutside]);

    if (!quota) return null;

    const { percentage_used, by_model, total_tokens, total_requests } = quota;

    // Color based on threshold
    const getColor = (): string => {
        if (percentage_used >= 80) return "#ef4444";
        if (percentage_used >= 60) return "#f59e0b";
        return "#10b981";
    };

    // SVG circular progress
    const radius = 14;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (Math.min(percentage_used, 100) / 100) * circumference;
    const color = getColor();

    return (
        <div className="quota-indicator" ref={containerRef}>
            {/* Circular progress button */}
            <button
                className="quota-circle-btn"
                onClick={() => setShowDetails(!showDetails)}
                title={`Quota utilisé : ${Math.round(percentage_used)}%`}
            >
                <svg width="36" height="36" viewBox="0 0 36 36">
                    <circle
                        cx="18" cy="18" r={radius}
                        fill="none" stroke="#e5e7eb" strokeWidth="3"
                    />
                    <circle
                        cx="18" cy="18" r={radius}
                        fill="none" stroke={color} strokeWidth="3"
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                        strokeLinecap="round"
                        transform="rotate(-90 18 18)"
                        className="quota-progress-arc"
                    />
                </svg>
                <span className="quota-percentage-text" style={{ color }}>
                    {Math.round(percentage_used)}%
                </span>
            </button>

            {/* Alert dot when >= 80% */}
            {percentage_used >= 80 && <span className="quota-alert-dot" />}

            {/* Details popover */}
            {showDetails && (
                <div className="quota-details-popover">
                    <div className="quota-details-header">
                        <span className="quota-details-title">Quota mensuel</span>
                        <span className="quota-details-pct" style={{ color }}>
                            {percentage_used}%
                        </span>
                    </div>

                    {/* Progress bar */}
                    <div className="quota-progress-bar">
                        <div
                            className="quota-progress-fill"
                            style={{
                                width: `${Math.min(percentage_used, 100)}%`,
                                background: color,
                            }}
                        />
                    </div>

                    {/* Stats */}
                    <div className="quota-stats">
                        <div className="quota-stat">
                            <span className="quota-stat-label">Tokens</span>
                            <span className="quota-stat-value">
                                {total_tokens.toLocaleString()}
                            </span>
                        </div>
                        <div className="quota-stat">
                            <span className="quota-stat-label">Requêtes</span>
                            <span className="quota-stat-value">{total_requests}</span>
                        </div>
                    </div>

                    {/* Breakdown by model */}
                    {Object.keys(by_model).length > 0 && (
                        <div className="quota-breakdown">
                            <div className="quota-breakdown-title">Par modèle</div>
                            {Object.entries(by_model)
                                .sort(([, a], [, b]) => b.percentage - a.percentage)
                                .map(([model, data]) => (
                                    <div key={model} className="quota-model-row">
                                        <span className="quota-model-name" title={model}>
                                            {model}
                                        </span>
                                        <div className="quota-model-bar-container">
                                            <div
                                                className="quota-model-bar"
                                                style={{
                                                    width: `${Math.max(Math.min(data.percentage, 100), 2)}%`,
                                                }}
                                            />
                                        </div>
                                        <span className="quota-model-pct">
                                            {data.percentage}%
                                        </span>
                                    </div>
                                ))}
                        </div>
                    )}

                    {/* Warning when >= 80% */}
                    {percentage_used >= 80 && (
                        <div className="quota-warning">
                            Vous avez utilisé {percentage_used}% de votre quota mensuel.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default QuotaIndicator;
