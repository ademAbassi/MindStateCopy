// ui/src/api/slides.ts
import { apiClient } from "./client/apiClient";

export type SlideType =
    | "title"
    | "content"
    | "bullets"
    | "two-column"
    | "quote"
    | "closing";

export interface Slide {
    type: SlideType;
    title: string;
    subtitle?: string;
    bullets?: string[];
    body?: string;
    left?: string;
    right?: string;
    quote?: string;
    author?: string;
    notes?: string;
}

export interface SlideDeck {
    title: string;
    subtitle?: string;
    author?: string;
    language: string;
    slides: Slide[];
}

export interface GenerateSlidesRequest {
    prompt: string;
    slide_count: number;
    language: string;
    audience?: string;
    tone?: string;
}

export interface GenerateSlidesResponse {
    deck: SlideDeck;
    model: string;
}

export async function generateSlides(
    req: GenerateSlidesRequest
): Promise<GenerateSlidesResponse> {
    const res = await apiClient.post<GenerateSlidesResponse>(
        "/api/slides/generate",
        req
    );
    return res.data;
}
