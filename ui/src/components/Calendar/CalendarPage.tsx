import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    Clock,
    MapPin,
    Video,
    Users,
    ExternalLink,
    RefreshCw,
    Loader2,
    PlugZap,
} from "lucide-react";
import { getCalendarConnection, getCalendarEvents, type CalendarEvent } from "../../api/calendar";
import "./CalendarPage.css";

/* ── i18n (light, just labels) ───────────────────────────────────── */
const getLang = () => localStorage.getItem("selectedLanguage") || "Français";
const T = {
    Français: {
        title: "Calendrier",
        subtitle: "Synchronisé avec votre Microsoft 365",
        today: "Aujourd'hui",
        refresh: "Rafraîchir",
        connect: "Connecter Microsoft 365",
        notConnectedTitle: "Connectez votre Microsoft 365",
        notConnectedDesc: "Affichez vos rendez-vous Outlook directement ici. La connexion se fait depuis votre profil et ne prend que quelques secondes.",
        upcoming: "À venir",
        noEvents: "Aucun événement sur ce mois",
        allDay: "Toute la journée",
        join: "Rejoindre",
        details: "Voir dans Outlook",
        loading: "Chargement…",
        errorTitle: "Impossible de récupérer le calendrier",
        retry: "Réessayer",
        weekdays: ["L", "M", "M", "J", "V", "S", "D"],
        months: ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"],
    },
    English: {
        title: "Calendar",
        subtitle: "Synced with your Microsoft 365",
        today: "Today",
        refresh: "Refresh",
        connect: "Connect Microsoft 365",
        notConnectedTitle: "Connect your Microsoft 365",
        notConnectedDesc: "See your Outlook meetings right here. Connect in seconds from your profile page.",
        upcoming: "Upcoming",
        noEvents: "No event this month",
        allDay: "All day",
        join: "Join",
        details: "Open in Outlook",
        loading: "Loading…",
        errorTitle: "Couldn't load the calendar",
        retry: "Retry",
        weekdays: ["M", "T", "W", "T", "F", "S", "S"],
        months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
    },
} as const;
type LangKey = keyof typeof T;

/* ── Date helpers (no luxon to keep bundle slim) ─────────────────── */
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const fmtTime = (iso: string, tz: string) => {
    try {
        const d = new Date(iso);
        return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    } catch {
        return iso;
    }
};
const fmtDate = (d: Date, lang: LangKey) =>
    `${T[lang].months[d.getMonth()]} ${d.getFullYear()}`;
const dayKey = (iso: string) => new Date(iso).toISOString().slice(0, 10);

/* ── Component ───────────────────────────────────────────────────── */
const CalendarPage: React.FC = () => {
    const lang = (getLang() as LangKey) in T ? (getLang() as LangKey) : "Français";
    const t = T[lang];

    const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
    const [selected, setSelected] = useState<Date>(new Date());
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [connected, setConnected] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    const load = useCallback(async (anchor: Date) => {
        setLoading(true);
        setErr(null);
        try {
            // Pad ±1 day around the visible 6-week grid so events on day 1 / day 31
            // are picked up regardless of timezone offsets.
            const grid = monthGrid(anchor);
            const first = new Date(grid[0]);
            const last = new Date(grid[grid.length - 1]);
            first.setDate(first.getDate() - 1);
            last.setDate(last.getDate() + 1);
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
            const res = await getCalendarEvents(
                first.toISOString(),
                last.toISOString(),
                tz,
            );
            setConnected(res.connected);
            setEvents(res.events || []);
        } catch (e: any) {
            setErr(e?.response?.data?.detail || e?.message || "Calendar error");
            setConnected(false);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Initial connection probe → fetches events once we know we're connected.
        (async () => {
            try {
                const conn = await getCalendarConnection();
                setConnected(conn.connected);
                if (conn.connected) load(cursor);
            } catch {
                setConnected(false);
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (connected) load(cursor);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cursor]);

    /* ── Group events by day ─────────────────────────────── */
    const eventsByDay = useMemo(() => {
        const map = new Map<string, CalendarEvent[]>();
        for (const ev of events) {
            const k = dayKey(ev.start);
            if (!map.has(k)) map.set(k, []);
            map.get(k)!.push(ev);
        }
        return map;
    }, [events]);

    const upcoming = useMemo(() => {
        const now = Date.now();
        return events
            .filter(e => new Date(e.end).getTime() >= now)
            .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
            .slice(0, 8);
    }, [events]);

    const grid = useMemo(() => monthGrid(cursor), [cursor]);
    const today = new Date();

    /* ── Render ─────────────────────────────────────────── */
    return (
        <div className="cal-page">
            <header className="cal-header">
                <div className="cal-title-block">
                    <div className="cal-title-icon">
                        <CalendarIcon size={22} strokeWidth={1.7} />
                    </div>
                    <div>
                        <h1 className="cal-title">{t.title}</h1>
                        <p className="cal-subtitle">{t.subtitle}</p>
                    </div>
                </div>

                <div className="cal-header-actions">
                    <button className="cal-btn ghost" onClick={() => { setCursor(startOfMonth(new Date())); setSelected(new Date()); }}>
                        {t.today}
                    </button>
                    <button className="cal-btn ghost" onClick={() => load(cursor)} disabled={loading}>
                        {loading ? <Loader2 size={14} className="cal-spin" /> : <RefreshCw size={14} />}
                        <span>{t.refresh}</span>
                    </button>
                </div>
            </header>

            {connected === false && !loading && (
                <div className="cal-disconnected-card">
                    <div className="cal-disconnected-icon"><PlugZap size={28} /></div>
                    <div className="cal-disconnected-text">
                        <h3>{t.notConnectedTitle}</h3>
                        <p>{t.notConnectedDesc}</p>
                    </div>
                    <a className="cal-btn primary" href="/profile">
                        {t.connect}
                    </a>
                </div>
            )}

            {connected !== false && (
                <div className="cal-grid">
                    {/* Month view */}
                    <div className="cal-month-card">
                        <div className="cal-month-header">
                            <button className="cal-icon-btn" onClick={() => setCursor(c => addMonths(c, -1))} aria-label="prev"><ChevronLeft size={18} /></button>
                            <h2 className="cal-month-label">{fmtDate(cursor, lang)}</h2>
                            <button className="cal-icon-btn" onClick={() => setCursor(c => addMonths(c, 1))} aria-label="next"><ChevronRight size={18} /></button>
                        </div>

                        <div className="cal-weekdays">
                            {t.weekdays.map((w, i) => <div key={i} className="cal-weekday">{w}</div>)}
                        </div>

                        <div className="cal-days">
                            {grid.map((d, i) => {
                                const inMonth = d.getMonth() === cursor.getMonth();
                                const isToday = isSameDay(d, today);
                                const isSel = isSameDay(d, selected);
                                const dayEvents = eventsByDay.get(d.toISOString().slice(0, 10)) || [];
                                return (
                                    <button
                                        key={i}
                                        className={`cal-day ${inMonth ? "" : "out"} ${isToday ? "today" : ""} ${isSel ? "selected" : ""}`}
                                        onClick={() => setSelected(d)}
                                    >
                                        <span className="cal-day-num">{d.getDate()}</span>
                                        {dayEvents.length > 0 && (
                                            <div className="cal-day-dots">
                                                {dayEvents.slice(0, 3).map((_, idx) => (
                                                    <span key={idx} className="cal-day-dot" />
                                                ))}
                                                {dayEvents.length > 3 && <span className="cal-day-overflow">+{dayEvents.length - 3}</span>}
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Right column: selected-day events + upcoming */}
                    <aside className="cal-side">
                        <div className="cal-side-card">
                            <div className="cal-side-card-header">
                                <h3>{selected.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</h3>
                            </div>
                            <SelectedDayList
                                events={(eventsByDay.get(selected.toISOString().slice(0, 10)) || [])}
                                t={t}
                            />
                        </div>

                        <div className="cal-side-card">
                            <div className="cal-side-card-header">
                                <h3>{t.upcoming}</h3>
                            </div>
                            {upcoming.length === 0 ? (
                                <div className="cal-empty">{t.noEvents}</div>
                            ) : (
                                <ul className="cal-event-list">
                                    {upcoming.map(ev => (
                                        <EventRow key={ev.id} ev={ev} t={t} />
                                    ))}
                                </ul>
                            )}
                        </div>
                    </aside>
                </div>
            )}

            {err && (
                <div className="cal-error-banner">
                    <strong>{t.errorTitle}</strong>
                    <span>— {err}</span>
                    <button className="cal-btn ghost small" onClick={() => load(cursor)}>{t.retry}</button>
                </div>
            )}
        </div>
    );
};

/* ── Helpers / sub-components ─────────────────────────────────── */

// Builds a 6-row × 7-col month grid starting Monday.
function monthGrid(anchor: Date): Date[] {
    const first = startOfMonth(anchor);
    const last = endOfMonth(anchor);
    // Monday-first offset: getDay() returns 0(Sun)..6(Sat); convert to 0(Mon)..6(Sun)
    const startDow = (first.getDay() + 6) % 7;
    const startDate = new Date(first);
    startDate.setDate(first.getDate() - startDow);
    const out: Date[] = [];
    for (let i = 0; i < 42; i++) {
        const d = new Date(startDate);
        d.setDate(startDate.getDate() + i);
        out.push(d);
    }
    // If the last day of the grid is more than ~6 days after end-of-month, trim 7 (5-row month).
    if (out[out.length - 1].getTime() - last.getTime() > 8 * 86400000) {
        return out.slice(0, 35);
    }
    return out;
}

const SelectedDayList: React.FC<{ events: CalendarEvent[]; t: typeof T["Français"] }> = ({ events, t }) => {
    if (events.length === 0) {
        return <div className="cal-empty small">{t.noEvents}</div>;
    }
    const sorted = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    return (
        <ul className="cal-event-list">
            {sorted.map(ev => <EventRow key={ev.id} ev={ev} t={t} />)}
        </ul>
    );
};

const EventRow: React.FC<{ ev: CalendarEvent; t: typeof T["Français"] }> = ({ ev, t }) => {
    const startStr = ev.all_day ? t.allDay : fmtTime(ev.start, ev.tz);
    const endStr = ev.all_day ? "" : fmtTime(ev.end, ev.tz);
    const accent = showAsAccent(ev.show_as);
    return (
        <li className="cal-event">
            <span className={`cal-event-bar ${accent}`} />
            <div className="cal-event-body">
                <div className="cal-event-top">
                    <span className="cal-event-time">
                        <Clock size={11} />
                        {ev.all_day ? t.allDay : `${startStr}${endStr ? ` – ${endStr}` : ""}`}
                    </span>
                    <span className="cal-event-subject">{ev.subject}</span>
                </div>
                <div className="cal-event-meta">
                    {ev.location && (
                        <span className="cal-event-chip"><MapPin size={11} /> {ev.location}</span>
                    )}
                    {ev.is_online && (
                        <span className="cal-event-chip online"><Video size={11} /> Online</span>
                    )}
                    {ev.attendees_count > 0 && (
                        <span className="cal-event-chip"><Users size={11} /> {ev.attendees_count}</span>
                    )}
                </div>
            </div>
            <div className="cal-event-actions">
                {ev.online_url && (
                    <a href={ev.online_url} target="_blank" rel="noreferrer" className="cal-btn primary tiny">
                        {t.join}
                    </a>
                )}
                {ev.web_link && (
                    <a href={ev.web_link} target="_blank" rel="noreferrer" className="cal-btn ghost tiny" title={t.details}>
                        <ExternalLink size={12} />
                    </a>
                )}
            </div>
        </li>
    );
};

function showAsAccent(showAs: string | null | undefined): string {
    switch ((showAs || "").toLowerCase()) {
        case "free": return "accent-free";
        case "tentative": return "accent-tentative";
        case "oof": return "accent-oof";
        case "workingelsewhere": return "accent-elsewhere";
        case "busy":
        default: return "accent-busy";
    }
}

export default CalendarPage;
