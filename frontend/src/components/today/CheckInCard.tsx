import { useEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Plus, Check } from "lucide-react";
import { HealthConsentDialog } from "@/components/privacy/HealthConsentDialog";
import { HealthPrivacy } from "@/components/privacy/HealthPrivacy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/input";
import { trackingApi, type HealthEntry, type MoodEntry } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { MOOD_LEVELS, ENERGY_LEVELS, levelFor, type Level } from "@/lib/mood";

const nearest = (s?: number) => levelFor(s)?.score;

type HealthField = "sleep_hours" | "water_glasses" | "exercise_minutes" | "steps" | "weight_kg";

/** Mood and health, once the user agreed to it; until then a short offer that can be turned down for good. */
export function CheckInCard({ dateStr }: { dateStr: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [hidden, setHidden] = useState(() => localStorage.getItem("pref.hideHealth") === "1");
  const [asking, setAsking] = useState(false);
  if (user?.health_consent) return <CheckIn dateStr={dateStr} />;
  if (user?.has_health_data) {
    return (
      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">{t("today.checkIn")}</h2>
        <HealthPrivacy />
      </Card>
    );
  }
  if (hidden) return null;
  const refuse = () => {
    localStorage.setItem("pref.hideHealth", "1");
    setHidden(true);
  };
  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-sm font-semibold">{t("today.checkIn")}</h2>
      <p className="text-sm text-muted-foreground">{t("health.offer")}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setAsking(true)}>{t("health.open")}</Button>
        <Button variant="outline" size="sm" onClick={refuse}>{t("health.refuse")}</Button>
      </div>
      {asking && <HealthConsentDialog onClose={() => setAsking(false)} onRefuse={refuse} />}
    </Card>
  );
}

/** One card replaces the old Tracking page's Mood + Health tabs. Saves as you tap. */
function CheckIn({ dateStr }: { dateStr: string }) {
  const { t } = useI18n();
  const [mood, setMood] = useState<number | undefined>();
  const [energy, setEnergy] = useState<number | undefined>();
  const [health, setHealth] = useState<Partial<HealthEntry>>({});
  const [more, setMore] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const savedTimer = useRef<number>();

  useEffect(() => {
    let cancelled = false;
    setMood(undefined); setEnergy(undefined); setHealth({});
    Promise.all([trackingApi.getMood(dateStr, dateStr), trackingApi.getHealth(dateStr, dateStr)])
      .then(([m, h]) => {
        if (cancelled) return;
        const me: MoodEntry | undefined = m[0];
        setMood(nearest(me?.mood_score));
        setEnergy(nearest(me?.energy_score));
        setHealth(h[0] ?? {});
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [dateStr]);

  const flashSaved = () => {
    setSaved(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), 1800);
  };

  const run = async (fn: () => Promise<unknown>) => {
    try { setError(false); await fn(); flashSaved(); } catch { setError(true); }
  };

  const pickMood = (score: number, which: "mood" | "energy") => {
    const m = which === "mood" ? score : mood;
    const e = which === "energy" ? score : energy;
    if (which === "mood") setMood(score); else setEnergy(score);
    // The API stores both together; save once both are known.
    if (m != null && e != null) run(() => trackingApi.createMood({ entry_date: dateStr, mood_score: m, energy_score: e }));
  };

  const setHealthField = (field: HealthField, value: number | undefined) => {
    setHealth((h) => ({ ...h, [field]: value }));
    if (value != null && !Number.isNaN(value)) run(() => trackingApi.upsertHealth({ entry_date: dateStr, [field]: value }));
  };

  const scale = (label: string, levels: Level[], value: number | undefined, which: "mood" | "energy") => {
    const current = levels.find((l) => l.score === value);
    return (
    <div className="space-y-0.5">
    <div className="flex items-center justify-between gap-2">
      <span id={`ci-${which}`} className="w-14 shrink-0 text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-labelledby={`ci-${which}`} className="flex min-w-0 flex-1 justify-between gap-0.5">
        {levels.map((l) => (
          <button
            key={l.score}
            type="button"
            role="radio"
            aria-checked={value === l.score}
            aria-label={`${label}: ${t(l.labelKey)} (${l.level}/5)`}
            title={`${t(l.labelKey)} (${l.level}/5)`}
            onClick={() => pickMood(l.score, which)}
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl transition-[background-color,transform] duration-150 active:scale-90",
              value === l.score ? "bg-primary-soft ring-2 ring-primary" : "grayscale-[60%] hover:bg-accent hover:grayscale-0",
            )}
          >
            <span aria-hidden>{l.emoji}</span>
          </button>
        ))}
      </div>
    </div>
    <p className="pl-16 text-xs text-muted-foreground" aria-hidden>{current ? `${t(current.labelKey)} · ${current.level}/5` : "\u00a0"}</p>
    </div>
    );
  };

  const stepper = (field: HealthField, label: string, step: number, unit: string, start: number, max: number) => {
    const v = health[field] as number | undefined;
    const clamp = (n: number) => Math.min(max, Math.max(0, n));
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-1.5">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={`${label} −`} onClick={() => setHealthField(field, clamp((v ?? start) - (v == null ? 0 : step)))}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
            <Minus className="h-4 w-4" aria-hidden />
          </button>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={max}
            step={step}
            aria-label={label}
            placeholder="–"
            defaultValue={v ?? ""}
            key={`${dateStr}-${field}-${v ?? ""}`}
            onBlur={(e) => { if (e.target.value !== "" && Number(e.target.value) !== v) setHealthField(field, clamp(Number(e.target.value))); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className="w-12 rounded-md bg-transparent text-center text-sm font-semibold tabular-nums outline-none [appearance:textfield] focus:bg-card focus:ring-2 focus:ring-ring [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="w-10 text-xs text-muted-foreground">{unit}</span>
          <button type="button" aria-label={`${label} +`} onClick={() => setHealthField(field, clamp(v == null ? start : v + step))}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  };

  const numberField = (field: HealthField, label: string, unit: string, example: string) => (
    <label className="space-y-1 text-sm">
      <span className="font-medium">{label} <span className="font-normal text-muted-foreground">({unit})</span></span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        defaultValue={(health[field] as number | undefined) ?? ""}
        key={`${dateStr}-${field}-${health[field] ?? ""}`}
        placeholder={example}
        onBlur={(e) => e.target.value !== "" && setHealthField(field, Number(e.target.value))}
        className={cn(inputClass, "h-10")}
      />
    </label>
  );

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t("today.checkIn")}</h2>
        <span role="status" className={cn("flex items-center gap-1 text-xs font-medium text-success transition-opacity", saved ? "opacity-100" : "opacity-0")}>
          <Check className="h-3.5 w-3.5" aria-hidden />{t("common.savedShort")}
        </span>
      </div>
      {scale(t("tracking.mood"), MOOD_LEVELS, mood, "mood")}
      {scale(t("tracking.energy"), ENERGY_LEVELS, energy, "energy")}
      <div className="grid gap-2">
        {stepper("sleep_hours", t("tracking.sleepShort"), 0.5, t("unit.hours"), 7, 24)}
        {stepper("water_glasses", t("tracking.waterShort"), 1, t("unit.glasses"), 1, 30)}
      </div>
      <button
        type="button"
        onClick={() => setMore((m) => !m)}
        aria-expanded={more}
        className="flex min-h-[36px] items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronDown className={cn("h-4 w-4 transition-transform duration-150", !more && "-rotate-90")} aria-hidden />
        {t("today.moreHealth")}
      </button>
      {more && (
        <div className="grid grid-cols-3 gap-2">
          {numberField("exercise_minutes", t("tracking.exerciseShort"), t("unit.minutes"), "30")}
          {numberField("steps", t("tracking.steps"), t("unit.steps"), "8000")}
          {numberField("weight_kg", t("tracking.weightShort"), "kg", "65")}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{t("common.saveError")}</p>}
    </Card>
  );
}
