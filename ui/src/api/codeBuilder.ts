// ui/src/api/codeBuilder.ts
import { apiClient } from "./client/apiClient";

export type CodeKind =
    | "website"
    | "react-app"
    | "python-script"
    | "api"
    | "snippet"
    | "auto";

export interface CodeFile {
    path: string;
    language: string;
    content: string;
}

export interface GenerateCodeRequest {
    prompt: string;
    kind: CodeKind;
    language: string;
}

export interface GenerateCodeResponse {
    title: string;
    summary: string;
    files: CodeFile[];
    run_instructions?: string | null;
    preview_html?: string | null;
    model: string;
}

export async function generateCode(
    req: GenerateCodeRequest
): Promise<GenerateCodeResponse> {
    const res = await apiClient.post<GenerateCodeResponse>(
        "/api/code-builder/generate",
        req,
        { timeout: 240_000 }
    );
    return res.data;
}
