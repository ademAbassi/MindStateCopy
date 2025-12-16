// src/components/Workspaces/DeleteWorkspaceModal.tsx
import React from "react";
import { createPortal } from "react-dom";
import { IconAlertTriangleFilled ,IconAlertCircleFilled} from "@tabler/icons-react";

interface DeleteWorkspaceModalProps {
    isOpen: boolean;
    workspaceName: string;
    onClose: () => void;
    onConfirm: () => void;
}

const DeleteWorkspaceModal: React.FC<DeleteWorkspaceModalProps> = ({
    isOpen,
    workspaceName,
    onClose,
    onConfirm,
}) => {
    if (!isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
            style={{ background: 'rgba(0, 0, 0, 0.40)' }}
            onClick={onClose}
        >
            <div
                className="inline-flex flex-col justify-start items-start"
                style={{
                    padding: 24,
                    background: 'white',
                    borderRadius: 16,
                    boxShadow: '0px 0px 20px rgba(0, 0, 0, 0.10)',
                    outline: '0.70px #D9D9D9 solid',
                    outlineOffset: '-0.70px',
                    gap: 32,
                    maxWidth: 400,
                    width: '100%',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Content */}
                <div
                    className="self-stretch flex flex-col justify-start items-center"
                    style={{ gap: 16 }}
                >
                    {/* Icon */}
                    <div
                        className="relative overflow-hidden flex items-center justify-center"
                        style={{ width: 40, height: 40 }}
                    >
                        <IconAlertCircleFilled
                            style={{ 
                                width: 32, 
                                height: 32, 
                                color: '#D02B23' 
                            }}
                        />
                    </div>

                    {/* Title */}
                    <div
                        className="self-stretch text-center"
                        style={{
                            color: '#262626',
                            fontSize: 24,
                            fontFamily: 'Inter',
                            fontWeight: '600',
                            letterSpacing: '-0.04em',
                        }}
                    >
                        Supprimer l'espace de travail ?
                    </div>

                    {/* Description */}
                    <div
                        className="text-center"
                        style={{
                            color: '#A3A3A3',
                            fontSize: 18,
                            fontFamily: 'Inter',
                            fontWeight: '500',
                            lineHeight: 1.4,
                        }}
                    >
                        Cette action est définitive !
                        <br />
                        Vous ne pourrez pas récupérer cette conversation
                    </div>
                </div>

                {/* Actions */}
                <div
                    className="self-stretch inline-flex justify-end items-center"
                    style={{ gap: 12 }}
                >
                    {/* Cancel Button */}
                    <button
                        type="button"
                        className="flex-1 flex justify-center items-center hover:bg-zinc-100 transition-colors"
                        style={{
                            paddingLeft: 8,
                            paddingRight: 8,
                            paddingTop: 12,
                            paddingBottom: 12,
                            background: '#FAFAFA',
                            borderRadius: 12,
                            outline: '0.70px #D9D9D9 solid',
                            outlineOffset: '-0.70px',
                            gap: 8,
                        }}
                        onClick={onClose}
                    >
                        <span
                            style={{
                                color: '#525252',
                                fontSize: 16,
                                fontFamily: 'Inter',
                                fontWeight: '500',
                                lineHeight: '20px',
                            }}
                        >
                            Non, Garde-le
                        </span>
                    </button>

                    {/* Confirm Button */}
                    <button
                        type="button"
                        className="flex-1 flex justify-center items-center hover:opacity-90 transition-opacity"
                        style={{
                            paddingLeft: 16,
                            paddingRight: 16,
                            paddingTop: 12,
                            paddingBottom: 12,
                            background: '#D02B23',
                            borderRadius: 12,
                            gap: 8,
                        }}
                        onClick={onConfirm}
                    >
                        <span
                            style={{
                                color: 'white',
                                fontSize: 16,
                                fontFamily: 'Inter',
                                fontWeight: '600',
                            }}
                        >
                            Oui, Supprimer
                        </span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default DeleteWorkspaceModal;