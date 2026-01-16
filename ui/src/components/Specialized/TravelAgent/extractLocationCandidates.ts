export function extractLocationCandidates(text: string): string[] {
    // Capture capitalized words and city phrases
    const matches = text.match(
        /\b([A-ZÀ-ÿ][a-zà-ÿ]+(?:\s[A-ZÀ-ÿ][a-zà-ÿ]+)*)\b/g
    );

    return [...new Set(matches || [])];
}
