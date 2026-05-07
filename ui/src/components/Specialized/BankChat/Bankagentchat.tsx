import React, { useEffect, useRef, useState, useMemo } from "react";
import {
    Loader2,
    Paperclip,
    Send,
    X,
    AlertCircle,
    CheckCircle,
    Search,
    ChevronDown,
    ChevronRight,
    Plus,
    History,
    FileUp,
    Scan,
    Download,
} from "lucide-react";
import html2pdf from "html2pdf.js";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import keycloak from "../../../auth/keycloak";
import OCRCardScanner from "../OCRCardScanner";

import {
    startConversation,
    continueConversation,
    listConversations,
    getConversationMessages,
    deleteConversation
} from "../../../api/bankAgent/bankAgentApiV2";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import {
    listRagDocuments,
    uploadRagDocument,
    deleteRagDocument
} from "../../../api/bankAgent/bankAgentRagApi";
import { buildApiUrl } from "../../../api/client/apiClient";
import { getUser } from "../../../api/users"; // IMPORT AJOUTÉ
import "./Bankagentchat.css";

interface BankAgentSession {
    id: string;
    createdAt?: string;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    file?: File | { name: string; size: number };
    downloadUrl?: string;
    filename?: string;
    timestamp?: Date;
    id?: number; // Pour identifier les messages pendant le streaming
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

interface RagDocument {
    filename: string;
    size_kb: number;
}
interface IdentityCardData {
    firstName: string;
    lastName: string;
    birthDate: string;
    cardNumber: string;
    nationality: string;
    address?: string;
    expirationDate?: string;
}

interface EmailConfirmationPreview {
    to: string;
    cc?: string;
    subject: string;
    body: string;
    confirmationQuestion: string;
    approveValue: string;
    rejectValue: string;
    approveLabel: string;
    rejectLabel: string;
}

interface EditableEmailDraft {
    to: string;
    cc: string;
    subject: string;
    body: string;
    confirmationQuestion: string;
    approveValue: string;
    rejectValue: string;
    approveLabel: string;
    rejectLabel: string;
}

const normalizeMailField = (value: string) =>
    value.replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, "");

const sanitizeConfirmationQuestion = (value: string) =>
    value
        .replace(/\*\*/g, "")
        .replace(/\(\s*(?:oui|yes)\s*\/\s*(?:non|no)\s*\)/gi, "")
        .replace(/\b(?:oui|yes)\s*\/\s*(?:non|no)\b/gi, "")
        .replace(/\s+([?!:;,.])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim();

const toEditableEmailDraft = (preview: EmailConfirmationPreview): EditableEmailDraft => ({
    to: preview.to,
    cc: preview.cc || "",
    subject: preview.subject,
    body: preview.body,
    confirmationQuestion: preview.confirmationQuestion,
    approveValue: preview.approveValue,
    rejectValue: preview.rejectValue,
    approveLabel: preview.approveLabel,
    rejectLabel: preview.rejectLabel
});

const buildEditedEmailApprovalMessage = (draft: EditableEmailDraft): string => {
    const ccPart = draft.cc.trim() ? `\nCC: ${draft.cc.trim()}` : "";
    const isEnglish = draft.approveValue.toLowerCase() === "yes";

    const header = isEnglish
        ? "Use exactly this updated version for the email:"
        : "Utilise exactement cette version modifiee pour l'email:";
    const footer = isEnglish
        ? "Confirm and send this exact content."
        : "Confirme et envoie exactement ce contenu.";

    return `${draft.approveValue}

${header}
To: ${draft.to.trim()}${ccPart}
Subject: ${draft.subject.trim()}

Body:
${draft.body.trim()}

${footer}`;
};

const parseEmailConfirmationPreview = (rawContent: string): EmailConfirmationPreview | null => {
    if (!rawContent) return null;

    const normalizedContent = rawContent
        .replace(/\r\n/g, "\n")
        .replace(/\*\*\s*(To|CC|Cc|Subject|Body|Message Body)\s*:\s*\*\*/gi, "$1:")
        .trim();

    const bodyLabelMatch = normalizedContent.match(/(?:Body|Message Body)\s*:\s*/i);
    if (!bodyLabelMatch || bodyLabelMatch.index === undefined) return null;

    const headerContent = normalizedContent.slice(0, bodyLabelMatch.index).trim();
    const toMatch = headerContent.match(/To:\s*([\s\S]*?)(?=\s+(?:CC|Cc):|\s+Subject:|$)/i);
    const ccMatch = headerContent.match(/(?:CC|Cc):\s*([\s\S]*?)(?=\s+Subject:|$)/i);
    const subjectMatch = headerContent.match(/Subject:\s*([\s\S]*?)$/i);

    if (!toMatch || !subjectMatch) return null;

    const lines = normalizedContent
        .split("\n")
        .map(line => line.trim())
        .filter(Boolean);

    const confirmationQuestion =
        [...lines].reverse().find(line => /(oui\s*\/\s*non|yes\s*\/\s*no)/i.test(line)) || "";

    if (!confirmationQuestion) return null;

    const bodyStartIndex = bodyLabelMatch.index + bodyLabelMatch[0].length;
    const confirmationIndex = normalizedContent.lastIndexOf(confirmationQuestion);
    if (confirmationIndex <= bodyStartIndex) return null;

    const body = normalizedContent.slice(bodyStartIndex, confirmationIndex).trim();
    if (!body) return null;

    const hasEnglishDecision = /yes\s*\/\s*no/i.test(confirmationQuestion);
    const cleanedConfirmationQuestion = sanitizeConfirmationQuestion(confirmationQuestion);

    return {
        to: normalizeMailField(toMatch[1]),
        cc: ccMatch ? normalizeMailField(ccMatch[1]) : undefined,
        subject: normalizeMailField(subjectMatch[1]),
        body,
        confirmationQuestion: cleanedConfirmationQuestion,
        approveValue: hasEnglishDecision ? "yes" : "oui",
        rejectValue: hasEnglishDecision ? "no" : "non",
        approveLabel: hasEnglishDecision ? "Yes" : "Oui",
        rejectLabel: hasEnglishDecision ? "No" : "Non"
    };
};

// Avatar pour l'utilisateur (modifié pour utiliser la photo de profil)
const UserAvatar = ({ profileImage, initials = "U" }: { profileImage?: string; initials?: string }) => {
    return (
        <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '20px',
            background: '#F0F0F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: 'inset 4px 0 4px 0 rgba(0, 0, 0, 0.25)'
        }}>
            {profileImage ? (
                <img
                    src={profileImage}
                    alt="Profile"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            ) : (
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#595959' }}>{initials}</div>
            )}
        </div>
    );
};

// Avatar pour l'agent bancaire
const AgentAvatar = () => (
    <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '20px',
        background: '#0053E0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'inset 4px 0 4px 0 rgba(0, 0, 0, 0.25)'
    }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <g clipPath="url(#clip0_1966_1783)">
                <path d="M3 21H21" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 10H21" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5 6L12 3L19 6" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 10V21" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M20 10V21" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M8 14V17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 14V17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 14V17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <defs>
                <clipPath id="clip0_1966_1783">
                    <rect width="24" height="24" fill="white" />
                </clipPath>
            </defs>
        </svg>
    </div>
);

// Conversation Item Component
const ConversationItem: React.FC<{
    session: SessionInfo;
    isActive: boolean;
    onSelect: () => void;
    onDelete: (e: React.MouseEvent) => void;
    noTitleText: string;
}> = ({ session, isActive, onSelect, onDelete, noTitleText }) => {
    return (
        <div
            className="bank-conversation-item-new"
            onClick={onSelect}
            style={{
                background: isActive ? '#F5EDFF' : 'transparent',
            }}
        >
            <div className="bank-conversation-item-content">
                {isActive && <div className="bank-conversation-indicator" />}
                <div className="bank-conversation-title-text">{session.title || noTitleText}</div>
            </div>

            <button
                type="button"
                className="bank-conversation-menu-button"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                }}
            >
                <div className="bank-menu-dot" />
                <div className="bank-menu-dot" />
                <div className="bank-menu-dot" />
            </button>
        </div>
    );
};

// Icône "Gérer les documents" (24x24)
const ManageDocumentsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14118)">
            <path d="M15 3V7C15 7.26522 15.1054 7.51957 15.2929 7.70711C15.4804 7.89464 15.7348 8 16 8H20" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18 17H11C10.4696 17 9.96086 16.7893 9.58579 16.4142C9.21071 16.0391 9 15.5304 9 15V5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H15L20 8V15C20 15.5304 19.7893 16.0391 19.4142 16.4142C19.0391 16.7893 18.5304 17 18 17Z" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M16 17V19C16 19.5304 15.7893 20.0391 15.4142 20.4142C15.0391 20.7893 14.5304 21 14 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V9C5 8.46957 5.21071 7.96086 5.58579 7.58579C5.96086 7.21071 6.46957 7 7 7H9" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1648_14118">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône upload grise pour "Documents de l'agent"
const UploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="27" height="34" viewBox="0 0 27 34" fill="none">
        <path d="M13.3333 0L13.5283 0.0116666C13.9004 0.0555397 14.2468 0.223465 14.5116 0.488352C14.7765 0.753238 14.9445 1.09964 14.9883 1.47167L15 1.66667V8.33333L15.0083 8.58333C15.068 9.37695 15.4096 10.123 15.9714 10.6867C16.5333 11.2504 17.2782 11.5944 18.0717 11.6567L18.3333 11.6667H25L25.195 11.6783C25.567 11.7222 25.9134 11.8901 26.1783 12.155C26.4432 12.4199 26.6111 12.7663 26.655 13.1383L26.6667 13.3333V28.3333C26.6667 29.6087 26.1795 30.8359 25.3045 31.7638C24.4296 32.6917 23.2332 33.2502 21.96 33.325L21.6667 33.3333H5C3.72465 33.3334 2.49748 32.8461 3.56957 31.9712C0.641655 31.0963 0.0831541 29.8998 0.00833353 28.6267L7.76741e-09 28.3333V5C-7.10362e-05 3.72465 0.487209 2.49748 1.36214 1.56957C2.23707 0.641655 3.43351 0.0831541 4.70667 0.00833352L5 0H13.3333ZM13.3333 15L13.1833 15.0067L13.0867 15.0183L12.89 15.06L12.715 15.1183L12.5267 15.2083L12.3417 15.3267C12.2755 15.3759 12.2131 15.4299 12.155 15.4883L7.98833 19.655C7.67588 19.9675 7.50036 20.3914 7.50036 20.8333C7.50036 21.2753 7.67588 21.6991 7.98833 22.0117L8.145 22.15C8.46567 22.3988 8.86609 22.5219 9.27114 22.4965C9.67618 22.471 10.058 22.2986 10.345 22.0117L11.6667 20.69V26.6667C11.6667 27.1087 11.8423 27.5326 12.1548 27.8452C12.4674 28.1577 12.8913 28.3333 13.3333 28.3333C13.7754 28.3333 14.1993 28.1577 14.5118 27.8452C14.8244 27.5326 15 27.1087 15 26.6667V20.6917L16.3217 22.0117C16.636 22.3153 17.057 22.4833 17.494 22.4795C17.931 22.4757 18.349 22.3004 18.658 21.9914C18.967 21.6824 19.1423 21.2643 19.1461 20.8273C19.1499 20.3903 18.9819 19.9693 18.6783 19.655L14.5117 15.4883L14.375 15.3667L14.2017 15.2433L14.0383 15.1567L13.855 15.0833L13.6683 15.0333L13.4583 15.005L13.3333 15Z" fill="#BFBFBF" />
    </svg>
);

// Icône trois points pour historique
const ThreeDotsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14095)">
            <path d="M11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 19C11 19.2652 11.1054 19.5196 11.2929 19.7071C11.4804 19.8946 11.7348 20 12 20C12.2652 20 12.5196 19.8946 12.7071 19.7071C12.8946 19.5196 13 19.2652 13 19C13 18.7348 12.8946 18.4804 12.7071 18.2929C12.5196 18.1054 12.2652 18 12 18C11.7348 18 11.4804 18.1054 11.2929 18.2929C11.1054 18.4804 11 18.7348 11 19Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 5C11 5.26522 11.1054 5.51957 11.2929 5.70711C11.4804 5.89464 11.7348 6 12 6C12.2652 6 12.5196 5.89464 12.7071 5.70711C12.8946 5.51957 13 5.26522 13 5C13 4.73478 12.8946 4.48043 12.7071 4.29289C12.5196 4.10536 12.2652 4 12 4C11.7348 4 11.4804 4.10536 11.2929 4.29289C11.1054 4.48043 11 4.73478 11 5Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1648_14095">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône info bleue pour "Documents de l'agent"
const InfoIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_13050)">
            <path d="M3 12C3 13.1819 3.23279 14.3522 3.68508 15.4442C4.13738 16.5361 4.80031 17.5282 5.63604 18.364C6.47177 19.1997 7.46392 19.8626 8.55585 20.3149C9.64778 20.7672 10.8181 21 12 21C13.1819 21 14.3522 20.7672 15.4442 20.3149C16.5361 19.8626 17.5282 19.1997 18.364 18.364C19.1997 17.5282 19.8626 16.5361 20.3149 15.4442C20.7672 14.3522 21 13.1819 21 12C21 9.61305 20.0518 7.32387 18.364 5.63604C16.6761 3.94821 14.3869 3 12 3C9.61305 3 7.32387 3.94821 5.63604 5.63604C3.94821 7.32387 3 9.61305 3 12Z" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 9H12.01" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 12H12V16H13" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1648_13050">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône d'alerte de suppression
const DeleteAlertIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none">
        <g clipPath="url(#clip0_1703_10845)">
            <path d="M16 2.6665C23.3646 2.6665 29.3333 8.63518 29.3333 15.9998C29.3367 19.5004 27.9626 22.8617 25.5084 25.3579C23.0542 27.8542 19.7167 29.2851 16.2166 29.3419C12.7164 29.3985 9.33432 28.0765 6.80052 25.661C4.26672 23.2456 2.7845 19.9306 2.67386 16.4317L2.66666 15.9998L2.67252 15.6264C2.86986 8.43576 8.76056 2.6665 16 2.6665ZM16.0138 19.9998L15.8446 20.0091C15.5205 20.0476 15.2218 20.2037 15.005 20.4477C14.7884 20.6917 14.6686 21.0067 14.6686 21.333C14.6686 21.6594 14.7884 21.9744 15.005 22.2184C15.2218 22.4624 15.5205 22.6185 15.8446 22.6571L16 22.6665L16.1698 22.6571C16.4939 22.6185 16.7926 22.4624 17.0093 22.2184C17.2261 21.9744 17.3459 21.6594 17.3457 21.333C17.3457 21.0067 17.2261 21.6917 17.0093 21.4477C16.7926 21.2037 16.4939 21.0476 16.1698 21.0091L16.0138 19.9998ZM16 9.33301C15.6739 9.33315 15.3587 9.4531 15.1147 9.67001C14.8707 9.88693 14.7147 10.1861 14.6766 10.5104L14.6672 10.6663V15.9998L14.6766 16.1558C14.7151 16.4799 14.8712 16.7786 15.1152 16.9954C15.3592 17.2122 15.6742 17.332 16.0006 17.332C16.3271 17.332 16.6421 17.2122 16.8861 16.9954C17.1301 16.7786 17.2862 16.4799 17.3246 16.1558L17.334 15.9998V10.6663L17.3246 10.5104C17.2871 10.1861 17.1304 9.88693 16.8863 9.67001C16.6423 9.4531 16.3271 9.33315 16 9.33301Z" fill="#D02B23" />
        </g>
        <defs>
            <clipPath id="clip0_1703_10845">
                <rect width="32" height="32" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône de fichier SVG
const FileIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">
        <g clipPath="url(#clip0_1648_13072)">
            <path d="M20.0001 3.3335L20.1951 3.34516C20.5671 3.38904 20.9135 3.55696 21.1784 3.82185C21.4433 4.08673 21.6112 4.43313 21.6551 4.80516L21.6667 5.00016V11.6668L21.6751 11.9168C21.7347 12.7104 22.0763 13.4565 22.6382 14.0202C23.2 14.5839 23.945 14.9279 24.7384 14.9902L25.0001 15.0002H31.6667L31.8617 15.0118C32.2338 15.0557 32.5802 15.2236 32.8451 15.4885C33.1099 15.7534 33.2779 16.0998 33.3217 16.4718L33.3334 16.6668V31.6668C33.3335 32.9422 32.8462 34.1694 31.9713 35.0973C31.0963 36.0252 29.8999 36.5837 28.6267 36.6585L28.3334 36.6668H11.6667C10.3914 36.6669 9.16422 36.1796 8.23631 35.3047C7.3084 34.4298 6.7499 33.2333 6.67508 31.9602L6.66675 31.6668V8.3335C6.66668 7.05814 7.15396 5.83097 8.02889 4.90306C8.90382 3.97515 10.1003 3.41665 11.3734 3.34183L11.6667 3.3335H20.0001ZM26.1784 20.4885C25.8659 20.176 25.442 20.0005 25.0001 20.0005C24.5581 20.0005 24.1343 20.176 23.8217 20.4885L18.3334 25.9752L16.1784 23.8218C16.0247 23.6626 15.8408 23.5357 15.6374 23.4483C15.4341 23.361 15.2154 23.315 14.9941 23.3131C14.7728 23.3112 14.5533 23.3533 14.3485 23.4371C14.1437 23.5209 13.9576 23.6447 13.8011 23.8012C13.6446 23.9577 13.5208 24.1437 13.437 24.3486C13.3532 24.5534 13.3111 24.7729 13.313 24.9942C13.3149 25.2155 13.3609 25.4342 13.4482 25.6375C13.5356 25.8408 13.6626 26.0247 13.8217 26.1785L17.1551 29.5118C17.4676 29.8243 17.8915 29.9998 18.3334 29.9998C18.7754 29.9998 19.1992 29.8243 19.5117 29.5118L26.1784 22.8452C26.4909 22.5326 26.6664 22.1088 26.6664 21.6668C26.6664 21.2249 26.4909 20.801 26.1784 20.4885ZM25.0001 4.9985L31.6667 11.6668H25.0001V4.9985Z" fill="#89D285" />
        </g>
        <defs>
            <clipPath id="clip0_1648_13072">
                <rect width="40" height="40" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône X SVG
const XIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1920_8992)">
            <path d="M12 2C17.523 2 22 6.477 22 12C22 17.523 17.523 22 12 22C6.477 22 2 17.523 2 12C2 6.477 6.477 2 12 2ZM15.6 7.2C15.4949 7.12121 15.3754 7.06388 15.2482 7.03129C15.121 6.99869 14.9886 6.99148 14.8586 7.01005C14.7286 7.02862 14.6035 7.07262 14.4905 7.13953C14.3775 7.20643 14.2788 7.29494 14.2 7.4L12 10.333L9.8 7.4C9.72121 7.29494 9.62249 7.20643 9.50949 7.13953C9.39649 7.07262 9.27142 7.02862 9.14142 7.01005C9.01142 6.99148 8.87903 6.99869 8.75182 7.03129C8.62461 7.06388 8.50506 7.12121 8.4 7.2C8.29494 7.27879 8.20643 7.37751 8.13953 7.49051C8.07262 7.60351 8.02862 7.72858 8.01005 7.85858C7.99148 7.98858 7.99869 8.12097 8.03129 8.24818C8.06388 8.37539 8.12121 8.49494 8.2 8.6L10.75 12L8.2 15.4C8.04087 15.6122 7.97254 15.8789 8.01005 16.1414C8.04756 16.404 8.18783 16.6409 8.4 16.8C8.61217 16.9591 8.87887 17.0275 9.14142 16.99C9.40397 16.9524 9.64087 16.8122 9.8 16.6L12 13.667L14.2 16.6C14.3591 16.8122 14.596 16.9524 14.8586 16.99C15.1211 17.0275 15.3878 16.9591 15.6 16.8C15.8122 16.6409 15.9524 16.404 15.9899 16.1414C16.0275 15.8789 15.9591 15.6122 15.8 15.4L13.25 12L15.8 8.6C15.8788 8.49494 15.9361 8.37539 15.9687 8.24818C16.0013 8.12097 16.0085 7.98858 15.9899 7.85858C15.9714 7.72858 15.9274 7.60351 15.8605 7.49051C15.7936 7.37751 15.7051 7.27879 15.6 7.2Z" fill="#262626" />
        </g>
        <defs>
            <clipPath id="clip0_1920_8992">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Icône File upload SVG
const FileUploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
        <g clipPath="url(#clip0_1920_8985)">
            <path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF" />
            <path d="M23.75 8.74978H18.75L18.7488 3.74854L23.75 8.74978Z" fill="#BFBFBF" />
        </g>
        <defs>
            <clipPath id="clip0_1920_8985">
                <rect width="30" height="30" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

const BankAgentChat: React.FC = () => {
    // Auth
    const { userId, isAuthenticated } = useKeycloakUser();

    const navigate = useNavigate();

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [showDocuments, setShowDocuments] = useState(false);
    const [ragDocuments, setRagDocuments] = useState<RagDocument[]>([]);
    const [loadingDocuments, setLoadingDocuments] = useState(false);
    const [uploadingDocument, setUploadingDocument] = useState(false);
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [showDeleteAlert, setShowDeleteAlert] = useState(false);
    const [documentToDelete, setDocumentToDelete] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["Aujourd'hui"]));
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);
    const [showOCRScanner, setShowOCRScanner] = useState(false);
    const [scannedData, setScannedData] = useState<IdentityCardData | null>(null);
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);
    const [showPlusMenu, setShowPlusMenu] = useState(false);
    const [showLiveTracking, setShowLiveTracking] = useState(false);

    // État pour la photo de profil de l'utilisateur
    const [userProfile, setUserProfile] = useState<{
        firstName?: string;
        lastName?: string;
    }>({});
    // keep simple string state for image (same pattern as Sidebar)
    const [profileImage, setProfileImage] = useState<string | null>(null);

    // État pour la langue actuelle
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const ragFileInputRef = useRef<HTMLInputElement>(null);
    const [downloadingFiles, setDownloadingFiles] = useState<Set<string>>(new Set());
    const [downloadedFiles, setDownloadedFiles] = useState<Set<string>>(new Set());
    const [emailDraftEdits, setEmailDraftEdits] = useState<Record<number, EditableEmailDraft>>({});
    const plusMenuRef = useRef<HTMLDivElement>(null); // Référence pour le menu "+"

    // Traductions pour chaque langue
    const translations = {
        'Français': {
            loading: "Chargement...",
            history: "Historique",
            searchPlaceholder: "Rechercher une conversation...",
            newConversation: "Nouvelle conversation",
            today: "Aujourd'hui",
            yesterday: "Hier",
            thisWeek: "Cette semaine",
            lastWeek: "Semaine dernière",
            thisMonth: "Ce mois-ci",
            lastMonth: "Mois dernier",
            older: "Plus ancien",
            noConversations: "Aucune conversation trouvée !",
            startConversation: "Démarrez votre première conversation<br />dans le panneau de droite.",
            deleteAllConversations: "Supprimer toutes les conversations",
            agentDocuments: "Documents de l'agent",
            dropFiles: "Glissez vos fichiers ici ou cliquez pour parcourir",
            pdfOnly: "Format .PDF uniquement",
            documentsCount: (count: number) => `${count} document${count !== 1 ? 's' : ''}`,
            noDocuments: "Aucun document trouvé !",
            uploadFirst: "Téléchargez votre premier document<br />en utilisant la zone ci-dessus.",
            aboutRag: "À propos de l'analyse sécurisée (RAG)",
            ragDescription: "L'agent analyse vos documents pour enrichir sa base de connaissances et garantir des réponses précises, basées exclusivement sur vos fichiers.",
            deleteDocument: "Supprimer le document ?",
            deleteConfirm: "Cette action est définitive. Vous ne pourrez pas récupérer ce document.",
            cancel: "Annuler",
            delete: "Supprimer",
            welcomeMessage: "Bonjour ! 👋 Comment puis-je vous aider aujourd'hui ? Envoyez-moi vos questions ou documents pour commencer !",
            placeholder: "Poser votre question bancaire ici...",
            uploadError: "Seuls les fichiers PDF sont acceptés",
            uploadSuccess: "uploadé avec succès",
            deleteSuccess: "supprimé",
            errorLoading: "Impossible de charger les documents",
            errorDeleting: "Erreur lors de la suppression",
            deleteConversation: "Voulez-vous vraiment supprimer cette conversation ?",
            agentTitle: "Agent Bancaire",
            ragActive: "RAG actif",
            downloadDiscussion: "Télécharger",
            downloadEmpty: "Aucun message à télécharger",
            downloadFilename: "discussion-bancaire",
            manageDocuments: "Gérer les documents",
            thinking: "Analyse de votre demande...",
            processing: "Traitement en cours...",
            preparing: "Je prépare ma réponse",
            fileProcessing: "Votre fichier est en cours de traitement",
            download: "Télécharger",
            downloaded: "Téléchargé",
            downloadError: "Échec du téléchargement",
            file: "Fichier",
            upload: "Uploader",
            edit: "Modifier",
            chat: "Conversation",
            noTitle: "Conversation sans titre",
            loadError: "Impossible de charger l'historique",
            startNewConversation: "Créons une nouvelle conversation pour commencer.",
            error: "Erreur",
            serviceUnavailable: "Service temporairement indisponible. Veuillez réessayer.",
            conversationNotFound: "Conversation introuvable",
            deleteError: "Erreur suppression",
            updateError: "Erreur mise à jour",
            noDescription: "Aucune description disponible.",
            formatAccepted: "Formats de fichier acceptés : .doc, .docx",
            quickMenu: "Menu rapide",
            attachFile: "Attacher un fichier",
            sendMessage: "Envoyer le message",
            removeFile: "Supprimer le fichier",
            docUploadError: "❌ Seuls les fichiers .doc et .docx sont acceptés.",
            manageDocumentAction: "Gérer les documents",
            scanAction: "Scanner",
            emailPreviewTitle: "Email prêt à envoyer",
            toLabel: "To",
            ccLabel: "CC",
            subjectLabel: "Objet",
            bodyLabel: "Message",
            emailConfirmPrompt: "Souhaitez-vous envoyer cet email ?",
            emailApprove: "Oui",
            emailReject: "Non"
        },
        'English': {
            loading: "Loading...",
            history: "History",
            searchPlaceholder: "Search a conversation...",
            newConversation: "New conversation",
            today: "Today",
            yesterday: "Yesterday",
            thisWeek: "This week",
            lastWeek: "Last week",
            thisMonth: "This month",
            lastMonth: "Last month",
            older: "Older",
            noConversations: "No conversations found!",
            startConversation: "Start your first conversation<br />in the right panel.",
            deleteAllConversations: "Delete all conversations",
            agentDocuments: "Agent documents",
            dropFiles: "Drag and drop your files here or click to browse",
            pdfOnly: ".PDF format only",
            documentsCount: (count: number) => `${count} document${count !== 1 ? 's' : ''}`,
            noDocuments: "No documents found!",
            uploadFirst: "Upload your first document<br />using the area above.",
            aboutRag: "About secure analysis (RAG)",
            ragDescription: "The agent analyzes your documents to enrich its knowledge base and provide accurate answers, based exclusively on your files.",
            deleteDocument: "Delete document?",
            deleteConfirm: "This action is permanent. You won't be able to recover this document.",
            cancel: "Cancel",
            delete: "Delete",
            welcomeMessage: "Hello! 👋 How can I help you today? Send me your questions or documents to get started!",
            placeholder: "Ask your banking question here...",
            uploadError: "Only PDF files are accepted",
            uploadSuccess: "uploaded successfully",
            deleteSuccess: "deleted",
            errorLoading: "Unable to load documents",
            errorDeleting: "Error while deleting",
            deleteConversation: "Do you really want to delete this conversation?",
            agentTitle: "Banking Agent",
            ragActive: "RAG active",
            downloadDiscussion: "Download",
            downloadEmpty: "Nothing to download yet",
            downloadFilename: "banking-discussion",
            manageDocuments: "Manage documents",
            thinking: "Analyzing your request...",
            processing: "Processing...",
            preparing: "I'm preparing my answer",
            fileProcessing: "Your file is being processed",
            download: "Download",
            downloaded: "Downloaded",
            downloadError: "Download failed",
            file: "File",
            upload: "Upload",
            edit: "Edit",
            chat: "Chat",
            noTitle: "Untitled conversation",
            loadError: "Unable to load history",
            startNewConversation: "Let's create a new conversation to start.",
            error: "Error",
            serviceUnavailable: "Service temporarily unavailable. Please try again.",
            conversationNotFound: "Conversation not found",
            deleteError: "Error deleting",
            updateError: "Error updating",
            noDescription: "No description available.",
            formatAccepted: "Accepted file formats: .doc, .docx",
            quickMenu: "Quick menu",
            attachFile: "Attach a file",
            sendMessage: "Send message",
            removeFile: "Remove file",
            docUploadError: "❌ Only .doc and .docx files are accepted.",
            manageDocumentAction: "Manage documents",
            scanAction: "Scan",
            emailPreviewTitle: "Email ready to send",
            toLabel: "To",
            ccLabel: "CC",
            subjectLabel: "Subject",
            bodyLabel: "Body",
            emailConfirmPrompt: "Do you want me to send this email?",
            emailApprove: "Yes",
            emailReject: "No"
        },
        'Espagnol': {
            loading: "Cargando...",
            history: "Historial",
            searchPlaceholder: "Buscar una conversación...",
            newConversation: "Nueva conversación",
            today: "Hoy",
            yesterday: "Ayer",
            thisWeek: "Esta semana",
            lastWeek: "La semana pasada",
            thisMonth: "Este mes",
            lastMonth: "Mes pasado",
            older: "Más antiguo",
            noConversations: "¡No se encontraron conversaciones!",
            startConversation: "Comience su primera conversación<br />en el panel derecho.",
            deleteAllConversations: "Eliminar todas las conversaciones",
            agentDocuments: "Documentos del agente",
            dropFiles: "Arrastre y suelte sus archivos aquí o haga clic para navegar",
            pdfOnly: "Solo formato .PDF",
            documentsCount: (count: number) => `${count} documento${count !== 1 ? 's' : ''}`,
            noDocuments: "¡No se encontraron documentos!",
            uploadFirst: "Suba su primer documento<br />usando el área de arriba.",
            aboutRag: "Sobre análisis seguro (RAG)",
            ragDescription: "El agente analiza sus documentos para enriquecer su base de conocimientos y proporcionar respuestas precisas, basadas exclusivamente en sus archivos.",
            deleteDocument: "¿Eliminar documento?",
            deleteConfirm: "Esta acción es permanente. No podrá recuperar este documento.",
            cancel: "Cancelar",
            delete: "Eliminar",
            welcomeMessage: "¡Hola! 👋 ¿Cómo puedo ayudarte hoy? ¡Envíame tus preguntas o documentos para comenzar!",
            placeholder: "Haga su pregunta bancaria aquí...",
            uploadError: "Solo se aceptan archivos PDF",
            uploadSuccess: "subido exitosamente",
            deleteSuccess: "eliminado",
            errorLoading: "No se pueden cargar los documentos",
            errorDeleting: "Error al eliminar",
            deleteConversation: "¿Realmente desea eliminar esta conversación?",
            agentTitle: "Agente Bancario",
            ragActive: "RAG activo",
            downloadDiscussion: "Descargar",
            downloadEmpty: "Nada que descargar aún",
            downloadFilename: "discusion-bancaria",
            manageDocuments: "Gestionar documentos",
            thinking: "Analizando su solicitud...",
            processing: "Procesando...",
            preparing: "Estoy preparando mi respuesta",
            fileProcessing: "Su archivo está siendo procesado",
            download: "Descargar",
            downloaded: "Descargado",
            downloadError: "Error al descargar",
            file: "Archivo",
            upload: "Subir",
            edit: "Editar",
            chat: "Chat",
            noTitle: "Conversación sin título",
            loadError: "No se puede cargar el historial",
            startNewConversation: "Creemos una nueva conversación para comenzar.",
            error: "Error",
            serviceUnavailable: "Servicio temporalmente no disponible. Por favor, intente nuevamente.",
            conversationNotFound: "Conversación no encontrada",
            deleteError: "Error al eliminar",
            updateError: "Error al actualizar",
            noDescription: "No hay descripción disponible.",
            formatAccepted: "Formatos de archivo aceptados: .doc, .docx",
            quickMenu: "Menú rápido",
            attachFile: "Adjuntar archivo",
            sendMessage: "Enviar mensaje",
            removeFile: "Eliminar archivo",
            docUploadError: "❌ Solo se aceptan archivos .doc y .docx.",
            manageDocumentAction: "Gestionar documentos",
            scanAction: "Escanear",
            emailPreviewTitle: "Correo listo para enviar",
            toLabel: "To",
            ccLabel: "CC",
            subjectLabel: "Asunto",
            bodyLabel: "Mensaje",
            emailConfirmPrompt: "¿Desea que envíe este correo?",
            emailApprove: "Sí",
            emailReject: "No"
        },
        'Deutsch': {
            loading: "Lädt...",
            history: "Verlauf",
            searchPlaceholder: "Konversation suchen...",
            newConversation: "Neue Konversation",
            today: "Heute",
            yesterday: "Gestern",
            thisWeek: "Diese Woche",
            lastWeek: "Letzte Woche",
            thisMonth: "Dieser Monat",
            lastMonth: "Letzter Monat",
            older: "Älter",
            noConversations: "Keine Konversationen gefunden!",
            startConversation: "Starten Sie Ihre erste Konversation<br />im rechten Bereich.",
            deleteAllConversations: "Alle Konversationen löschen",
            agentDocuments: "Agent-Dokumente",
            dropFiles: "Ziehen Sie Ihre Dateien hierher oder klicken Sie zum Durchsuchen",
            pdfOnly: "Nur .PDF-Format",
            documentsCount: (count: number) => `${count} Dokument${count !== 1 ? 'e' : ''}`,
            noDocuments: "Keine Dokumente gefunden!",
            uploadFirst: "Laden Sie Ihr erstes Dokument hoch<br />über den Bereich oben.",
            aboutRag: "Über sichere analyse (RAG)",
            ragDescription: "Der Agent analysiert Ihre Dokumente, um seine Wissensdatenbank zu erweitern und genaue Antworten basierend ausschließlich auf Ihren Dateien zu geben.",
            deleteDocument: "Dokument löschen?",
            deleteConfirm: "Diese Aktion ist dauerhaft. Sie können dieses Dokument nicht wiederherstellen.",
            cancel: "Abbrechen",
            delete: "Löschen",
            welcomeMessage: "Hallo! 👋 Wie kann ich Ihnen heute helfen? Senden Sie mir Ihre Fragen oder Dokumente, um zu beginnen!",
            placeholder: "Stellen Sie Ihre Bankfrage hier...",
            uploadError: "Nur PDF-Dateien werden akzeptiert",
            uploadSuccess: "erfolgreich hochgeladen",
            deleteSuccess: "gelöscht",
            errorLoading: "Dokumente können nicht geladen werden",
            errorDeleting: "Fehler beim Löschen",
            deleteConversation: "Möchten Sie diese Konversation wirklich löschen?",
            agentTitle: "Bank-Agent",
            ragActive: "RAG aktiv",
            downloadDiscussion: "Herunterladen",
            downloadEmpty: "Nichts zum Herunterladen",
            downloadFilename: "bank-konversation",
            manageDocuments: "Dokumente verwalten",
            thinking: "Analyse Ihrer Anfrage...",
            processing: "Verarbeitung...",
            preparing: "Ich bereite meine Antwort vor",
            fileProcessing: "Ihre Datei wird verarbeitet",
            download: "Herunterladen",
            downloaded: "Heruntergeladen",
            downloadError: "Download fehlgeschlagen",
            file: "Datei",
            upload: "Hochladen",
            edit: "Bearbeiten",
            chat: "Chat",
            noTitle: "Unbenannte Konversation",
            loadError: "Verlauf kann nicht geladen werden",
            startNewConversation: "Lassen Sie uns eine neue Konversation beginnen.",
            error: "Fehler",
            serviceUnavailable: "Dienst vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut.",
            conversationNotFound: "Konversation nicht gefunden",
            deleteError: "Fehler beim Löschen",
            updateError: "Fehler beim Aktualisieren",
            noDescription: "Keine Beschreibung verfügbar.",
            formatAccepted: "Akzeptierte Dateiformate: .doc, .docx",
            quickMenu: "Schnellmenü",
            attachFile: "Datei anhängen",
            sendMessage: "Nachricht senden",
            removeFile: "Datei entfernen",
            docUploadError: "❌ Nur .doc- und .docx-Dateien sind erlaubt.",
            manageDocumentAction: "Dokumente verwalten",
            scanAction: "Scannen",
            emailPreviewTitle: "E-Mail bereit zum Senden",
            toLabel: "To",
            ccLabel: "CC",
            subjectLabel: "Betreff",
            bodyLabel: "Nachricht",
            emailConfirmPrompt: "Möchten Sie, dass ich diese E-Mail sende?",
            emailApprove: "Ja",
            emailReject: "Nein"
        }
    };

    // Fonction pour obtenir les traductions
    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    // ── Download discussion as PDF ───────────────────────────────────────
    // Clones the live `.bank-messages-container` (where ReactMarkdown has
    // already rendered headings, lists, tables, code blocks, …) and feeds
    // it to html2pdf, so the export is faithful to what the user sees.
    const handleDownloadDiscussion = async () => {
        const realMessages = messages.filter(
            m => !(m.role === "assistant" && m.content === t.welcomeMessage)
        );
        if (realMessages.length === 0) {
            window.alert(t.downloadEmpty);
            return;
        }

        const original = document.querySelector(".bank-messages-container");
        if (!original) {
            window.alert("Messages not found");
            return;
        }

        const userName =
            [userProfile.firstName, userProfile.lastName].filter(Boolean).join(" ") || "User";

        const now = new Date();
        const locale =
            currentLanguage === "English" ? "en-US"
            : currentLanguage === "Espagnol" ? "es-ES"
            : currentLanguage === "Deutsch" ? "de-DE"
            : "fr-FR";
        const dateStr = now.toLocaleDateString(locale, {
            day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
        });

        // Force light mode globally during capture so html2canvas resolves
        // CSS variables to light values (matches ChatInterface approach).
        const htmlEl = document.documentElement;
        const savedTheme = htmlEl.getAttribute("data-theme");
        const savedBodyClass = document.body.className;
        htmlEl.setAttribute("data-theme", "light");
        document.body.classList.remove("dark");

        // Load Syne for the title
        const fontLink = document.createElement("link");
        fontLink.href = "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&display=swap";
        fontLink.rel = "stylesheet";
        document.head.appendChild(fontLink);
        await new Promise(r => setTimeout(r, 400));

        // Clone the messages container
        const clone = original.cloneNode(true) as HTMLElement;

        // Drop the welcome bubble (first assistant message, generic)
        const firstWrapper = clone.querySelector(".bank-message-wrapper");
        if (firstWrapper && realMessages.length < messages.length) {
            firstWrapper.remove();
        }

        // Strip animations, transforms, transitions, streaming cursors, scrollbars
        clone.querySelectorAll("*").forEach(el => {
            const e = el as HTMLElement;
            e.style.animation = "none";
            e.style.transition = "none";
            e.style.transform = "none";
        });
        clone.querySelectorAll(".streaming-cursor, .bank-stop-button, .bank-message-actions, button[type='button']").forEach(el => el.remove());

        // Container becomes a static document
        clone.style.height = "auto";
        clone.style.maxHeight = "none";
        clone.style.overflow = "visible";
        clone.style.padding = "0";
        clone.style.background = "#ffffff";
        clone.style.color = "#1f2937";
        clone.setAttribute("data-theme", "light");

        // Force light backgrounds on dark-mode bubbles
        clone.querySelectorAll<HTMLElement>(".bank-user-message-bubble, .bank-assistant-message-bubble, .bank-user-message-content, .bank-assistant-content").forEach(e => {
            e.style.color = "#1f2937";
        });

        // Build the wrapper (cover header + messages + footer)
        const wrapper = document.createElement("div");
        wrapper.style.padding = "24px 28px 32px";
        wrapper.style.fontFamily = "'Inter', 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        wrapper.style.color = "#1f2937";
        wrapper.style.background = "#ffffff";
        wrapper.style.maxWidth = "820px";
        wrapper.style.boxSizing = "border-box";

        const header = document.createElement("div");
        header.style.borderBottom = "2px solid var(--brand-primary, #C43A92)";
        header.style.paddingBottom = "12px";
        header.style.marginBottom = "20px";
        header.style.pageBreakInside = "avoid";
        header.innerHTML = `
            <div style="font-family:'Syne','Inter',sans-serif;font-weight:800;font-size:22px;letter-spacing:-.5px;color:#0f172a;">
                ${t.agentTitle}
            </div>
            <div style="font-size:11.5px;color:#64748b;margin-top:6px;">
                ${dateStr} · ${realMessages.length} message${realMessages.length > 1 ? "s" : ""} · ${userName}
            </div>
        `;
        wrapper.appendChild(header);
        wrapper.appendChild(clone);

        const footer = document.createElement("div");
        footer.style.marginTop = "28px";
        footer.style.paddingTop = "10px";
        footer.style.borderTop = "1px solid #e5e7eb";
        footer.style.textAlign = "center";
        footer.style.fontSize = "10px";
        footer.style.color = "#9ca3af";
        footer.style.pageBreakInside = "avoid";
        footer.textContent = `© ${now.getFullYear()} MindState AI — Intelligo! The Agentic AI Platform`;
        wrapper.appendChild(footer);

        // Render off-screen
        const off = document.createElement("div");
        off.style.position = "fixed";
        off.style.left = "-99999px";
        off.style.top = "0";
        off.style.background = "#ffffff";
        off.appendChild(wrapper);
        document.body.appendChild(off);

        try {
            const opt: any = {
                margin: [14, 12, 18, 12],
                filename: `${t.downloadFilename}-${(conversationId || "session").slice(0, 8)}.pdf`,
                image: { type: "jpeg", quality: 0.98 },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    logging: false,
                    backgroundColor: "#ffffff",
                    windowWidth: 900,
                },
                jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
                pagebreak: {
                    mode: ["css", "legacy"],
                    avoid: [
                        ".bank-message-wrapper",
                        ".bank-message-content",
                        ".bank-user-message-bubble",
                        ".bank-assistant-message-bubble",
                        "table", "tr",
                        "pre", "code",
                        "img", "svg",
                        "h1", "h2", "h3", "h4", "li",
                    ],
                },
            };

            const worker = html2pdf().set(opt).from(wrapper);
            await worker.toPdf().get("pdf").then((pdf: any) => {
                const totalPages = pdf.internal.getNumberOfPages();
                const pageWidth = pdf.internal.pageSize.getWidth();
                const pageHeight = pdf.internal.pageSize.getHeight();
                for (let i = 1; i <= totalPages; i++) {
                    pdf.setPage(i);
                    pdf.setFontSize(9);
                    pdf.setTextColor(156, 163, 175);
                    pdf.text(`${i} / ${totalPages}`, pageWidth / 2, pageHeight - 8, { align: "center" });
                    pdf.setFontSize(8);
                    pdf.text("Intelligo! by MindState AI", 12, pageHeight - 8);
                }
            }).save();
        } catch (err) {
            console.error("[BankChat] PDF generation failed", err);
            window.alert("PDF generation failed");
        } finally {
            document.body.removeChild(off);
            fontLink.remove();
            if (savedTheme) htmlEl.setAttribute("data-theme", savedTheme);
            else htmlEl.removeAttribute("data-theme");
            document.body.className = savedBodyClass;
        }
    };

    useEffect(() => {
        if (messages.length === 0) {
            setMessages([
                {
                    role: "assistant",
                    content: t.welcomeMessage,
                    timestamp: new Date(),
                },
            ]);
        }
    }, [messages.length, t.welcomeMessage]);

    useEffect(() => {
        setEmailDraftEdits({});
    }, [conversationId]);

    // Fonction helper pour obtenir les initiales
    const getInitialsFromName = () => {
        if (!userProfile.firstName && !userProfile.lastName) return 'U';
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase() || 'U';
    };

    // Effet pour fermer le menu "+" quand on clique en dehors
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (plusMenuRef.current && !plusMenuRef.current.contains(event.target as Node)) {
                setShowPlusMenu(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
            // Mettre à jour expandedGroups avec la nouvelle traduction de "Aujourd'hui"
            setExpandedGroups(new Set([translations[lang as keyof typeof translations]?.today || "Aujourd'hui"]));
        };

        window.addEventListener('storage', handleStorageChange);

        // Vérifier régulièrement les changements
        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
                setExpandedGroups(new Set([translations[lang as keyof typeof translations]?.today || "Aujourd'hui"]));
            }
        }, 500);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    useEffect(() => {
        loadConversationsFromServer();
    }, [userId, currentLanguage]);

    useEffect(() => {
        const scrollToBottom = () => {
            const messagesContainer = document.querySelector('.bank-messages-container');
            if (messagesContainer) {
                if (streaming || uploading) {
                    messagesContainer.scrollTop = messagesContainer.scrollHeight;
                }
                else {
                    const isAtBottom =
                        Math.abs(messagesContainer.scrollHeight - messagesContainer.scrollTop - messagesContainer.clientHeight) < 100;

                    if (isAtBottom) {
                        messagesContainer.scrollTop = messagesContainer.scrollHeight;
                    }
                }
            }
        };

        const timeoutId = setTimeout(scrollToBottom, 50);

        let intervalId: ReturnType<typeof setInterval> | undefined;
        if (streaming) {
            intervalId = setInterval(scrollToBottom, 300);
        }

        return () => {
            clearTimeout(timeoutId);
            if (intervalId !== undefined) clearInterval(intervalId);
        };
    }, [messages, streaming, uploading]); // Déclenché sur ces changements

    useEffect(() => {
        if (showDocuments) {
            loadRagDocuments();
        }
    }, [showDocuments]);

    // Charger le profil utilisateur
    useEffect(() => {
        const loadUserProfile = async () => {
            if (!userId) return;
            try {
                const data = await getUser(userId);
                setUserProfile({
                    firstName: data.first_name,
                    lastName: data.last_name,
                });
                // set a simple image string to keep logic consistent with Sidebar
                setProfileImage((data as any).profile_image_url || null);
            } catch (err) {
                console.error("Erreur chargement profil:", err);
            }
        };

        loadUserProfile();
    }, [userId]);


    const groupSessionsByDate = (sessions: SessionInfo[]) => {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const thisWeekStart = new Date(today);
        thisWeekStart.setDate(today.getDate() - today.getDay());

        const lastWeekStart = new Date(thisWeekStart);
        lastWeekStart.setDate(thisWeekStart.getDate() - 7);

        const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        const groups: { [key: string]: SessionInfo[] } = {
            [t.today]: [],
            [t.yesterday]: [],
            [t.thisWeek]: [],
            [t.lastWeek]: [],
            [t.thisMonth]: [],
            [t.lastMonth]: [],
            [t.older]: []
        };

        sessions.forEach(session => {
            const sessionDate = new Date(session.lastActivity);
            const sessionDateOnly = new Date(sessionDate.getFullYear(), sessionDate.getMonth(), sessionDate.getDate());

            if (sessionDateOnly.getTime() === today.getTime()) {
                groups[t.today].push(session);
            } else if (sessionDateOnly.getTime() === yesterday.getTime()) {
                groups[t.yesterday].push(session);
            } else if (sessionDate >= thisWeekStart && sessionDate < today) {
                groups[t.thisWeek].push(session);
            } else if (sessionDate >= lastWeekStart && sessionDate < thisWeekStart) {
                groups[t.lastWeek].push(session);
            } else if (sessionDate >= thisMonthStart && sessionDate < thisWeekStart) {
                groups[t.thisMonth].push(session);
            } else if (sessionDate >= lastMonthStart && sessionDate < thisMonthStart) {
                groups[t.lastMonth].push(session);
            } else {
                groups[t.older].push(session);
            }
        });

        // Remove empty groups
        return Object.entries(groups).filter(([_, sessions]) => sessions.length > 0);
    };

    // V2: Load conversations from server instead of localStorage
    const loadConversationsFromServer = async () => {
        if (!userId) return;

        try {
            const response = await listConversations(userId);
            const serverSessions: SessionInfo[] = response.conversations.map((c: any) => ({
                id: c.id,
                title: c.title || t.noTitle,
                preview: "",
                lastActivity: c.updated_at || c.created_at,
                messageCount: 0
            }));
            setSessions(serverSessions);
        } catch (error) {
            console.log("Erreur chargement conversations:", error);
        }
    };

    const loadRagDocuments = async () => {
        setLoadingDocuments(true);
        try {
            const docs = await listRagDocuments();
            setRagDocuments(docs);
        } catch (error: any) {
            console.error("Erreur chargement documents RAG:", error);
            showNotification("error", t.errorLoading);
        } finally {
            setLoadingDocuments(false);
        }
    };

    const showNotification = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };
    const handleOCRScanComplete = (data: IdentityCardData) => {
        setScannedData(data);

        // Notification
        showNotification("success", `Carte de ${data.firstName} ${data.lastName} scannée avec succès !`);

        // Formater les données pour le chat
        const formattedData = `
    Données carte d'identité scannée :
    • Nom : ${data.lastName} ${data.firstName}
    • Date de naissance : ${data.birthDate}
    • N° carte : ${data.cardNumber}
    • Nationalité : ${data.nationality}
    ${data.address ? `• Adresse : ${data.address}` : ''}
    `.trim();

        // Mettre dans l'input
        setInput(formattedData);

        // Fermer le scanner
        setShowOCRScanner(false);
    };

    const toggleGroup = (groupName: string) => {
        setExpandedGroups(prev => {
            const newSet = new Set(prev);
            if (newSet.has(groupName)) {
                newSet.delete(groupName);
            } else {
                newSet.add(groupName);
            }
            return newSet;
        });
    };

    const filterSessions = (sessions: SessionInfo[]) => {
        if (!searchQuery.trim()) return sessions;

        const query = searchQuery.toLowerCase();
        return sessions.filter(session =>
            session.title.toLowerCase().includes(query) ||
            session.preview.toLowerCase().includes(query)
        );
    };

    const createNewSession = async () => {
        setShowDocuments(false);
        setShowHistorySidebar(false);
        setShowPlusMenu(false);
        setConversationId(null);
        setMessages([
            {
                role: "assistant",
                content: t.welcomeMessage,
                timestamp: new Date(),
            }
        ]);
        // Refresh conversation list from server
        if (userId) {
            try {
                const response = await listConversations(userId);
                const serverSessions: SessionInfo[] = response.conversations.map((c: any) => ({
                    id: c.id,
                    title: c.title || t.noTitle,
                    preview: "",
                    lastActivity: c.updated_at || c.created_at,
                    messageCount: 0
                }));
                setSessions(serverSessions);
            } catch (e) {
                console.log("Could not refresh conversations:", e);
            }
        }
    };

    const loadSession = async (conversationIdToLoad: string) => {
        if (conversationIdToLoad === "new") {
            await createNewSession();
            return;
        }

        if (!userId) return;

        setShowDocuments(false);
        setShowHistorySidebar(false);
        setShowPlusMenu(false);

        setLoadingHistory(true);

        try {
            const history = await getConversationMessages(conversationIdToLoad, userId);

            if (history.messages && history.messages.length > 0) {
                const formattedMessages: Message[] = history.messages.map((msg: any) => ({
                    role: msg.role as "user" | "assistant",
                    content: msg.content,
                    ...(msg.file && {
                        file: {
                            name: msg.file.name,
                            size: msg.file.size,
                        }
                    }),
                    timestamp: new Date(),
                }));
                setMessages(formattedMessages);
            } else {
                setMessages([
                    {
                        role: "assistant",
                        content: t.welcomeMessage,
                        timestamp: new Date(),
                    }
                ]);
            }

            setConversationId(conversationIdToLoad);
        } catch (error: any) {
            console.log("Erreur chargement historique:", error);
            setMessages([{
                role: "assistant",
                content: `⚠️ ${t.conversationNotFound}\n\n${t.startNewConversation}`,
                timestamp: new Date(),
            }]);
            setConversationId(null);
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (conversationIdToDelete: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (!window.confirm(t.deleteConversation)) {
            return;
        }

        if (!userId) return;

        try {
            await deleteConversation(conversationIdToDelete, userId);
            // Refresh list from server
            const response = await listConversations(userId);
            const serverSessions: SessionInfo[] = response.conversations.map((c: any) => ({
                id: c.id,
                title: c.title || t.noTitle,
                preview: "",
                lastActivity: c.updated_at || c.created_at,
                messageCount: 0
            }));
            setSessions(serverSessions);
        } catch (e) {
            console.warn("Delete failed:", e);
        }

        if (conversationId === conversationIdToDelete) {
            setConversationId(null);
            setMessages([
                {
                    role: "assistant",
                    content: t.welcomeMessage,
                    timestamp: new Date(),
                }
            ]);
        }
    };

    const deleteAllConversations = async () => {
        if (!userId) return;

        try {
            // Supprimer toutes les conversations une par une
            for (const session of sessions) {
                try {
                    await deleteConversation(session.id, userId);
                } catch (e) {
                    console.warn(`Erreur suppression conversation ${session.id}:`, e);
                }
            }

            // Vider la liste locale
            setSessions([]);

            // Si la conversation actuelle fait partie de celles supprimées
            if (conversationId && sessions.some(s => s.id === conversationId)) {
                setConversationId(null);
                setMessages([
                    {
                        role: "assistant",
                        content: t.welcomeMessage,
                        timestamp: new Date(),
                    }
                ]);
            }

            showNotification("success", t.deleteAllConversations);
            setShowHistoryMenu(false);
        } catch (error) {
            console.error("Erreur suppression toutes conversations:", error);
            showNotification("error", t.errorDeleting);
        }
    };

    const sendMessage = async (presetMessage?: string) => {
        const isPresetMessage = typeof presetMessage === "string";
        const userMsg = (isPresetMessage ? presetMessage : input).trim();
        const fileToSend = isPresetMessage ? null : file;

        if ((!userMsg && !fileToSend) || uploading || streaming) return;
        if (!userId) return;
        const userMessage: Message = {
            role: "user",
            content: userMsg,
            file: fileToSend || undefined,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        if (!isPresetMessage) {
            setInput("");
        }
        setStreaming(true);

        if (!isPresetMessage) {
            setFile(null);
        }

        // Créer un message assistant vide pour le streaming
        const assistantMessageId = Date.now(); // ID unique pour le message
        setMessages(prev => [...prev, {
            role: "assistant",
            content: "",
            timestamp: new Date(),
            id: assistantMessageId, // Ajouter un ID pour le retrouver
        }]);

        let streamedText = "";

        try {
            let result;

            // Streaming callback qui met à jour le message assistant
            const onStreamChunk = (chunk: string) => {
                streamedText += chunk;
                // Nettoyer le contenu pour l'affichage
                const displayContent = streamedText.replace(/\[FILE_EDITED:\s*[^\]]+\]/, '').trim();

                // Mettre à jour le dernier message assistant
                setMessages(prev => {
                    const updated = [...prev];
                    const lastAssistantIndex = updated.findIndex(msg =>
                        msg.role === "assistant" && msg.id === assistantMessageId
                    );

                    if (lastAssistantIndex !== -1) {
                        updated[lastAssistantIndex] = {
                            ...updated[lastAssistantIndex],
                            content: displayContent,
                        };
                    }
                    return updated;
                });
            };

            if (!conversationId) {
                result = await startConversation(userId, userMsg, fileToSend, true, onStreamChunk);
                // Set the conversation ID from the response (if available)
                if (result.conversation_id) {
                    setConversationId(result.conversation_id);
                }
            } else {
                result = await continueConversation(conversationId, userId, userMsg, fileToSend, true, onStreamChunk);
            }

            // Handle file download case (non-streaming response)
            if (result.file) {
                const url = window.URL.createObjectURL(result.file);
                // Remplacer le message assistant avec le fichier
                setMessages(prev => {
                    const updated = [...prev];
                    const lastAssistantIndex = updated.findIndex(msg =>
                        msg.role === "assistant" && msg.id === assistantMessageId
                    );

                    if (lastAssistantIndex !== -1) {
                        updated[lastAssistantIndex] = {
                            ...updated[lastAssistantIndex],
                            content: result.response || "Votre document modifié est prêt.",
                            downloadUrl: url,
                            filename: result.filename || "document.docx",
                        };
                    }
                    return updated;
                });
            } else if (result.response && typeof result.response === 'string') {
                // Handle streaming file edit marker
                const match = result.response.match(/\[FILE_EDITED:\s*([^\]]+)\]/);
                if (match) {
                    const filename = match[1].trim();
                    // Ensure we use the valid conversation ID (from result for new convs, or state for existing)
                    const finalConvId = result.conversation_id || conversationId;

                    if (finalConvId) {
                        const downloadUrl = buildApiUrl(`api/bank-agent/v2/chat/${finalConvId}/download?user_id=${userId}`);
                        const cleanResponse = result.response.replace(/\[FILE_EDITED:\s*[^\]]+\]/, '').trim();

                        setMessages(prev => {
                            const updated = [...prev];
                            const lastAssistantIndex = updated.findIndex(msg =>
                                msg.role === "assistant" && msg.id === assistantMessageId
                            );

                            if (lastAssistantIndex !== -1) {
                                updated[lastAssistantIndex] = {
                                    ...updated[lastAssistantIndex],
                                    content: cleanResponse,
                                    downloadUrl: downloadUrl,
                                    filename: filename,
                                };
                            }
                            return updated;
                        });
                    }
                }
            }

            // Rafraîchir la liste des conversations depuis le serveur
            try {
                const response = await listConversations(userId);
                const serverSessions: SessionInfo[] = response.conversations.map((c: any) => ({
                    id: c.id,
                    title: c.title || t.noTitle,
                    preview: "",
                    lastActivity: c.updated_at || c.created_at,
                    messageCount: 0
                }));
                setSessions(serverSessions);
            } catch (e) {
                console.log("Could not refresh conversations:", e);
            }

        } catch (error: any) {
            const errorMsg = error.message || t.serviceUnavailable;
            setMessages(prev => {
                const updated = [...prev];
                const lastAssistantIndex = updated.findIndex(msg =>
                    msg.role === "assistant" && msg.id === assistantMessageId
                );

                if (lastAssistantIndex !== -1) {
                    updated[lastAssistantIndex] = {
                        ...updated[lastAssistantIndex],
                        content: `❌ ${t.error}\n\n${errorMsg}`,
                    };
                }
                return updated;
            });
        } finally {
            setStreaming(false);
        }
    };

    const handleRagFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.type !== "application/pdf") {
            showNotification("error", t.uploadError);
            e.target.value = "";
            return;
        }

        setUploadingDocument(true);
        try {
            await uploadRagDocument(file);
            showNotification("success", `${file.name} ${t.uploadSuccess}`);
            await loadRagDocuments();
        } catch (error: any) {
            showNotification("error", error.message || t.errorDeleting);
        } finally {
            setUploadingDocument(false);
            e.target.value = "";
        }
    };

    const handleDeleteRagDocument = async (filename: string) => {
        setDocumentToDelete(filename);
        setShowDeleteAlert(true);
    };

    const confirmDeleteDocument = async () => {
        if (!documentToDelete) return;

        try {
            const response = await deleteRagDocument(documentToDelete);
            showNotification(
                "success",
                `${documentToDelete} ${t.deleteSuccess} (${response.deleted_vectors || 0} vecteurs supprimés)`
            );
            await loadRagDocuments();
        } catch (error: any) {
            showNotification("error", error.message || t.errorDeleting);
        } finally {
            setShowDeleteAlert(false);
            setDocumentToDelete(null);
        }
    };

    const cancelDeleteDocument = () => {
        setShowDeleteAlert(false);
        setDocumentToDelete(null);
    };

    const formatFileSize = (sizeKb: number) => {
        if (sizeKb < 1024) {
            return `${Math.round(sizeKb)} KB`;
        }
        return `${(sizeKb / 1024).toFixed(1)} MB`;
    };

    const truncateFileName = (filename: string, maxLength: number = 20) => {
        if (filename.length <= maxLength) return filename;
        const extension = filename.split('.').pop();
        const nameWithoutExt = filename.substring(0, filename.lastIndexOf('.'));
        const truncated = nameWithoutExt.substring(0, maxLength - 3 - (extension?.length || 0));
        return `${truncated}...${extension ? `.${extension}` : ''}`;
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            const selectedFile = e.target.files[0];
            const allowed = [
                "application/msword",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ];

            if (!allowed.includes(selectedFile.type)) {
                alert(t.docUploadError);
                e.target.value = "";
                return;
            }

            setFile(selectedFile);
            e.target.value = "";
        }
    };

    const handleDownload = async (url: string, filename: string) => {
        if (downloadingFiles.has(filename)) return;

        setDownloadingFiles(prev => new Set(prev).add(filename));
        setDownloadedFiles(prev => new Set(prev)); // Clear downloaded state

        try {
            console.log("[HandleDownload] Starting download for:", url);
            // Add authentication header for Keycloak
            const headers: HeadersInit = {};
            if (keycloak.authenticated && keycloak.token) {
                console.log("[HandleDownload] Adding Authorization header");
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            } else {
                console.warn("[HandleDownload] No Keycloak token found!", { authenticated: keycloak.authenticated });
            }

            const response = await fetch(url, { headers });

            // Check content type to see if it's JSON (error) or Blob (file)
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
                const json = await response.json();
                throw new Error(json.detail || t.downloadError);
            }

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const blob = await response.blob();
            // Double check blob size - if it's tiny it might be an error we missed
            if (blob.size < 5000) {
                // Try to read as text to see if it makes sense
                const text = await blob.text();
                console.error("[HandleDownload] Potential error file received:", text);
                try {
                    const json = JSON.parse(text);
                    if (json.detail) throw new Error(json.detail);
                } catch (e) {
                    // Not json, check for HTML
                    if (text.includes("<!DOCTYPE html>") || text.includes("<html")) {
                        throw new Error(`Server returned HTML Error (Status: ${response.status})`);
                    }
                }
            }

            const fileUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = fileUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(fileUrl);
            setDownloadedFiles(prev => new Set(prev).add(filename));
        } catch (error: any) {
            console.error("Download error:", error);
            showNotification("error", `${t.error}: ${error.message || t.downloadError}`);
        } finally {
            setDownloadingFiles(prev => {
                const next = new Set(prev);
                next.delete(filename);
                return next;
            });
        }
    };

    const resetFileInput = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setFile(null);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value);
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        }
    };

    const filteredSessions = filterSessions(sessions);
    const groupedSessions = useMemo(() => groupSessionsByDate(filteredSessions), [filteredSessions, t]);

    // Fonction pour afficher le fichier attaché dans les messages (APRÈS envoi)
    const renderFileInMessage = (fileName: string, fileSize: number) => {
        const truncatedName = truncateFileName(fileName, 25);

        return (
            <div className="bank-file-message-container">
                <div className="bank-file-icon-new">
                    <FileUploadIcon />
                </div>
                <div className="bank-file-details-new">
                    <div className="bank-file-name-new">{truncatedName}</div>
                    <div className="bank-file-size-new">{formatFileSize(fileSize / 1024)}</div>
                </div>
            </div>
        );
    };

    const renderAssistantMessageContent = (msg: Message, messageIndex: number) => {
        const emailPreview = parseEmailConfirmationPreview(msg.content);

        if (!emailPreview) {
            return (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                </ReactMarkdown>
            );
        }

        const fallbackDraft = toEditableEmailDraft(emailPreview);
        const draft = emailDraftEdits[messageIndex] || fallbackDraft;

        const updateDraft = (updates: Partial<EditableEmailDraft>) => {
            setEmailDraftEdits(prev => {
                const current = prev[messageIndex] || fallbackDraft;
                return {
                    ...prev,
                    [messageIndex]: {
                        ...current,
                        ...updates
                    }
                };
            });
        };

        const handleApprove = () => {
            const approvalMessage = buildEditedEmailApprovalMessage(draft);
            sendMessage(approvalMessage);
        };
        const canApproveEditedDraft = Boolean(
            draft.to.trim() && draft.subject.trim() && draft.body.trim()
        );

        return (
            <div className="bank-email-preview-card">
                <div className="bank-email-preview-header">
                    <span className="bank-email-preview-badge">Email</span>
                    <span className="bank-email-preview-title">{t.emailPreviewTitle}</span>
                </div>

                <div className="bank-email-preview-content">
                    <div className="bank-email-preview-row">
                        <span className="bank-email-preview-label">{t.toLabel}</span>
                        <input
                            type="text"
                            className="bank-email-preview-input"
                            value={draft.to}
                            onChange={(e) => updateDraft({ to: e.target.value })}
                            placeholder="email@domain.com"
                        />
                    </div>

                    <div className="bank-email-preview-row">
                        <span className="bank-email-preview-label">{t.ccLabel}</span>
                        <input
                            type="text"
                            className="bank-email-preview-input"
                            value={draft.cc}
                            onChange={(e) => updateDraft({ cc: e.target.value })}
                            placeholder="facultatif"
                        />
                    </div>

                    <div className="bank-email-preview-row">
                        <span className="bank-email-preview-label">{t.subjectLabel}</span>
                        <input
                            type="text"
                            className="bank-email-preview-input"
                            value={draft.subject}
                            onChange={(e) => updateDraft({ subject: e.target.value })}
                        />
                    </div>

                    <div className="bank-email-preview-body-block">
                        <div className="bank-email-preview-label">{t.bodyLabel}</div>
                        <textarea
                            className="bank-email-preview-textarea"
                            value={draft.body}
                            onChange={(e) => updateDraft({ body: e.target.value })}
                            rows={8}
                        />
                    </div>

                    <div className="bank-email-preview-confirmation">
                        {draft.confirmationQuestion || t.emailConfirmPrompt}
                    </div>

                    <div className="bank-email-preview-actions">
                        <button
                            type="button"
                            className="bank-email-preview-btn bank-email-preview-btn-primary"
                            onClick={handleApprove}
                            disabled={streaming || uploading || !canApproveEditedDraft}
                        >
                            {draft.approveLabel || t.emailApprove}
                        </button>
                        <button
                            type="button"
                            className="bank-email-preview-btn bank-email-preview-btn-secondary"
                            onClick={() => sendMessage(draft.rejectValue)}
                            disabled={streaming || uploading}
                        >
                            {draft.rejectLabel || t.emailReject}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // Ajout du CSS inline
    const styles = `
.bank-conversations-sidebar-new {
    width: 320px;
    min-width: 320px;
    max-width: 320px;
    background: rgba(255, 255, 255, 0.55);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-radius: 16px;
    border: 1px solid rgba(240, 240, 240, 0.6);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition: all 0.3s ease;
    height: 96%;
    position: absolute;
    right: 0;
    top: 16px; /* ← AJOUTER ICI (16px, 24px, 32px, etc.) */
    z-index: 40;
    box-shadow: -4px 0 20px rgba(0, 0, 0, 0.08);
    transform: translateX(${showHistorySidebar ? '0' : '100%'});
    opacity: ${showHistorySidebar ? '1' : '0'};
    visibility: ${showHistorySidebar ? 'visible' : 'hidden'};
}

        .bank-sidebar-header {
            min-height: 49px;
            padding: 12px 24px;
            border-bottom: 0.5px solid rgba(217, 217, 217, 0.5);
            background: transparent;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .bank-sidebar-title {
            color: #262626;
            font-size: 20px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
            margin: 0;
        }

        .bank-sidebar-collapse-btn {
            width: 24px;
            height: 24px;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #595959;
            transition: all 0.2s ease;
        }

        .bank-sidebar-collapse-btn:hover {
            color: var(--brand-primary, #C43A92);
            transform: scale(1.1);
        }

        .bank-sidebar-content {
            flex: 1;
            padding: 24px;
            display: flex;
            flex-direction: column;
            gap: 16px;
            overflow: hidden;
        }

        .bank-search-box {
            height: 44px;
            padding: 0 8px;
            background: rgba(255, 255, 255, 0.5);
            border-radius: 12px;
            border: 0.7px solid rgba(217, 217, 217, 0.7);
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .bank-search-icon2 {
            flex-shrink: 0;
        }

        .bank-search-input2 {
            flex: 1;
            height: 100%;
            padding: 12px 0;
            margin: 0;
            border: none;
            outline: none;
            background: transparent;
            font-family: 'Inter', sans-serif;
            font-size: 14px;
            font-weight: 500;
            line-height: 20px;
            color: #595959;
            box-shadow: none !important;
            appearance: none;
        }

        .bank-search-input2::placeholder {
            color: #BFBFBF;
            font-size: small;
        }

        .bank-new-conversation-button {
            padding: 12px 16px;
            background: #0053E0;
            border: none;
            border-radius: 16px;
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            flex-shrink: 0;
            margin-top: 4px;
        }

        .bank-new-conversation-button:hover {
            background: #0047C4;
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(0, 83, 224, 0.2);
        }

        .bank-new-conversation-button span {
            color: white;
            font-size: 16px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
        }

        .bank-new-conversation-button svg {
            color: white;
        }

        .bank-conversations-scroll {
            flex: 1;
            overflow-y: auto;
            padding: 12px 0;
            display: flex;
            flex-direction: column;
        }

        .bank-conversations-scroll::-webkit-scrollbar {
            width: 6px;
        }

        .bank-conversations-scroll::-webkit-scrollbar-track {
            background: transparent;
        }

        .bank-conversations-scroll::-webkit-scrollbar-thumb {
            background: #D9D9D9;
            border-radius: 3px;
        }

        .bank-conversations-scroll::-webkit-scrollbar-thumb:hover {
            background: #BFBFBF;
        }

        .bank-grouped-conversations {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .bank-conversation-group {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .bank-group-header {
            padding: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: pointer;
            user-select: none;
        }

        .bank-group-header:hover {
            background: #FCFCFC;
            border-radius: 8px;
        }

        .bank-group-title {
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
        }

        .bank-group-toggle-btn {
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #595959;
            transition: transform 0.2s ease;
        }

        .bank-group-items {
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding-left: 0;
        }

        .bank-conversation-item-new {
            padding: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            cursor: pointer;
            border-radius: 8px;
            background: transparent;
            transition: all 0.2s ease;
        }

        .bank-conversation-item-new:hover {
            background: #F5EDFF;
        }

        .bank-conversation-item-content {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        .bank-conversation-indicator {
            width: 8px;
            height: 8px;
            background: var(--brand-accent, #EF4D7A);
            flex-shrink: 0;
            border-radius: 50%;
        }

        .bank-conversation-title-text {
            flex: 1;
            color: #595959;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .bank-conversation-menu-button {
            width: 20px;
            height: 20px;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            position: relative;
        }

        .bank-menu-dot {
            width: 1.67px;
            height: 1.67px;
            border-radius: 50%;
            background: #BFBFBF;
            border: 2px solid #BFBFBF;
        }

        .bank-conversations-container {
            display: flex;
            height: 100dvh;
            background: transparent;
            padding: 16px;
            gap: 8px;
            padding-top: 24px;
            overflow: hidden;
            position: relative;
        }

  .bank-chat-area {
    flex: 1;
    background: transparent;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    border-radius: 16px;
    border: none;
    margin: 0;
    box-shadow: none;
    height: 100%;
    transition: margin-right 0.3s ease; /* ← CHANGÉ: de margin-left à margin-right */
    margin-right: ${showHistorySidebar ? '320px' : '0'}; /* ← CHANGÉ: de margin-left à margin-right */
}

  .bank-chat-header {
    border-bottom: 1px solid #f0f0f0;
  }

  [data-theme="dark"] .bank-chat-header {
    border-bottom-color: #2d2d44 !important;
    background: #1a1a2e;
  }

        /* NOUVEAU STYLE DE LA ZONE DE TEXTE GRISE */
.bank-message-input-container {
    display: flex;
    width: 100%;
    max-width: 1000px;
    padding: 5px;  
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    border-radius: 16px;
    background: #F5F5F5;
    margin: 0 auto 24px auto;
    box-sizing: border-box;
    position: relative;
    border: 1px solid #E5E5E5;
}
.bank-input-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    gap: 12px;
}

        .bank-input-left-section {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
        }

        .bank-file-attach-button {
            background: none;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        .bank-file-attach-button:hover {
            background: #F0F0F0;
            border-color: #BFBFBF;
        }

        .bank-message-textarea {
            flex: 1;
            background: transparent;
            border: none;
            outline: none;
            font-family: 'Inter', sans-serif;
            font-size: 14px;
            font-weight: 500;
            line-height: 1.5;
            color: #262626;
            resize: none;
            min-height: 24px;
            max-height: 120px;
            overflow-y: auto;
            padding: 0;
            margin: 0;
            width: 100%;
            box-sizing: border-box;
        }

        .bank-message-textarea::placeholder {
            color: #8c8c8c;
            font-weight: 400;
        }

    .bank-send-button {
    width: 48px;
    height: 48px;
    background: #0053E0;
    border: none;
    border-radius: 50%; /* CHANGÉ DE 12px À 50% POUR UN CERCLE */
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 4px rgba(0, 83, 224, 0.2);
    flex-shrink: 0;
}
        .bank-send-button:hover:not(:disabled) {
            background: #0047C4;
            transform: translateY(-1px);
            box-shadow: 0 4px 8px rgba(0, 83, 224, 0.3);
        }

        .bank-send-button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

      
     .bank-input-info-text {
    position: absolute;
    left: 16px;
    bottom: 80px; /* Changé de -24px à 16px pour être À L'INTÉRIEUR */
    color: #8C8C8C;
    font-size: 12px;
    font-family: 'Inter', sans-serif;
    font-weight: 400;
    display: flex;
    align-items: center;
    gap: 4px;
    pointer-events: none;
}
        .bank-info-icon {
            color: #BFBFBF;
            font-size: 10px;
        }

        .bank-info-text {
            color: #8C8C8C;
        }

     .bank-input-wrapper {
    width: 100%;
    display: flex;
    justify-content: center;
    padding: 0 24px;
    box-sizing: border-box;
    position: relative;
}

.bank-messages-container {
    flex: 1;
    overflow-y: auto;
    padding: 24px;
    min-height: 0;
    position: relative;
}

.bank-messages-container::before {
    content: '';
    position: absolute;
    width: 300px;   
    height: 200px;  
    background: radial-gradient(
        circle,
        rgba(0, 83, 224, 0.6) 0%,
        rgba(0, 83, 224, 0.4) 30%,
        rgba(0, 83, 224, 0.2) 50%,
        transparent 70%
    );
    border-radius: 50%;
    filter: blur(60px); /* PLUS PETIT : 60px au lieu de 80px */
    opacity: 0;
    top: 20%;
    left: 50%;
    transform: translateX(-50%);
    z-index: 0;
    pointer-events: none;
    transition: opacity 0.5s ease;
}

.bank-messages-container:has(> :nth-child(2))::before {
    opacity: 0;
}

.bank-messages-container:has(.bank-message-wrapper:only-child)::before {
    opacity: 0.8;
    animation: bank-floatBlue 8s ease-in-out infinite;
}

@keyframes bank-floatBlue {
    0%, 100% {
        transform: translateX(-50%) scale(1);
    }
    50% {
        transform: translateX(-50%) scale(1.05);
    }
}

.bank-message-wrapper {
    position: relative;
    z-index: 1;
}

.bank-messages-container::-webkit-scrollbar {
    display: none; /* Pour Chrome, Safari, Opera */
}
        .bank-main-container {
            overflow: hidden;
            max-width: 100%;
            height: 100dvh;
        }

        .bank-message-wrapper {
            margin-bottom: 24px;
            display: flex;
            flex-direction: column;
        }

        .bank-user-message-wrapper {
            align-items: flex-end;
        }

        .bank-assistant-message-wrapper {
            align-items: flex-start;
        }
        
        .bank-message-content {
            display: flex;
            gap: 12px;
            max-width: 80%;
            align-items: flex-start;
        }
        
        .bank-user-message {
            justify-content: flex-end;
        }

        .bank-assistant-message {
            justify-content: flex-start;
        }

    .bank-message-avatar {
    flex-shrink: 0;
    margin-top: 0px; /* CHANGE de 8px à 0px pour aligner */
    width: 40px;
    height: 40px;
    border-radius: 20px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #F0F0F0;
    box-shadow: inset 4px 0 4px 0 rgba(0, 0, 0, 0.25);
}

        .bank-user-message-avatar {
            background: #0053E0;
            order: 1;
            margin-top: 8px;
        }

        .bank-avatar-image-in-message {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .bank-avatar-initials-in-message {
            font-size: 14px;
            font-weight: 600;
            color: #595959;
        }

        .bank-user-avatar-initials {
            color: white;
        }
.bank-message-bubble-container {
    max-width: calc(100% - 52px);
    margin-top: 0px;
}

.bank-email-message-content {
    max-width: 90% !important;
    width: 90%;
}

.bank-email-message-bubble-container {
    max-width: 100%;
    width: 100%;
}
        /* Messages utilisateur en gris */
        .bank-user-message-bubble {
            background: transparent;
            color: #262626;
            padding: 0;
            border-radius: 0;
            max-width: 100%;
            order: 0;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
        }

        /* Messages assistant sans fond */
        .bank-assistant-message-bubble {
            background: transparent;
            color: #262626;
            padding: 0;
            border-radius: 0;
            max-width: 100%;
            border: none;
        }

        .bank-assistant-content {
            font-size: 14px;
            line-height: 1.5;
            color: #262626;
            padding-top: 4px;
        }

        .bank-email-preview-card {
            width: 100%;
            border: 1px solid #d5e5ff;
            border-radius: 16px;
            overflow: hidden;
            background: linear-gradient(160deg, #ffffff 0%, #f8fbff 100%);
            box-shadow: 0 10px 30px rgba(0, 83, 224, 0.08);
        }

        .bank-assistant-message-wrapper:has(.bank-email-preview-card) .bank-message-content {
            max-width: min(1120px, 95%);
        }

        .bank-email-preview-header {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 12px 14px;
            background: linear-gradient(120deg, #0053e0 0%, #2b7bff 100%);
            color: #ffffff;
        }

        .bank-email-preview-badge {
            padding: 4px 9px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.22);
            font-size: 12px;
            font-weight: 600;
            letter-spacing: 0.2px;
        }

        .bank-email-preview-title {
            font-size: 13px;
            font-weight: 600;
        }

        .bank-email-preview-content {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 14px;
        }

        .bank-email-preview-row {
            display: grid;
            grid-template-columns: 72px 1fr;
            align-items: start;
            gap: 8px;
            padding-bottom: 10px;
            border-bottom: 1px dashed #e8edf6;
        }

        .bank-email-preview-label {
            color: #6b7280;
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }

        .bank-email-preview-value {
            color: #111827;
            font-size: 13px;
            font-weight: 500;
            word-break: break-word;
        }

        .bank-email-preview-input {
            width: 100%;
            border: 1px solid #d6e3f8;
            border-radius: 10px;
            background: #ffffff;
            color: #111827;
            font-size: 13px;
            font-weight: 500;
            padding: 9px 10px;
            outline: none;
            transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .bank-email-preview-input:focus {
            border-color: #2b7bff;
            box-shadow: 0 0 0 3px rgba(43, 123, 255, 0.12);
        }

        .bank-email-preview-body-block {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .bank-email-preview-textarea {
            width: 100%;
            border: 1px solid #d6e3f8;
            border-radius: 12px;
            background: #ffffff;
            color: #1f2937;
            font-size: 13px;
            line-height: 1.55;
            padding: 12px;
            resize: vertical;
            min-height: 120px;
            outline: none;
            transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .bank-email-preview-textarea:focus {
            border-color: #2b7bff;
            box-shadow: 0 0 0 3px rgba(43, 123, 255, 0.12);
        }

        .bank-email-preview-body-text {
            margin: 0;
            padding: 12px;
            border: 1px solid #ebf1fb;
            border-radius: 12px;
            background: #ffffff;
            color: #1f2937;
            font-size: 13px;
            line-height: 1.55;
            white-space: pre-wrap;
        }

        .bank-email-preview-body-text p {
            margin: 0 0 10px 0;
        }

        .bank-email-preview-body-text p:last-child {
            margin-bottom: 0;
        }

        .bank-email-preview-body-text strong {
            font-weight: 700;
            color: #111827;
        }

        .bank-email-preview-confirmation {
            margin-top: 2px;
            color: #374151;
            font-size: 13px;
            font-weight: 600;
        }

        .bank-email-preview-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-top: 2px;
        }

        .bank-email-preview-btn {
            border: none;
            border-radius: 999px;
            padding: 7px 14px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s ease;
        }

        .bank-email-preview-btn:disabled {
            opacity: 0.55;
            cursor: not-allowed;
        }

        .bank-email-preview-btn-primary {
            background: #0053e0;
            color: #ffffff;
            box-shadow: 0 4px 12px rgba(0, 83, 224, 0.25);
        }

        .bank-email-preview-btn-primary:hover:not(:disabled) {
            background: #0047c4;
            transform: translateY(-1px);
        }

        .bank-email-preview-btn-secondary {
            background: #ffffff;
            color: #4b5563;
            border: 1px solid #d1d5db;
        }

        .bank-email-preview-btn-secondary:hover:not(:disabled) {
            background: #f9fafb;
            border-color: #9ca3af;
        }

        @media (max-width: 768px) {
            .bank-email-preview-row {
                grid-template-columns: 1fr;
                gap: 4px;
            }

            .bank-email-preview-actions {
                width: 100%;
            }

            .bank-email-preview-btn {
                flex: 1;
            }
        }
        
        .bank-welcome-message {
            font-size: 14px;
            line-height: 1.5;
            color: #262626;
        }
        
        .bank-welcome-categories {
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin-top: 16px;
        }
        
        .bank-category-item {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 10px 12px;
            background: white;
            border: 1px solid #F0F0F0;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
        }
        
        .bank-category-item:hover {
            border-color: #D9D9D9;
        }
        
        .bank-category-checkbox {
            width: 16px;
            height: 16px;
            border: 2px solid #D9D9D9;
            border-radius: 4px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        
        .bank-category-checkbox.checked {
            background: #0053E0;
            border-color: #0053E0;
        }
        
        .bank-category-checkbox.checked::after {
            content: '✓';
            color: white;
            font-size: 12px;
        }
        
        .bank-category-text {
            font-size: 13px;
            font-weight: 500;
            color: #454545;
        }
        
        .bank-separator {
            height: 1px;
            background: #F0F0F0;
            margin: 16px 0;
        }

        /* Fichier attaché dans l'input (AVANT envoi) */
        .bank-attached-file-preview {
            width: 100%;
            margin-top: 12px;
        }

        .bank-file-preview-container {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: white;
            border: 1px solid #D9D9D9;
            border-radius: 12px;
            width: fit-content;
            max-width: 100%;
        }

        /* Fichier dans le message (APRÈS envoi - SANS bouton X) */
        .bank-file-message-container {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: white;
            border: 1px solid #D9D9D9;
            border-radius: 12px;
            margin-bottom: 8px;
            width: fit-content;
            max-width: 100%;
        }

        /* Styles communs */
        .bank-file-icon-new {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .bank-file-details-new {
            flex: 1;
            min-width: 0;
        }

        .bank-file-name-new {
            color: #374151;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .bank-file-size-new {
            color: #A1A1AA;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            margin-top: 2px;
        }

        .bank-file-remove-btn-new {
            flex-shrink: 0;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 4px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #262626;
            transition: all 0.2s ease;
            border-radius: 4px;
        }

        .bank-file-remove-btn-new:hover {
            background: #F5F5F5;
        }

        .bank-user-message-content {
            background: #F5F5F5;
            color: #262626;
            padding: 12px 16px;
            border-radius: 16px;
            width: fit-content;
            max-width: 100%;
            margin-top: 8px;
        }

        .bank-status-text {
            padding: 12px;
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }

        .bank-error-text {
            padding: 12px;
            color: #ff4d4f;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }

        .bank-no-conversations-text {
            padding: 12px;
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }
        
        /* Menu déroulant historique */
        .bank-history-menu {
            position: absolute;
            right: 0;
            top: 100%;
            margin-top: 4px;
            z-index: 50;
            display: inline-flex;
            padding: 6px;
            flex-direction: column;
            align-items: flex-start;
            gap: 2px;
            border-radius: 8px;
            border: 0.7px solid #D9D9D9;
            background: #FFF;
            box-shadow: 0 2px 6px 0 rgba(0, 0, 0, 0.06);
            min-width: 140px;
        }

        .bank-menu-delete-btn {
            width: 100%;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 4px 6px;
            border-radius: 4px;
            background: transparent;
            border: none;
            cursor: pointer;
            transition: all 0.2s ease;
        }

        .bank-delete-text {
            color: #D02B23;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
        }

        .bank-menu-delete-btn:hover {
            background: #FEF2F2;
        }

        .bank-delete-text {
            color: #D02B23;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
        }
        
        /* Animation de spin pour le chargement */
        @keyframes bank-spin {
            from {
                transform: rotate(0deg);
            }
            to {
                transform: rotate(360deg);
            }
        }

        .bank-animate-spin {
            animation: bank-spin 1s linear infinite;
        }

        /* Transition douce pour les changements d'état */
        .bank-transition-all {
            transition-property: all;
            transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
            transition-duration: 300ms;
        }

        /* Styles pour les états du bouton */
        .bank-bg-\\[008500\\] {
            background-color: #008500;
        }

        .bank-cursor-not-allowed {
            cursor: not-allowed;
        }

        .bank-bg-gray-400 {
            background-color: #9CA3AF;
        }

        /* Arrondi spécifique pour le bouton "Téléchargé" */
        .bank-rounded-\\[16px\\] {
            border-radius: 16px;
        }
        
        .bank-tooltip-container {
            position: relative;
            display: inline-block;
        }
        
        .bank-tooltip-container:hover .bank-tooltip-text {
            visibility: visible;
            opacity: 1;
        }
        
        .bank-tooltip-text {
            visibility: hidden;
            opacity: 0;
            position: absolute;
            bottom: 125%;
            left: 50%;
            transform: translateX(-50%);
            background: #262626;
            color: white;
            padding: 6px 12px;
            border-radius: 6px;
            font-size: 12px;
            white-space: nowrap;
            z-index: 100;
            transition: opacity 0.3s;
        }
        
        .bank-tooltip-text::after {
            content: "";
            position: absolute;
            top: 100%;
            left: 50%;
            margin-left: -5px;
            border-width: 5px;
            border-style: solid;
            border-color: #262626 transparent transparent transparent;
        }
        
        /* Bouton flottant pour ouvrir l'historique */
        .bank-floating-history-button {
            position: absolute;
            left: 24px;
            top: 24px;
            z-index: 30;
            width: 48px;
            height: 48px;
            background: white;
            border-radius: 12px;
            border: 1px solid #F0F0F0;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }
        
        .bank-floating-history-button:hover {
            background: #F5F5F5;
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }
        
        .bank-floating-history-button.active {
            background: #0053E0;
            color: white;
        }
        
        .bank-floating-history-button.active:hover {
            background: #0047C4;
        }
        
        /* Bouton pour scanner une carte */
        .bank-card-scan-button {
            position: absolute;
            left: 88px;
            top: 24px;
            z-index: 30;
            width: 48px;
            height: 48px;
            background: white;
            border-radius: 12px;
            border: 1px solid #F0F0F0;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }
        
        .bank-card-scan-button:hover {
            background: #F5F5F5;
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }
        
        /* Overlay pour l'historique */
        .bank-history-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.3);
            z-index: 35;
            display: ${showHistorySidebar ? 'block' : 'none'};
        }
        
     /* Bouton "+" flottant - Version icône seule */
/* Bouton "+" flottant - Version icône seule */
.bank-floating-plus-button {
    /* Reset COMPLET */
    background: transparent !important;
    border: none !important;
    padding: 0 !important;
    margin: 0 !important;
    outline: none !important;
    
    /* Position seulement - MODIFIÉ POUR DÉCALER VERS LE BAS */
    position: absolute;
    right: 45px; /* Ajuste selon tes besoins (plus grand = plus à gauche) */
    top: 50px; /* Ajuste selon tes besoins (plus grand = plus bas) */
    z-index: 30;
    
    /* Ajuste la taille selon l'icône SVG */
    width: 24px; /* Même largeur que ton SVG */
    height: 24px; /* Même hauteur que ton SVG */
    
    /* Pas de flex, juste un conteneur simple */
    display: block;
    cursor: pointer;
    
    /* Pas de transition sur background */
    transition: transform 0.2s ease;
    
    /* Supprime TOUS les coins arrondis */
    border-radius: 0;
}

/* Pas de fond au survol - seulement un effet subtil */
.bank-floating-plus-button:hover {
    background: transparent !important;
    transform: scale(1.1); /* Agrandissement léger au lieu de fond */
}

.bank-floating-plus-button:hover svg {
    stroke: #0053E0; /* Change la couleur de l'icône au survol */
}

.bank-floating-plus-button.active svg {
    stroke: #0053E0; /* Ou la couleur que tu veux pour l'état actif */
}

/* Style pour le SVG */
.bank-floating-plus-button svg {
    display: block;
    width: 100%;
    height: 100%;
    stroke: #333333; /* Couleur par défaut de l'icône */
    transition: stroke 0.2s ease;
}
        
        /* Menu "+" */
        .bank-plus-menu {
            position: absolute;
            right: 24px;
            top: 88px;
            z-index: 50;
            background: white;
            border-radius: 12px;
            border: 1px solid #F0F0F0;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
            min-width: 200px;
            overflow: hidden;
            animation: bank-slideDown 0.2s ease-out;
        }

        [data-theme="dark"] .bank-plus-menu {
            background: #1a1a2e !important;
            border-color: #2d2d44 !important;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35) !important;
        }

        [data-theme="dark"] .bank-floating-plus-button svg,
        [data-theme="dark"] .bank-floating-plus-button:hover svg,
        [data-theme="dark"] .bank-floating-plus-button.active svg {
            stroke: #ffffff !important;
        }
        
        @keyframes bank-slideDown {
            from {
                opacity: 0;
                transform: translateY(-10px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        
        .bank-plus-menu-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px 16px;
            background: white;
            border: none;
            width: 100%;
            text-align: left;
            cursor: pointer;
            transition: all 0.2s ease;
            color: #454545;
            font-size: 14px;
            font-weight: 500;
        }

        [data-theme="dark"] .bank-plus-menu-item {
            background: #1a1a2e !important;
            color: #e2e8f0 !important;
        }

        .bank-plus-menu-item:hover {
            background: #F5F5F5;
        }

        [data-theme="dark"] .bank-plus-menu-item:hover {
            background: #252540 !important;
        }

        .bank-plus-menu-item:not(:last-child) {
            border-bottom: 1px solid #F0F0F0;
        }

        [data-theme="dark"] .bank-plus-menu-item:not(:last-child) {
            border-bottom-color: #2d2d44 !important;
        }

        .bank-plus-menu-icon {
            color: #595959;
            width: 20px;
            height: 20px;
        }

        [data-theme="dark"] .bank-plus-menu-icon {
            color: #a0aec0 !important;
        }
            /* Styles pour centrer uniquement le premier message quand il n'y a qu'un seul message */
.bank-messages-container:has(.bank-message-wrapper:only-child) {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 60vh;
}

.bank-messages-container:has(.bank-message-wrapper:only-child) .bank-message-wrapper {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 60vh;
    margin-bottom: 0;
}

.bank-messages-container:has(.bank-message-wrapper:only-child) .bank-message-content {
    flex-direction: column;
    align-items: center;
    text-align: center;
    max-width: 100%;
}

.bank-messages-container:has(.bank-message-wrapper:only-child) 
.bank-message-bubble-container {
    max-width: 600px;
    margin-top: -20px; /* Changé de 20px à 10px (ou même 0px) pour monter */
    display: flex;
    justify-content: center;
}
.bank-messages-container:has(.bank-message-wrapper:only-child) 
.bank-message-avatar {
    margin-bottom: 16px;
}

.bank-messages-container:has(.bank-message-wrapper:only-child) .bank-assistant-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding-top: 20px;
}
    /* ========== SOLUTION SIMPLE POUR MASQUER LES SCROLL INUTILES ========== */

/* 1. Masquer la barre de défilement dans la zone des messages quand pas besoin */
.bank-messages-container {
    overflow-y: auto;
}

/* Quand il n'y a qu'un seul message (le message de bienvenue), masquer le scroll */
.bank-messages-container:only-child .bank-message-wrapper:only-child {
    overflow-y: hidden !important;
}

.bank-conversations-scroll {
    flex: 1;
    overflow-y: auto;
    padding: 12px 0;
    display: flex;
    flex-direction: column;
    /* AJOUTE CES 3 LIGNES CI-DESSOUS */
    scrollbar-width: none;
    -ms-overflow-style: none;
}

.bank-conversations-scroll::-webkit-scrollbar {
    display: none;
}
/* Quand pas de conversations, pas besoin de scroll */
.bank-conversations-scroll:empty {
    overflow-y: hidden;
}

/* 3. Pour la liste des documents RAG */
.bank-flex-1.overflow-y-auto {
    max-height: 50vh; /* Limite la hauteur */
}

/* Quand pas de documents, pas de scroll */
.bank-flex-1.overflow-y-auto:has(.h-full:only-child) {
    overflow-y: hidden;
}

/* 4. Style des scrollbars (toujours visibles mais discrètes) */
.bank-messages-container::-webkit-scrollbar,
.bank-conversations-scroll::-webkit-scrollbar,
.bank-flex-1.overflow-y-auto::-webkit-scrollbar {
    width: 4px;
}

.bank-messages-container::-webkit-scrollbar-track,
.bank-conversations-scroll::-webkit-scrollbar-track,
.bank-flex-1.overflow-y-auto::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 2px;
}

.bank-messages-container::-webkit-scrollbar-thumb,
.bank-conversations-scroll::-webkit-scrollbar-thumb,
.bank-flex-1.overflow-y-auto::-webkit-scrollbar-thumb {
    background: #c1c1c1;
    border-radius: 2px;
}

.bank-messages-container::-webkit-scrollbar-thumb:hover,
.bank-conversations-scroll::-webkit-scrollbar-thumb:hover,
.bank-flex-1.overflow-y-auto::-webkit-scrollbar-thumb:hover {
    background: #a1a1a1;
}
            
    `;

    return (
        <div className="bank-main-container">
            <style>{styles}</style>

            {/* Notification */}
            {notification && (
                <div className={`fixed top-24 right-6 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl border-2 animate-in slide-in-from-top-4 duration-300 ${notification.type === "success"
                    ? "bg-emerald-50/95 border-emerald-300 text-emerald-800"
                    : "bg-red-50/95 border-red-300 text-red-800"
                }`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="w-5 h-5 flex-shrink-0" />
                    ) : (
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    )}
                    <span className="font-medium text-sm">{notification.message}</span>
                    <button
                        onClick={() => setNotification(null)}
                        className="ml-2 hover:opacity-70 transition-opacity"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Alerte de suppression */}
            {showDeleteAlert && (
                <div className="fixed inset-0 bg-black/30 z-[100] flex items-center justify-center p-4">
                    <div className="p-5 bg-white rounded-xl shadow-lg border border-gray-200 inline-flex flex-col justify-start items-start gap-6 max-w-sm w-full">
                        <div className="flex flex-col justify-start items-center gap-3 w-full">
                            <DeleteAlertIcon />
                            <div className="text-center text-neutral-800 text-xl font-semibold">
                                {t.deleteDocument}
                            </div>
                            <div className="text-center text-neutral-500 text-sm font-medium">
                                {t.deleteConfirm}
                            </div>
                        </div>
                        <div className="self-stretch inline-flex justify-end items-center gap-3 w-full">
                            <button
                                onClick={cancelDeleteDocument}
                                className="flex-1 px-4 py-2.5 bg-neutral-50 rounded-xl border border-gray-300 flex justify-center items-center gap-2 hover:bg-neutral-100 transition-colors"
                            >
                                <div className="text-zinc-700 text-sm font-semibold">
                                    {t.cancel}
                                </div>
                            </button>
                            <button
                                onClick={confirmDeleteDocument}
                                className="flex-1 px-4 py-2.5 bg-red-600 rounded-xl flex justify-center items-center gap-2 hover:bg-red-700 transition-colors"
                            >
                                <div className="text-white text-sm font-semibold">
                                    {t.delete}
                                </div>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Container principal */}
            <div className="bank-conversations-container">
                {/* Bouton flottant pour ouvrir l'historique */}


                {/* Bouton flottant "+" */}
                {/* Bouton flottant "+" - CACHÉ QUAND UN AUTRE PANNEAU EST OUVERT */}
                {!showDocuments && !showHistorySidebar && !showOCRScanner && (
                    <button
                        className={`bank-floating-plus-button ${showPlusMenu ? 'active' : ''}`}
                        onClick={() => setShowPlusMenu(!showPlusMenu)}
                        title={t.quickMenu}
                    >
                        <Plus className="w-6 h-6" />
                    </button>
                )}

                {/* Menu "+" */}
                {showPlusMenu && (
                    <div className="bank-plus-menu" ref={plusMenuRef}>
                        <button
                            className="bank-plus-menu-item"
                            onClick={() => {
                                setShowDocuments(true);
                                setShowPlusMenu(false);
                            }}
                        >
                            <FileUp className="bank-plus-menu-icon" />
                            {t.manageDocumentAction}
                        </button>
                        <button
                            className="bank-plus-menu-item"
                            onClick={() => {
                                setShowHistorySidebar(true);
                                setShowPlusMenu(false);
                            }}
                        >
                            <History className="bank-plus-menu-icon" />
                            {t.history}
                        </button>
                        <button
                            className="bank-plus-menu-item"
                            onClick={() => navigate('/ocr-scanner')}
                        >
                            <Scan className="bank-plus-menu-icon" />
                            {t.scanAction}
                        </button>
                    </div>
                )}

                {/* Overlay pour fermer l'historique en cliquant à côté */}
                {showHistorySidebar && (
                    <div
                        className="bank-history-overlay"
                        onClick={() => setShowHistorySidebar(false)}
                    />
                )}

                {/* SIDEBAR HISTORIQUE */}
                <div className="bank-conversations-sidebar-new">
                    {/* Header */}
                    <div className="bank-sidebar-header">
                        <h2 className="bank-sidebar-title">{t.history}</h2>
                        <div className="relative">
                            <button
                                className="p-1 hover:bg-gray-100 rounded transition-colors"
                                onClick={() => setShowHistoryMenu(!showHistoryMenu)}
                            >
                                <ThreeDotsIcon />
                            </button>

                            {/* Menu déroulant */}
                            {showHistoryMenu && (
                                <div className="bank-history-menu">
                                    <button
                                        onClick={deleteAllConversations}
                                        className="bank-menu-delete-btn"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                                            <g clipPath="url(#clip0_1703_10495)">
                                                <path d="M3.33398 5.8335H16.6673" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M8.33398 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M11.666 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M4.16602 5.8335L4.99935 15.8335C4.99935 16.2755 5.17494 16.6994 5.4875 17.012C5.80006 17.3246 6.22399 17.5002 6.66602 17.5002H13.3327C13.7747 17.5002 14.1986 17.3246 14.5112 17.012C14.8238 16.6994 14.9993 16.2755 14.9993 15.8335L15.8327 5.8335" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M7.5 5.83333V3.33333C7.5 3.11232 7.5878 2.90036 7.74408 2.74408C7.90036 2.5878 8.11232 2.5 8.33333 2.5H11.6667C11.8877 2.5 12.0996 2.5878 12.2559 2.74408C12.4122 2.90036 12.5 3.11232 12.5 3.33333V5.83333" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                            </g>
                                            <defs>
                                                <clipPath id="clip0_1703_10495">
                                                    <rect width="20" height="20" fill="white" />
                                                </clipPath>
                                            </defs>
                                        </svg>
                                        <span className="bank-delete-text">{t.deleteAllConversations}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="bank-sidebar-content">
                        {/* Search */}
                        <div className="bank-search-box">
                            <Search className="bank-search-icon2" size={20} color="#595959" />
                            <input
                                type="text"
                                placeholder={t.searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bank-search-input2"
                            />
                        </div>

                        {/* Bouton Nouvelle Conversation */}
                        <button
                            type="button"
                            className="bank-new-conversation-button"
                            onClick={() => loadSession("new")}
                        >
                            <Plus size={20} strokeWidth={2.5} />
                            <span>{t.newConversation}</span>
                        </button>

                        {/* Conversations List */}
                        <div className="bank-conversations-scroll">
                            {sessions.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center gap-2 py-10">
                                    <div className="text-lg font-medium text-[#595959]">
                                        {t.noConversations}
                                    </div>
                                    <div
                                        className="text-[16px] font-medium text-[#BFBFBF] text-center max-w-[298px]"
                                        dangerouslySetInnerHTML={{ __html: t.startConversation }}
                                    />
                                </div>
                            ) : (
                                <div className="bank-grouped-conversations">
                                    {groupedSessions.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);

                                        return (
                                            <div key={groupName} className="bank-conversation-group">
                                                <div
                                                    className="bank-group-header"
                                                    onClick={() => toggleGroup(groupName)}
                                                >
                                                    <span className="bank-group-title">{groupName}</span>
                                                    <button type="button" className="bank-group-toggle-btn">
                                                        {isExpanded ? (
                                                            <ChevronDown size={18} />
                                                        ) : (
                                                            <ChevronRight size={18} />
                                                        )}
                                                    </button>
                                                </div>
                                                {isExpanded && (
                                                    <div className="bank-group-items">
                                                        {groupSessions.map(session => (
                                                            <ConversationItem
                                                                key={session.id}
                                                                session={session}
                                                                isActive={conversationId === session.id}
                                                                onSelect={() => loadSession(session.id)}
                                                                onDelete={(e: React.MouseEvent) => deleteSession(session.id, e)}
                                                                noTitleText={t.noTitle}
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* CONTENEUR DROITE */}
                <div className="flex-1 h-full relative">
                    {/* ZONE CHAT PRINCIPALE */}
                    <div className="bank-chat-area">
                        {/* HEADER du chat principal - MODIFIÉ pour retirer le bouton "Gérer les documents" */}
                        <div className="bank-chat-header p-6 border-b flex-shrink-0">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="text-xl font-semibold text-[#262626]">
                                        {t.agentTitle}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 bg-[#43C241] rounded-full"></div>
                                        <div className="text-[16px] font-medium text-[#8C8C8C]">
                                            {t.ragActive}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {/* Download discussion as PDF */}
                                    <button
                                        type="button"
                                        className="bank-download-btn"
                                        onClick={handleDownloadDiscussion}
                                        title={t.downloadDiscussion}
                                        disabled={messages.filter(m => m.role === "user").length === 0}
                                    >
                                        <Download size={15} strokeWidth={2} />
                                        <span className="bank-download-btn-label">{t.downloadDiscussion}</span>
                                    </button>

                                    {/* Live Tracking Button */}
                                    <button
                                        className="bank-live-tracking"
                                        onClick={() => setShowLiveTracking(true)}
                                    >
                                        <span className="bank-live-tracking-dot" />
                                        <span className="bank-live-tracking-label">Live Tracking</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* ZONE MESSAGES */}
                        <div className="bank-messages-container" ref={messagesEndRef}>
                            {loadingHistory ? (
                                <div className="h-full flex justify-center items-center py-10">
                                    <div className="flex flex-col items-center gap-4 text-gray-600">
                                        <Loader2 className="w-8 h-8 bank-animate-spin text-blue-600" />
                                        <span className="text-sm font-medium">{t.loading}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6 pb-4">
                                    {messages.map((msg, i) => {
                                        const hasEmailPreview =
                                            msg.role === "assistant" &&
                                            i !== 0 &&
                                            Boolean(parseEmailConfirmationPreview(msg.content));

                                        return (
                                            <div
                                                key={i}
                                                className={`bank-message-wrapper ${msg.role === "user" ? "bank-user-message-wrapper" : "bank-assistant-message-wrapper"}`}
                                            >
                                                <div className={`bank-message-content ${msg.role === "user" ? "bank-user-message" : "bank-assistant-message"} ${hasEmailPreview ? "bank-email-message-content" : ""}`}>
                                                {/* Avatar */}
                                                <div className={`bank-message-avatar ${msg.role === "user" ? "bank-user-message-avatar" : ""}`}>
                                                    {msg.role === "user" ? (
                                                        profileImage ? (
                                                            <img
                                                                src={profileImage}
                                                                alt="Profile"
                                                                className="bank-avatar-image-in-message"
                                                            />
                                                        ) : (
                                                            <div className="bank-avatar-initials-in-message bank-user-avatar-initials">
                                                                {getInitialsFromName()}
                                                            </div>
                                                        )
                                                    ) : (
                                                        <AgentAvatar />
                                                    )}
                                                </div>

                                                {/* Message */}
                                                <div className={`bank-message-bubble-container ${hasEmailPreview ? "bank-email-message-bubble-container" : ""}`}>
                                                    {msg.role === "user" ? (
                                                        <div className="bank-user-message-bubble">
                                                            {msg.file && (
                                                                renderFileInMessage(msg.file.name, msg.file.size)
                                                            )}
                                                            {msg.content && (
                                                                <div className="bank-user-message-content">
                                                                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="bank-assistant-message-bubble">
                                                            <div className="bank-assistant-content">
                                                                {i === 0 ? (
                                                                    // Premier message d'accueil avec les catégories
                                                                    <div className="bank-welcome-message">
                                                                        <p>{t.welcomeMessage}</p>
                                                                        <div style={{ marginTop: '12px' }}>
                                                                            {msg.downloadUrl && (
                                                                                <div className="p-2 bg-white rounded-xl border border-zinc-100 inline-flex justify-start items-center gap-2">
                                                                                    <div className="flex justify-start items-center gap-2">
                                                                                        {/* Icône de fichier SVG */}
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 30 30" fill="none">
                                                                                            <g clipPath="url(#clip0_2008_7705)">
                                                                                                <path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF" />
                                                                                                <path d="M23.7503 8.74978H18.7503L18.749 3.74854L23.7503 8.74978Z" fill="#BFBFBF" />
                                                                                            </g>
                                                                                            <defs>
                                                                                                <clipPath id="clip0_2008_7705">
                                                                                                    <rect width="30" height="30" fill="white" />
                                                                                                </clipPath>
                                                                                            </defs>
                                                                                        </svg>

                                                                                        <div className="inline-flex flex-col justify-start items-start gap-0.5">
                                                                                            <div className="w-40 text-zinc-700 text-xs font-medium font-['Inter'] line-clamp-1">
                                                                                                {msg.filename || "Edited-document.docx"}
                                                                                            </div>
                                                                                            <div className="text-neutral-400 text-[10px] font-medium font-['Inter']">
                                                                                                {msg.filename ?
                                                                                                    (msg.filename.includes("Lettre") ? "120 KB" : "50 KB")
                                                                                                    : "120 KB"}
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>
                                                                                    <a
                                                                                        href={msg.downloadUrl}
                                                                                        download={msg.filename}
                                                                                        className="px-3 py-2 bg-blue-700 rounded-xl flex justify-center items-center gap-1.5 overflow-hidden hover:bg-blue-800 transition-colors"
                                                                                    >
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="none">
                                                                                            <g clipPath="url(#clip0_2008_7713)">
                                                                                                <path d="M3.33301 14.1665V15.8332C3.33301 16.2752 3.5086 16.6991 3.82116 17.0117C4.13372 17.3242 4.55765 17.4998 4.99967 17.4998H14.9997C15.4417 17.4998 15.8656 17.3242 16.1782 17.0117C16.4907 16.6991 16.6663 16.2752 16.6663 15.8332V14.1665" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M5.83301 9.1665L9.99967 13.3332L14.1663 9.1665" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M10 3.3335V13.3335" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                            </g>
                                                                                            <defs>
                                                                                                <clipPath id="clip0_2008_7713">
                                                                                                    <rect width="20" height="20" fill="white" />
                                                                                                </clipPath>
                                                                                            </defs>
                                                                                        </svg>
                                                                                        <div className="text-white text-sm font-semibold font-['Inter']">
                                                                                            {t.download}
                                                                                        </div>
                                                                                    </a>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    // Autres messages de l'assistant
                                                                    renderAssistantMessageContent(msg, i)
                                                                )}
                                                                {msg.downloadUrl && i !== 0 && (
                                                                    <div className="mt-3">
                                                                        <div className="p-2 bg-white rounded-xl border border-zinc-100 inline-flex justify-start items-center gap-2">
                                                                            <div className="flex justify-start items-center gap-2">
                                                                                {/* Icône de fichier SVG */}
                                                                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 30 30" fill="none">
                                                                                    <g clipPath="url(#clip0_2008_7705)">
                                                                                        <path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF" />
                                                                                        <path d="M23.7503 8.74978H18.7503L18.749 3.74854L23.7503 8.74978Z" fill="#BFBFBF" />
                                                                                    </g>
                                                                                    <defs>
                                                                                        <clipPath id="clip0_2008_7705">
                                                                                            <rect width="30" height="30" fill="white" />
                                                                                        </clipPath>
                                                                                    </defs>
                                                                                </svg>

                                                                                <div className="inline-flex flex-col justify-start items-start gap-0.5">
                                                                                    <div className="w-40 text-zinc-700 text-xs font-medium font-['Inter'] line-clamp-1">
                                                                                        {msg.filename || "Edited-document.docx"}
                                                                                    </div>
                                                                                    <div className="text-neutral-400 text-[10px] font-medium font-['Inter']">
                                                                                        {msg.filename ?
                                                                                            (msg.filename.includes("Lettre") ? "120 KB" : "50 KB")
                                                                                            : "120 KB"}
                                                                                    </div>
                                                                                </div>
                                                                            </div>

                                                                            {/* Bouton Télécharger avec états */}
                                                                            <button
                                                                                onClick={() => msg.downloadUrl && msg.filename && handleDownload(msg.downloadUrl, msg.filename)}
                                                                                disabled={downloadingFiles.has(msg.filename || "")}
                                                                                className={`px-3 py-2 rounded-xl flex justify-center items-center gap-1.5 overflow-hidden transition-all duration-300 ${downloadingFiles.has(msg.filename || "")
                                                                                    ? "bg-blue-700 cursor-wait opacity-90"
                                                                                    : downloadedFiles.has(msg.filename || "")
                                                                                        ? "bg-[#008500]"
                                                                                        : "bg-blue-700 hover:bg-blue-800"
                                                                                }`}
                                                                            >
                                                                                {downloadingFiles.has(msg.filename || "") ? (
                                                                                    // Animation de chargement avec icône blanche
                                                                                    <>
                                                                                        <svg className="bank-animate-spin" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="none">
                                                                                            <g clipPath="url(#clip0_2008_8336)">
                                                                                                <path d="M10 5V2.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M13.541 6.45817L15.3327 4.6665" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M15 10H17.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M13.541 13.5415L15.3327 15.3332" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M10 15V17.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M6.45768 13.5415L4.66602 15.3332" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M5 10H2.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M6.45768 6.45817L4.66602 4.6665" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                            </g>
                                                                                            <defs>
                                                                                                <clipPath id="clip0_2008_8336">
                                                                                                    <rect width="20" height="20" fill="white" />
                                                                                                </clipPath>
                                                                                            </defs>
                                                                                        </svg>
                                                                                        <div className="text-white text-sm font-semibold font-['Inter']">
                                                                                            {t.loading}
                                                                                        </div>
                                                                                    </>
                                                                                ) : downloadedFiles.has(msg.filename || "") ? (
                                                                                    // Icône de validation (check)
                                                                                    <>
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="none">
                                                                                            <g clipPath="url(#clip0_2008_8571)">
                                                                                                <path d="M4.16602 10.0002L8.33268 14.1668L16.666 5.8335" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                                                            </g>
                                                                                            <defs>
                                                                                                <clipPath id="clip0_2008_8571">
                                                                                                    <rect width="20" height="20" fill="white" />
                                                                                                </clipPath>
                                                                                            </defs>
                                                                                        </svg>
                                                                                        <div className="text-white text-sm font-semibold font-['Inter']">
                                                                                            {t.downloaded}
                                                                                        </div>
                                                                                    </>
                                                                                ) : (
                                                                                    // Icône de téléchargement normal
                                                                                    <>
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="none">
                                                                                            <g clipPath="url(#clip0_2008_7713)">
                                                                                                <path d="M3.33301 14.1665V15.8332C3.33301 16.2752 3.5086 16.6991 3.82116 17.0117C4.13372 17.3242 4.55765 17.4998 4.99967 17.4998H14.9997C15.4417 17.4998 15.8656 17.3242 16.1782 17.0117C16.4907 16.6991 16.6663 16.2752 16.6663 15.8332V14.1665" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M5.83301 9.1665L9.99967 13.3332L14.1663 9.1665" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                                <path d="M10 3.3335V13.3335" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                                            </g>
                                                                                            <defs>
                                                                                                <clipPath id="clip0_2008_7713">
                                                                                                    <rect width="20" height="20" fill="white" />
                                                                                                </clipPath>
                                                                                            </defs>
                                                                                        </svg>
                                                                                        <div className="text-white text-sm font-semibold font-['Inter']">
                                                                                            {t.download}
                                                                                        </div>
                                                                                    </>
                                                                                )}
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* INPUT - ZONE DE TEXTE MODIFIÉE */}
                        <div className="bank-message-input-container">
                            <div className="bank-input-content">
                                <div className="bank-input-left-section">
                                    {/* Bouton Attacher fichier */}
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="bank-file-attach-button"
                                        title={t.attachFile}
                                    >
                                        <Paperclip className="w-5 h-5 text-[#595959]" />
                                    </button>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        className="hidden"
                                        accept=".doc,.docx"
                                        onChange={handleFileChange}
                                    />

                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={handleInputChange}
                                        onKeyPress={handleKeyPress}
                                        placeholder={t.placeholder}
                                        className="bank-message-textarea"
                                        rows={1}
                                    />
                                </div>

                                <button
                                    onClick={() => sendMessage()}
                                    disabled={uploading || streaming || (!input.trim() && !file)}
                                    className="bank-send-button"
                                    title={t.sendMessage}
                                >
                                    {uploading || streaming ? (
                                        <Loader2 className="w-5 h-5 bank-animate-spin text-white" />
                                    ) : (
                                        <Send className="w-5 h-5 text-white" />
                                    )}
                                </button>
                            </div>

                            {/* Afficher le fichier attaché dans l'input AVANT envoi */}
                            {file && (
                                <div className="bank-attached-file-preview">
                                    <div className="bank-file-preview-container">
                                        <div className="bank-file-icon-new">
                                            <FileUploadIcon />
                                        </div>
                                        <div className="bank-file-details-new">
                                            <div className="bank-file-name-new">{truncateFileName(file.name, 25)}</div>
                                            <div className="bank-file-size-new">{formatFileSize(file.size / 1024)}</div>
                                        </div>
                                        <button
                                            className="bank-file-remove-btn-new"
                                            onClick={resetFileInput}
                                            title={t.removeFile}
                                        >
                                            <XIcon />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* NOUVEAU TEXTE D'INFORMATION EN BAS */}
                            <div className="bank-input-info-text">
                                <span className="bank-info-icon">ⓘ</span>
                                <span className="bank-info-text">{t.formatAccepted}</span>
                            </div>
                        </div>
                    </div>

                    {/* Panel documents */}
                    {showDocuments && (
                        <div className="absolute top-0 right-0 w-[480px] h-full pl-4 animate-in slide-in-from-right duration-300 z-10">
                            <div className="h-full bg-white border border-[#F0F0F0] rounded-2xl overflow-hidden flex flex-col shadow-lg" style={{ height: '100%' }}>
                                {/* Header Documents */}
                                <div className="p-6 border-b border-[#F0F0F0] flex-shrink-0">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="text-xl font-semibold text-[#262626]">
                                                {t.agentDocuments}
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => setShowDocuments(false)}
                                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                                        >
                                            <X className="w-5 h-5 text-[#BFBFBF]" />
                                        </button>
                                    </div>
                                </div>

                                {/* Contenu Documents */}
                                <div className="flex-1 px-6 flex flex-col min-h-0">
                                    {/* Zone de drop */}
                                    <div className="pt-6 pb-6 border-b border-[#F0F0F0] flex-shrink-0">
                                        <div className="mb-6 p-4 bg-[#EBF3FD] rounded-[12px]">
                                            <div className="flex items-start gap-3">
                                                {/* Icône info bleue - AGRANDIE */}
                                                <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 32 32" fill="none">
                                                    <g clipPath="url(#clip0_2054_12725)">
                                                        <path d="M15.9998 2.6665C23.3638 2.6665 29.3332 8.63584 29.3332 15.9998C29.3359 19.5005 27.9619 22.8618 25.5077 25.358C23.0535 27.8543 19.716 29.2853 16.2159 29.342C12.7157 29.3987 9.33362 28.0766 6.79983 25.6612C4.26605 23.2457 2.78382 19.9307 2.67317 16.4318L2.6665 15.9998L2.67184 15.6265C2.86917 8.43584 8.75984 2.6665 15.9998 2.6665ZM15.9998 14.6665H14.6665L14.5105 14.6758C14.1864 14.7144 13.8878 14.8704 13.6711 15.1145C13.4543 15.3585 13.3347 15.6735 13.3347 15.9998C13.3347 16.3262 13.4543 16.6412 13.6711 16.8852C13.8878 17.1292 14.1864 17.2853 14.5105 17.3238L14.6665 17.3332V21.3332L14.6758 21.4892C14.7109 21.7868 14.8453 22.0639 15.0572 22.2758C15.2691 22.4877 15.5462 22.6221 15.8438 22.6572L15.9998 22.6665H17.3332L17.4892 22.6572C17.7868 22.6221 18.0639 22.4877 18.2758 22.2758C18.4877 22.0639 18.6221 21.7868 18.6572 21.4892L18.6665 21.3332L18.6572 21.1772C18.6253 20.9051 18.5104 20.6495 18.3282 20.4451C18.1459 20.2406 17.9051 20.0973 17.6385 20.0345L17.4892 20.0078L17.3332 19.9998V15.9998L17.3238 15.8438C17.2887 15.5462 17.1544 15.2691 16.9425 15.0572C16.7306 14.8453 16.4535 14.7109 16.1558 14.6758L15.9998 14.6665ZM16.0132 10.6665L15.8438 10.6758C15.5198 10.7144 15.2211 10.8704 15.0044 11.1145C14.7877 11.3585 14.668 11.6735 14.668 11.9998C14.668 12.3262 14.7877 12.6412 15.0044 12.8852C15.2211 13.1292 15.5198 13.2853 15.8438 13.3238L15.9998 13.3332L16.1692 13.3238C16.4932 13.2853 16.7919 13.1292 17.0086 12.8852C17.2253 12.6412 17.345 12.3262 17.345 11.9998C17.345 11.6735 17.2253 11.3585 17.0086 11.1145C16.7919 10.8704 16.4932 10.7144 16.1692 10.6758L16.0132 10.6665Z" fill="#0761BB" />
                                                    </g>
                                                    <defs>
                                                        <clipPath id="clip0_2054_12725">
                                                            <rect width="32" height="32" fill="white" />
                                                        </clipPath>
                                                    </defs>
                                                </svg>

                                                <div>
                                                    <h3 className="text-[16px] font-semibold text-[#0761BB] mb-1">
                                                        {t.aboutRag}
                                                    </h3>
                                                    <p className="text-[14px] font-medium text-[#0761BB] leading-5">
                                                        {t.ragDescription}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        <div
                                            className="p-6 bg-[#FCFCFC] border border-[#D9D9D9] rounded-xl flex flex-col items-center justify-center gap-3 cursor-pointer hover:bg-[#F5F5F5] transition-colors"
                                            onClick={() => ragFileInputRef.current?.click()}
                                        >
                                            <UploadIcon />

                                            <div className="text-center">
                                                <div className="text-[16px] font-normal text-[#595959] mb-1">
                                                    {t.dropFiles}
                                                </div>
                                                <div className="text-[16px] font-normal text-[#8C8C8C]">
                                                    {t.pdfOnly}
                                                </div>
                                            </div>
                                        </div>

                                        <input
                                            ref={ragFileInputRef}
                                            type="file"
                                            className="hidden"
                                            accept=".pdf"
                                            onChange={handleRagFileUpload}
                                        />

                                        <div className="mt-6 flex justify-end">
                                            <div className="text-[16px] font-normal text-[#8C8C8C]">
                                                {t.documentsCount(ragDocuments.length)}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Liste des documents */}
                                    <div className="flex-1 overflow-y-auto py-6 min-h-0">
                                        {loadingDocuments ? (
                                            <div className="h-full flex flex-col items-center justify-center text-gray-500 py-10">
                                                <Loader2 className="w-12 h-12 bank-animate-spin text-blue-600 mb-4" />
                                                <p className="text-sm font-medium">{t.loading}</p>
                                            </div>
                                        ) : ragDocuments.length === 0 ? (
                                            <div className="h-full flex flex-col items-center justify-center text-gray-500 py-10">
                                                <div className="text-lg font-medium text-[#595959] mb-2">
                                                    {t.noDocuments}
                                                </div>
                                                <div
                                                    className="text-[16px] font-normal text-[#BFBFBF] text-center max-w-[298px]"
                                                    dangerouslySetInnerHTML={{ __html: t.uploadFirst }}
                                                />
                                            </div>
                                        ) : (
                                            <div className="space-y-3 pb-4">
                                                {ragDocuments.map((doc, index) => (
                                                    <div
                                                        key={doc.filename}
                                                        className="p-4 bg-white border border-[#F0F0F0] rounded-xl flex items-center justify-between hover:border-blue-300 transition-all duration-200 group"
                                                    >
                                                        <div className="flex items-center gap-4 flex-1 min-w-0">
                                                            <FileIcon />

                                                            <div className="flex-1 min-w-0">
                                                                <div className="text-[16px] font-normal text-[#454545] truncate" title={doc.filename}>
                                                                    {truncateFileName(doc.filename, 25)}
                                                                </div>
                                                                <div className="text-[14px] font-normal text-[#8C8C8C]">
                                                                    {formatFileSize(doc.size_kb)}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <button
                                                            onClick={() => handleDeleteRagDocument(doc.filename)}
                                                            className="p-2 hover:bg-red-50 transition-all duration-200 flex-shrink-0"
                                                            title={t.delete}
                                                            style={{
                                                                border: '0.7px solid #D9D9D9',
                                                                borderRadius: '8px',
                                                                background: '#FFF'
                                                            }}
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                                                                <g clipPath="url(#clip0_2054_12752)">
                                                                    <path d="M3.3335 5.8335H16.6668" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                    <path d="M8.3335 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                    <path d="M11.6665 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                    <path d="M4.1665 5.8335L4.99984 15.8335C4.99984 16.2755 5.17543 16.6994 5.48799 17.012C5.80055 17.3246 6.22448 17.5002 6.6665 17.5002H13.3332C13.7752 17.5002 14.1991 17.3246 14.5117 17.012C14.8242 16.6994 14.9998 16.2755 14.9998 15.8335L15.8332 5.8335" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                    <path d="M7.5 5.83333V3.33333C7.5 3.11232 7.5878 2.90036 7.74408 2.74408C7.90036 2.5878 8.11232 2.5 8.33333 2.5H11.6667C11.8877 2.5 12.0996 2.5878 12.2559 2.74408C12.4122 2.90036 12.5 3.11232 12.5 3.33333V5.83333" stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                                </g>
                                                                <defs>
                                                                    <clipPath id="clip0_2054_12752">
                                                                        <rect width="20" height="20" fill="white" />
                                                                    </clipPath>
                                                                </defs>
                                                            </svg>
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {showOCRScanner && (
                <OCRCardScanner />
            )}

            {/* Live Tracking Panel */}
            {showLiveTracking && (
                <>
                    <div className="bank-live-panel-overlay" onClick={() => setShowLiveTracking(false)} />
                    <div className="bank-live-panel">
                        <div className="bank-live-panel-header">
                            <div className="bank-live-panel-title">
                                <span className="bank-live-tracking-dot" />
                                Live Tracking
                            </div>
                            <button className="bank-live-panel-close" onClick={() => setShowLiveTracking(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <div className="bank-live-panel-body">
                            {/* Session Info */}
                            <div className="bank-live-section">
                                <div className="bank-live-section-title">{currentLanguage === "Français" ? "Session actuelle" : "Current Session"}</div>
                                <div className="bank-live-card">
                                    <div className="bank-live-card-row">
                                        <span className="bank-live-card-label">{currentLanguage === "Français" ? "Statut" : "Status"}</span>
                                        <span className={`bank-live-status-badge ${streaming ? "active" : conversationId ? "active" : "pending"}`}>
                                            <span className="bank-live-tracking-dot" />
                                            {streaming ? (currentLanguage === "Français" ? "En cours..." : "Processing...") : conversationId ? (currentLanguage === "Français" ? "Connecté" : "Connected") : (currentLanguage === "Français" ? "En attente" : "Waiting")}
                                        </span>
                                    </div>
                                    <div className="bank-live-card-row">
                                        <span className="bank-live-card-label">{currentLanguage === "Français" ? "Messages" : "Messages"}</span>
                                        <span className="bank-live-card-value">{messages.length}</span>
                                    </div>
                                    <div className="bank-live-card-row">
                                        <span className="bank-live-card-label">{currentLanguage === "Français" ? "Conversation" : "Conversation"}</span>
                                        <span className="bank-live-card-value">{conversationId ? conversationId.slice(0, 8) + "..." : "—"}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Documents RAG */}
                            <div className="bank-live-section">
                                <div className="bank-live-section-title">{currentLanguage === "Français" ? "Documents RAG" : "RAG Documents"}</div>
                                <div className="bank-live-card">
                                    <div className="bank-live-card-row">
                                        <span className="bank-live-card-label">{currentLanguage === "Français" ? "Documents chargés" : "Loaded documents"}</span>
                                        <span className="bank-live-card-value">{ragDocuments.length}</span>
                                    </div>
                                    <div className="bank-live-card-row">
                                        <span className="bank-live-card-label">{currentLanguage === "Français" ? "Statut RAG" : "RAG Status"}</span>
                                        <span className={`bank-live-status-badge ${ragDocuments.length > 0 ? "active" : "pending"}`}>
                                            {ragDocuments.length > 0 ? "✓ Active" : (currentLanguage === "Français" ? "Aucun document" : "No documents")}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Historique Conversations */}
                            <div className="bank-live-section">
                                <div className="bank-live-section-title">{currentLanguage === "Français" ? "Historique" : "History"}</div>
                                {sessions.length === 0 ? (
                                    <div className="bank-live-card">
                                        <div className="bank-live-card-row">
                                            <span className="bank-live-card-label">{currentLanguage === "Français" ? "Aucune conversation" : "No conversations"}</span>
                                        </div>
                                    </div>
                                ) : (
                                    sessions.slice(0, 5).map((s, i) => (
                                        <div className="bank-live-card" key={s.id}>
                                            <div className="bank-live-card-row">
                                                <span className="bank-live-card-label">{s.title}</span>
                                                <span className="bank-live-card-value">{s.messageCount} msg</span>
                                            </div>
                                            <div className="bank-live-timestamp">{s.lastActivity}</div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default BankAgentChat;
