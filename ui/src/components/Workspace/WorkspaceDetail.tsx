// src/components/Workspaces/WorkspaceDetail.tsx
import React, { useEffect, useState, useRef, ChangeEvent, use } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate } from "react-router-dom";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Workspace, AgentConfig } from "../../types";
import { KeycloakTokenParsed } from "keycloak-js";

import {
  listWorkspaces,
  listWorkspaceFiles,
  uploadWorkspaceFile,
  deleteWorkspaceFile,
  downloadWorkspaceFile,
  WorkspaceFile,
  updateWorkspace,
  deleteWorkspace,
} from "../../api/workspaces";
import { getAgentsByUser, createAgent, updateAgent, deleteAgent } from "../../api/agents";
import toast from "react-hot-toast";
import { IconX, IconPencil, IconTrash } from "@tabler/icons-react";
import { listConversations, deleteConversation } from "../../api/conversations";
import { getLLMs, getDefaultLLM, setDefaultLLM, LLM } from "../../api/llms";
import { sendMessage } from "../../api/agents";
interface Conversation {
  id: string;
  title: string;
  last: string;
  updated_at?: string;
}

interface Agent {
  id: string;
  name: string;
  description: string;
  basePrompt: string;
  temperature: number;
  clientId: string;
  workspaceId: string;
}

const BackIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const UploadIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path
      d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15"
      stroke="white"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <polyline points="17,8 12,3 7,8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="12" y1="3" x2="12" y2="15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const PDFIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <rect x="4" y="0" width="32" height="40" rx="2" fill="#DC2626" />
    <path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#FECACA" fillOpacity="0.3" />
    <text x="20" y="28" textAnchor="middle" fill="white" fontSize="8" fontWeight="600" fontFamily="Inter">
      PDF
    </text>
  </svg>
);

const ImageFileIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <rect x="4" y="0" width="32" height="40" rx="2" fill="#7C3AED" />
    <path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#DDD6FE" fillOpacity="0.3" />
    <circle cx="15" cy="18" r="3" fill="white" fillOpacity="0.8" />
    <path d="M10 32L16 24L20 28L26 20L30 32H10Z" fill="white" fillOpacity="0.8" />
  </svg>
);

const DocIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <rect x="4" y="0" width="32" height="40" rx="2" fill="#2563EB" />
    <path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#BFDBFE" fillOpacity="0.3" />
    <rect x="10" y="18" width="20" height="2" rx="1" fill="white" fillOpacity="0.8" />
    <rect x="10" y="24" width="16" height="2" rx="1" fill="white" fillOpacity="0.8" />
    <rect x="10" y="30" width="12" height="2" rx="1" fill="white" fillOpacity="0.8" />
  </svg>
);

const FileIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <rect x="4" y="0" width="32" height="40" rx="2" fill="#6B7280" />
    <path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#D1D5DB" fillOpacity="0.3" />
    <rect x="10" y="18" width="20" height="2" rx="1" fill="white" fillOpacity="0.8" />
    <rect x="10" y="24" width="16" height="2" rx="1" fill="white" fillOpacity="0.8" />
  </svg>
);

const EmptyDocIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="50" height="48" viewBox="0 0 50 48" fill="none" style={{ width: '56px', height: '56px' }}>
    <path
      d="M25 0C25.663 0.000141594 26.2988 0.263627 26.7675 0.7325L31.0375 5H42.5C44.413 4.99989 46.2538 5.73081 47.6456 7.04321C49.0375 8.35561 49.8753 10.1503 49.9875 12.06L50 12.5V30C50 31.9891 49.2098 33.8968 47.8033 35.3033C46.3968 36.7098 44.4891 37.5 42.5 37.5H40V40C40 41.9891 39.2098 43.8968 37.8033 45.3033C36.3968 46.7098 34.4891 47.5 32.5 47.5H7.5C5.51088 47.5 3.60322 46.7098 2.1967 45.3033C0.790177 43.8968 0 41.9891 0 40V17.5C0 15.5109 0.790177 13.6032 2.1967 12.1967C3.60322 10.7902 5.51088 10 7.5 10H10V7.5C10 5.51088 10.7902 3.60322 12.1967 2.1967C13.6032 0.790177 15.5109 0 17.5 0H25ZM10 15H7.5C6.83696 15 6.20107 15.2634 5.73223 15.7322C5.26339 16.2011 5 16.837 5 17.5V40C5 40.663 5.26339 41.2989 5.73223 41.7678C6.20107 42.2366 6.83696 42.5 7.5 42.5H32.5C33.163 42.5 33.7989 42.2366 34.2678 41.7678C34.7366 41.2989 35 40.663 35 40V37.5H17.5C15.5109 37.5 13.6032 36.7098 12.1967 35.3033C10.7902 33.8968 10 31.9891 10 30V15Z"
      fill="#CDACFF"
    />
  </svg>
);

const DownloadIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" />
    <polyline points="7,10 12,15 17,10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const BreadcrumbIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none">
    <g clipPath="url(#clip0_962_38006)">
      <path d="M6.75 4.5L11.25 9L6.75 13.5" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_962_38006">
        <rect width="18" height="18" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const AddAgentIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_962_38012)">
      <path d="M10 4.16675V15.8334" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.16797 10H15.8346" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_962_38012">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const AddDocumentIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_962_38018)">
      <path
        d="M5.83452 15C4.79475 15 3.79756 14.6049 3.06234 13.9017C2.32711 13.1984 1.91406 12.2446 1.91406 11.25C1.91406 10.2554 2.32711 9.30161 3.06234 8.59835C3.79756 7.89509 4.79475 7.5 5.83452 7.5C6.08009 6.40598 6.79849 5.44457 7.83167 4.82726C8.34326 4.5216 8.91672 4.30962 9.51933 4.20343C10.1219 4.09723 10.7419 4.0989 11.3438 4.20833C11.9457 4.31777 12.5177 4.53283 13.0273 4.84123C13.5368 5.14964 13.9739 5.54535 14.3135 6.00577C14.6531 6.4662 14.8886 6.98232 15.0066 7.52466C15.1246 8.06701 15.1228 8.62496 15.0012 9.16667H15.8345C16.6081 9.16667 17.3499 9.47396 17.8969 10.0209C18.4439 10.5679 18.7512 11.3098 18.7512 12.0833C18.7512 12.8569 18.4439 13.5987 17.8969 14.1457C17.3499 14.6927 16.6081 15 15.8345 15H15.0012"
        stroke="#454545"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M7.5 12.5L10 10L12.5 12.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 10V17.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_962_38018">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const ThreeDotsIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    className="stroke-neutral-500 hover:stroke-purple-700 transition-colors cursor-pointer"
  >
    <path
      d="M12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13Z"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19 13C19.2652 13 19.5196 12.8946 19.7071 12.7071C19.8946 12.5196 20 12.2652 20 12C20 11.7348 19.8946 11.4804 19.7071 11.2929C19.5196 11.1054 19.2652 11 19 11C18.7348 11 18.4804 11.1054 18.2929 11.2929C18.1054 11.4804 18 11.7348 18 12C18 12.2652 18.1054 12.5196 18.2929 12.7071C18.4804 12.8946 18.7348 13 19 13Z"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5 13C5.26522 13 5.51957 12.8946 5.70711 12.7071C5.89464 12.5196 6 12.2652 6 12C6 11.7348 5.89464 11.4804 5.70711 11.2929C5.51957 11.1054 5.26522 11 5 11C4.73478 11 4.48043 11.1054 4.29289 11.2929C4.10536 11.4804 4 11.7348 4 12C4 12.2652 4.10536 12.5196 4.29289 12.7071C4.48043 12.8946 4.73478 13 5 13Z"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SendButtonIcon = () => (
  <div className="w-6 h-6 relative">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 2L11 13" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>
);

const ModelIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_1084_1631)">
      <path
        d="M10.832 5.83333C11.2655 5.7185 11.6882 5.56626 12.0954 5.37833C12.8545 5.01333 13.3404 4.5325 13.7095 3.76833C13.882 3.41167 14.0279 2.995 14.1654 2.5C14.3029 2.99583 14.4487 3.4125 14.6212 3.7675C14.9904 4.5325 15.4762 5.01333 16.2354 5.37833C16.5904 5.54917 17.0062 5.695 17.4987 5.83333C17.0652 5.94843 16.6425 6.10095 16.2354 6.28917C15.4762 6.65417 14.9904 7.135 14.6212 7.89917C14.4315 8.30714 14.279 8.73135 14.1654 9.16667C14.0279 8.67167 13.882 8.25417 13.7095 7.89917C13.3404 7.13417 12.8545 6.65417 12.0954 6.28917C11.6887 6.09975 11.2659 5.94719 10.832 5.83333Z"
        stroke="#595959"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2.5 11.6666C2.9648 11.5378 3.42408 11.3899 3.87667 11.2233C5.995 10.4291 7.0875 9.35825 7.89 7.21825C8.05786 6.76326 8.20578 6.30115 8.33333 5.83325C8.46089 6.30115 8.60881 6.76326 8.77667 7.21825C9.57917 9.35742 10.6725 10.4291 12.79 11.2233C13.2067 11.3788 13.6656 11.5266 14.1667 11.6666C13.7019 11.7953 13.2426 11.9432 12.79 12.1099C10.6717 12.9041 9.57833 13.9749 8.77667 16.1149C8.60881 16.5699 8.46089 17.032 8.33333 17.4999C8.20578 17.032 8.05786 16.5699 7.89 16.1149C7.0875 13.9749 5.99417 12.9041 3.87667 12.1099C3.42408 11.9432 2.9648 11.7953 2.5 11.6666Z"
        stroke="#595959"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <defs>
      <clipPath id="clip0_1084_1631">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const ChevronDownIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_1084_1636)">
      <path d="M5 7.5L10 12.5L15 7.5" stroke="#262626" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_1084_1636">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const PlusIconChat = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_1084_1640)">
      <path d="M10 4.16675V15.8334" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.16797 10H15.8346" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_1084_1640">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const AudioIconChat = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
    <g clipPath="url(#clip0_1084_1645)">
      <path
        d="M7.5 4.16675C7.5 3.50371 7.76339 2.86782 8.23223 2.39898C8.70107 1.93014 9.33696 1.66675 10 1.66675C10.663 1.66675 11.2989 1.93014 11.7678 2.39898C12.2366 2.86782 12.5 3.50371 12.5 4.16675V8.33342C12.5 8.99646 12.2366 9.63234 11.7678 10.1012C11.2989 10.57 10.663 10.8334 10 10.8334C9.33696 10.8334 8.70107 10.57 8.23223 10.1012C7.76339 9.63234 7.5 8.99646 7.5 8.33342V4.16675Z"
        stroke="#595959"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M4.16797 8.33325C4.16797 9.88035 4.78255 11.3641 5.87651 12.458C6.97047 13.552 8.45421 14.1666 10.0013 14.1666C11.5484 14.1666 13.0321 13.552 14.1261 12.458C15.2201 11.3641 15.8346 9.88035 15.8346 8.33325" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.66797 17.5H13.3346" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 14.1667V17.5001" stroke="#595959" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_1084_1645">
        <rect width="20" height="20" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const HistoryIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <g clipPath="url(#clip0_962_38040)">
      <path d="M12 8V12L14 14" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M3.05078 11.0001C3.27487 8.80013 4.30105 6.75968 5.93351 5.26803C7.56598 3.77639 9.69048 2.93795 11.9017 2.9127C14.1128 2.88744 16.2559 3.67713 17.922 5.1311C19.5882 6.58507 20.6607 8.60155 20.935 10.7958C21.2092 12.99 20.6661 15.2085 19.4091 17.0278C18.1522 18.8472 16.2694 20.1401 14.1201 20.6599C11.9707 21.1797 9.70519 20.89 7.75578 19.8461C5.80636 18.8022 4.3095 17.0772 3.55078 15.0001M3.05078 20.0001V15.0001H8.05078"
        stroke="#7A1ECB"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <defs>
      <clipPath id="clip0_962_38040">
        <rect width="24" height="24" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const AgentsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <g clipPath="url(#clip0_962_38046)">
      <path d="M15.5 13C14.5717 13 13.6815 13.3687 13.0251 14.0251C12.3687 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 12.3687 19.3185 13.0251 19.9749C13.6815 20.6313 14.5717 21 15.5 21C16.4283 21 17.3185 20.6313 17.9749 19.9749C18.6313 19.3185 19 18.4283 19 17.5V15.7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.5 13C9.42826 13 10.3185 13.3687 10.9749 14.0251C11.6313 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 11.6313 19.3185 10.9749 19.9749C10.3185 20.6313 9.42826 21 8.5 21C7.57174 21 6.6815 20.6313 6.02513 19.9749C5.36875 19.3185 5 18.4283 5 17.5V15.7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.4283 9 17.5 9H17" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 9.3V6.5C19 5.57174 18.6313 4.6815 17.9749 4.02513C17.3185 3.36875 16.4283 3 15.5 3C14.5717 3 13.6815 3.36875 13.0251 4.02513C12.3687 4.6815 12 5.57174 12 6.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.5 16C5.57174 16 4.6815 15.6313 4.02513 14.9749C3.36875 14.3185 3 13.4283 3 12.5C3 11.5717 3.36875 10.6815 4.02513 10.0251C4.6815 9.36875 5.57174 9 6.5 9H7" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 9.3V6.5C5 5.57174 5.36875 4.6815 6.02513 4.02513C6.6815 3.36875 7.57174 3 8.5 3C9.42826 3 10.3185 3.36875 10.9749 4.02513C11.6313 4.6815 12 5.57174 12 6.5V16.5" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <defs>
      <clipPath id="clip0_962_38046">
        <rect width="24" height="24" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const DocumentsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <g clipPath="url(#clip0_962_38056)">
      <path d="M15 3V7C15 7.26522 15.1054 7.51957 15.2929 7.70711C15.4804 7.89464 15.7348 8 16 8H20" stroke="#595959" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M18 17H11C10.4696 17 9.96086 16.7893 9.58579 16.4142C9.21071 16.0391 9 15.5304 9 15V5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H15L20 8V15C20 15.5304 19.7893 16.0391 19.4142 16.4142C19.0391 16.7893 18.5304 17 18 17Z"
        stroke="#595959"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 17V19C16 19.5304 15.7893 20.0391 15.4142 20.4142C15.0391 20.7893 14.5304 21 14 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V9C5 8.46957 5.21071 7.96086 5.58579 7.58579C5.96086 7.21071 6.46957 7 7 7H9"
        stroke="#595959"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <defs>
      <clipPath id="clip0_962_38056">
        <rect width="24" height="24" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const ToolsMenuPopover: React.FC<{ fileInputRef: React.RefObject<HTMLInputElement> }> = ({ fileInputRef }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<"upload" | "web" | "code">("code");
  const buttonRef = useRef<HTMLDivElement>(null);
  const [buttonRect, setButtonRect] = useState<DOMRect | null>(null);

  
  
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      setButtonRect(buttonRef.current.getBoundingClientRect());
    }
  }, [isOpen]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
    setIsOpen(false);
  };

  const handleItemClick = (item: "upload" | "web" | "code") => {
    setSelectedItem(item);
    if (item === "upload") handleUploadClick();
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <div
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 bg-[#FAFAFA] rounded-full cursor-pointer hover:bg-neutral-100 transition-colors"
      >
        <PlusIconChat />
      </div>

      {isOpen &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <div
              className="fixed z-50"
              style={{
                bottom: buttonRect ? window.innerHeight - buttonRect.top + 12 : undefined,
                left: buttonRect ? buttonRect.left + buttonRect.width / 2 : undefined,
                transform: "translateX(-50%)",
              }}
            >
              <div className="p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 inline-flex flex-col justify-start items-start gap-3">
                <div className="self-stretch flex flex-col justify-start items-start gap-1">
                  <div
                    onClick={() => handleItemClick("upload")}
                    className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${selectedItem === "upload" ? "bg-purple-100" : "hover:bg-neutral-50"}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="17" viewBox="0 0 16 17" fill="none">
                      <path
                        d="M10.22 4.28553L4.8033 9.7022C4.47178 10.0337 4.28553 10.4834 4.28553 10.9522C4.28553 11.421 4.47178 11.8707 4.8033 12.2022C5.13482 12.5337 5.58446 12.72 6.0533 12.72C6.52214 12.72 6.97178 12.5337 7.3033 12.2022L12.72 6.78553C13.383 6.12249 13.7555 5.22322 13.7555 4.28553C13.7555 3.34785 13.383 2.44858 12.72 1.78553C12.0569 1.12249 11.1576 0.75 10.22 0.75C9.28229 0.75 8.38301 1.12249 7.71997 1.78553L2.3033 7.2022C1.30874 8.19676 0.75 9.54568 0.75 10.9522C0.75 12.3587 1.30874 13.7076 2.3033 14.7022C3.29786 15.6968 4.64678 16.2555 6.0533 16.2555C7.45982 16.2555 8.80874 15.6968 9.8033 14.7022L15.22 9.28553"
                        stroke={selectedItem === "upload" ? "#7A1ECB" : "#595959"}
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className={`text-sm font-medium leading-4 ${selectedItem === "upload" ? "text-purple-700" : "text-zinc-600"}`}>Ajouter fichiers/images</span>
                  </div>

                  <div
                    onClick={() => handleItemClick("web")}
                    className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${selectedItem === "web" ? "bg-purple-100" : "hover:bg-neutral-50"}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <g clipPath="url(#clip0_974_38860)">
                        <path d="M2.5 10C2.5 10.9849 2.69399 11.9602 3.0709 12.8701C3.44781 13.7801 4.00026 14.6069 4.6967 15.3033C5.39314 15.9997 6.21993 16.5522 7.12987 16.9291C8.03982 17.306 9.01509 17.5 10 17.5C10.9849 17.5 11.9602 17.306 12.8701 16.9291C13.7801 16.5522 14.6069 15.9997 15.3033 15.3033C15.9997 14.6069 16.5522 13.7801 16.9291 12.8701C17.306 11.9602 17.5 10.9849 17.5 10C17.5 8.01088 16.7098 6.10322 15.3033 4.6967C13.8968 3.29018 11.9891 2.5 10 2.5C8.01088 2.5 6.10322 3.29018 4.6967 4.6967C3.29018 6.10322 2.5 8.01088 2.5 10Z" stroke={selectedItem === "web" ? "#7A1ECB" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M3 7.5H17" stroke={selectedItem === "web" ? "#7A1ECB" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M3 12.5H17" stroke={selectedItem === "web" ? "#7A1ECB" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M9.58176 2.5C8.17787 4.74968 7.43359 7.34822 7.43359 10C7.43359 12.6518 8.17787 15.2503 9.58176 17.5" stroke={selectedItem === "web" ? "#7A1ECB" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M10.418 2.5C11.8219 4.74968 12.5661 7.34822 12.5661 10C12.5661 12.6518 11.8219 15.2503 10.418 17.5" stroke={selectedItem === "web" ? "#7A1ECB" : "#595959"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </g>
                      <defs>
                        <clipPath id="clip0_974_38860">
                          <rect width="20" height="20" fill="white"/>
                        </clipPath>
                      </defs>
                    </svg>
                    <span className={`text-sm font-medium leading-4 ${selectedItem === "web" ? "text-purple-700" : "text-zinc-600"}`}>Recherche Web</span>
                  </div>

                  <div
                    onClick={() => handleItemClick("code")}
                    className={`w-full p-2 rounded-lg flex items-center gap-3 cursor-pointer transition-colors ${selectedItem === "code" ? "bg-purple-100" : "hover:bg-neutral-50"}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <g clipPath="url(#clip0_974_38869)">
                        <path d="M5.83333 6.66675L2.5 10.0001L5.83333 13.3334" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M14.168 6.66675L17.5013 10.0001L14.168 13.3334" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M11.6654 3.33325L8.33203 16.6666" stroke="#7A1ECB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </g>
                      <defs>
                        <clipPath id="clip0_974_38869">
                          <rect width="20" height="20" fill="white"/>
                        </clipPath>
                      </defs>
                    </svg>
                    <span className={`text-sm font-medium leading-4 ${selectedItem === "code" ? "text-purple-700" : "text-zinc-600"}`}>Code integrator</span>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};

// Composant pour le menu de sélection de modèle
// Composant pour le menu de sélection de modèle – CHARGEMENT DYNAMIQUE DEPUIS LE BACKEND
const ModelSelectPopover: React.FC<{
  selectedModelId: string | null;
  setSelectedModelId: (id: string | null) => void;
  selectedModelName: string;
  setSelectedModelName: (name: string) => void;
}> = ({
  selectedModelId,
  setSelectedModelId,
  selectedModelName,
  setSelectedModelName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [llms, setLlms] = useState<LLM[]>([]);
  const [loading, setLoading] = useState(true);
  const buttonRef = useRef<HTMLDivElement>(null);
  const [buttonRect, setButtonRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await getLLMs();
        const models = data.llms || [];
        setLlms(models);

        const def = await getDefaultLLM();
        const defaultId = def.id;
        setSelectedModelId(defaultId);
        const defaultModel = models.find((m) => m.id === defaultId);
        setSelectedModelName(defaultModel?.name || defaultId || "Modèle inconnu");
      } catch (err) {
        console.error("Erreur chargement modèles :", err);
        toast.error("Impossible de charger les modèles");
        setSelectedModelName("Erreur");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [setSelectedModelId, setSelectedModelName]);

  useEffect(() => {
    if (isOpen && buttonRef.current) {
      setButtonRect(buttonRef.current.getBoundingClientRect());
    }
  }, [isOpen]);

  const handleModelSelect = async (modelId: string, modelName: string) => {
    setSelectedModelId(modelId);
    setSelectedModelName(modelName);
    setIsOpen(false);
    try {
      await setDefaultLLM({ id: modelId });
      toast.success(`Modèle changé pour ${modelName}`);
    } catch (err) {
      toast.error("Erreur lors du changement de modèle");
    }
  };

  return (
    <div className="relative">
      <div
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 bg-[#FAFAFA] rounded-2xl cursor-pointer hover:bg-neutral-100 transition-colors"
        style={{ border: "1px solid #E4E4E7" }}
      >
        <ModelIcon />
        <span className="text-sm font-medium text-[#262626]">
          {loading ? "Chargement..." : selectedModelName}
        </span>
        <ChevronDownIcon />
      </div>

      {isOpen &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <div
              className="fixed z-50 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300"
              style={{
                width: "260px",
                padding: "12px",
                top: buttonRect ? buttonRect.bottom + 8 : undefined,
                left: buttonRect ? buttonRect.left : undefined,
              }}
            >
              <div className="self-stretch flex flex-col justify-start items-start gap-1">
                {loading ? (
                  <div className="w-full p-4 text-center text-neutral-500">Chargement des modèles...</div>
                ) : llms.length === 0 ? (
                  <div className="w-full p-4 text-center text-neutral-500">Aucun modèle disponible</div>
                ) : (
                  llms.map((model) => (
                    <div
                      key={model.id}
                      onClick={() => handleModelSelect(model.id, model.name || model.id)}
                      className={`w-full p-2 rounded-lg flex items-center gap-2 cursor-pointer transition-colors ${
                        selectedModelId === model.id ? "bg-purple-50" : "hover:bg-neutral-50"
                      }`}
                    >
                      <div
                        className={`w-2 h-2 rounded-full ${
                          selectedModelId === model.id ? "bg-purple-600" : "bg-neutral-300"
                        }`}
                      />
                      <span
                        className={`text-sm font-medium ${
                          selectedModelId === model.id ? "text-purple-700" : "text-zinc-700"
                        }`}
                      >
                        {model.name || model.id}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
const getFileIcon = (contentType: string | undefined, filename: string) => {
  const type = contentType?.toLowerCase() || '';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (type.includes('pdf') || ext === 'pdf') return <PDFIcon />;
  if (type.includes('image') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return <ImageFileIcon />;
  if (type.includes('word') || ['doc', 'docx'].includes(ext)) return <DocIcon />;
  return <FileIcon />;
};

const formatFileSize = (bytes: number | undefined): string => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDate = (iso: string): string => {
  try {
    return new Date(iso).toLocaleDateString('fr-FR');
  } catch {
    return iso;
  }
};

interface AgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName: string;
  userId: string;
  onAgentCreated: (agent: Agent) => void;
  onAgentUpdated: (agent: Agent) => void;
  editingAgent: Agent | null;
}

const AgentModal: React.FC<AgentModalProps> = ({
  isOpen,
  onClose,
  workspaceId,
  workspaceName,
  userId,
  onAgentCreated,
  onAgentUpdated,
  editingAgent,
}) => {
  const [agent, setAgent] = useState<AgentConfig>({
    name: "",
    description: "",
    basePrompt: "",
    temperature: 0.7,
    clientId: "mindstate",
    workspaceId,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingAgent) {
      setAgent({
        name: editingAgent.name,
        description: editingAgent.description,
        basePrompt: editingAgent.basePrompt,
        temperature: editingAgent.temperature,
        clientId: editingAgent.clientId,
        workspaceId: editingAgent.workspaceId,
      });
    } else {
      setAgent({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "mindstate",
        workspaceId,
      });
    }
  }, [editingAgent, workspaceId, isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setAgent((prev) => ({
      ...prev,
      [name]: name === "temperature" ? parseFloat(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingAgent) {
        const updated = await updateAgent(Number(editingAgent.id), {
          name: agent.name,
          description: agent.description,
          base_prompt: agent.basePrompt,
          temperature: agent.temperature,
          client_id: agent.clientId,
          workspace_id: agent.workspaceId,
        });
        toast.success("Agent modifié !");
        onAgentUpdated({ ...editingAgent, ...updated });
      } else {
        const res = await createAgent({ ...agent, userId });
        toast.success("Agent créé !");
        onAgentCreated(res);
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Erreur");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
      <div style={{ width: 480, maxHeight: "90vh", overflowY: "auto", padding: "20px 24px", background: "#fff", boxShadow: "0px 0px 20px rgba(0,0,0,0.1)", borderRadius: 16, border: "1px solid #D9D9D9" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <span style={{ color: "#262626", fontSize: 24, fontWeight: 600, fontFamily: "Inter" }}>
            {editingAgent ? "Modifier l'agent" : "Créer un agent"}
          </span>
          <button style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }} onClick={onClose}>
            <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
              Nom de l'agent <span style={{ color: "#F87171" }}>*</span>
            </label>
            <input
              type="text"
              name="name"
              placeholder="Entrer le nom de l'agent"
              value={agent.name}
              onChange={handleChange}
              required
              style={{
                width: "100%",
                height: 44,
                padding: "0 12px",
                background: "#fff",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#262626",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>Description</label>
            <textarea
              name="description"
              placeholder="Entrer la description"
              value={agent.description}
              onChange={handleChange}
              rows={2}
              style={{
                width: "100%",
                padding: 12,
                background: "#fff",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#262626",
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
              Invite du système de base <span style={{ color: "#F87171" }}>*</span>
            </label>
            <textarea
              name="basePrompt"
              placeholder="Entrer l'invite"
              value={agent.basePrompt}
              onChange={handleChange}
              required
              rows={4}
              style={{
                width: "100%",
                padding: 12,
                background: "#fff",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#262626",
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>Espace de travail</label>
            <div
              style={{
                width: "100%",
                height: 44,
                padding: "0 12px",
                background: "#FAFAFA",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#A3A3A3",
                display: "flex",
                alignItems: "center",
                boxSizing: "border-box",
              }}
            >
              {workspaceName || "Espace"}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>Créativité</span>
              <span style={{ color: "#262626", fontSize: 14, fontWeight: 500 }}>{agent.temperature.toFixed(1)}</span>
            </div>
            <div style={{ position: "relative", height: 20 }}>
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 20,
                  background: "#f5f5f5",
                  borderRadius: 9999,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${agent.temperature * 100}%`,
                    background: "#7C3AED",
                    borderRadius: "9999px 0 0 9999px",
                  }}
                />
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                name="temperature"
                value={agent.temperature}
                onChange={handleChange}
                style={{
                  position: "absolute",
                  top: -6,
                  left: 0,
                  width: "100%",
                  height: 32,
                  WebkitAppearance: "none",
                  appearance: "none",
                  background: "transparent",
                  cursor: "pointer",
                }}
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: "12px 8px",
                background: "#FAFAFA",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                color: "#52525B",
                fontSize: 16,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !agent.name.trim() || !agent.basePrompt.trim()}
              style={{
                flex: 1,
                padding: "12px 16px",
                background: "#7C3AED",
                borderRadius: 12,
                border: "none",
                color: "#fff",
                fontSize: 16,
                fontWeight: 500,
                cursor: "pointer",
                opacity: isSubmitting ? 0.5 : 1,
              }}
            >
              {isSubmitting ? "En cours..." : editingAgent ? "Modifier" : "Créer"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace | null;
  userId: string;
  onWorkspaceUpdated: (w: Workspace) => void;
}

const WorkspaceEditModal: React.FC<WorkspaceModalProps> = ({ isOpen, onClose, workspace, userId, onWorkspaceUpdated }) => {
  const [form, setForm] = useState({ name: "", description: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (workspace) setForm({ name: workspace.name, description: workspace.description || "" });
  }, [workspace, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setIsSubmitting(true);
    try {
      const updated = await updateWorkspace(workspace.id, { name: form.name, description: form.description, user_id: userId });
      toast.success("Espace modifié !");
      onWorkspaceUpdated(updated);
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Erreur");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !workspace) return null;

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
      <div style={{ width: 480, padding: "20px 24px", background: "#fff", boxShadow: "0px 0px 20px rgba(0,0,0,0.1)", borderRadius: 16, border: "1px solid #D9D9D9" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <span style={{ color: "#262626", fontSize: 24, fontWeight: 600, fontFamily: "Inter" }}>Modifier l'espace</span>
          <button style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }} onClick={onClose}>
            <IconX style={{ color: "#D6D3D1" }} stroke={1.5} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>
              Nom <span style={{ color: "#F87171" }}>*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              style={{
                width: "100%",
                height: 44,
                padding: "0 12px",
                background: "#fff",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#262626",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ color: "#52525B", fontSize: 14, fontWeight: 500 }}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={4}
              style={{
                width: "100%",
                padding: 12,
                background: "#fff",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                fontSize: 14,
                color: "#262626",
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: "12px 8px",
                background: "#FAFAFA",
                borderRadius: 12,
                border: "1px solid #D9D9D9",
                color: "#52525B",
                fontSize: 16,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !form.name.trim()}
              style={{
                flex: 1,
                padding: "12px 16px",
                background: "#7C3AED",
                borderRadius: 12,
                border: "none",
                color: "#fff",
                fontSize: 16,
                fontWeight: 500,
                cursor: "pointer",
                opacity: isSubmitting ? 0.5 : 1,
              }}
            >
              {isSubmitting ? "..." : "Modifier"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface DeleteModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onClose: () => void;
  onConfirm: () => void;
}

const DeleteModal: React.FC<DeleteModalProps> = ({ isOpen, title, message, onClose, onConfirm }) => {
  if (!isOpen) return null;

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
      <div style={{ width: 400, padding: 24, background: "#fff", borderRadius: 16, boxShadow: "0px 0px 20px rgba(0,0,0,0.1)" }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ color: "#262626", fontSize: 18, fontWeight: 600, margin: "0 0 12px 0" }}>{title}</h3>
        <p style={{ color: "#52525B", fontSize: 14, margin: "0 0 24px 0" }}>{message}</p>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: 12,
              background: "#FAFAFA",
              borderRadius: 12,
              border: "1px solid #D9D9D9",
              color: "#52525B",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Annuler
          </button>
          <button
            onClick={onConfirm}
            style={{
              flex: 1,
              padding: 12,
              background: "#DC2626",
              borderRadius: 12,
              border: "none",
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Supprimer
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const AgentMentionPopover: React.FC<{ agents: Agent[]; onSelect: (agentName: string) => void }> = ({ agents, onSelect }) => {
  if (agents.length === 0) return null;

  return createPortal(
    <div className="fixed z-50 bottom-32 left-1/2 -translate-x-1/2">
      <div className="p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 inline-flex flex-col justify-start items-start gap-3">
        <div className="self-stretch flex flex-col justify-start items-start gap-1">
          <div className="self-stretch p-2 rounded-lg inline-flex justify-start items-center gap-2">
            <div className="text-neutral-400 text-sm font-medium font-['Inter'] leading-4">Agents créés</div>
          </div>
          {agents.map((agent) => (
            <div
              key={agent.id}
              onClick={() => onSelect(agent.name)}
              className="self-stretch p-2 rounded-lg inline-flex justify-start items-center gap-2 cursor-pointer hover:bg-neutral-50 transition-colors"
            >
              <div className="text-zinc-600 text-sm font-medium font-['Inter'] leading-4">{agent.name}</div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

const WorkspaceDetail: React.FC = () => {
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
const [hoveredConvId, setHoveredConvId] = useState<string | null>(null);
const convMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(null);
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loadingWs, setLoadingWs] = useState(true);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [agentCount, setAgentCount] = useState(0);
  const [openFileMenuId, setOpenFileMenuId] = useState<string | null>(null);
  const [openAgentMenuId, setOpenAgentMenuId] = useState<string | null>(null);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: "workspace" | "agent"; id: string; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"history" | "agents" | "documents">("history");
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
const [loadingConversations, setLoadingConversations] = useState<boolean>(true);
const [deletingConvId, setDeletingConvId] = useState<string | null>(null);
 
  
  const { userId, isAuthenticated } = useKeycloakUser();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
const [showMentionPopover, setShowMentionPopover] = useState(false);
const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
const [isSending, setIsSending] = useState(false);
const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
const [selectedModelName, setSelectedModelName] = useState<string>("Chargement...");
const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
const [isLoadingResponse, setIsLoadingResponse] = useState(false);





  useEffect(() => {
  const handler = (e: MouseEvent) => {
    if (!openConvMenuId) return;
    const el = convMenuRefs.current[openConvMenuId];
    if (el && !el.contains(e.target as Node)) {
      setOpenConvMenuId(null);
    }
  };
  document.addEventListener("mousedown", handler);
  return () => document.removeEventListener("mousedown", handler);
}, [openConvMenuId]);

 // fetch conversations for workspace
useEffect(() => {
  console.log("WorkspaceId on render:", workspaceId,userId);
  if (!workspaceId || !userId) return;
  const limit = 20;
  setLoadingConversations(true);
  listConversations(userId,limit,workspaceId)
    .then((res: any) => {
      // adapt depending on your API return shape
      const list = res.conversations ?? res.items ?? res ?? [];
      setConversations(list);
    })
    .catch((err: any) => {
      console.error("Failed to load conversations", err);
    })
    .finally(() => setLoadingConversations(false));
}, [workspaceId,userId]);

// delete a conversation
const handleDeleteConversation = async (id: string) => {
  if (!id || !userId) return;
  setDeletingConvId(id);
  try {
    await deleteConversation(id,userId);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    toast.success("Conversation supprimée !");
  } catch (err: any) {
    console.error(err);
    toast.error(err?.message || "Erreur lors de la suppression");
  } finally {
    setDeletingConvId(null);
  }
};

// open a conversation (navigate — adapt path/state if needed)
const handleOpenConversationCard = async (conv: Conversation) => {
  // On charge juste cette conversation dans le chat intégré
  setCurrentConversationId(conv.id);
  setMessages([]); // on vide les messages actuels (ou tu peux charger l'historique si tu veux plus tard)

  toast.success(`Conversation "${conv.title || "Sans titre"}" chargée dans le chat`);

  // Optionnel : si tu veux charger les anciens messages de cette conversation
  // tu pourras ajouter un appel API plus tard
};

  useEffect(() => {
    const handler = () => {
      setOpenFileMenuId(null);
      setOpenAgentMenuId(null);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !userId || !workspaceId) return;
    setLoadingWs(true);
    listWorkspaces(userId)
      .then((d) => {
        const found = (d.workspaces || []).find((w: Workspace) => w.id === workspaceId);
        if (!found) setError("Espace introuvable.");
        else setWorkspace(found);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoadingWs(false));
  }, [isAuthenticated, userId, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    setLoadingFiles(true);
    listWorkspaceFiles(workspaceId)
      .then((r) => {
        setFiles(r.files || []);
        setFileCount(r.count ?? r.files?.length ?? 0);
      })
      .catch(console.error)
      .finally(() => setLoadingFiles(false));
  }, [workspaceId]);

  useEffect(() => {
    if (!isAuthenticated || !userId || !workspaceId) return;
    setLoadingAgents(true);
    getAgentsByUser(userId, workspaceId)
      .then((r) => {
        setAgents(r.agents || []);
        setAgentCount(r.count ?? r.agents?.length ?? 0);
      })
      .catch(console.error)
      .finally(() => setLoadingAgents(false));
  }, [isAuthenticated, userId, workspaceId]);

  const handleTriggerUpload = () => fileInputRef.current?.click();

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !workspaceId) {
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const nf = await uploadWorkspaceFile(workspaceId, file);
      setFiles((p) => [nf, ...p]);
      setFileCount((p) => p + 1);
      toast.success("Document ajouté !");
    } catch (err: any) {
      toast.error(err.message || "Erreur");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!workspaceId) return;
    setDeletingFileId(fileId);
    try {
      await deleteWorkspaceFile(workspaceId, fileId);
      setFiles((p) => p.filter((f) => f.id !== fileId));
      setFileCount((p) => Math.max(p - 1, 0));
      toast.success("Supprimé !");
    } catch (err: any) {
      toast.error(err.message || "Erreur");
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleDownloadFile = async (file: WorkspaceFile) => {
    if (!workspaceId) return;
    try {
      await downloadWorkspaceFile(workspaceId, file.id, file.filename);
    } catch (err: any) {
      toast.error(err.message || "Erreur");
    }
  };

  const handleAgentCreated = (a: Agent) => {
    setAgents((p) => [a, ...p]);
    setAgentCount((p) => p + 1);
  };

  const handleAgentUpdated = (a: Agent) => {
    setAgents((p) => p.map((x) => (x.id === a.id ? a : x)));
  };

  const handleOpenConversation = (id: string) => {
    navigate("/convers", { state: { agentId: id, workspaceId, prompt: "" } });
  };

  const handleEditAgent = (a: Agent) => {
    setEditingAgent(a);
    setIsAgentModalOpen(true);
    setOpenAgentMenuId(null);
  };

  const handleDeleteAgent = (id: string, name: string) => {
    setDeleteTarget({ type: "agent", id, name });
    setDeleteModalOpen(true);
    setOpenAgentMenuId(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "agent") {
      try {
        await deleteAgent(Number(deleteTarget.id));
        setAgents((p) => p.filter((a) => a.id !== deleteTarget.id));
        setAgentCount((p) => Math.max(p - 1, 0));
        toast.success("Agent supprimé !");
      } catch {
        toast.error("Erreur");
      }
    } else {
      try {
        await deleteWorkspace(deleteTarget.id);
        toast.success("Espace supprimé !");
        navigate("/workspaces");
      } catch {
        toast.error("Erreur");
      }
    }
    setDeleteModalOpen(false);
    setDeleteTarget(null);
  };

  const handleWorkspaceUpdated = (u: Workspace) => setWorkspace(u);

  const handleMessageChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMessage(value);

    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = value.substring(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1 && cursorPos > lastAtIndex && !/\s/.test(textBeforeCursor.substring(lastAtIndex + 1, cursorPos))) {
      setShowMentionPopover(true);
    } else {
      setShowMentionPopover(false);
    }
  };

  const handleMentionSelect = (agentName: string) => {
    const cursorPos = textareaRef.current?.selectionStart || 0;
    const textBeforeCursor = message.substring(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1) {
      const newMessage = message.substring(0, lastAtIndex) + `@${agentName} ` + message.substring(cursorPos);
      setMessage(newMessage);
      setShowMentionPopover(false);

      // Replacer le curseur après la mention
      setTimeout(() => {
        if (textareaRef.current) {
          const newCursorPos = lastAtIndex + agentName.length + 2;
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 0);
    }
  };
const handleSendMessage = async () => {
  if (!message.trim() || isSending || !userId || !workspaceId) return;

  const userMessage = message.trim();
  setMessage(""); // vide le champ
  setIsSending(true);

  // Ajoute le message utilisateur immédiatement
  setMessages(prev => [...prev, { role: "user", content: userMessage }]);

  setIsLoadingResponse(true);

  try {
    const modelId = selectedModelId || "gpt-4o-mini";

    const res = await sendMessage(
      null,
      userId,
      userMessage,
      modelId,
      currentConversationId || null,
      workspaceId,
      null,
      false,
      null
    );

    const assistantMessage = res.response || res.message || res.content || "Pas de réponse";

    setMessages(prev => [...prev, { role: "assistant", content: assistantMessage }]);

    if (res.conversation_id && !currentConversationId) {
      setCurrentConversationId(res.conversation_id);
    }

    // Rafraîchit l'historique
    const convList = await listConversations(userId, 20, workspaceId);
    setConversations(convList.conversations || convList.items || convList || []);

    toast.success("Réponse reçue !");
  } catch (err: any) {
    console.error("Erreur :", err);
    toast.error("Backend non joignable ?");
    setMessages(prev => prev.slice(0, -1));
  } finally {
    setIsSending(false);
    setIsLoadingResponse(false);
  }
};
  const getFirstName = () => {
    if (!userProfile) return "A";
    if (userProfile.given_name) return userProfile.given_name.charAt(0).toUpperCase();
    if (userProfile.preferred_username) return userProfile.preferred_username.charAt(0).toUpperCase();
    return "A";
  };
  return (
    <div style={{ width: "100%", minHeight: "100vh", padding: 24, background: "#fff", fontFamily: "'Inter', sans-serif" }}>
      <div style={{ maxWidth: 1617, margin: "0 auto", background: "#fff", borderRadius: 16, border: "1px solid #f4f4f5", padding: 24, display: "flex", flexDirection: "column", gap: 32 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", alignSelf: "stretch", padding: 24, border: "0.5px solid #D9D9D9", background: "#FFF", borderRadius: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ color: "#A3A3A3", fontSize: 16, fontWeight: 500, cursor: "pointer" }} onClick={() => navigate("/workspaces")}>
              Espaces de travail
            </div>
            <BreadcrumbIcon />
            <div style={{ color: "#262626", fontSize: 16, fontWeight: 500 }}>
              {loadingWs ? "Chargement..." : workspace?.name || "Projet"}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <button
              onClick={() => {
                setEditingAgent(null);
                setIsAgentModalOpen(true);
              }}
              style={{
                display: "flex",
                padding: "12px 20px",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
                borderRadius: 32,
                background: "#7C3AED",
                border: "none",
                color: "#FFF",
                fontSize: 16,
                fontWeight: 600,
                cursor: "pointer",
              }}
              className="hover:bg-purple-800 transition-colors"
            >
              <AddAgentIcon />
              Ajouter un agent
            </button>
            <button
              onClick={handleTriggerUpload}
              disabled={uploading}
              style={{
                display: "flex",
                padding: "12px 20px",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
                borderRadius: 32,
                background: "#FAFAFA",
                border: "1px solid #D9D9D9",
                color: "#454545",
                fontSize: 16,
                fontWeight: 600,
                cursor: "pointer",
                opacity: uploading ? 0.6 : 1,
              }}
              className="hover:bg-neutral-100 transition-colors"
            >
              <AddDocumentIcon />
              {uploading ? "Téléversement..." : "Ajouter un document"}
            </button>
            <ThreeDotsIcon />
          </div>
        </div>

        <div className="max-w-4xl mx-auto w-full flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <div style={{ color: "#262626", fontSize: 32, fontWeight: 600 }}>
              {loadingWs ? "Chargement..." : workspace?.name || "Projet Marketing"}
            </div>
            <div style={{ color: "#737373", fontSize: 16, fontWeight: 500 }}>
              {workspace?.description || "Description de l'utilisation de cet espace et son fonctionnement"}
            </div>
          </div>

                   <div style={{ padding: 24, background: "#fff", borderRadius: 16, border: "1px solid #E4E4E7", position: "relative" }}>
                    
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
           <textarea
  ref={textareaRef}
  value={message}
  onChange={handleMessageChange}
  onKeyDown={(e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  }}
  placeholder="Décrivez la mission de votre agent ou lui mentionner @agent..."
  style={{
    width: "100%",
    minHeight: "48px",
    padding: "0",
    border: "none",
    background: "transparent",
    fontSize: "16px",
    color: "#262626",
    resize: "none",
    outline: "none",
    fontFamily: "Inter",
    overflow: "hidden",
    lineHeight: "1.5",
  }}
  rows={1}
  onInput={(e) => {
    const target = e.target as HTMLTextAreaElement;
    target.style.height = "auto";
    target.style.height = `${target.scrollHeight}px`;
  }}
/>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <ModelSelectPopover
  selectedModelId={selectedModelId}
  setSelectedModelId={setSelectedModelId}
  selectedModelName={selectedModelName}
  setSelectedModelName={setSelectedModelName}
/>
    <ToolsMenuPopover fileInputRef={fileInputRef} />
    <div style={{ padding: 8, background: "#FAFAFA", borderRadius: 32, border: "0.5px solid #D9D9D9" }}>
      <AudioIconChat />
    </div>
  </div>

  {/* Bouton send fonctionnel */}
  <button
    type="button"
    onClick={handleSendMessage}
    disabled={!message.trim() || isSending}
    style={{
      padding: 8,
      background: message.trim() && !isSending ? "#7C3AED" : "#A3A3A3",
      borderRadius: "50%",
      border: "none",
      cursor: message.trim() && !isSending ? "pointer" : "not-allowed",
      transition: "all 0.2s",
    }}
  >
    {isSending ? (
      <div style={{
        width: 20,
        height: 20,
        border: "2px solid #fff",
        borderTop: "2px solid transparent",
        borderRadius: "50%",
        animation: "spin 1s linear infinite"
      }} />
    ) : (
      <SendButtonIcon />
    )}
  </button>
</div>

              <div style={{ color: "#A3A3A3", fontSize: 14 }}>
                Appuyez sur Entrée pour Envoyer, Shift + Entrée pour une nouvelle ligne
              </div>
            </div>
            {showMentionPopover && <AgentMentionPopover agents={agents} onSelect={handleMentionSelect} />}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
            <div style={{ display: "flex", alignItems: "center", borderBottom: "1px solid #E4E4E7" }}>
              <div
                onClick={() => setActiveTab("history")}
                style={{
                  padding: "12px 24px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  borderBottom: activeTab === "history" ? "2px solid #7C3AED" : "2px solid transparent",
                }}
              >
                <HistoryIcon />
                <span style={{ color: activeTab === "history" ? "#7C3AED" : "#737373", fontWeight: 500 }}>Historique des conversations</span>
              </div>
              <div
                onClick={() => setActiveTab("agents")}
                style={{
                  padding: "12px 24px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  borderBottom: activeTab === "agents" ? "2px solid #7C3AED" : "2px solid transparent",
                }}
              >
                <AgentsIcon />
                <span style={{ color: activeTab === "agents" ? "#7C3AED" : "#737373", fontWeight: 500 }}>Agents créés</span>
              </div>
              <div
                onClick={() => setActiveTab("documents")}
                style={{
                  padding: "12px 24px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  borderBottom: activeTab === "documents" ? "2px solid #7C3AED" : "2px solid transparent",
                }}
              >
                <DocumentsIcon />
                <span style={{ color: activeTab === "documents" ? "#7C3AED" : "#737373", fontWeight: 500 }}>Documents et médias</span>
              </div>
            </div>

            {activeTab === "history" && (
  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>
      <div style={{ fontSize: 20, fontWeight: 500, color: "#262626" }}>
        Historique <span style={{ color: "#D6D3D1" }}>({conversations.length})</span>
      </div>
    </div>

    {loadingConversations ? (
      <div style={{ padding: 24, background: "#FAFAFA", borderRadius: 12 }}>
        <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
      </div>
    ) : conversations.length === 0 ? (
      <div style={{ padding: 64, background: "#FAFAFA", borderRadius: 16, textAlign: "center" }}>
        Vos conversations apparaîtront ici. Lancez vos automatisations ci-dessus pour commencer.
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        {conversations.map((conv) => {
  const time = conv.updated_at
    ? new Date(conv.updated_at).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const isHovered = hoveredConvId === conv.id;
  const isMenuOpen = openConvMenuId === conv.id;
  const isDeleting = deletingConvId === conv.id;

  return (
    <div
      key={conv.id}
      onClick={() => handleOpenConversationCard(conv)}
      onMouseEnter={() => setHoveredConvId(conv.id)}
      onMouseLeave={() => setHoveredConvId(null)}
      style={{
        position: "relative",
        padding: 16,
        background: "#fff",
        borderRadius: 12,
        border: "1px solid #f4f4f5",
        cursor: "pointer",
        display: "flex",
        gap: 12,
        alignItems: "flex-start",
        transition: "all 160ms ease",
        transform: isHovered ? "translateY(-2px)" : "none",
        boxShadow: isHovered ? "0 6px 20px rgba(0,0,0,0.06)" : "none",
      }}
    >
      {/* Avatar */}
      <div className="user-avatar">
        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            fontSize: 16,
            fontWeight: "bold",
          }}
        >
          {getFirstName()}
        </span>
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ color: "#262626", fontWeight: 600 }}>
          {conv.title || "Sans titre"}
        </div>

        <div
          style={{
            color: "#6b6b6b",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
          }}
        >
          {conv.last_message || "Aucun message"}
        </div>

        <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
          {time}
        </div>
      </div>

      {/* ===== THREE DOTS (TOP RIGHT) ===== */}
      <div
        ref={(el) => (convMenuRefs.current[conv.id] = el)}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          top: 10,
          right: 10,
        }}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpenConvMenuId(isMenuOpen ? null : conv.id);
          }}
          style={{
            width: 32,
            height: 32,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: isMenuOpen ? "#F4F4F5" : "transparent",
            border: "none",
            borderRadius: 8,
            cursor: "pointer",
            fontSize: 18,
            color: "#525252",
          }}
        >
          ⋮
        </button>

        {/* ===== TOOLTIP MENU ===== */}
        {isMenuOpen && (
          <div
            style={{
              position: "absolute",
              right: 0,
              top: 36,
              background: "#fff",
              borderRadius: 12,
              border: "1px solid #E5E5E5",
              boxShadow: "0 12px 32px rgba(0,0,0,0.12)",
              minWidth: 180,
              zIndex: 1000,
              overflow: "hidden",
            }}
          >
            <div
              onClick={() => {
                if (!isDeleting) handleDeleteConversation(conv.id);
                setOpenConvMenuId(null);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                cursor: isDeleting ? "not-allowed" : "pointer",
                color: "#DC2626",
                fontSize: 14,
                fontWeight: 500,
                opacity: isDeleting ? 0.6 : 1,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#FEF2F2")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <IconTrash size={16} />
              {isDeleting ? "Suppression..." : "Supprimer"}
            </div>
          </div>
        )}
      </div>
      {/* ===== END MENU ===== */}
    </div>
  );
})}


      </div>
    )}
  </div>
)}


            {activeTab === "agents" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>
                  <div style={{ fontSize: 20, fontWeight: 500, color: "#262626" }}>
                    Agents <span style={{ color: "#D6D3D1" }}>({agentCount})</span>
                  </div>
                  <button
                    onClick={() => {
                      setEditingAgent(null);
                      setIsAgentModalOpen(true);
                    }}
                    style={{
                      padding: "12px 20px",
                      background: "#7C3AED",
                      border: "none",
                      borderRadius: 32,
                      color: "#fff",
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Ajouter un agent
                  </button>
                </div>
                {loadingAgents ? (
                  <div style={{ padding: 24, background: "#FAFAFA", borderRadius: 12 }}>
                    <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
                  </div>
                ) : agents.length === 0 ? (
                  <div style={{ padding: 64, background: "#FAFAFA", borderRadius: 16, textAlign: "center" }}>
                    <p style={{ fontSize: 18, color: "#52525B" }}>Il n'y a pas d'agents à afficher !</p>
                    <p style={{ color: "#A3A3A3" }}>
                      <button
                        onClick={() => {
                          setEditingAgent(null);
                          setIsAgentModalOpen(true);
                        }}
                        style={{ color: "#7C3AED", background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
                      >
                        Créez votre premier Agent IA
                      </button>{" "}
                      et lancez une automatisation
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                    {agents.map((agent) => (
                      <div
                        key={agent.id}
                        style={{
                          width: 384,
                          padding: 24,
                          background: "#fff",
                          borderRadius: 16,
                          border: "1px solid #f4f4f5",
                          display: "flex",
                          flexDirection: "column",
                          gap: 24,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <div>
                            <div style={{ fontSize: 18, fontWeight: 600, color: "#262626" }}>{agent.name}</div>
                            <div style={{ fontSize: 14, color: "#A3A3A3", marginTop: 8 }}>
                              {agent.description || "Aucune description"}
                            </div>
                          </div>
                          <div style={{ position: "relative" }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenAgentMenuId(openAgentMenuId === agent.id ? null : agent.id);
                              }}
                            >
                              <div style={{ display: "flex", gap: 4, rotate: "90deg" }}>
                                <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                                <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                                <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                              </div>
                            </button>
                            {openAgentMenuId === agent.id && createPortal(
                              <div style={{ position: "fixed", inset: 0, zIndex: 9998 }} onClick={() => setOpenAgentMenuId(null)}>
                                <div
                                  style={{
                                    position: "absolute",
                                    top: (document.querySelector(`[data-agent="${agent.id}"]`) as HTMLElement)?.getBoundingClientRect().bottom || 0,
                                    left: (document.querySelector(`[data-agent="${agent.id}"]`) as HTMLElement)?.getBoundingClientRect().right || 0 - 160,
                                    width: 160,
                                    background: "#fff",
                                    borderRadius: 12,
                                    boxShadow: "0px 0px 20px rgba(0,0,0,0.1)",
                                    border: "1px solid #f0f0f0",
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    onClick={() => handleEditAgent(agent)}
                                    style={{
                                      width: "100%",
                                      padding: "12px 16px",
                                      background: "none",
                                      border: "none",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 8,
                                      color: "#52525B",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <IconPencil size={16} />
                                    Modifier
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAgent(agent.id, agent.name)}
                                    style={{
                                      width: "100%",
                                      padding: "12px 16px",
                                      background: "none",
                                      border: "none",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 8,
                                      color: "#DC2626",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <IconTrash size={16} />
                                    Supprimer
                                  </button>
                                </div>
                              </div>,
                              document.body
                            )}
                            <div data-agent={agent.id} style={{ position: "absolute", width: 1, height: 1 }} />
                          </div>
                        </div>
                        <button
                          onClick={() => handleOpenConversation(agent.id)}
                          style={{
                            padding: "12px",
                            background: "#EDE9FE",
                            border: "none",
                            borderRadius: 32,
                            color: "#7C3AED",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Ouvrir la conversation
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "documents" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px" }}>
                  <div style={{ fontSize: 20, fontWeight: 500, color: "#262626" }}>
                    Documents et médias <span style={{ color: "#D6D3D1" }}>({fileCount})</span>
                  </div>
                  <button
                    onClick={handleTriggerUpload}
                    disabled={uploading}
                    style={{
                      padding: "12px 20px",
                      background: "#FAFAFA",
                      border: "1px solid #D9D9D9",
                      borderRadius: 32,
                      color: "#454545",
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      opacity: uploading ? 0.6 : 1,
                    }}
                    className="hover:bg-neutral-100 transition-colors"
                  >
                    <AddDocumentIcon />
                    {uploading ? "Téléversement..." : "Ajouter un document"}
                  </button>
                </div>
                <input type="file" ref={fileInputRef} style={{ display: "none" }} onChange={handleFileChange} />
                {loadingFiles ? (
                  <div style={{ padding: 24, background: "#FAFAFA", borderRadius: 12 }}>
                    <div style={{ height: 80, background: "linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)", borderRadius: 8, animation: "skeleton 1.5s infinite" }} />
                  </div>
                ) : files.length === 0 ? (
                  <div style={{ padding: 64, background: "#FAFAFA", borderRadius: 16, textAlign: "center" }}>
                    <EmptyDocIcon />
                    <p style={{ fontSize: 18, color: "#52525B", marginTop: 24 }}>Il n'y a pas de documents à afficher !</p>
                    <p style={{ color: "#A3A3A3" }}>
                      Commencez et{" "}
                      <button
                        onClick={handleTriggerUpload}
                        style={{ color: "#7C3AED", background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
                      >
                        ajouter votre premier document
                      </button>
                    </p>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 8px" }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: "left", padding: "16px", background: "#FAFAFA" }}>Nom</th>
                          <th style={{ textAlign: "left", padding: "16px", background: "#FAFAFA" }}>Ajouté le</th>
                          <th style={{ textAlign: "left", padding: "16px", background: "#FAFAFA" }}>Taille</th>
                          <th style={{ padding: "16px", background: "#FAFAFA" }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {files.map((file, idx) => (
                          <tr key={file.id}>
                            <td style={{ padding: "16px", display: "flex", alignItems: "center", gap: 12, background: "#fff", borderRadius: idx === 0 ? "12px 0 0 12px" : 0 }}>
                              {getFileIcon(file.content_type, file.filename)}
                              <span style={{ color: "#262626" }}>{file.filename}</span>
                            </td>
                            <td style={{ padding: "16px", color: "#A3A3A3", background: "#fff" }}>{formatDate(file.created_at)}</td>
                            <td style={{ padding: "16px", color: "#A3A3A3", background: "#fff" }}>{formatFileSize(file.size)}</td>
                            <td style={{ padding: "16px", textAlign: "right", background: "#fff", borderRadius: idx === files.length - 1 ? "0 12px 12px 0" : 0 }}>
                              <div style={{ position: "relative", display: "inline-block" }}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenFileMenuId(openFileMenuId === file.id ? null : file.id);
                                  }}
                                >
                                  <div style={{ display: "flex", gap: 4, rotate: "90deg" }}>
                                    <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                                    <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                                    <div style={{ width: 4, height: 4, background: "#D6D3D1", borderRadius: "50%" }} />
                                  </div>
                                </button>
                                {openFileMenuId === file.id && createPortal(
                                  <div style={{ position: "fixed", inset: 0, zIndex: 9998 }} onClick={() => setOpenFileMenuId(null)}>
                                    <div
                                      style={{
                                        position: "absolute",
                                        top: (document.querySelector(`[data-file="${file.id}"]`) as HTMLElement)?.getBoundingClientRect().bottom || 0,
                                        left: (document.querySelector(`[data-file="${file.id}"]`) as HTMLElement)?.getBoundingClientRect().right || 0 - 160,
                                        width: 160,
                                        background: "#fff",
                                        borderRadius: 12,
                                        boxShadow: "0px 0px 20px rgba(0,0,0,0.1)",
                                        border: "1px solid #f0f0f0",
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        onClick={() => {
                                          handleDownloadFile(file);
                                          setOpenFileMenuId(null);
                                        }}
                                        style={{
                                          width: "100%",
                                          padding: "12px 16px",
                                          background: "none",
                                          border: "none",
                                          display: "flex",
                                          alignItems: "center",
                                          gap: 8,
                                          color: "#52525B",
                                          cursor: "pointer",
                                        }}
                                      >
                                        <DownloadIcon />
                                        Télécharger
                                      </button>
                                      <button
                                        onClick={() => {
                                          handleDeleteFile(file.id);
                                          setOpenFileMenuId(null);
                                        }}
                                        disabled={deletingFileId === file.id}
                                        style={{
                                          width: "100%",
                                          padding: "12px 16px",
                                          background: "none",
                                          border: "none",
                                          display: "flex",
                                          alignItems: "center",
                                          gap: 8,
                                          color: "#DC2626",
                                          cursor: "pointer",
                                        }}
                                      >
                                        <IconTrash size={16} />
                                        {deletingFileId === file.id ? "Suppression..." : "Supprimer"}
                                      </button>
                                    </div>
                                  </div>,
                                  document.body
                                )}
                                <div data-file={file.id} style={{ position: "absolute", width: 1, height: 1 }} />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {error && <div style={{ color: "#DC2626", padding: 16 }}>{error}</div>}

        <AgentModal
          isOpen={isAgentModalOpen}
          onClose={() => {
            setIsAgentModalOpen(false);
            setEditingAgent(null);
          }}
          workspaceId={workspaceId || ""}
          workspaceName={workspace?.name || ""}
          userId={userId || ""}
          onAgentCreated={handleAgentCreated}
          onAgentUpdated={handleAgentUpdated}
          editingAgent={editingAgent}
        />

        <WorkspaceEditModal
          isOpen={isWorkspaceModalOpen}
          onClose={() => setIsWorkspaceModalOpen(false)}
          workspace={workspace}
          userId={userId || ""}
          onWorkspaceUpdated={handleWorkspaceUpdated}
        />

        <DeleteModal
          isOpen={deleteModalOpen}
          title={deleteTarget?.type === "workspace" ? "Supprimer l'espace" : "Supprimer l'agent"}
          message={`Voulez-vous vraiment supprimer "${deleteTarget?.name}" ?`}
          onClose={() => {
            setDeleteModalOpen(false);
            setDeleteTarget(null);
          }}
          onConfirm={confirmDelete}
        />
<style>{`
  @keyframes skeleton {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
    @keyframes bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}
  }
`}</style>
      </div>
    </div>
  );
};

export default WorkspaceDetail;