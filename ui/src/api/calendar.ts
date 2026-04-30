import { apiClient } from "./client/apiClient";

export interface CalendarEvent {
    id: string;
    subject: string;
    preview: string;
    start: string;        // ISO with TZ as configured
    end: string;
    tz: string;
    all_day: boolean;
    location: string | null;
    is_online: boolean;
    online_url: string | null;
    organizer: string | null;
    attendees_count: number;
    web_link: string | null;
    show_as: string | null;
    categories: string[];
}

export interface CalendarEventsResponse {
    connected: boolean;
    events: CalendarEvent[];
}

export const getCalendarConnection = async () => {
    const res = await apiClient.get<{ connected: boolean }>("/me/calendar/connection");
    return res.data;
};

export const getCalendarEvents = async (
    start?: string,
    end?: string,
    tz?: string,
): Promise<CalendarEventsResponse> => {
    const params: Record<string, string> = {};
    if (start) params.start = start;
    if (end) params.end = end;
    if (tz) params.tz = tz;
    const res = await apiClient.get<CalendarEventsResponse>("/me/calendar/events", { params });
    return res.data;
};
