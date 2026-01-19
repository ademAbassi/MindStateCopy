
export function extractLocationCandidates(text: string): string[] {
    if (!text) return [];

    const normalized = text
        .replace(/[*_`]/g, " ")
        .replace(/[→→\-–]/g, " ")
        .replace(/\s+/g, " ");

    const CITY_REGEX =
        /\b([A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ]+(?:\s[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ]+)*)\b/g;

    const matches = normalized.match(CITY_REGEX) || [];

    return matches.filter(name =>
        !["January", "February", "Monday", "EUR", "UG"].includes(name)
    );
}
