// ui/src/hooks/useRealtimeVoice.ts
// Custom hook for OpenAI Realtime Voice Chat.
// Handles mic capture → PCM16 24kHz → WebSocket → AI audio playback + live transcripts.

import { useCallback, useRef, useState } from "react";
import {
    startRealtimeConversation,
    buildRealtimeWebSocketUrl,
    RealtimeToolFlags,
} from "../api/realtime";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface UseRealtimeVoiceReturn {
    /** Whether a voice session is currently active */
    isVoiceActive: boolean;
    /** Live user speech transcript (from Whisper) */
    userTranscript: string;
    /** Live AI response text (streamed incrementally) */
    aiTranscript: string;
    /** Whether AI audio is currently being played */
    isAiSpeaking: boolean;
    /** The conversation ID created for this voice session */
    conversationId: string | null;
    /** Start a voice session */
    startVoice: (
        agentId: string,
        userId: string,
        workspaceId?: string | null,
        conversationId?: string | null,
        tools?: RealtimeToolFlags
    ) => Promise<void>;
    /** Stop the current voice session */
    stopVoice: () => void;
}

// Target sample rate for OpenAI Realtime API
const TARGET_SAMPLE_RATE = 24000;
// Buffer size for ScriptProcessorNode (must be power of 2)
const BUFFER_SIZE = 4096;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface UseRealtimeVoiceOptions {
    onVoiceMessage?: (role: "user" | "assistant", text: string) => void;
    onConversationCreated?: (conversationId: string) => void;
}

export function useRealtimeVoice(options?: UseRealtimeVoiceOptions): UseRealtimeVoiceReturn {
    // --- State ---
    const [isVoiceActive, setIsVoiceActive] = useState(false);
    const [userTranscript, setUserTranscript] = useState("");
    const [aiTranscript, setAiTranscript] = useState("");
    const [isAiSpeaking, setIsAiSpeaking] = useState(false);
    const [conversationId, setConversationId] = useState<string | null>(null);

    // --- Refs (not state — no re-renders needed) ---
    const wsRef = useRef<WebSocket | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const processorRef = useRef<ScriptProcessorNode | null>(null);
    const playbackCtxRef = useRef<AudioContext | null>(null);
    const nextPlayTimeRef = useRef<number>(0);
    const activeRef = useRef(false); // avoids stale closures

    const optionsRef = useRef(options);
    optionsRef.current = options;

    const userTranscriptRef = useRef("");
    const aiTranscriptRef = useRef("");

    // =========================================================================
    // Audio Capture Helpers
    // =========================================================================

    /**
     * Downsample a Float32Array from `inputRate` to `outputRate` and convert
     * to Int16 (PCM16). Returns an ArrayBuffer ready to send over WebSocket.
     */
    const float32ToPcm16 = useCallback(
        (input: Float32Array, inputRate: number, outputRate: number): ArrayBuffer => {
            const ratio = inputRate / outputRate;
            const outputLength = Math.floor(input.length / ratio);
            const output = new Int16Array(outputLength);

            for (let i = 0; i < outputLength; i++) {
                const srcIndex = Math.floor(i * ratio);
                // Clamp to [-1, 1] then scale to Int16 range
                const s = Math.max(-1, Math.min(1, input[srcIndex]));
                output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }

            return output.buffer;
        },
        []
    );

    // =========================================================================
    // Audio Playback Helpers
    // =========================================================================

    /**
     * Decode a base64-encoded PCM16 audio chunk and schedule it for playback.
     * Chunks are queued so they play back seamlessly.
     */
    const playAudioChunk = useCallback((base64Audio: string) => {
        if (!playbackCtxRef.current) {
            playbackCtxRef.current = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
        }
        const ctx = playbackCtxRef.current;

        // Decode base64 → Int16 → Float32
        const binaryStr = atob(base64Audio);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }
        const int16 = new Int16Array(bytes.buffer);
        const float32 = new Float32Array(int16.length);
        for (let i = 0; i < int16.length; i++) {
            float32[i] = int16[i] / 0x8000;
        }

        // Create AudioBuffer and schedule playback
        const audioBuffer = ctx.createBuffer(1, float32.length, TARGET_SAMPLE_RATE);
        audioBuffer.getChannelData(0).set(float32);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);

        // Queue seamlessly: schedule after the last chunk ends
        const now = ctx.currentTime;
        const startTime = Math.max(now, nextPlayTimeRef.current);
        source.start(startTime);
        nextPlayTimeRef.current = startTime + audioBuffer.duration;

        setIsAiSpeaking(true);
        source.onended = () => {
            // Only clear speaking state if this was the last scheduled chunk
            if (ctx.currentTime >= nextPlayTimeRef.current - 0.05) {
                setIsAiSpeaking(false);
            }
        };
    }, []);

    // =========================================================================
    // WebSocket Event Handler
    // =========================================================================

    const handleWsMessage = useCallback(
        (event: MessageEvent) => {
            try {
                const data = JSON.parse(event.data);
                const eventType = data.type || "";

                switch (eventType) {
                    // --- User transcript from Whisper ---
                    case "conversation.item.input_audio_transcription.completed":
                        if (data.transcript?.trim()) {
                            userTranscriptRef.current = data.transcript.trim();
                            setUserTranscript(userTranscriptRef.current);
                        }
                        break;

                    // --- AI audio chunk (base64 PCM16) ---
                    case "response.audio.delta":
                        if (data.delta) {
                            playAudioChunk(data.delta);
                        }
                        break;

                    // --- AI text transcript (incremental) ---
                    case "response.audio_transcript.delta":
                        if (data.delta) {
                            aiTranscriptRef.current += data.delta;
                            setAiTranscript(aiTranscriptRef.current);
                        }
                        break;

                    // --- AI response complete ---
                    case "response.done":
                        if (userTranscriptRef.current && optionsRef.current?.onVoiceMessage) {
                            optionsRef.current.onVoiceMessage("user", userTranscriptRef.current);
                        }
                        if (aiTranscriptRef.current && optionsRef.current?.onVoiceMessage) {
                            optionsRef.current.onVoiceMessage("assistant", aiTranscriptRef.current);
                        }

                        // Reset for next turn
                        userTranscriptRef.current = "";
                        aiTranscriptRef.current = "";
                        setUserTranscript("");
                        setAiTranscript("");
                        break;

                    // --- Session errors ---
                    case "error":
                        console.error("[VOICE] Server error:", data.error);
                        break;

                    default:
                        // Other events (session.created, session.updated, etc.) — ignore
                        break;
                }
            } catch (err) {
                // Non-JSON message — ignore
            }
        },
        [playAudioChunk]
    );

    // =========================================================================
    // startVoice
    // =========================================================================

    const startVoice = useCallback(
        async (
            agentId: string,
            userId: string,
            workspaceId?: string | null,
            conversationId?: string | null,
            tools?: RealtimeToolFlags
        ) => {
            if (activeRef.current) return; // Already running

            try {
                // 1. Create conversation via REST
                const { conversation_id } = await startRealtimeConversation(
                    agentId,
                    userId,
                    workspaceId,
                    conversationId,
                    tools
                );
                setConversationId(conversation_id);
                if (optionsRef.current?.onConversationCreated) {
                    optionsRef.current.onConversationCreated(conversation_id);
                }

                // 2. Build WebSocket URL
                const wsUrl = buildRealtimeWebSocketUrl(
                    agentId,
                    conversation_id,
                    userId,
                    tools
                );

                // 3. Open WebSocket
                const ws = new WebSocket(wsUrl);
                wsRef.current = ws;

                ws.onmessage = handleWsMessage;

                ws.onerror = (err) => {
                    console.error("[VOICE] WebSocket error:", err);
                };

                ws.onclose = () => {
                    console.log("[VOICE] WebSocket closed");
                    cleanup();
                };

                // 4. Wait for WS to open, then start mic capture
                await new Promise<void>((resolve, reject) => {
                    ws.onopen = () => resolve();
                    ws.onerror = () => reject(new Error("WebSocket connection failed"));
                });

                // 5. Get mic access
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        channelCount: 1,
                        sampleRate: { ideal: TARGET_SAMPLE_RATE },
                        echoCancellation: true,
                        noiseSuppression: true,
                    },
                });
                mediaStreamRef.current = stream;

                // 6. Set up AudioContext + ScriptProcessor for PCM16 capture
                const audioCtx = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
                audioContextRef.current = audioCtx;

                const source = audioCtx.createMediaStreamSource(stream);
                const processor = audioCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
                processorRef.current = processor;

                processor.onaudioprocess = (e) => {
                    if (!activeRef.current || ws.readyState !== WebSocket.OPEN) return;

                    const inputData = e.inputBuffer.getChannelData(0);
                    const pcm16 = float32ToPcm16(inputData, audioCtx.sampleRate, TARGET_SAMPLE_RATE);

                    // Send as binary frame
                    ws.send(pcm16);
                };

                source.connect(processor);
                processor.connect(audioCtx.destination); // Required for onaudioprocess to fire

                // 7. Mark active
                activeRef.current = true;
                setIsVoiceActive(true);
                userTranscriptRef.current = "";
                aiTranscriptRef.current = "";
                setUserTranscript("");
                setAiTranscript("");

                console.log("[VOICE] Session started — conversation:", conversation_id);
            } catch (err) {
                console.error("[VOICE] Failed to start:", err);
                cleanup();
                throw err;
            }
        },
        [handleWsMessage, float32ToPcm16]
    );

    // =========================================================================
    // stopVoice / cleanup
    // =========================================================================

    const cleanup = useCallback(() => {
        activeRef.current = false;
        setIsVoiceActive(false);
        setIsAiSpeaking(false);

        // Close WebSocket
        if (wsRef.current) {
            if (wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.close();
            }
            wsRef.current = null;
        }

        // Stop mic
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((t) => t.stop());
            mediaStreamRef.current = null;
        }

        // Disconnect ScriptProcessor
        if (processorRef.current) {
            processorRef.current.disconnect();
            processorRef.current = null;
        }

        // Close capture AudioContext
        if (audioContextRef.current && audioContextRef.current.state !== "closed") {
            audioContextRef.current.close();
            audioContextRef.current = null;
        }

        // Close playback AudioContext
        if (playbackCtxRef.current && playbackCtxRef.current.state !== "closed") {
            playbackCtxRef.current.close();
            playbackCtxRef.current = null;
        }

        // Reset playback timing
        nextPlayTimeRef.current = 0;
    }, []);

    const stopVoice = useCallback(() => {
        console.log("[VOICE] Stopping session");
        cleanup();
    }, [cleanup]);

    // =========================================================================
    // Return
    // =========================================================================

    return {
        isVoiceActive,
        userTranscript,
        aiTranscript,
        isAiSpeaking,
        conversationId,
        startVoice,
        stopVoice,
    };
}
