import type { User } from "@/contexts/AuthContext";
import type { DragItem } from "./dragItem";
import type { Lang } from "./i18n";

const BASE = "/api/v1";

let isRefreshing = false;
let sessionExpiredNotified = false;

// Signal an unrecoverable auth failure (access token expired AND refresh failed).
// AuthContext listens for this and performs a clean logout.
export const SESSION_EXPIRED_EVENT = "auth:session-expired";
function notifySessionExpired() {
  if (sessionExpiredNotified) return;
  sessionExpiredNotified = true;
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    credentials: "include",
    ...options,
  });
  if (res.status === 401 && !isRefreshing && !path.startsWith("/auth/")) {
    isRefreshing = true;
    try {
      const refreshRes = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (refreshRes.ok) {
        const retryRes = await fetch(`${BASE}${path}`, {
          headers: { "Content-Type": "application/json", ...options?.headers },
          credentials: "include",
          ...options,
        });
        if (!retryRes.ok) throw new Error(await retryRes.text() || `HTTP ${retryRes.status}`);
        if (retryRes.status === 204) return undefined as T;
        return retryRes.json() as Promise<T>;
      }
    } finally {
      isRefreshing = false;
    }
    notifySessionExpired();
    throw new Error("Session expired");
  }
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const data = JSON.parse(text);
      if (typeof data.detail === "string") message = data.detail;
    } catch { /* not JSON — use raw text */ }
    throw new Error(message || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ── Planning ──────────────────────────────────────────────────────────────────

export const planningApi = {
  getLifeAreas: () => request<LifeArea[]>("/planning/life-areas"),
  createLifeArea: (data: Partial<LifeArea>) =>
    request<LifeArea>("/planning/life-areas", { method: "POST", body: JSON.stringify(data) }),
  updateLifeArea: (id: string, data: Partial<LifeArea>) =>
    request<LifeArea>(`/planning/life-areas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteLifeArea: (id: string) =>
    request<void>(`/planning/life-areas/${id}`, { method: "DELETE" }),

  getYearlyGoals: (year?: number) =>
    request<YearlyGoal[]>(`/planning/yearly-goals${year ? `?year=${year}` : ""}`),
  createYearlyGoal: (data: Partial<YearlyGoal>) =>
    request<YearlyGoal>("/planning/yearly-goals", { method: "POST", body: JSON.stringify(data) }),
  updateYearlyGoal: (id: string, data: Partial<YearlyGoal>) =>
    request<YearlyGoal>(`/planning/yearly-goals/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteYearlyGoal: (id: string) =>
    request<void>(`/planning/yearly-goals/${id}`, { method: "DELETE" }),

  getMonthlyFocuses: (year?: number, month?: number) => {
    const params = new URLSearchParams();
    if (year) params.set("year", String(year));
    if (month) params.set("month", String(month));
    return request<MonthlyFocus[]>(`/planning/monthly-focuses?${params}`);
  },
  createMonthlyFocus: (data: Partial<MonthlyFocus>) =>
    request<MonthlyFocus>("/planning/monthly-focuses", { method: "POST", body: JSON.stringify(data) }),
  updateMonthlyFocus: (id: string, data: Partial<MonthlyFocus>) =>
    request<MonthlyFocus>(`/planning/monthly-focuses/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteMonthlyFocus: (id: string) =>
    request<void>(`/planning/monthly-focuses/${id}`, { method: "DELETE" }),

  getWeeklyPriorities: (year?: number, week?: number) => {
    const params = new URLSearchParams();
    if (year) params.set("year", String(year));
    if (week) params.set("week_number", String(week));
    return request<WeeklyPriority[]>(`/planning/weekly-priorities?${params}`);
  },
  createWeeklyPriority: (data: Partial<WeeklyPriority>) =>
    request<WeeklyPriority>("/planning/weekly-priorities", { method: "POST", body: JSON.stringify(data) }),
  updateWeeklyPriority: (id: string, data: Partial<WeeklyPriority>) =>
    request<WeeklyPriority>(`/planning/weekly-priorities/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteWeeklyPriority: (id: string) =>
    request<void>(`/planning/weekly-priorities/${id}`, { method: "DELETE" }),

  getDailyTasks: (date?: string) =>
    request<DailyTask[]>(`/planning/daily-tasks${date ? `?task_date=${date}` : ""}`),
  getDailyTasksRange: (from: string, to: string) =>
    request<DailyTask[]>(`/planning/daily-tasks?date_from=${from}&date_to=${to}`),
  /** Open tasks left on days before `date` (for "move to today"). */
  getUnfinishedBefore: (date: string) =>
    request<DailyTask[]>(`/planning/daily-tasks?unfinished_before=${date}`),
  createDailyTask: (data: Partial<DailyTask>) =>
    request<DailyTask>("/planning/daily-tasks", { method: "POST", body: JSON.stringify(data) }),
  updateDailyTask: (id: string, data: Partial<DailyTask>) =>
    request<DailyTask>(`/planning/daily-tasks/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteDailyTask: (id: string) =>
    request<void>(`/planning/daily-tasks/${id}`, { method: "DELETE" }),
};

// ── Habits ────────────────────────────────────────────────────────────────────

export const habitsApi = {
  getHabits: (activeOnly = true) =>
    request<Habit[]>(`/habits?active_only=${activeOnly}`),
  createHabit: (data: Partial<Habit>) =>
    request<Habit>("/habits", { method: "POST", body: JSON.stringify(data) }),
  updateHabit: (id: string, data: Partial<Habit>) =>
    request<Habit>(`/habits/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteHabit: (id: string) =>
    request<void>(`/habits/${id}`, { method: "DELETE" }),

  getEntries: (habitId?: string, fromDate?: string, toDate?: string) => {
    const params = new URLSearchParams();
    if (habitId) params.set("habit_id", habitId);
    if (fromDate) params.set("from_date", fromDate);
    if (toDate) params.set("to_date", toDate);
    return request<HabitEntry[]>(`/habits/entries?${params}`);
  },
  upsertEntry: (data: Partial<HabitEntry>) =>
    request<HabitEntry>("/habits/entries", { method: "POST", body: JSON.stringify(data) }),

  getStreak: (habitId: string) =>
    request<{ current_streak: number; longest_streak: number }>(`/habits/${habitId}/streak`),
};

// ── Tracking ──────────────────────────────────────────────────────────────────

export const trackingApi = {
  getMood: (fromDate?: string, toDate?: string) => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from_date", fromDate);
    if (toDate) params.set("to_date", toDate);
    return request<MoodEntry[]>(`/tracking/mood?${params}`);
  },
  createMood: (data: Partial<MoodEntry>) =>
    request<MoodEntry>("/tracking/mood", { method: "POST", body: JSON.stringify(data) }),
  updateMood: (id: string, data: Partial<MoodEntry>) =>
    request<MoodEntry>(`/tracking/mood/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  getHealth: (fromDate?: string, toDate?: string) => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from_date", fromDate);
    if (toDate) params.set("to_date", toDate);
    return request<HealthEntry[]>(`/tracking/health?${params}`);
  },
  upsertHealth: (data: Partial<HealthEntry>) =>
    request<HealthEntry>("/tracking/health", { method: "POST", body: JSON.stringify(data) }),
  updateHealth: (id: string, data: Partial<HealthEntry>) =>
    request<HealthEntry>(`/tracking/health/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  getBooks: (status?: string) =>
    request<BookEntry[]>(`/tracking/books${status ? `?status=${status}` : ""}`),
  createBook: (data: Partial<BookEntry>) =>
    request<BookEntry>("/tracking/books", { method: "POST", body: JSON.stringify(data) }),
  updateBook: (id: string, data: Partial<BookEntry>) =>
    request<BookEntry>(`/tracking/books/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteBook: (id: string) =>
    request<void>(`/tracking/books/${id}`, { method: "DELETE" }),
};

// ── AI ────────────────────────────────────────────────────────────────────────

/** Tasks from a calendar file: the file is read in the browser (lib/icsImport.ts), only these fields are sent. */
export interface CalendarImportItem { key: string; title: string; date: string; time?: string; minutes?: number }
export interface CalendarImportInfo { id: string; created_at: string; count: number }

export const calendarImportApi = {
  check: (keys: string[]) =>
    request<{ known: string[] }>("/planning/calendar-imports/check", { method: "POST", body: JSON.stringify({ keys }) }),
  create: (items: CalendarImportItem[]) =>
    request<{ added: number; skipped: number }>("/planning/calendar-imports", { method: "POST", body: JSON.stringify({ items }) }),
  last: () => request<CalendarImportInfo | null>("/planning/calendar-imports/last"),
  undo: (id: string) =>
    request<{ removed: number; kept: number }>(`/planning/calendar-imports/${id}`, { method: "DELETE" }),
};

export const accountApi = {
  exportUrl: `${BASE}/account/export`,
  deleteAccount: (confirmEmail: string) =>
    request<{ message: string }>("/account/delete", { method: "POST", body: JSON.stringify({ confirm_email: confirmEmail }) }),
};

/** Each call answers with the account as it is afterwards. */
export const privacyApi = {
  noticeSeen: (version: string, language: Lang) =>
    request<User>("/privacy/notice", { method: "POST", body: JSON.stringify({ version, language }) }),
  giveHealthConsent: (version: string, language: Lang) =>
    request<User>("/privacy/health-consent", { method: "POST", body: JSON.stringify({ agreed: true, version, language }) }),
  /** Also deletes all mood and health records. */
  withdrawHealthConsent: (language: Lang) =>
    request<User>("/privacy/health-consent/withdraw", { method: "POST", body: JSON.stringify({ language }) }),
  setAi: (enabled: boolean) => request<User>("/privacy/ai", { method: "PUT", body: JSON.stringify({ enabled }) }),
};

export const aiApi = {
  getMotivational: (useAI = true, language = "en") =>
    request<{ message: string; source: string }>(`/ai/motivational?ai=${useAI}&lang=${language}`),
  generateWeeklyReview: (language = "en") =>
    request<WeeklyAIReview>("/ai/weekly-review", { method: "POST", body: JSON.stringify({ language }) }),
  getWeeklyReviews: () =>
    request<WeeklyAIReview[]>("/ai/weekly-reviews"),
  /** Stream the weekly review as plain text; onText gets the text so far. */
  streamWeeklyReview: async (language: string, onText: (text: string) => void): Promise<string> => {
    const open = () => fetch(`${BASE}/ai/weekly-review/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ language }),
    });
    let res = await open();
    if (res.status === 401) {
      const refreshed = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include" });
      if (!refreshed.ok) { notifySessionExpired(); throw new Error("Session expired"); }
      res = await open();
    }
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => "");
      let message = text;
      try { const d = JSON.parse(text); if (typeof d.detail === "string") message = d.detail; } catch { /* raw */ }
      throw new Error(message || `HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      onText(text);
    }
    text += decoder.decode();
    onText(text);
    return text;
  },
  chat: (content: string, conversationId?: string, attachments?: DragItem[], language?: string) =>
    request<ChatResponse>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        content,
        conversation_id: conversationId ?? null,
        attachments: attachments ?? [],
        language: language ?? "en",
      }),
    }),
  listConversations: () => request<Conversation[]>("/ai/conversations"),
  getConversation: (id: string) => request<ConversationDetail>(`/ai/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<void>(`/ai/conversations/${id}`, { method: "DELETE" }),
};

export interface ChatSuggestion {
  kind: "monthly" | "weekly" | "habit" | "task";
  title: string;
  description?: string | null;
  date?: string | null; // YYYY-MM-DD, tasks only
}

export interface ChatResponse {
  conversation_id: string;
  title: string;
  message: string;
  suggestions: ChatSuggestion[];
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface StoredChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestions?: ChatSuggestion[] | null;
  attachments?: DragItem[] | null;
  created_at: string;
}

export interface ConversationDetail extends Conversation {
  messages: StoredChatMessage[];
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface LifeArea {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  order_index: number;
  is_active: boolean;
  created_at: string;
}

export interface YearlyGoal {
  id: string;
  life_area_id?: string;
  year: number;
  title: string;
  description?: string;
  status: string;
  progress: number;
  deadline_date?: string;
  created_at: string;
}

export interface MonthlyFocus {
  id: string;
  yearly_goal_id?: string;
  year: number;
  month: number;
  title: string;
  description?: string;
  reflection?: string;
  deadline_date?: string;
  created_at: string;
}

export interface WeeklyPriority {
  id: string;
  monthly_focus_id?: string;
  year: number;
  week_number: number;
  title: string;
  description?: string;
  is_completed: boolean;
  reflection?: string;
  deadline_date?: string;
  created_at: string;
}

export interface DailyTask {
  id: string;
  weekly_priority_id?: string;
  task_date: string;
  title: string;
  description?: string;
  is_completed: boolean;
  priority: "low" | "medium" | "high";
  estimated_minutes?: number;
  actual_minutes?: number;
  tags?: string;
  deadline_date?: string;   // "YYYY-MM-DD"
  deadline_time?: string;   // "HH:MM:SS" from Postgres
  created_at: string;
}

export interface Habit {
  id: string;
  name: string;
  description?: string;
  frequency: string;
  target_count: number;
  color: string;
  icon: string;
  is_active: boolean;
  order_index: number;
  created_at: string;
}

export interface HabitEntry {
  id: string;
  habit_id: string;
  entry_date: string;
  completed: boolean;
  count: number;
  notes?: string;
  created_at: string;
}

export interface MoodEntry {
  id: string;
  entry_date: string;
  mood_score: number;
  energy_score: number;
  notes?: string;
  tags?: string;
  created_at: string;
}

export interface HealthEntry {
  id: string;
  entry_date: string;
  sleep_hours?: number;
  water_glasses?: number;
  exercise_minutes?: number;
  weight_kg?: number;
  steps?: number;
  notes?: string;
  created_at: string;
}

export interface BookEntry {
  id: string;
  title: string;
  author?: string;
  status: string;
  genre?: string;
  total_pages?: number;
  current_page?: number;
  start_date?: string;
  end_date?: string;
  rating?: number;
  notes?: string;
  cover_url?: string;
  review?: string;
  created_at: string;
}

export interface GoogleBookResult {
  title: string;
  author?: string;
  cover_url?: string;
}

// Search goes through our backend, which holds the Google Books API key and
// normalizes covers (https + higher resolution) server-side.
export async function searchGoogleBooks(query: string): Promise<GoogleBookResult[]> {
  return request<GoogleBookResult[]>(`/tracking/books/search?q=${encodeURIComponent(query)}`);
}

// Fetch the single best-matching cover for a title (used while editing a book).
export async function fetchBookCover(title: string): Promise<string | undefined> {
  const [best] = await searchGoogleBooks(title);
  return best?.cover_url;
}

export interface WeeklyAIReview {
  id: string;
  year: number;
  week_number: number;
  content: string;
  model_used: string;
  created_at: string;
}

// ── Admin ─────────────────────────────────────────────────────────────────────

export interface AdminOverview {
  days: number;
  tracking_since: string | null;
  totals: { users: number; new_users: number; active_1d: number; active_7d: number; active_30d: number; never_used: number };
  series: { day: string; signups: number; active_users: number; actions: number }[];
  features: { feature: string; users: number; views: number; actions: number }[];
  adoption: { key: string; users: number; users_recent: number; items: number; items_recent: number }[];
}

export interface AdminUserRow {
  id: string;
  email: string;
  display_name: string | null;
  provider: string;
  is_admin: boolean;
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  last_seen_at: string | null;
  last_active_at: string | null;
  active_days: number;
  views: number;
  actions: number;
  top_feature: string | null;
  content: Record<string, number>;
  total_items: number;
}

export interface AdminUserDetail {
  user: Pick<AdminUserRow, "id" | "email" | "display_name" | "provider" | "is_admin" | "is_active" | "email_verified" | "created_at" | "last_seen_at" | "last_active_at">;
  content: { key: string; count: number; recent: number; last_at: string | null }[];
  features: { feature: string; active_days: number; views: number; actions: number; last_day: string }[];
  series: { day: string; views: number; actions: number }[];
}

export type Severity = "info" | "warn" | "high";

export interface SecurityEvent {
  id: number;
  created_at: string;
  kind: string;
  severity: Severity;
  ip: string;
  user_id: string | null;
  email: string | null;
  method: string;
  path: string;
  status: number | null;
  user_agent: string | null;
  detail: string | null;
}

export interface SecurityOverview {
  hours: number;
  bucket: "hour" | "day";
  kinds: Record<string, Severity>;
  totals: Record<string, number>;
  by_severity: Record<Severity, number>;
  unique_ips: number;
  series: { t: string; warn: number; high: number }[];
  top_ips: {
    ip: string; events: number; high: number; kinds: string[]; emails: string[];
    user_agent: string | null; first_seen: string; last_seen: string;
  }[];
  signup_bursts: { ip: string; signups: number; emails: string[]; first: string; last: string }[];
  events: SecurityEvent[];
}

export interface SecurityFilters { hours: number; kind?: string; ip?: string; severity?: Severity }

export const adminApi = {
  overview: (days: number) => request<AdminOverview>(`/admin/overview?days=${days}`),
  users: (days: number) => request<AdminUserRow[]>(`/admin/users?days=${days}`),
  user: (id: string, days: number) => request<AdminUserDetail>(`/admin/users/${id}?days=${days}`),
  setActive: (id: string, isActive: boolean) =>
    request<{ id: string; is_active: boolean }>(`/admin/users/${id}/active`, {
      method: "POST",
      body: JSON.stringify({ is_active: isActive }),
    }),
  security: (f: SecurityFilters) => {
    const q = new URLSearchParams({ hours: String(f.hours) });
    if (f.kind) q.set("kind", f.kind);
    if (f.ip) q.set("ip", f.ip);
    if (f.severity) q.set("severity", f.severity);
    return request<SecurityOverview>(`/admin/security?${q}`);
  },
};
