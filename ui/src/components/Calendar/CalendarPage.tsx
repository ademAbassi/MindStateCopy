import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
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
    Plus,
    X,
    Trash2,
    Save,
    StickyNote,
} from "lucide-react";
import {
    getCalendarConnection,
    getCalendarEvents,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    type CalendarEvent,
    type CalendarEventInput,
} from "../../api/calendar";
import "./CalendarPage.css";

/* ── i18n (light, just labels) ───────────────────────────────────── */
const getLang = () => localStorage.getItem("selectedLanguage") || "Français";
const T = {
    Français: {
        title: "Calendrier",
        subtitle: "Synchronisation active avec Microsoft 365",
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
        // New event / memo
        newEvent: "Nouvel événement",
        newEventTitle: "Créer un événement",
        editEventTitle: "Modifier l'événement",
        fieldSubject: "Titre",
        fieldSubjectPh: "Réunion produit, déjeuner client…",
        fieldStart: "Début",
        fieldEnd: "Fin",
        fieldAllDay: "Toute la journée",
        fieldOnline: "Réunion Teams en ligne",
        fieldLocation: "Lieu",
        fieldLocationPh: "Salle Paris, Café du coin…",
        fieldAttendees: "Participants",
        fieldAttendeesPh: "email1@…, email2@…",
        fieldNotes: "Notes / mémo",
        fieldNotesPh: "Ordre du jour, points clés…",
        cancel: "Annuler",
        save: "Enregistrer",
        delete: "Supprimer",
        deleteConfirm: "Supprimer cet événement ?",
        savedToast: "Événement enregistré",
        deletedToast: "Événement supprimé",
        saveError: "Échec de l'enregistrement",
        deleteError: "Échec de la suppression",
        // Sticky note
        stickyNote: "Pense-bête",
        stickyTodoPlaceholder: "Ajouter une tâche…",
        stickyTodoEmpty: "Aucune tâche pour l'instant.",
        stickyTodoRemove: "Supprimer la tâche",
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
        newEvent: "New event",
        newEventTitle: "Create event",
        editEventTitle: "Edit event",
        fieldSubject: "Title",
        fieldSubjectPh: "Product review, client lunch…",
        fieldStart: "Start",
        fieldEnd: "End",
        fieldAllDay: "All day",
        fieldOnline: "Teams online meeting",
        fieldLocation: "Location",
        fieldLocationPh: "Room Paris, Café…",
        fieldAttendees: "Attendees",
        fieldAttendeesPh: "email1@…, email2@…",
        fieldNotes: "Notes / memo",
        fieldNotesPh: "Agenda, key points…",
        cancel: "Cancel",
        save: "Save",
        delete: "Delete",
        deleteConfirm: "Delete this event?",
        savedToast: "Event saved",
        deletedToast: "Event deleted",
        saveError: "Save failed",
        deleteError: "Delete failed",
        // Sticky note
        stickyNote: "Sticky note",
        stickyTodoPlaceholder: "Add a task…",
        stickyTodoEmpty: "No tasks yet.",
        stickyTodoRemove: "Remove task",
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

    // Editor modal — null when closed; { ev: null, ... } for create; { ev: <event>, ... } for edit.
    const [editor, setEditor] = useState<{ ev: CalendarEvent | null; defaultDate: Date } | null>(null);

    type StickyTodo = { id: string; text: string; done: boolean };
    const [stickyTodos, setStickyTodos] = useState<StickyTodo[]>(() => {
        try {
            const raw = localStorage.getItem('calendar-sticky-todos');
            return raw ? JSON.parse(raw) as StickyTodo[] : [];
        } catch {
            return [];
        }
    });
    const [newTodoText, setNewTodoText] = useState("");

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

    useEffect(() => {
        try {
            localStorage.setItem('calendar-sticky-todos', JSON.stringify(stickyTodos));
        } catch {
            // ignore storage failures
        }
    }, [stickyTodos]);

    const addStickyTodo = useCallback(() => {
        const text = newTodoText.trim();
        if (!text) return;
        setStickyTodos(prev => [
            ...prev,
            { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, done: false },
        ]);
        setNewTodoText("");
    }, [newTodoText]);

    const toggleStickyTodo = useCallback((id: string) => {
        setStickyTodos(prev => prev.map(todo => todo.id === id ? { ...todo, done: !todo.done } : todo));
    }, []);

    const removeStickyTodo = useCallback((id: string) => {
        setStickyTodos(prev => prev.filter(todo => todo.id !== id));
    }, []);

    /* ── Render ─────────────────────────────────────────── */
    return (
        <div className="cal-page">
            <header className="cal-header">
                <div className="cal-title-block">
                    <img
                        src="/mindstate-logo.jpg"
                        alt="MindState"
                        className="cal-brand-logo"
                        draggable={false}
                    />
                    <div>
                        <h1 className="cal-title">{t.title}</h1>
                        <p className="cal-subtitle">{t.subtitle}</p>
                    </div>
                </div>

                <div className="cal-header-actions">
                    <button
                        className="cal-btn primary"
                        onClick={() => setEditor({ ev: null, defaultDate: selected })}
                        disabled={connected === false}
                    >
                        <Plus size={14} />
                        <span>{t.newEvent}</span>
                    </button>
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
                        {loading && (
                            <div className="cal-loading-overlay">
                                <Loader2 size={18} className="cal-spin" />
                                <span>{t.loading}</span>
                            </div>
                        )}
                        <div className="cal-sticky-todo-card">
                            <div className="cal-side-card-header">
                                <StickyNote size={16} />
                                <h3>{t.stickyNote}</h3>
                            </div>
                            <div className="cal-sticky-todo-list">
                                {stickyTodos.length === 0 ? (
                                    <div className="cal-empty small">{t.stickyTodoEmpty}</div>
                                ) : (
                                    <ul>
                                        {stickyTodos.map(todo => (
                                            <li key={todo.id} className={`cal-sticky-todo-item ${todo.done ? 'done' : ''}`}>
                                                <label>
                                                    <input
                                                        type="checkbox"
                                                        checked={todo.done}
                                                        onChange={() => toggleStickyTodo(todo.id)}
                                                    />
                                                    <span>{todo.text}</span>
                                                </label>
                                                <button
                                                    type="button"
                                                    className="cal-icon-btn small"
                                                    onClick={() => removeStickyTodo(todo.id)}
                                                    aria-label={t.stickyTodoRemove}
                                                >
                                                    <X size={14} />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <div className="cal-sticky-todo-input-row">
                                <input
                                    type="text"
                                    className="cal-input cal-sticky-todo-input"
                                    value={newTodoText}
                                    onChange={(e) => setNewTodoText(e.target.value)}
                                    placeholder={t.stickyTodoPlaceholder}
                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStickyTodo(); } }}
                                />
                                <button
                                    type="button"
                                    className="cal-btn primary small"
                                    onClick={addStickyTodo}
                                    disabled={!newTodoText.trim()}
                                >
                                    <Plus size={14} />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Right column: selected-day events + upcoming */}
                    <aside className="cal-side">
                        {loading && (
                            <div className="cal-loading-overlay cal-loading-overlay-side">
                                <Loader2 size={18} className="cal-spin" />
                                <span>{t.loading}</span>
                            </div>
                        )}
                        <div className="cal-side-card">
                            <div className="cal-side-card-header">
                                <h3>{selected.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</h3>
                            </div>
                            <SelectedDayList
                                events={(eventsByDay.get(selected.toISOString().slice(0, 10)) || [])}
                                t={t}
                                onEdit={(ev) => setEditor({ ev, defaultDate: new Date(ev.start) })}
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
                                        <EventRow
                                            key={ev.id}
                                            ev={ev}
                                            t={t}
                                            onEdit={() => setEditor({ ev, defaultDate: new Date(ev.start) })}
                                        />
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

            {editor && (
                <EventEditorModal
                    t={t}
                    initial={editor.ev}
                    defaultDate={editor.defaultDate}
                    onClose={() => setEditor(null)}
                    onSaved={() => { setEditor(null); load(cursor); }}
                    onDeleted={() => { setEditor(null); load(cursor); }}
                />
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

const SelectedDayList: React.FC<{
    events: CalendarEvent[];
    t: typeof T["Français"];
    onEdit?: (ev: CalendarEvent) => void;
}> = ({ events, t, onEdit }) => {
    if (events.length === 0) {
        return <div className="cal-empty small">{t.noEvents}</div>;
    }
    const sorted = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    return (
        <ul className="cal-event-list">
            {sorted.map(ev => <EventRow key={ev.id} ev={ev} t={t} onEdit={onEdit ? () => onEdit(ev) : undefined} />)}
        </ul>
    );
};

const EventRow: React.FC<{
    ev: CalendarEvent;
    t: typeof T["Français"];
    onEdit?: () => void;
}> = ({ ev, t, onEdit }) => {
    const startStr = ev.all_day ? t.allDay : fmtTime(ev.start, ev.tz);
    const endStr = ev.all_day ? "" : fmtTime(ev.end, ev.tz);
    const accent = showAsAccent(ev.show_as);
    return (
        <li className="cal-event">
            <span className={`cal-event-bar ${accent}`} />
            <button
                type="button"
                className="cal-event-body cal-event-clickable"
                onClick={onEdit}
                disabled={!onEdit}
                title={onEdit ? t.editEventTitle : undefined}
            >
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
            </button>
            <div className="cal-event-actions">
                {ev.online_url && (
                    <a href={ev.online_url} target="_blank" rel="noreferrer" className="cal-btn primary tiny" onClick={(e) => e.stopPropagation()}>
                        {t.join}
                    </a>
                )}
                {ev.web_link && (
                    <a href={ev.web_link} target="_blank" rel="noreferrer" className="cal-btn ghost tiny" title={t.details} onClick={(e) => e.stopPropagation()}>
                        <ExternalLink size={12} />
                    </a>
                )}
            </div>
        </li>
    );
};

/* ── Editor modal ─────────────────────────────────────────────────
   Used both for creating a new event and editing an existing one.
   Lets the user pick start/end via native datetime-local inputs
   (lighter than a full datepicker, locale-aware on every browser),
   toggle "all day" / "Teams online", and add attendees as comma-
   separated emails. On save we hit POST or PATCH; delete is only
   available when initial !== null.
─────────────────────────────────────────────────────────────────── */
const EventEditorModal: React.FC<{
    t: typeof T["Français"];
    initial: CalendarEvent | null;
    defaultDate: Date;
    onClose: () => void;
    onSaved: (ev: CalendarEvent) => void;
    onDeleted: (id: string) => void;
}> = ({ t, initial, defaultDate, onClose, onSaved, onDeleted }) => {
    const isEdit = initial !== null;

    const initStart = useMemo(() => {
        if (initial?.start) return new Date(initial.start);
        // Default to next round 30-min slot on the selected day
        const d = new Date(defaultDate);
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes() < 30 ? 30 : 0, 0, 0);
        if (now.getMinutes() >= 30) d.setHours(d.getHours() + 1);
        return d;
    }, [initial, defaultDate]);
    const initEnd = useMemo(() => {
        if (initial?.end) return new Date(initial.end);
        const d = new Date(initStart);
        d.setHours(d.getHours() + 1);
        return d;
    }, [initial, initStart]);

    const [subject, setSubject] = useState(initial?.subject || "");
    const [start, setStart] = useState(toLocalDatetimeInput(initStart));
    const [end, setEnd] = useState(toLocalDatetimeInput(initEnd));
    const [allDay, setAllDay] = useState(!!initial?.all_day);
    const [isOnline, setIsOnline] = useState(!!initial?.is_online);
    const [location, setLocation] = useState(initial?.location || "");
    const [attendees, setAttendees] = useState(""); // not exposed in GET (count only) — fresh field on edit
    const [body, setBody] = useState(initial?.preview || "");
    const [busy, setBusy] = useState(false);
    const [errMsg, setErrMsg] = useState<string | null>(null);

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [close]);

    const submit = async () => {
        setErrMsg(null);
        if (!subject.trim()) {
            setErrMsg(t.fieldSubject);
            return;
        }
        const payload: CalendarEventInput = {
            subject: subject.trim(),
            body: body.trim() || undefined,
            start: fromLocalDatetimeInput(start, allDay, false),
            end: fromLocalDatetimeInput(end, allDay, true),
            timezone_name: tz,
            location: location.trim() || undefined,
            is_online: isOnline,
            all_day: allDay,
            attendees: attendees
                .split(/[,\n;]/)
                .map(s => s.trim())
                .filter(Boolean),
        };
        setBusy(true);
        try {
            const ev = isEdit
                ? await updateCalendarEvent(initial!.id, payload)
                : await createCalendarEvent(payload);
            onSaved(ev);
        } catch (e: any) {
            setErrMsg(e?.response?.data?.detail || e?.message || t.saveError);
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!initial) return;
        if (!window.confirm(t.deleteConfirm)) return;
        setBusy(true);
        try {
            await deleteCalendarEvent(initial.id);
            onDeleted(initial.id);
        } catch (e: any) {
            setErrMsg(e?.response?.data?.detail || e?.message || t.deleteError);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="cal-modal-overlay" onClick={close}>
            <div
                className="cal-modal"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="cal-modal-header">
                    <h2>{isEdit ? t.editEventTitle : t.newEventTitle}</h2>
                    <button className="cal-icon-btn" onClick={close} aria-label="close" disabled={busy}>
                        <X size={16} />
                    </button>
                </header>

                <div className="cal-modal-body">
                    <label className="cal-field">
                        <span className="cal-field-label">{t.fieldSubject}</span>
                        <input
                            type="text"
                            className="cal-input"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder={t.fieldSubjectPh}
                            autoFocus
                            disabled={busy}
                        />
                    </label>

                    <div className="cal-field-row">
                        <label className="cal-field">
                            <span className="cal-field-label">{t.fieldStart}</span>
                            <input
                                type={allDay ? "date" : "datetime-local"}
                                className="cal-input"
                                value={allDay ? start.slice(0, 10) : start}
                                onChange={(e) => setStart(allDay ? `${e.target.value}T00:00` : e.target.value)}
                                disabled={busy}
                            />
                        </label>
                        <label className="cal-field">
                            <span className="cal-field-label">{t.fieldEnd}</span>
                            <input
                                type={allDay ? "date" : "datetime-local"}
                                className="cal-input"
                                value={allDay ? end.slice(0, 10) : end}
                                onChange={(e) => setEnd(allDay ? `${e.target.value}T00:00` : e.target.value)}
                                disabled={busy}
                            />
                        </label>
                    </div>

                    <div className="cal-toggle-row">
                        <label className="cal-toggle">
                            <input
                                type="checkbox"
                                checked={allDay}
                                onChange={(e) => setAllDay(e.target.checked)}
                                disabled={busy}
                            />
                            <span>{t.fieldAllDay}</span>
                        </label>
                        <label className="cal-toggle">
                            <input
                                type="checkbox"
                                checked={isOnline}
                                onChange={(e) => setIsOnline(e.target.checked)}
                                disabled={busy}
                            />
                            <span>{t.fieldOnline}</span>
                        </label>
                    </div>

                    <label className="cal-field">
                        <span className="cal-field-label">{t.fieldLocation}</span>
                        <input
                            type="text"
                            className="cal-input"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder={t.fieldLocationPh}
                            disabled={busy}
                        />
                    </label>

                    <label className="cal-field">
                        <span className="cal-field-label">{t.fieldAttendees}</span>
                        <input
                            type="text"
                            className="cal-input"
                            value={attendees}
                            onChange={(e) => setAttendees(e.target.value)}
                            placeholder={t.fieldAttendeesPh}
                            disabled={busy}
                        />
                    </label>

                    <label className="cal-field">
                        <span className="cal-field-label">{t.fieldNotes}</span>
                        <textarea
                            className="cal-input cal-textarea"
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder={t.fieldNotesPh}
                            rows={4}
                            disabled={busy}
                        />
                    </label>

                    {errMsg && <div className="cal-modal-error">{errMsg}</div>}
                </div>

                <footer className="cal-modal-footer">
                    {isEdit ? (
                        <button
                            className="cal-btn ghost cal-btn-danger"
                            onClick={remove}
                            disabled={busy}
                        >
                            <Trash2 size={14} /> <span>{t.delete}</span>
                        </button>
                    ) : <span />}
                    <div className="cal-modal-actions">
                        <button className="cal-btn ghost" onClick={close} disabled={busy}>{t.cancel}</button>
                        <button className="cal-btn primary" onClick={submit} disabled={busy}>
                            {busy ? <Loader2 size={14} className="cal-spin" /> : <Save size={14} />}
                            <span>{t.save}</span>
                        </button>
                    </div>
                </footer>
            </div>
        </div>
    );
};

// "2026-04-30T14:30" — what <input type="datetime-local"> needs.
function toLocalDatetimeInput(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Convert "2026-04-30T14:30" (local) back to ISO 8601 with UTC offset.
// For all-day events, set the time to 00:00 (start) or 00:00 next day (end).
function fromLocalDatetimeInput(s: string, allDay: boolean, isEnd: boolean): string {
    const date = s.length === 10 ? new Date(`${s}T00:00`) : new Date(s);
    if (allDay) {
        const base = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        if (isEnd) base.setDate(base.getDate() + 1);
        return base.toISOString();
    }
    return date.toISOString();
}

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
