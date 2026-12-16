import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Loader2, Repeat, Undo2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/contexts/LanguageContext";
import { calendarImportApi, type CalendarImportInfo } from "@/lib/api";
import { dateLocale } from "@/lib/dateLocale";
import type { ImportEvent, ImportPreview } from "@/lib/icsImport";
import { cn } from "@/lib/utils";

const RANGES = [7, 30, 90] as const;
const ERRORS = ["too-big", "zip", "not-calendar", "too-many"];

/** Settings → Import from calendar: choose an .ics file, look through the list, add the rest as tasks. */
export function CalendarImportCard() {
  const { t, lang } = useI18n();
  const locale = dateLocale(lang);
  const input = useRef<HTMLInputElement>(null);
  const run = useRef(0); // only the latest reading counts
  const [file, setFile] = useState<File | null>(null); // kept in memory for another period, dropped after the import
  const [days, setDays] = useState<number>(30);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"read" | "add" | "undo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [last, setLast] = useState<CalendarImportInfo | null>(null);
  const [confirmUndo, setConfirmUndo] = useState(false);

  const count = (key: string, n: number, vars: Record<string, string | number> = {}) =>
    t(n === 1 ? `${key}One` : key, { n, ...vars });
  const loadLast = () => calendarImportApi.last().then(setLast).catch(() => setLast(null));
  useEffect(() => { void loadLast(); }, []);

  const read = async (f: File, range: number) => {
    const id = ++run.current;
    setBusy("read"); setError(null); setDone(null); setPreview(null);
    let p: ImportPreview;
    try {
      const { previewFile } = await import("@/lib/icsImport"); // the parser is only loaded when it is needed
      p = await previewFile(f, range);
    } catch (e) {
      if (id !== run.current) return;
      const code = (e as { code?: string }).code ?? "";
      setError(t(`ics.err.${ERRORS.includes(code) ? code : "read"}`));
      setFile(null); setBusy(null);
      return;
    }
    try {
      const r = p.events.length ? await calendarImportApi.check(p.events.map((e) => e.key)) : { known: [] };
      if (id !== run.current) return;
      setKnown(new Set(r.known));
      setPreview(p);
    } catch {
      if (id === run.current) setError(t("ics.err.server"));
    } finally {
      if (id === run.current) setBusy(null);
    }
  };

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // allow the same file again
    if (!f) return;
    setFile(f); setOff(new Set());
    void read(f, days);
  };

  const fresh = preview?.events.filter((e) => !known.has(e.key)) ?? [];
  const chosen = fresh.filter((e) => !off.has(e.key));
  const toggle = (key: string) =>
    setOff((s) => { const n = new Set(s); if (!n.delete(key)) n.add(key); return n; });

  const add = async () => {
    setBusy("add"); setError(null);
    try {
      const r = await calendarImportApi.create(chosen.map((e) => ({
        key: e.key, title: e.title || t("ics.untitled"), date: e.date, time: e.time, minutes: e.minutes,
      })));
      setDone([count("ics.added", r.added), r.skipped ? t("ics.skipped", { n: r.skipped }) : ""].join(" ").trim());
      setPreview(null); setFile(null); setConfirmUndo(false);
      void loadLast();
    } catch {
      setError(t("ics.err.server"));
    } finally {
      setBusy(null);
    }
  };

  const undo = async () => {
    if (!last) return;
    setBusy("undo"); setError(null); setDone(null);
    try {
      const r = await calendarImportApi.undo(last.id);
      setLast(null);
      setDone([count("ics.undone", r.removed), r.kept ? t("ics.kept", { n: r.kept }) : ""].join(" ").trim());
      setConfirmUndo(false); setPreview(null); setFile(null);
      await loadLast();
    } catch {
      setError(t("ics.err.server"));
    } finally {
      setBusy(null);
    }
  };

  const byDay = new Map<string, ImportEvent[]>();
  for (const e of preview?.events ?? []) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("ics.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm">{t("ics.intro")}</p>
          <p className="text-xs text-muted-foreground">{t("ics.privacy")}</p>
        </div>

        <details className="text-sm">
          <summary className="cursor-pointer font-medium">{t("ics.howTo")}</summary>
          <div className="mt-2 space-y-2 text-muted-foreground">
            <p className="font-medium text-foreground">Google</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>{t("ics.google1")}</li>
              <li>{t("ics.google2")}</li>
              <li>{t("ics.google3")}</li>
            </ol>
            <p>{t("ics.apple")}</p>
            <p>{t("ics.outlook")}</p>
          </div>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy !== null}>
            {busy === "read" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <CalendarPlus className="mr-2 h-4 w-4" aria-hidden />}
            {t(busy === "read" ? "ics.reading" : file ? "ics.chooseOther" : "ics.choose")}
          </Button>
          <input ref={input} type="file" accept=".ics,text/calendar" className="hidden" onChange={pick} data-testid="ics-file" />
          <div role="radiogroup" aria-label={t("ics.range")} className="flex gap-1 rounded-md border p-0.5">
            {RANGES.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={days === n}
                disabled={busy !== null}
                onClick={() => { setDays(n); if (file && n !== days) void read(file, n); }}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                  days === n ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t("ics.days", { n })}
              </button>
            ))}
          </div>
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium" role="status">
                {preview.events.length ? count("ics.found", preview.events.length, { days }) : t("ics.none", { days })}
              </p>
              {fresh.length > 1 && (
                <Button variant="ghost" size="sm" onClick={() => setOff(chosen.length ? new Set(fresh.map((e) => e.key)) : new Set())}>
                  {t(chosen.length ? "ics.selectNone" : "ics.selectAll")}
                </Button>
              )}
            </div>
            {preview.truncated && <p className="text-xs text-warning">{t("ics.truncated", { n: preview.events.length })}</p>}
            {preview.unreadable > 0 && <p className="text-xs text-warning">{count("ics.unreadable", preview.unreadable)}</p>}

            {preview.events.length > 0 && (
              <div className="max-h-96 space-y-3 overflow-y-auto rounded-md border p-3" tabIndex={0} role="group" aria-label={t("ics.title")}>
                {[...byDay].map(([date, events]) => (
                  <div key={date}>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">{format(parseISO(date), "EEEE, d MMMM", { locale })}</p>
                    <ul className="divide-y">
                      {events.map((e) => {
                        const old = known.has(e.key);
                        return (
                          <li key={e.key}>
                            <label className={cn("flex items-start gap-3 py-2 text-sm", old ? "text-muted-foreground" : "cursor-pointer")}>
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                                checked={!old && !off.has(e.key)}
                                disabled={old || busy !== null}
                                onChange={() => toggle(e.key)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block break-words">{e.title || t("ics.untitled")}</span>
                                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                                  <span>{e.time ?? (e.days ? t("ics.allDayN", { n: e.days }) : t("ics.allDay"))}</span>
                                  {e.repeats && <span className="inline-flex items-center gap-1"><Repeat className="h-3 w-3" aria-hidden />{t("ics.repeats")}</span>}
                                  {old && <span className="font-medium">{t("ics.known")}</span>}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {preview.events.length > 0 && (
              <Button onClick={add} disabled={!chosen.length || busy !== null}>
                {busy === "add" && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                {chosen.length ? count("ics.add", chosen.length) : t("ics.addNone")}
              </Button>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {done && <p role="status" className="text-sm text-success">{done}</p>}

        {last && (
          <div className="space-y-2 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {count("ics.last", last.count, { date: format(new Date(last.created_at), "d MMM HH:mm", { locale }) })}
              </p>
              {!confirmUndo && (
                <Button variant="ghost" size="sm" onClick={() => setConfirmUndo(true)} disabled={busy !== null}>
                  <Undo2 className="mr-2 h-4 w-4" aria-hidden /> {t("ics.undo")}
                </Button>
              )}
            </div>
            {confirmUndo && (
              <div className="space-y-2">
                <p className="text-sm">{t("ics.undoConfirm")}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="destructive" onClick={undo} disabled={busy !== null}>
                    {busy === "undo" && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                    {t("ics.undoYes")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmUndo(false)} disabled={busy !== null}>{t("common.cancel")}</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
