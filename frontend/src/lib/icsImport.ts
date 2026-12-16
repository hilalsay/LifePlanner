/**
 * Reads a calendar file (.ics from Google, Apple or Outlook) on the device and returns the events of the next days.
 *
 * Only a few fields are ever looked at (KEEP below): descriptions, places, guests, attachments and reminders are
 * dropped line by line before anything is parsed, and links and e-mail addresses are taken out of titles.
 *
 * Times: every date is kept as the wall-clock time written in the file plus its time zone, repeats are worked out on
 * that wall clock (a 10:00 meeting stays at 10:00 across a clock change), and only then converted to this device's time.
 */
import ICAL from "ical.js";
import { toDateString } from "@/lib/utils";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ITEMS = 300; // per import; the server has the same limit
const MAX_EVENTS = 20_000; // in one file
const MAX_REPEATS = 20_000; // looked at for one repeating event
const MAX_TITLE = 300;

export interface ImportEvent {
  key: string;        // SHA-256 of the UID (+ which repeat); the UID itself never leaves the device
  title: string;      // "" when the event has none
  date: string;       // YYYY-MM-DD, on this device's calendar
  time?: string;      // HH:MM; missing = all day
  minutes?: number;
  days?: number;      // all-day events longer than one day
  repeats: boolean;
}

export interface ImportPreview {
  events: ImportEvent[];
  truncated: boolean;  // more than MAX_ITEMS in this range
  unreadable: number;  // events that were skipped because they are damaged
}

export type IcsErrorCode = "too-big" | "zip" | "not-calendar" | "too-many";
export class IcsError extends Error {
  constructor(public code: IcsErrorCode) { super(code); }
}

// ── Text ────────────────────────────────────────────────────────────────────

const PRIVATE = /(?:https?:\/\/|www\.|mailto:)[^\s<>()[\]]+|\b(?:[\w-]+\.)+[a-z]{2,}\/[^\s<>()[\]]+|\b(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com)\b[^\s<>()[\]]*|[\p{L}\p{N}_.%+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/giu;

/** A title without links, e-mail addresses and control characters (backend: clean_title). */
export function cleanTitle(raw: string): string {
  const text = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ")
    .replace(PRIVATE, " ")
    .replace(/\(\s*\)|\[\s*\]|<\s*>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—|:;,·]+|[\s\-–—|:;,·]+$/g, "");
  return Array.from(text).slice(0, MAX_TITLE).join("").trim();
}

export function decodeFile(bytes: Uint8Array): string {
  if (bytes.length > MAX_FILE_BYTES) throw new IcsError("too-big");
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new IcsError("zip"); // "PK": Google's download, not unpacked yet
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes); // older Outlook exports
  }
}

// ── Splitting the file ──────────────────────────────────────────────────────

const KEEP = new Set([
  "UID", "SUMMARY", "DTSTART", "DTEND", "DURATION", "RRULE", "RDATE", "EXDATE", "RECURRENCE-ID", "STATUS", "SEQUENCE",
  "X-MICROSOFT-CDO-ALLDAYEVENT",
]);

function split(text: string): { events: string[][]; zones: string[][] } {
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?|\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const events: string[][] = [], zones: string[][] = [], stack: string[] = [];
  let current: string[] | null = null, calendar = false;
  for (const line of lines) {
    const name = /^[A-Za-z0-9-]+/.exec(line)?.[0].toUpperCase();
    if (!name) continue;
    const value = line.slice(line.indexOf(":") + 1).trim().toUpperCase();
    if (name === "BEGIN") {
      stack.push(value);
      if (value === "VCALENDAR") calendar = true;
      if (value === "VEVENT") current = [];
      else if (value === "VTIMEZONE") current = [line];
      else if (current && stack.includes("VTIMEZONE")) current.push(line);
    } else if (name === "END") {
      if (current && value === "VEVENT") {
        events.push(current);
        if (events.length > MAX_EVENTS) throw new IcsError("too-many");
        current = null;
      } else if (current && stack.includes("VTIMEZONE")) {
        current.push(line);
        if (value === "VTIMEZONE") { zones.push(current); current = null; }
      }
      const at = stack.lastIndexOf(value);
      if (at >= 0) stack.length = at;
    } else if (current) {
      const inside = stack[stack.length - 1];
      if (inside === "VEVENT" ? KEEP.has(name) : stack.includes("VTIMEZONE")) current.push(line); // not VALARM etc.
    }
  }
  if (!calendar) throw new IcsError("not-calendar");
  return { events, zones };
}

// ── Time zones ──────────────────────────────────────────────────────────────

interface Wall { y: number; mo: number; d: number; h: number; mi: number; s: number }
interface Moment { wall: Wall; allDay: boolean; zone: string } // zone: "" = floating (this device), "UTC", or a TZID

// Outlook's names, for files that do not describe the zone themselves.
const WINDOWS_ZONES: Record<string, string> = {
  "Turkey Standard Time": "Europe/Istanbul", "GTB Standard Time": "Europe/Bucharest", "GMT Standard Time": "Europe/London",
  "Greenwich Standard Time": "Atlantic/Reykjavik", "W. Europe Standard Time": "Europe/Berlin",
  "Romance Standard Time": "Europe/Paris", "Central Europe Standard Time": "Europe/Budapest",
  "Central European Standard Time": "Europe/Warsaw", "E. Europe Standard Time": "Europe/Chisinau",
  "FLE Standard Time": "Europe/Kiev", "Russian Standard Time": "Europe/Moscow", "Arab Standard Time": "Asia/Riyadh",
  "Arabian Standard Time": "Asia/Dubai", "Azerbaijan Standard Time": "Asia/Baku", "Israel Standard Time": "Asia/Jerusalem",
  "Egypt Standard Time": "Africa/Cairo", "India Standard Time": "Asia/Kolkata", "China Standard Time": "Asia/Shanghai",
  "Tokyo Standard Time": "Asia/Tokyo", "AUS Eastern Standard Time": "Australia/Sydney",
  "Eastern Standard Time": "America/New_York", "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver", "Pacific Standard Time": "America/Los_Angeles", "UTC": "UTC",
};

const formats = new Map<string, Intl.DateTimeFormat | null>();
function format(zone: string): Intl.DateTimeFormat | null {
  if (!formats.has(zone)) {
    let f: Intl.DateTimeFormat | null = null;
    try {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric",
      });
    } catch { /* not a zone this browser knows */ }
    formats.set(zone, f);
  }
  return formats.get(zone)!;
}

const asUtc = (w: Wall) => Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);

function wallIn(f: Intl.DateTimeFormat, ms: number): Wall {
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(ms)) p[x.type] = Number(x.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second };
}

/** The instant at which clocks using `f` show `w` (in a skipped hour: the same time after the jump). */
function instant(f: Intl.DateTimeFormat, w: Wall): number {
  const want = asUtc(w);
  const offset = (ms: number) => asUtc(wallIn(f, ms)) - ms;
  const before = want - offset(want - 86_400_000), after = want - offset(want + 86_400_000);
  if (asUtc(wallIn(f, before)) === want) return before;
  if (asUtc(wallIn(f, after)) === want) return after;
  return before;
}

class Zones {
  private own = new Map<string, ICAL.Timezone>();
  constructor(blocks: string[][]) {
    for (const b of blocks) {
      try {
        const z = new ICAL.Timezone(new ICAL.Component(ICAL.parse(b.join("\r\n"))));
        if (z.tzid) this.own.set(z.tzid, z);
      } catch { /* damaged description: the name may still be known */ }
    }
  }
  private intl(zone: string): Intl.DateTimeFormat | null {
    // "/freeassociation.sourceforge.net/Europe/Berlin" → "Europe/Berlin"
    const iana = /^\/.+\/([A-Z][A-Za-z_]+\/[A-Za-z_/+-]+)$/.exec(zone)?.[1] ?? zone;
    return /^(?:UTC|GMT)$/.test(zone) ? format("UTC") : iana.includes("/") ? format(iana) : null;
  }
  ms(m: Moment, wall = m.wall): number {
    if (m.zone === "UTC") return asUtc(wall);
    if (m.zone) {
      const f = this.intl(m.zone);
      if (f) return instant(f, wall);
      const z = this.own.get(m.zone);
      if (z) {
        const t = new ICAL.Time({ year: wall.y, month: wall.mo, day: wall.d, hour: wall.h, minute: wall.mi, second: wall.s, isDate: false }, z);
        return asUtc(wall) - z.utcOffset(t) * 1000;
      }
      const win = WINDOWS_ZONES[m.zone];
      if (win) return instant(format(win)!, wall);
    }
    return new Date(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s).getTime();
  }
  /** What clocks in `zone` show at `ms`. */
  wall(ms: number, zone: string): Wall {
    const f = zone ? this.intl(zone) ?? (WINDOWS_ZONES[zone] && !this.own.has(zone) ? format(WINDOWS_ZONES[zone]) : null) : null;
    if (f) return wallIn(f, ms);
    const z = zone ? this.own.get(zone) : undefined;
    if (z) {
      const t = ICAL.Time.fromJSDate(new Date(ms), true).convertToZone(z);
      return { y: t.year, mo: t.month, d: t.day, h: t.hour, mi: t.minute, s: t.second };
    }
    const d = new Date(ms);
    return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
  }
}

// ── Events ──────────────────────────────────────────────────────────────────

interface Parsed {
  uid: string; title: string; cancelled: boolean; sequence: number;
  start: Moment; minutes: number; days: number;
  rules: ICAL.Recur[]; extra: Moment[]; except: Moment[]; instance: Moment | null;
}

const toWall = (t: ICAL.Time): Wall => ({ y: t.year, mo: t.month, d: t.day, h: t.isDate ? 0 : t.hour, mi: t.isDate ? 0 : t.minute, s: t.isDate ? 0 : t.second });
const dayNumber = (w: Wall) => Date.UTC(w.y, w.mo - 1, w.d) / 86_400_000;
const pad = (n: number, l = 2) => String(n).padStart(l, "0");
const dateText = (w: Wall) => `${pad(w.y, 4)}-${pad(w.mo)}-${pad(w.d)}`;
const wallText = (w: Wall) => `${dateText(w)}T${pad(w.h)}:${pad(w.mi)}:${pad(w.s)}`;

function moments(c: ICAL.Component, name: string): Moment[] {
  return c.getAllProperties(name).flatMap((p) => {
    const tzid = String(p.getParameter("tzid") ?? "").replace(/^"|"$/g, "");
    return p.getValues().map((v) => {
      const t = (v instanceof ICAL.Period ? v.start : v) as ICAL.Time;
      if (!(t instanceof ICAL.Time) || !t.year) throw new Error(`bad ${name}`);
      return { wall: toWall(t), allDay: t.isDate, zone: t.isDate ? "" : t.zone === ICAL.Timezone.utcTimezone ? "UTC" : tzid };
    });
  });
}

function parseEvent(lines: string[], zones: Zones): Parsed {
  const c = new ICAL.Component(ICAL.parse(["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n")));
  const start = moments(c, "dtstart")[0];
  if (!start) throw new Error("no start");
  const text = (n: string) => String(c.getFirstPropertyValue(n) ?? "");
  let end: Moment | undefined = moments(c, "dtend")[0];
  const length = c.getFirstPropertyValue("duration") as ICAL.Duration | null;
  // Outlook writes some all-day events as midnight to midnight and marks them.
  if (!start.allDay && text("x-microsoft-cdo-alldayevent").toUpperCase() === "TRUE") {
    start.allDay = true; start.zone = "";
    if (end) end = { ...end, allDay: true, zone: "" };
  }
  let minutes = 0, days = 1;
  if (start.allDay) {
    if (end) days = dayNumber(end.wall) - dayNumber(start.wall);
    else if (length) days = Math.round(length.toSeconds() / 86_400);
  } else if (end) minutes = Math.round((zones.ms(end) - zones.ms(start)) / 60_000);
  else if (length) minutes = Math.round(length.toSeconds() / 60);
  const title = cleanTitle(text("summary"));
  return {
    uid: text("uid") || `no-uid\n${wallText(start.wall)}\n${title}`,
    title, cancelled: text("status").toUpperCase() === "CANCELLED", sequence: Number(text("sequence")) || 0,
    start, minutes, days: Math.max(1, days),
    rules: c.getAllProperties("rrule").map((p) => p.getFirstValue() as ICAL.Recur),
    extra: moments(c, "rdate"), except: moments(c, "exdate"), instance: moments(c, "recurrence-id")[0] ?? null,
  };
}

/**
 * Starts of a repeating event between the two instants, as wall-clock times in its own zone. The ends are compared
 * roughly (clocks differ from UTC by less than a day); the caller checks the exact range.
 */
function repeats(e: Parsed, zones: Zones, fromMs: number, untilMs: number): Wall[] {
  const found = new Map<string, Wall>([[wallText(e.start.wall), e.start.wall]]);
  const s = e.start.wall;
  for (const rule of e.rules) {
    const r = rule.clone();
    if (r.until) {
      // The end is usually written in UTC: compare it on the event's own clock.
      const u = r.until;
      const w = u.isDate ? { ...toWall(u), h: 23, mi: 59, s: 59 }
        : u.zone === ICAL.Timezone.utcTimezone && !e.start.allDay ? zones.wall(asUtc(toWall(u)), e.start.zone) : toWall(u);
      r.until = new ICAL.Time({ year: w.y, month: w.mo, day: w.d, hour: w.h, minute: w.mi, second: w.s, isDate: false }, ICAL.Timezone.localTimezone);
    }
    // A daily or weekly series from years ago: start close to the range, a whole number of steps later.
    const step = ({ DAILY: 1, WEEKLY: 7 } as Record<string, number>)[r.freq] * (r.interval || 1);
    const skip = step && !r.count ? Math.max(0, Math.floor((fromMs - asUtc(s)) / 86_400_000 / step) - 2) * step : 0;
    const f = new Date(Date.UTC(s.y, s.mo - 1, s.d + skip));
    const it = r.iterator(new ICAL.Time({
      year: f.getUTCFullYear(), month: f.getUTCMonth() + 1, day: f.getUTCDate(), hour: s.h, minute: s.mi, second: s.s, isDate: false,
    }, ICAL.Timezone.localTimezone));
    for (let n = 0; ; n++) {
      if (n >= MAX_REPEATS) throw new Error("too many repeats");
      const t = it.next();
      if (!t) break;
      const w = toWall(t);
      const at = asUtc(w);
      if (at > untilMs + 86_400_000) break;
      if (at >= fromMs - 2 * 86_400_000) found.set(wallText(w), w);
    }
  }
  for (const x of e.extra) {
    const w = e.start.allDay || x.allDay ? { ...x.wall, h: s.h, mi: s.mi, s: s.s } : zones.wall(zones.ms(x), e.start.zone);
    found.set(wallText(w), w);
  }
  return [...found.values()];
}

/** The events from now until the end of the day `days` days from today, oldest first. Keys are not hashed yet. */
export function readCalendar(text: string, days: number, now = new Date()): ImportPreview {
  const { events: blocks, zones: zoneBlocks } = split(text);
  const zones = new Zones(zoneBlocks);
  let unreadable = 0;

  const series = new Map<string, Parsed>();
  const changed = new Map<string, Parsed[]>(); // single repeats that were moved, renamed or cancelled
  const perUid = new Map<string, number>();
  const uidLine = (b: string[]) => b.find((l) => /^UID[:;]/i.test(l)) ?? "";
  for (const b of blocks) perUid.set(uidLine(b), (perUid.get(uidLine(b)) ?? 0) + 1);
  const compact = (d: number) => toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d)).replace(/-/g, "");
  const from = compact(-2), to = compact(days + 2); // a margin for time zones
  // Most of a file is single events from years ago: those are passed over without parsing them.
  const elsewhere = (b: string[]) => {
    if (perUid.get(uidLine(b)) !== 1 || b.some((l) => /^(?:RRULE|RDATE|RECURRENCE-ID)[:;]/i.test(l))) return false;
    const day = /:(\d{8})(?:T\d{6}Z?)?\s*$/.exec(b.find((l) => /^DTSTART[:;]/i.test(l)) ?? "")?.[1];
    return !!day && (day < from || day > to);
  };

  for (const b of blocks) {
    if (elsewhere(b)) continue;
    let e: Parsed;
    try { e = parseEvent(b, zones); } catch { unreadable++; continue; }
    if (e.instance) changed.set(e.uid, [...(changed.get(e.uid) ?? []), e]);
    else if (!series.has(e.uid) || series.get(e.uid)!.sequence <= e.sequence) series.set(e.uid, e);
  }

  const today = toDateString(now);
  const lastDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const last = toDateString(lastDay);
  const untilMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days + 2).getTime(); // a margin for zones
  const out = new Map<string, ImportEvent & { at: number }>();

  const add = (e: Parsed, wall: Wall, key: string, repeating: boolean) => {
    const base = { key, title: e.title, repeats: repeating };
    if (e.start.allDay) {
      const date = dateText(wall); // a calendar day, the same in every time zone
      if (date >= today && date <= last) out.set(key, { ...base, date, at: 0, ...(e.days > 1 ? { days: e.days } : {}) });
      return;
    }
    const ms = zones.ms(e.start, wall), d = new Date(ms), date = toDateString(d);
    if (ms < now.getTime() || date > last) return;
    out.set(key, {
      ...base, date, at: ms, time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      ...(e.minutes >= 1 && e.minutes <= 1440 ? { minutes: e.minutes } : {}),
    });
  };

  for (const uid of new Set([...series.keys(), ...changed.keys()])) {
    const e = series.get(uid);
    const own = e?.start ?? null;
    // Which repeat this is: its original day on the series' own clock, so that moving one repeat, or importing on a
    // device in another time zone, still finds the same one.
    const subDaily = !!e?.rules.some((r) => /^(SECONDLY|MINUTELY|HOURLY)$/.test(r.freq) || !!r.parts?.BYHOUR || !!r.parts?.BYMINUTE);
    const id = (w: Wall) => `${uid}\n${subDaily ? wallText(w) : dateText(w)}`;
    const replaced = new Set<string>();
    const latest = new Map<string, Parsed>();
    for (const c of changed.get(uid) ?? []) {
      const i = c.instance!;
      const w = own && !own.allDay && !i.allDay ? zones.wall(zones.ms(i), own.zone) : i.wall;
      const k = id(w);
      if (!latest.has(k) || latest.get(k)!.sequence <= c.sequence) latest.set(k, c);
      replaced.add(k);
    }
    for (const [k, c] of latest) if (!c.cancelled && !e?.cancelled) add(c, c.start.wall, k, true);
    if (!e || e.cancelled) continue;
    if (!e.rules.length && !e.extra.length) { add(e, e.start.wall, uid, false); continue; }
    const gone = new Set<string>();
    for (const x of e.except) {
      if (x.allDay || e.start.allDay) gone.add(dateText(x.wall));
      else gone.add(wallText(zones.wall(zones.ms(x), e.start.zone)));
    }
    let starts: Wall[];
    try { starts = repeats(e, zones, now.getTime(), untilMs); } catch { unreadable++; continue; }
    for (const w of starts) {
      if (gone.has(wallText(w)) || gone.has(dateText(w)) || replaced.has(id(w))) continue;
      add(e, w, id(w), true);
    }
  }

  const events = [...out.values()]
    .sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at || a.title.localeCompare(b.title))
    .map(({ at: _at, ...e }) => e);
  return { events: events.slice(0, MAX_ITEMS), truncated: events.length > MAX_ITEMS, unreadable };
}

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function previewFile(file: Blob, days: number, now = new Date()): Promise<ImportPreview> {
  if (file.size > MAX_FILE_BYTES) throw new IcsError("too-big");
  const text = decodeFile(new Uint8Array(await file.arrayBuffer()));
  const p = readCalendar(text, days, now);
  return { ...p, events: await Promise.all(p.events.map(async (e) => ({ ...e, key: await sha256(e.key) }))) };
}
