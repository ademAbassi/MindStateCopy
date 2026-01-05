import React, { useEffect, useRef, useState, useMemo } from "react";
import {
    FileText,
    Loader2,
    MessageSquare,
    Paperclip,
    Send,
    X,
    Zap,
    Folder,
    Trash2,
    AlertCircle,
    CheckCircle,
    Search,
    ChevronDown,
    ChevronRight,
    Plus
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
    initializeBankSession,
    talkToBankAgent,
    getBankAgentHistory,
    deleteBankAgentHistory
} from "../../../api/bankAgent/bankAgentApi";
import {
    listRagDocuments,
    uploadRagDocument,
    deleteRagDocument
} from "../../../api/bankAgent/bankAgentRagApi";

interface BankAgentSession {
    id: string;
    createdAt?: string;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    file?: File;
    downloadUrl?: string;
    filename?: string;
    timestamp?: Date;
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

// Conversation Item Component
const ConversationItem: React.FC<{
    session: SessionInfo;
    isActive: boolean;
    onSelect: () => void;
    onDelete: (e: React.MouseEvent) => void;
}> = ({ session, isActive, onSelect, onDelete }) => {
    return (
        <div
            className="conversation-item-new"
            onClick={onSelect}
            style={{
                background: isActive ? '#F5EDFF' : 'transparent',
            }}
        >
            <div className="conversation-item-content">
                {isActive && <div className="conversation-indicator" />}
                <div className="conversation-title-text">{session.title || "Conversation sans titre"}</div>
            </div>

            <button
                type="button"
                className="conversation-menu-button"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                }}
            >
                <div className="menu-dot" />
                <div className="menu-dot" />
                <div className="menu-dot" />
            </button>
        </div>
    );
};

// Group sessions by time periods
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
        "Aujourd'hui": [],
        "Hier": [],
        "Cette semaine": [],
        "Semaine dernière": [],
        "Ce mois-ci": [],
        "Mois dernier": [],
        "Plus ancien": []
    };

    sessions.forEach(session => {
        const sessionDate = new Date(session.lastActivity);
        const sessionDateOnly = new Date(sessionDate.getFullYear(), sessionDate.getMonth(), sessionDate.getDate());

        if (sessionDateOnly.getTime() === today.getTime()) {
            groups["Aujourd'hui"].push(session);
        } else if (sessionDateOnly.getTime() === yesterday.getTime()) {
            groups["Hier"].push(session);
        } else if (sessionDate >= thisWeekStart && sessionDate < today) {
            groups["Cette semaine"].push(session);
        } else if (sessionDate >= lastWeekStart && sessionDate < thisWeekStart) {
            groups["Semaine dernière"].push(session);
        } else if (sessionDate >= thisMonthStart && sessionDate < thisWeekStart) {
            groups["Ce mois-ci"].push(session);
        } else if (sessionDate >= lastMonthStart && sessionDate < thisMonthStart) {
            groups["Mois dernier"].push(session);
        } else {
            groups["Plus ancien"].push(session);
        }
    });

    // Remove empty groups
    return Object.entries(groups).filter(([_, sessions]) => sessions.length > 0);
};

// Icône "Gérer les documents" (24x24)
const ManageDocumentsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14118)">
            <path d="M15 3V7C15 7.26522 15.1054 7.51957 15.2929 7.70711C15.4804 7.89464 15.7348 8 16 8H20" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M18 17H11C10.4696 17 9.96086 16.7893 9.58579 16.4142C9.21071 16.0391 9 15.5304 9 15V5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H15L20 8V15C20 15.5304 19.7893 16.0391 19.4142 16.4142C19.0391 16.7893 18.5304 17 18 17Z" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M16 17V19C16 19.5304 15.7893 20.0391 15.4142 20.4142C15.0391 20.7893 14.5304 21 14 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V9C5 8.46957 5.21071 7.96086 5.58579 7.58579C5.96086 7.21071 6.46957 7 7 7H9" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_1648_14118">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

// Icône upload grise pour "Documents de l'agent"
const UploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="27" height="34" viewBox="0 0 27 34" fill="none">
        <path d="M13.3333 0L13.5283 0.0116666C13.9004 0.0555397 14.2468 0.223465 14.5116 0.488352C14.7765 0.753238 14.9445 1.09964 14.9883 1.47167L15 1.66667V8.33333L15.0083 8.58333C15.068 9.37695 15.4096 10.123 15.9714 10.6867C16.5333 11.2504 17.2782 11.5944 18.0717 11.6567L18.3333 11.6667H25L25.195 11.6783C25.567 11.7222 25.9134 11.8901 26.1783 12.155C26.4432 12.4199 26.6111 12.7663 26.655 13.1383L26.6667 13.3333V28.3333C26.6667 29.6087 26.1795 30.8359 25.3045 31.7638C24.4296 32.6917 23.2332 33.2502 21.96 33.325L21.6667 33.3333H5C3.72465 33.3334 2.49748 32.8461 3.56957 31.9712C0.641655 31.0963 0.0831541 29.8998 0.00833353 28.6267L7.76741e-09 28.3333V5C-7.10362e-05 3.72465 0.487209 2.49748 1.36214 1.56957C2.23707 0.641655 3.43351 0.0831541 4.70667 0.00833352L5 0H13.3333ZM13.3333 15L13.1833 15.0067L13.0867 15.0183L12.89 15.06L12.715 15.1183L12.5267 15.2083L12.3417 15.3267C12.2755 15.3759 12.2131 15.4299 12.155 15.4883L7.98833 19.655C7.67588 19.9675 7.50036 20.3914 7.50036 20.8333C7.50036 21.2753 7.67588 21.6991 7.98833 22.0117L8.145 22.15C8.46567 22.3988 8.86609 22.5219 9.27114 22.4965C9.67618 22.471 10.058 22.2986 10.345 22.0117L11.6667 20.69V26.6667C11.6667 27.1087 11.8423 27.5326 12.1548 27.8452C12.4674 28.1577 12.8913 28.3333 13.3333 28.3333C13.7754 28.3333 14.1993 28.1577 14.5118 27.8452C14.8244 27.5326 15 27.1087 15 26.6667V20.6917L16.3217 22.0117C16.636 22.3153 17.057 22.4833 17.494 22.4795C17.931 22.4757 18.349 22.3004 18.658 21.9914C18.967 21.6824 19.1423 21.2643 19.1461 20.8273C19.1499 20.3903 18.9819 19.9693 18.6783 19.655L14.5117 15.4883L14.375 15.3667L14.2017 15.2433L14.0383 15.1567L13.855 15.0833L13.6683 15.0333L13.4583 15.005L13.3333 15Z" fill="#BFBFBF"/>
    </svg>
);

// Icône trois points pour historique
const ThreeDotsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14095)">
            <path d="M11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M11 19C11 19.2652 11.1054 19.5196 11.2929 19.7071C11.4804 19.8946 11.7348 20 12 20C12.2652 20 12.5196 19.8946 12.7071 19.7071C12.8946 19.5196 13 19.2652 13 19C13 18.7348 12.8946 18.4804 12.7071 18.2929C12.5196 18.1054 12.2652 18 12 18C11.7348 18 11.4804 18.1054 11.2929 18.2929C11.1054 18.4804 11 18.7348 11 19Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M11 5C11 5.26522 11.1054 5.51957 11.2929 5.70711C11.4804 5.89464 11.7348 6 12 6C12.2652 6 12.5196 5.89464 12.7071 5.70711C12.8946 5.51957 13 5.26522 13 5C13 4.73478 12.8946 4.48043 12.7071 4.29289C12.5196 4.10536 12.2652 4 12 4C11.7348 4 11.4804 4.10536 11.2929 4.29289C11.1054 4.48043 11 4.73478 11 5Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_1648_14095">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

// Icône info bleue pour "Documents de l'agent"
const InfoIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_13050)">
            <path d="M3 12C3 13.1819 3.23279 14.3522 3.68508 15.4442C4.13738 16.5361 4.80031 17.5282 5.63604 18.364C6.47177 19.1997 7.46392 19.8626 8.55585 20.3149C9.64778 20.7672 10.8181 21 12 21C13.1819 21 14.3522 20.7672 15.4442 20.3149C16.5361 19.8626 17.5282 19.1997 18.364 18.364C19.1997 17.5282 19.8626 16.5361 20.3149 15.4442C20.7672 14.3522 21 13.1819 21 12C21 9.61305 20.0518 7.32387 18.364 5.63604C16.6761 3.94821 14.3869 3 12 3C9.61305 3 7.32387 3.94821 5.63604 5.63604C3.94821 7.32387 3 9.61305 3 12Z" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M12 9H12.01" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M11 12H12V16H13" stroke="#0053E0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_1648_13050">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

// Icône d'alerte de suppression - MODIFIÉE pour être plus petite
const DeleteAlertIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none">
        <g clipPath="url(#clip0_1703_10845)">
            <path d="M16 2.6665C23.3646 2.6665 29.3333 8.63518 29.3333 15.9998C29.3367 19.5004 27.9626 22.8617 25.5084 25.3579C23.0542 27.8542 19.7167 29.2851 16.2166 29.3419C12.7164 29.3985 9.33432 28.0765 6.80052 25.661C4.26672 23.2456 2.7845 19.9306 2.67386 16.4317L2.66666 15.9998L2.67252 15.6264C2.86986 8.43576 8.76056 2.6665 16 2.6665ZM16.0138 19.9998L15.8446 20.0091C15.5205 20.0476 15.2218 20.2037 15.005 20.4477C14.7884 20.6917 14.6686 21.0067 14.6686 21.333C14.6686 21.6594 14.7884 21.9744 15.005 22.2184C15.2218 22.4624 15.5205 22.6185 15.8446 22.6571L16 22.6665L16.1698 22.6571C16.4939 22.6185 16.7926 22.4624 17.0093 22.2184C17.2261 21.9744 17.3459 21.6594 17.3457 21.333C17.3457 21.0067 17.2261 20.6917 17.0093 20.4477C16.7926 20.2037 16.4939 20.0476 16.1698 20.0091L16.0138 19.9998ZM16 9.33301C15.6739 9.33315 15.3587 9.4531 15.1147 9.67001C14.8707 9.88693 14.7147 10.1861 14.6766 10.5104L14.6672 10.6663V15.9998L14.6766 16.1558C14.7151 16.4799 14.8712 16.7786 15.1152 16.9954C15.3592 17.2122 15.6742 17.332 16.0006 17.332C16.3271 17.332 16.6421 17.2122 16.8861 16.9954C17.1301 16.7786 17.2862 16.4799 17.3246 16.1558L17.334 15.9998V10.6663L17.3246 10.5104C17.2871 10.1861 17.1304 9.88693 16.8863 9.67001C16.6423 9.4531 16.3271 9.33315 16 9.33301Z" fill="#D02B23"/>
        </g>
        <defs>
            <clipPath id="clip0_1703_10845">
                <rect width="32" height="32" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

// Icône de fichier SVG
const FileIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">
        <g clipPath="url(#clip0_1648_13072)">
            <path d="M20.0001 3.3335L20.1951 3.34516C20.5671 3.38904 20.9135 3.55696 21.1784 3.82185C21.4433 4.08673 21.6112 4.43313 21.6551 4.80516L21.6667 5.00016V11.6668L21.6751 11.9168C21.7347 12.7104 22.0763 13.4565 22.6382 14.0202C23.2 14.5839 23.945 14.9279 24.7384 14.9902L25.0001 15.0002H31.6667L31.8617 15.0118C32.2338 15.0557 32.5802 15.2236 32.8451 15.4885C33.1099 15.7534 33.2779 16.0998 33.3217 16.4718L33.3334 16.6668V31.6668C33.3335 32.9422 32.8462 34.1694 31.9713 35.0973C31.0963 36.0252 29.8999 36.5837 28.6267 36.6585L28.3334 36.6668H11.6667C10.3914 36.6669 9.16422 36.1796 8.23631 35.3047C7.3084 34.4298 6.7499 33.2333 6.67508 31.9602L6.66675 31.6668V8.3335C6.66668 7.05814 7.15396 5.83097 8.02889 4.90306C8.90382 3.97515 10.1003 3.41665 11.3734 3.34183L11.6667 3.3335H20.0001ZM26.1784 20.4885C25.8659 20.176 25.442 20.0005 25.0001 20.0005C24.5581 20.0005 24.1343 20.176 23.8217 20.4885L18.3334 25.9752L16.1784 23.8218C16.0247 23.6626 15.8408 23.5357 15.6374 23.4483C15.4341 23.361 15.2154 23.315 14.9941 23.3131C14.7728 23.3112 14.5533 23.3533 14.3485 23.4371C14.1437 23.5209 13.9576 23.6447 13.8011 23.8012C13.6446 23.9577 13.5208 24.1437 13.437 24.3486C13.3532 24.5534 13.3111 24.7729 13.313 24.9942C13.3149 25.2155 13.3609 25.4342 13.4482 25.6375C13.5356 25.8408 13.6626 26.0247 13.8217 26.1785L17.1551 29.5118C17.4676 29.8243 17.8915 29.9998 18.3334 29.9998C18.7754 29.9998 19.1992 29.8243 19.5117 29.5118L26.1784 22.8452C26.4909 22.5326 26.6664 22.1088 26.6664 21.6668C26.6664 21.2249 26.4909 20.801 26.1784 20.4885ZM25.0001 4.9985L31.6667 11.6668H25.0001V4.9985Z" fill="#89D285"/>
        </g>
        <defs>
            <clipPath id="clip0_1648_13072">
                <rect width="40" height="40" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

// Icônes pour les catégories d'aide
const AnalyzeIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1681_6174)">
            <path d="M12 2L12.117 2.007C12.3402 2.03332 12.5481 2.13408 12.707 2.29301C12.8659 2.45194 12.9667 2.65978 12.993 2.883L13 3V7L13.005 7.15C13.0408 7.62617 13.2458 8.07383 13.5829 8.41203C13.92 8.75023 14.3669 8.95666 14.843 8.994L15 9H19L19.117 9.007C19.3402 9.03332 19.5481 9.13408 19.707 9.29301C19.8659 9.45194 19.9667 9.65978 19.993 9.883L20 10V19C20 19.7652 19.7077 20.5015 19.1827 21.0583C18.6578 21.615 17.9399 21.9501 17.176 21.995L17 22H7C6.23479 22 5.49849 21.7077 4.94174 21.1827C4.38499 20.6578 4.04989 19.9399 4.005 19.176L4 19V5C3.99996 4.23479 4.29233 3.49849 4.81728 2.94174C5.34224 2.38499 6.06011 2.04989 6.824 2.005L7 2H12ZM9 12C8.73478 12 8.48043 12.1054 8.29289 12.2929C8.10536 12.4804 8 12.7348 8 13V18C8 18.2652 8.10536 18.5196 8.29289 18.7071C8.48043 18.8946 8.73478 19 9 19C9.26522 19 9.51957 18.8946 9.70711 18.7071C9.89464 18.5196 10 18.2652 10 18V13C10 12.7348 9.89464 12.4804 9.70711 12.2929C9.51957 12.1054 9.26522 12 9 12ZM12 16C11.7348 16 11.4804 16.1054 11.2929 16.2929C11.1054 16.4804 11 16.7348 11 17V18C11 18.2652 11.1054 18.5196 11.2929 18.7071C11.4804 18.8946 11.7348 19 12 19C12.2652 19 12.5196 18.8946 12.7071 18.7071C12.8946 18.5196 13 18.2652 13 18V17C13 16.7348 12.8946 16.4804 12.7071 16.2929C12.5196 16.1054 12.2652 16 12 16ZM15 14C14.7348 14 14.4804 14.1054 14.2929 14.2929C14.1054 14.4804 14 14.7348 14 15V18C14 18.2652 14.1054 18.5196 14.2929 18.7071C14.4804 18.8946 14.7348 19 14 19C14.2652 19 14.5196 18.8946 14.7071 18.7071C14.8946 18.5196 15 18.2652 15 18V15C15 14.7348 15.8946 14.4804 15.7071 14.2929C15.5196 14.1054 15.2652 14 15 14Z" fill="#79A7FA"/>
            <path d="M19 7.00002H15L14.999 2.99902L19 7.00002Z" fill="#79A7FA"/>
        </g>
        <defs>
            <clipPath id="clip0_1681_6174">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const AccountIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1681_6170)">
            <path d="M22 10V16C22 17.0609 21.5786 18.0783 20.8284 18.8284C20.0783 19.5786 19.0609 20 18 20H6C4.93913 20 3.92172 19.5786 3.17157 18.8284C2.42143 18.0783 2 17.0609 2 16V10H22ZM7.01 14H7C6.86868 14.0007 6.73877 14.0272 6.6177 14.078C6.49662 14.1289 6.38675 14.2031 6.29436 14.2964C6.10776 14.4849 6.00367 14.7398 6.005 15.005C6.00566 15.1363 6.03217 15.2662 6.08303 15.3873C6.1339 15.5084 6.20811 15.6182 6.30143 15.7106C6.39475 15.803 6.50536 15.8761 6.62694 15.9258C6.74851 15.9754 6.87868 16.0007 7.01 16C7.27522 16 7.52957 15.8946 7.71711 15.7071C7.90464 15.5196 8.01 15.2652 8.01 15C8.01 14.7348 7.90464 14.4804 7.71711 14.2929C7.52957 14.1054 7.27522 14 7.01 14ZM13 14H11C10.7348 14 10.4804 14.1054 10.2929 14.2929C10.1054 14.4804 10 14.7348 10 15C10 15.2652 10.1054 15.5196 10.2929 15.7071C10.4804 15.8946 10.7348 16 11 16H13C13.2652 16 13.5196 15.8946 13.7071 15.7071C13.8946 15.5196 14 15.2652 14 15C14 14.7348 13.8946 14.4804 13.7071 14.2929C13.5196 14.1054 13.2652 14 13 14ZM18 4C19.0609 4 20.0783 4.42143 20.8284 5.17157C21.5786 5.92172 22 6.93913 22 8H2C2 6.93913 2.42143 5.92172 3.17157 5.17157C3.92172 4.42143 4.93913 4 6 4H18Z" fill="#79A7FA"/>
        </g>
        <defs>
            <clipPath id="clip0_1681_6170">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const AdminIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1681_6179)">
            <path d="M17.997 4.17C18.5827 4.37638 19.09 4.75945 19.4487 5.26635C19.8075 5.77324 20.0001 6.37899 20 7V19C20 19.7956 19.6839 20.5587 19.1213 21.1213C18.5587 21.6839 17.7956 22 17 22H7C6.20435 22 5.44129 21.6839 4.87868 21.1213C4.31607 20.5587 4 19.7956 4 19V7C3.99989 6.37899 4.19251 5.77324 4.55128 5.26635C4.91005 4.75945 5.41728 4.37638 6.003 4.17C6.04684 5.20061 6.48713 6.17443 7.23194 6.88812C7.97674 7.6018 8.96846 8.00016 10 8H14C14.9912 8.00009 15.947 7.63219 16.6824 6.96761C17.4177 6.30303 17.8801 5.38911 17.98 4.403L17.997 4.17ZM9.01 15H9C8.74512 15.0003 8.49997 15.0979 8.31463 15.2728C8.1293 15.4478 8.01776 15.687 8.00283 15.9414C7.98789 16.1958 8.07067 16.4464 8.23426 16.6418C8.39785 16.8373 8.6299 16.9629 8.883 16.993L9.01 17C9.27522 17 9.52957 16.8946 9.71711 16.7071C9.90464 16.5196 10.01 16.2652 10.01 16C10.01 15.7348 9.90464 15.4804 9.71711 15.2929C9.52957 15.1054 9.27522 15 9.01 15ZM15 15H13C12.7348 15 12.4804 15.1054 12.2929 15.2929C12.1054 15.4804 12 15.7348 12 16C12 16.2652 12.1054 16.5196 12.2929 16.7071C12.4804 16.8946 12.7348 17 13 17H15C15.2652 17 15.5196 16.8946 15.7071 16.7071C15.8946 16.5196 16 16.2652 16 16C16 15.7348 15.8946 15.4804 15.7071 15.2929C15.5196 15.1054 15.2652 15 15 15ZM9.01 11H9C8.74512 11.0003 8.49997 11.0979 8.31463 11.2728C8.1293 11.4478 8.01776 11.687 8.00283 11.9414C7.98789 12.1958 8.07067 12.4464 8.23426 12.6418C8.39785 12.8373 8.6299 12.9629 8.883 12.993L9.01 13C9.27522 13 9.52957 12.8946 9.71711 12.7071C9.90464 12.5196 10.01 12.2652 10.01 12C10.01 11.7348 9.90464 11.4804 9.71711 11.2929C9.52957 11.1054 9.27522 11 9.01 11ZM15 11H13C12.7348 11 12.4804 11.1054 12.2929 11.2929C12.1054 11.4804 12 11.7348 12 12C12 12.2652 12.1054 12.5196 12.2929 12.7071C12.4804 12.8946 12.7348 13 13 13H15C15.2652 13 15.5196 12.8946 15.7071 12.7071C15.8946 12.5196 16 12.2652 16 12C16 11.7348 15.8946 11.4804 15.7071 11.2929C15.5196 11.1054 15.2652 11 15 11ZM14 2C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4C16 4.53043 15.7893 5.03914 15.4142 5.41421C15.0391 5.78929 14.5304 6 14 6H10C9.46957 6 8.96086 5.78929 8.58579 5.41421C8.21071 5.03914 8 4.53043 8 4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14Z" fill="#79A7FA"/>
        </g>
        <defs>
            <clipPath id="clip0_1681_6179">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const AdviceIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1681_6183)">
            <path d="M3 17L9 11L13 15L21 7" stroke="#79A7FA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M14 7H21V14" stroke="#79A7FA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_1681_6183">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const BankAgentChat: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "Bonjour ! Je suis votre Agent Bancaire.",
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [thinking, setThinking] = useState(false);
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

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const ragFileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        loadSessionsFromStorage();
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, uploading]);

    useEffect(() => {
        if (showDocuments) {
            loadRagDocuments();
        }
    }, [showDocuments]);

    const loadSessionsFromStorage = () => {
        try {
            const stored = localStorage.getItem("bankAgentSessions");
            if (stored) {
                const parsed = JSON.parse(stored);
                setSessions(parsed);
            }
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
        }
    };

    const saveSessionToStorage = (session: SessionInfo) => {
        try {
            const stored = localStorage.getItem("bankAgentSessions");
            let sessions: SessionInfo[] = stored ? JSON.parse(stored) : [];
            
            const existingIndex = sessions.findIndex(s => s.id === session.id);
            if (existingIndex >= 0) {
                sessions[existingIndex] = {
                    ...sessions[existingIndex],
                    lastActivity: session.lastActivity,
                    messageCount: session.messageCount,
                    preview: session.preview,
                    title: session.title,
                };
            } else {
                sessions.unshift(session);
            }
            
            sessions.sort((a, b) => {
                const dateA = new Date(a.lastActivity).getTime();
                const dateB = new Date(b.lastActivity).getTime();
                return dateB - dateA;
            });
            
            localStorage.setItem("bankAgentSessions", JSON.stringify(sessions));
            loadSessionsFromStorage();
        } catch (error) {
            console.log("Erreur sauvegarde session:", error);
        }
    };

    const loadRagDocuments = async () => {
        setLoadingDocuments(true);
        try {
            const docs = await listRagDocuments();
            setRagDocuments(docs);
        } catch (error: any) {
            console.error("Erreur chargement documents RAG:", error);
            showNotification("error", "Impossible de charger les documents");
        } finally {
            setLoadingDocuments(false);
        }
    };

    const showNotification = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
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
        setLoadingHistory(true);

        try {
            const response = await initializeBankSession();
            const newSessionId = response.session_id;
            
            setSessionId(newSessionId);
            setMessages([
                {
                    role: "assistant",
                    content: "Bonjour ! Je suis votre Agent Bancaire.",
                    timestamp: new Date(),
                }
            ]);

            const newSession: SessionInfo = {
                id: newSessionId,
                title: "💬 Nouvelle conversation",
                preview: "Session créée",
                lastActivity: new Date().toISOString(),
                messageCount: 1
            };

            saveSessionToStorage(newSession);
        } catch (error: any) {
            setMessages([{
                role: "assistant",
                content: `❌ Erreur de connexion\n\n${error.message || "Impossible de créer une nouvelle session"}`,
                timestamp: new Date(),
            }]);
        } finally {
            setLoadingHistory(false);
        }
    };

    const loadSession = async (sessionIdToLoad: string) => {
        if (sessionIdToLoad === "new") {
            await createNewSession();
            return;
        }

        setShowDocuments(false);
        setLoadingHistory(true);

        try {
            const history = await getBankAgentHistory(sessionIdToLoad);
            
            if (history.messages && history.messages.length > 0) {
                const formattedMessages: Message[] = history.messages.map((msg: any) => ({
                    role: msg.role as "user" | "assistant",
                    content: msg.content,
                    timestamp: new Date(),
                }));
                setMessages(formattedMessages);
            } else {
                setMessages([
                    {
                        role: "assistant",
                        content: "Bonjour ! Je suis votre Agent Bancaire.",
                        timestamp: new Date(),
                    }
                ]);
            }

            setSessionId(sessionIdToLoad);
        } catch (error: any) {
            console.log("Erreur chargement historique:", error);
            const stored = localStorage.getItem("bankAgentSessions");
            if (stored) {
                const sessions: SessionInfo[] = JSON.parse(stored);
                const session = sessions.find(s => s.id === sessionIdToLoad);
                if (session) {
                    setMessages([{
                        role: "assistant",
                        content: `📁 Session locale chargée\n\n${session.title}\n\nDémarrez une nouvelle conversation.`,
                        timestamp: new Date(),
                    }]);
                    setSessionId(sessionIdToLoad);
                } else {
                    setMessages([{
                        role: "assistant",
                        content: `⚠️ Session introuvable\n\nChoisissez une autre session ou créez-en une nouvelle.`,
                        timestamp: new Date(),
                    }]);
                    setSessionId(null);
                }
            } else {
                setMessages([{
                    role: "assistant",
                    content: `⚠️ Session introuvable\n\nCréons une nouvelle session pour commencer.`,
                    timestamp: new Date(),
                }]);
                setSessionId(null);
            }
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (sessionIdToDelete: string, e: React.MouseEvent) => {
        e.stopPropagation();
        
        if (!window.confirm("Voulez-vous vraiment supprimer cette session ?")) {
            return;
        }

        try {
            await deleteBankAgentHistory(sessionIdToDelete);
        } catch (e) {
            console.warn("Backend deletion failed, removing locally anyway");
        }

        const stored = localStorage.getItem("bankAgentSessions");
        if (stored) {
            const sessions: SessionInfo[] = JSON.parse(stored);
            const filtered = sessions.filter((s: SessionInfo) => s.id !== sessionIdToDelete);
            localStorage.setItem("bankAgentSessions", JSON.stringify(filtered));
            loadSessionsFromStorage();
        }

        if (sessionId === sessionIdToDelete) {
            setSessionId(null);
            setMessages([
                {
                    role: "assistant",
                    content: "Bonjour ! Je suis votre Agent Bancaire.",
                    timestamp: new Date(),
                }
            ]);
        }
    };

    const sendMessage = async () => {
        if ((!input.trim() && !file) || uploading || thinking) return;

        if (!sessionId) {
            await createNewSession();
            await new Promise(resolve => setTimeout(resolve, 500));
            if (!sessionId) return;
        }

        const userMsg = input.trim();
        const userMessage: Message = {
            role: "user",
            content: userMsg,
            file: file || undefined,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        setInput("");
        setThinking(true);

        const fileToSend = file;
        setFile(null);

        try {
            const result = await talkToBankAgent(sessionId!, userMsg, fileToSend);

            if (result.file) {
                const url = window.URL.createObjectURL(result.file);
                setMessages(prev => [
                    ...prev,
                    {
                        role: "assistant",
                        content: result.response || "Votre document modifié est prêt.",
                        downloadUrl: url,
                        filename: result.filename || "document.docx",
                        timestamp: new Date(),
                    }
                ]);
            } else {
                setMessages(prev => [
                    ...prev,
                    {
                        role: "assistant",
                        content: result.response || "Message reçu avec succès.",
                        timestamp: new Date(),
                    }
                ]);
            }

            const stored = localStorage.getItem("bankAgentSessions");
            if (stored) {
                const sessions: SessionInfo[] = JSON.parse(stored);
                const sessionIndex = sessions.findIndex(s => s.id === sessionId);
                if (sessionIndex >= 0) {
                    let newTitle = sessions[sessionIndex].title;
                    if (sessions[sessionIndex].title === "💬 Nouvelle conversation" && userMsg) {
                        const titleFromMessage = userMsg.substring(0, 30).trim();
                        newTitle = titleFromMessage + (userMsg.length > 30 ? "..." : "");
                    }

                    const updatedSession = {
                        ...sessions[sessionIndex],
                        title: newTitle,
                        lastActivity: new Date().toISOString(),
                        messageCount: sessions[sessionIndex].messageCount + 2,
                        preview: userMsg.substring(0, 50) + (userMsg.length > 50 ? "..." : ""),
                    };
                    sessions[sessionIndex] = updatedSession;
                    
                    sessions.sort((a, b) => {
                        const dateA = new Date(a.lastActivity).getTime();
                        const dateB = new Date(b.lastActivity).getTime();
                        return dateB - dateA;
                    });
                    
                    localStorage.setItem("bankAgentSessions", JSON.stringify(sessions));
                    loadSessionsFromStorage();
                }
            }

        } catch (error: any) {
            const errorMsg = error.message || "Service temporairement indisponible. Veuillez réessayer.";
            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: `❌ Erreur\n\n${errorMsg}`,
                    timestamp: new Date(),
                }
            ]);
        } finally {
            setThinking(false);
        }
    };

    const handleRagFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.type !== "application/pdf") {
            showNotification("error", "Seuls les fichiers PDF sont acceptés");
            e.target.value = "";
            return;
        }

        setUploadingDocument(true);
        try {
            await uploadRagDocument(file);
            showNotification("success", `${file.name} uploadé avec succès`);
            await loadRagDocuments();
        } catch (error: any) {
            showNotification("error", error.message || "Erreur lors de l'upload");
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
                `${documentToDelete} supprimé (${response.deleted_vectors || 0} vecteurs supprimés)`
            );
            await loadRagDocuments();
        } catch (error: any) {
            showNotification("error", error.message || "Erreur lors de la suppression");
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
            return `${sizeKb.toFixed(1)} KB`;
        }
        return `${(sizeKb / 1024).toFixed(2)} MB`;
    };

    const truncateFileName = (filename: string, maxLength: number = 30) => {
        if (filename.length <= maxLength) return filename;
        return filename.substring(0, maxLength - 3) + '...';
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
                alert("❌ Seuls les fichiers .doc et .docx sont acceptés.");
                e.target.value = "";
                return;
            }

            setFile(selectedFile);
            e.target.value = "";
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
    const groupedSessions = useMemo(() => groupSessionsByDate(filteredSessions), [filteredSessions]);

    // Ajout du CSS inline avec les modifications demandées
    const styles = `
        .conversations-sidebar-new {
            width: 320px;
            min-width: 320px;
            max-width: 320px;
            background: white;
            border-radius: 16px;
            border: 1px solid #F0F0F0;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            transition: all 0.3s ease;
            height: calc(100vh - 56px);
            margin-top: 8px;
        }

        .sidebar-header {
            min-height: 49px;
            padding: 12px 24px;
            border-bottom: 0.5px solid #D9D9D9;
            background: white;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .sidebar-title {
            color: #262626;
            font-size: 20px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
            margin: 0;
        }

        .sidebar-collapse-btn {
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

        .sidebar-collapse-btn:hover {
            color: #7A1ECB;
            transform: scale(1.1);
        }

        .sidebar-content {
            flex: 1;
            padding: 24px;
            display: flex;
            flex-direction: column;
            gap: 16px;
            overflow: hidden;
        }

        .search-box {
            height: 44px;
            padding: 0 8px;
            background: white;
            border-radius: 12px;
            border: 0.7px solid #D9D9D9;
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .search-icon2 {
            flex-shrink: 0;
        }

        .search-input2 {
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

        .search-input2::placeholder {
            color: #BFBFBF;
            font-size: small;
        }

        .new-conversation-button {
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

        .new-conversation-button:hover {
            background: #0047C4;
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(0, 83, 224, 0.2);
        }

        .new-conversation-button span {
            color: white;
            font-size: 16px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
        }

        .new-conversation-button svg {
            color: white;
        }

        .conversations-scroll {
            flex: 1;
            overflow-y: auto;
            padding: 12px 0;
            display: flex;
            flex-direction: column;
        }

        .conversations-scroll::-webkit-scrollbar {
            width: 6px;
        }

        .conversations-scroll::-webkit-scrollbar-track {
            background: transparent;
        }

        .conversations-scroll::-webkit-scrollbar-thumb {
            background: #D9D9D9;
            border-radius: 3px;
        }

        .conversations-scroll::-webkit-scrollbar-thumb:hover {
            background: #BFBFBF;
        }

        .grouped-conversations {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .conversation-group {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .group-header {
            padding: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: pointer;
            user-select: none;
        }

        .group-header:hover {
            background: #FCFCFC;
            border-radius: 8px;
        }

        .group-title {
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
        }

        .group-toggle-btn {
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

        .group-items {
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding-left: 0;
        }

        .conversation-item-new {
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

        .conversation-item-new:hover {
            background: #F5EDFF;
        }

        .conversation-item-content {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        .conversation-indicator {
            width: 8px;
            height: 8px;
            background: #9C49E4;
            flex-shrink: 0;
            border-radius: 50%;
        }

        .conversation-title-text {
            flex: 1;
            color: #595959;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .conversation-menu-button {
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

        .menu-dot {
            width: 1.67px;
            height: 1.67px;
            border-radius: 50%;
            background: #BFBFBF;
            border: 2px solid #BFBFBF;
        }

        .status-text {
            padding: 12px;
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }

        .error-text {
            padding: 12px;
            color: #ff4d4f;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }

        .no-conversations-text {
            padding: 12px;
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            text-align: center;
        }

        .conversations-container {
            display: flex;
            height: 100vh;
            background: #FCFCFC;
            padding: 16px;
            gap: 8px;
            padding-top: 24px;
            overflow: hidden;
        }

        .chat-area {
            flex: 1;
            background: #ffffff;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            border-radius: 16px;
            border: 1px solid #F0F0F0;
            margin: 0;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
            height: calc(100vh - 56px);
            margin-top: 8px;
        }
        
        /* MODIFICATION: Message de bienvenue SANS le container gris */
        .welcome-message-container {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        
        .welcome-title {
            font-size: 18px;
            font-weight: 600;
            color: #262626;
            margin: 0;
            line-height: 24px;
        }
        
        .welcome-subtitle {
            font-size: 14px;
            font-weight: 500;
            color: #454545;
            line-height: 20px;
            margin: 0;
        }
        
        .help-categories-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 8px;
            margin-top: 4px;
        }
        
        .help-category-item {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 10px 12px;
            background: #FFFFFF;
            border: 1px solid #F0F0F0;
            border-radius: 8px;
            transition: all 0.2s ease;
            cursor: pointer;
        }
        
        .help-category-item:hover {
            border-color: #D9D9D9;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
        }
        
        .category-icon {
            flex-shrink: 0;
        }
        
        .category-text {
            font-size: 13px;
            font-weight: 500;
            color: #454545;
            line-height: 18px;
        }

        /* MODIFICATION: Styles pour le conteneur de saisie de message - MOINS LONG (900px) */
        .message-input-container {
            display: flex;
            width: 100%;
            max-width: 900px; /* Réduit de 1160px à 900px */
            padding: 24px;
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            border-radius: 12px;
            border: 1px solid #9CC0FF;
            background: var(--shades-neutrals-black-1, #FFF);
            margin: 0 auto 24px auto;
            box-sizing: border-box;
        }

        .input-content {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            gap: 12px;
        }

        .input-left-section {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
        }

        .file-attach-button {
            padding: 12px;
            background: #F5F5F5;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        .file-attach-button:hover {
            background: #E8F0FF;
        }

        .message-textarea {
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

        .message-textarea::placeholder {
            color: #8C8C8C;
            font-weight: 400;
        }

        .send-button {
            padding: 12px;
            background: #0053E0;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 48px;
            min-height: 48px;
            box-shadow: 0 2px 4px rgba(0, 83, 224, 0.2);
            flex-shrink: 0;
        }

        .send-button:hover:not(:disabled) {
            background: #0047C4;
            transform: translateY(-1px);
            box-shadow: 0 4px 8px rgba(0, 83, 224, 0.3);
        }

        .send-button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        .input-hint {
            color: #8C8C8C;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 400;
            margin-top: 4px;
            width: 100%;
            text-align: left;
        }

        .input-hint strong {
            font-weight: 600;
            color: #595959;
        }

        /* Container pour le conteneur de saisie - assure l'adaptabilité */
        .input-wrapper {
            width: 100%;
            display: flex;
            justify-content: center;
            padding: 0 24px;
            box-sizing: border-box;
        }

        /* Zone des messages avec scroll vertical seulement */
        .messages-container {
            flex: 1;
            overflow-y: auto;
            padding: 24px;
            min-height: 0;
        }

        /* Assure que le conteneur principal ne dépasse pas */
        .main-container {
            overflow: hidden;
            max-width: 100%;
        }
    `;

    return (
        <div className="h-[calc(100vh-20px)] bg-white text-gray-900 overflow-hidden relative main-container">
            <style>{styles}</style>
            
            {/* Notification */}
            {notification && (
                <div className={`fixed top-24 right-6 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl border-2 animate-in slide-in-from-top-4 duration-300 ${
                    notification.type === "success"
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

            {/* MODIFICATION: Alerte de suppression plus petite et fine */}
            {showDeleteAlert && (
                <div className="fixed inset-0 bg-black/30 z-[100] flex items-center justify-center p-4">
                    <div className="p-5 bg-white rounded-xl shadow-lg border border-gray-200 inline-flex flex-col justify-start items-start gap-6 max-w-sm w-full">
                        <div className="flex flex-col justify-start items-center gap-3 w-full">
                            <DeleteAlertIcon />
                            <div className="text-center text-neutral-800 text-xl font-semibold">
                                Supprimer le document ?
                            </div>
                            <div className="text-center text-neutral-500 text-sm font-medium">
                                Cette action est définitive. Vous ne pourrez pas récupérer ce document.
                            </div>
                        </div>
                        <div className="self-stretch inline-flex justify-end items-center gap-3 w-full">
                            <button
                                onClick={cancelDeleteDocument}
                                className="flex-1 px-4 py-2.5 bg-neutral-50 rounded-xl border border-gray-300 flex justify-center items-center gap-2 hover:bg-neutral-100 transition-colors"
                            >
                                <div className="text-zinc-700 text-sm font-semibold">
                                    Annuler
                                </div>
                            </button>
                            <button
                                onClick={confirmDeleteDocument}
                                className="flex-1 px-4 py-2.5 bg-red-600 rounded-xl flex justify-center items-center gap-2 hover:bg-red-700 transition-colors"
                            >
                                <div className="text-white text-sm font-semibold">
                                    Supprimer
                                </div>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Container principal */}
            <div className="conversations-container">
                {/* SIDEBAR HISTORIQUE */}
                <div className="conversations-sidebar-new">
                    {/* Header */}
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">Historique</h2>
                        <button className="p-1 hover:bg-gray-100 rounded transition-colors">
                            <ThreeDotsIcon />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="sidebar-content">
                        {/* Search */}
                        <div className="search-box">
                            <Search className="search-icon2" size={20} color="#595959" />
                            <input
                                type="text"
                                placeholder="Rechercher une conversation..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="search-input2"
                            />
                        </div>

                        {/* Bouton Nouvelle Conversation */}
                        <button
                            type="button"
                            className="new-conversation-button"
                            onClick={() => loadSession("new")}
                        >
                            <Plus size={20} strokeWidth={2.5} />
                            <span>Nouvelle conversation</span>
                        </button>

                        {/* Conversations List */}
                        <div className="conversations-scroll">
                            {sessions.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center gap-2 py-10">
                                    <div className="text-lg font-medium text-[#595959]">
                                        Aucune conversation trouvée !
                                    </div>
                                    <div className="text-[16px] font-medium text-[#BFBFBF] text-center max-w-[298px]">
                                        Démarrez votre première conversation<br />
                                        dans le panneau de droite.
                                    </div>
                                </div>
                            ) : (
                                <div className="grouped-conversations">
                                    {groupedSessions.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);
                                        
                                        return (
                                            <div key={groupName} className="conversation-group">
                                                <div 
                                                    className="group-header"
                                                    onClick={() => toggleGroup(groupName)}
                                                >
                                                    <span className="group-title">{groupName}</span>
                                                    <button type="button" className="group-toggle-btn">
                                                        {isExpanded ? (
                                                            <ChevronDown size={18} />
                                                        ) : (
                                                            <ChevronRight size={18} />
                                                        )}
                                                    </button>
                                                </div>
                                                {isExpanded && (
                                                    <div className="group-items">
                                                        {groupSessions.map(session => (
                                                            <ConversationItem
                                                                key={session.id}
                                                                session={session}
                                                                isActive={sessionId === session.id}
                                                                onSelect={() => loadSession(session.id)}
                                                                onDelete={(e: React.MouseEvent) => deleteSession(session.id, e)}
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

                {/* CONTENEUR DROITE - Position relative pour le document panel */}
                <div className="flex-1 h-full relative">
                    {/* ZONE CHAT PRINCIPALE */}
                    <div className="chat-area">
                        {/* HEADER du chat principal */}
                        <div className="p-6 border-b border-[#F0F0F0] flex-shrink-0">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="text-xl font-semibold text-[#262626]">
                                        Agent Bancaire
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 bg-[#43C241] rounded-full"></div>
                                        <div className="text-[16px] font-medium text-[#8C8C8C]">
                                            Prêt à discuter
                                        </div>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowDocuments(!showDocuments)}
                                    className="px-4 py-3 bg-[#FCFCFC] border border-[#D9D9D9] rounded-2xl hover:bg-[#F5F5F5] transition-colors flex items-center gap-3"
                                >
                                    <ManageDocumentsIcon />
                                    <span className="text-[16px] font-semibold text-[#454545]">
                                        Gérer les documents
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* MODIFICATION: ZONE MESSAGES avec container séparé */}
                        <div className="messages-container" ref={messagesEndRef}>
                            {loadingHistory ? (
                                <div className="h-full flex justify-center items-center py-10">
                                    <div className="flex flex-col items-center gap-4 text-gray-600">
                                        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                                        <span className="text-sm font-medium">Chargement...</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6 pb-4">
                                    {messages.map((msg, i) => (
                                        <div
                                            key={i}
                                            className={`${msg.role === "user" ? "text-right" : "text-left"}`}
                                        >
                                            <div className={`inline-block max-w-[80%] ${msg.role === "user" ? "ml-auto" : ""}`}>
                                                {msg.role === "user" && (
                                                    <div className="bg-[#0053E0] text-white px-4 py-3 rounded-2xl rounded-tr-none">
                                                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                                        {msg.file && (
                                                            <div className="mt-2 p-2 bg-blue-800/30 rounded-lg">
                                                                <FileText className="w-4 h-4 inline mr-2" />
                                                                <span className="text-xs truncate max-w-[200px]">{msg.file.name}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {msg.role === "assistant" && (
                                                    <div className="px-4 py-3">
                                                        {i === 0 ? (
                                                            <div className="welcome-message-container">
                                                                <h3 className="welcome-title">Bonjour ! Je suis votre Agent Bancaire.</h3>
                                                                <p className="welcome-subtitle">
                                                                    Comment puis-je vous aider aujourd'hui ? Envoyez-moi vos questions ou documents pour commencer !
                                                                </p>
                                                                <div className="help-categories-grid">
                                                                    <div className="help-category-item">
                                                                        <div className="category-icon">
                                                                            <AnalyzeIcon />
                                                                        </div>
                                                                        <span className="category-text">Analyser un relevé</span>
                                                                    </div>
                                                                    <div className="help-category-item">
                                                                        <div className="category-icon">
                                                                            <AccountIcon />
                                                                        </div>
                                                                        <span className="category-text">Informations sur votre compte</span>
                                                                    </div>
                                                                    <div className="help-category-item">
                                                                        <div className="category-icon">
                                                                            <AdminIcon />
                                                                        </div>
                                                                        <span className="category-text">Assistance administrative</span>
                                                                    </div>
                                                                    <div className="help-category-item">
                                                                        <div className="category-icon">
                                                                            <AdviceIcon />
                                                                        </div>
                                                                        <span className="category-text">Conseils financiers personnalisés</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="bg-gray-50 border border-gray-200 px-4 py-3 rounded-2xl rounded-tl-none">
                                                                <div className="text-sm text-gray-800">
                                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                                        {msg.content}
                                                                    </ReactMarkdown>
                                                                    {msg.downloadUrl && (
                                                                        <a
                                                                            href={msg.downloadUrl}
                                                                            download={msg.filename}
                                                                            className="mt-3 inline-block px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 transition"
                                                                        >
                                                                            📥 Télécharger le document
                                                                        </a>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}

                                    {(thinking || uploading) && (
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                                                <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-gray-800">
                                                    {uploading ? "Traitement en cours..." : "Analyse de votre demande..."}
                                                </p>
                                                <p className="text-sm text-gray-500">
                                                    {uploading ? "Votre fichier est en cours de traitement" : "Je prépare ma réponse"}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* MODIFICATION: INPUT avec wrapper pour l'adaptabilité */}
                       
                            {file && (
                                <div className="mb-4 p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between mx-6 max-w-[calc(100%-48px)]">
                                    <div className="flex items-center gap-3 flex-1">
                                        <FileText className="w-5 h-5 text-gray-600" />
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-sm text-gray-900 truncate">{file.name}</p>
                                            <p className="text-xs text-gray-500">Prêt à envoyer</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={resetFileInput}
                                        className="p-2 hover:bg-red-100 rounded-lg transition-colors"
                                    >
                                        <X className="w-4 h-4 text-red-500" />
                                    </button>
                                </div>
                            )}

                            {/* Wrapper pour centrer et adapter le conteneur de saisie */}
                          
                                {/* Nouveau conteneur de saisie adaptatif (MOINS LONG - 900px) */}
                                <div className="message-input-container">
                                    <div className="input-content">
                                        <div className="input-left-section">
                                            <button
                                                onClick={() => fileInputRef.current?.click()}
                                                className="file-attach-button"
                                                title="Attacher un fichier"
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
                                                placeholder="Poser votre question bancaire ici..."
                                                className="message-textarea"
                                                rows={1}
                                            />
                                        </div>
                                        
                                        <button
                                            onClick={sendMessage}
                                            disabled={uploading || thinking || (!input.trim() && !file)}
                                            className="send-button"
                                            title="Envoyer le message"
                                        >
                                            {uploading || thinking ? (
                                                <Loader2 className="w-5 h-5 animate-spin text-white" />
                                            ) : (
                                                <Send className="w-5 h-5 text-white" />
                                            )}
                                        </button>
                                    </div>
                                    
                                    <div className="input-hint">
                                        {/*Appuyez sur <strong>Entrée</strong> pour envoyer • <strong>Shift + Entrée</strong> pour un saut de ligne*/}
                                    </div>
                                </div>
                           
                    </div>

                    {/* MODIFICATION: Panel Documents avec même hauteur que le chat */}
                    {showDocuments && (
                        <div className="absolute top-0 right-0 w-1/2 h-full pl-4 animate-in slide-in-from-right duration-300 z-10">
                            <div className="h-full bg-white border border-[#F0F0F0] rounded-2xl overflow-hidden flex flex-col shadow-lg" style={{ height: 'calc(100vh - 56px)', marginTop: '8px' }}>
                                {/* Header Documents */}
                                <div className="p-6 border-b border-[#F0F0F0] flex-shrink-0">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="text-xl font-semibold text-[#262626]">
                                                Documents de l'agent
                                            </div>
                                            <InfoIcon />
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
                                        <div 
                                            className="p-6 bg-[#FCFCFC] border border-[#D9D9D9] rounded-xl flex flex-col items-center justify-center gap-3 cursor-pointer hover:bg-[#F5F5F5] transition-colors"
                                            onClick={() => ragFileInputRef.current?.click()}
                                        >
                                            <UploadIcon />
                                            
                                            <div className="text-center">
                                                <div className="text-[16px] font-normal text-[#595959] mb-1">
                                                    Glissez vos fichiers ici ou cliquez pour parcourir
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

                                        <div className="mt-6">
                                            <div className="text-[16px] font-normal text-[#8C8C8C]">
                                                {ragDocuments.length} documents
                                            </div>
                                        </div>
                                    </div>

                                    {/* Liste des documents */}
                                    <div className="flex-1 overflow-y-auto py-6 min-h-0">
                                        {loadingDocuments ? (
                                            <div className="h-full flex flex-col items-center justify-center text-gray-500 py-10">
                                                <Loader2 className="w-12 h-12 animate-spin text-blue-600 mb-4" />
                                                <p className="text-sm font-medium">Chargement des documents...</p>
                                            </div>
                                        ) : ragDocuments.length === 0 ? (
                                            <div className="h-full flex flex-col items-center justify-center text-gray-500 py-10">
                                                <div className="text-lg font-medium text-[#595959] mb-2">
                                                    Aucune conversation trouvée !
                                                </div>
                                                <div className="text-[16px] font-normal text-[#BFBFBF] text-center max-w-[298px]">
                                                    Démarrez votre première conversation<br />
                                                    dans le panneau de droite.
                                                </div>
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
                                                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
                                                            title="Supprimer le document"
                                                        >
                                                            <ThreeDotsIcon />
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
        </div>
    );
};

export default BankAgentChat;