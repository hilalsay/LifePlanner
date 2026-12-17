import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  format,
  getDaysInMonth,
  startOfMonth,
  getDay,
  startOfWeek,
  addDays,
  addMonths,
  subMonths,
} from "date-fns";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { planningApi, trackingApi, type DailyTask, type MoodEntry, type HealthEntry } from "@/lib/api";
import { toDateString } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { dateLocale } from "@/lib/dateLocale";
import { levelFor, ENERGY_LEVELS } from "@/lib/mood";


// Background tint per mood score (1–10), red → green. Tinted for light/dark.
const MOOD_BG: Record<number, string> = {
  1: "bg-danger/30",
  2: "bg-danger/20",
  3: "bg-warning/25",
  4: "bg-warning/[0.18]",
  5: "bg-warning/10",
  6: "bg-success/10",
  7: "bg-success/[0.16]",
  8: "bg-success/[0.22]",
  9: "bg-success/[0.28]",
  10: "bg-success/[0.36]",
};

const PRIORITY_COLORS = {
  high: "destructive",
  medium: "warning",
  low: "secondary",
} as const;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

interface Cell {
  dateStr: string;
  day: number;
  isCurrentMonth: boolean;
}

function buildCells(month: Date): Cell[] {
  const year = month.getFullYear();
  const monthNum = month.getMonth() + 1;
  const daysInMonth = getDaysInMonth(month);
  const firstDayOffset = (getDay(startOfMonth(month)) + 6) % 7; // Mon=0

  const cells: Cell[] = [];

  // leading days from previous month
  const prev = subMonths(month, 1);
  const prevDays = getDaysInMonth(prev);
  for (let i = firstDayOffset - 1; i >= 0; i--) {
    const d = prevDays - i;
    cells.push({
      dateStr: `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(d)}`,
      day: d,
      isCurrentMonth: false,
    });
  }

  // current month
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ dateStr: `${year}-${pad(monthNum)}-${pad(d)}`, day: d, isCurrentMonth: true });
  }

  // trailing days from next month
  const remainder = cells.length % 7;
  if (remainder > 0) {
    const next = addMonths(month, 1);
    for (let d = 1; d <= 7 - remainder; d++) {
      cells.push({
        dateStr: `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(d)}`,
        day: d,
        isCurrentMonth: false,
      });
    }
  }

  return cells;
}

/**
 * Month calendar with mood tints; tapping a day shows that day's tasks, mood
 * and health, with a link to open it in Today. (Formerly the Overview page.)
 */
export function MonthCalendar({ month }: { month: Date }) {
  const { t, lang } = useI18n();
  const locale = dateLocale(lang);
  // Mood and health only with the explicit consent; the server refuses them without it.
  const health = !!useAuth().user?.health_consent;
  const [moodMap, setMoodMap] = useState<Record<string, MoodEntry>>({});
  const [taskCounts, setTaskCounts] = useState<Record<string, { open: number; done: number }>>({});

  const [selectedDate, setSelectedDate] = useState<string | null>(() => toDateString(new Date()));
  const [selectedTasks, setSelectedTasks] = useState<DailyTask[]>([]);
  const [selectedMood, setSelectedMood] = useState<MoodEntry | null>(null);
  const [selectedHealth, setSelectedHealth] = useState<HealthEntry | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);

  const year = month.getFullYear();
  const monthNum = month.getMonth() + 1;
  const today = toDateString(new Date());

  // fetch mood indicators for the whole visible month
  useEffect(() => {
    const daysInMonth = getDaysInMonth(month);
    const from = `${year}-${pad(monthNum)}-01`;
    const to = `${year}-${pad(monthNum)}-${pad(daysInMonth)}`;
    if (!health) setMoodMap({});
    else trackingApi.getMood(from, to).then((entries) => {
      const map: Record<string, MoodEntry> = {};
      entries.forEach((e) => { map[e.entry_date] = e; });
      setMoodMap(map);
    }).catch(console.error);
    planningApi.getDailyTasksRange(from, to).then((tasks) => {
      const counts: Record<string, { open: number; done: number }> = {};
      tasks.forEach((task) => {
        const c = (counts[task.task_date] ??= { open: 0, done: 0 });
        if (task.is_completed) c.done++; else c.open++;
      });
      setTaskCounts(counts);
    }).catch(console.error);
  }, [year, monthNum, health]);

  // fetch detail for a day
  const loadDay = async (dateStr: string) => {
    setLoadingDay(true);
    try {
      const [tasks, moods, healths] = await Promise.all([
        planningApi.getDailyTasks(dateStr),
        health ? trackingApi.getMood(dateStr, dateStr) : [],
        health ? trackingApi.getHealth(dateStr, dateStr) : [],
      ]);
      setSelectedTasks(tasks);
      setSelectedMood(moods[0] ?? null);
      setSelectedHealth(healths[0] ?? null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDay(false);
    }
  };

  // load today on first render
  useEffect(() => {
    loadDay(today);
  }, []);

  const selectDay = (dateStr: string) => {
    if (selectedDate === dateStr) return;
    setSelectedDate(dateStr);
    loadDay(dateStr);
  };

  const cells = buildCells(month);

  return (
    <div className="space-y-4">
      {/* calendar grid */}
      <div className="overflow-hidden rounded-xl border">
        <div className="grid grid-cols-7 border-b bg-muted/30">
          {Array.from({ length: 7 }, (_, i) => format(addDays(startOfWeek(month, { weekStartsOn: 1 }), i), "EEE", { locale })).map((d, i) => (
            <div key={i} className="py-2 text-center text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map(({ dateStr, day, isCurrentMonth }) => {
            const moodEntry = moodMap[dateStr];
            const isToday = dateStr === today;
            const isSelected = dateStr === selectedDate;
            const moodBg = moodEntry && isCurrentMonth ? MOOD_BG[moodEntry.mood_score] ?? "" : "";
            const counts = isCurrentMonth ? taskCounts[dateStr] : undefined;
            const moodLevel = levelFor(moodEntry?.mood_score);
            return (
              <button
                key={dateStr}
                onClick={() => selectDay(dateStr)}
                aria-label={[
                  format(new Date(dateStr + "T00:00:00"), "EEEE d MMMM yyyy", { locale }),
                  counts ? t("month.taskCount", { n: counts.open + counts.done }) : "",
                  moodLevel ? `${t("tracking.mood")}: ${t(moodLevel.labelKey)}` : "",
                ].filter(Boolean).join(", ")}
                aria-pressed={isSelected}
                className={`flex min-h-[44px] flex-col items-center gap-0.5 border-b border-r py-1.5 transition-colors hover:bg-accent last:border-r-0 ${moodBg} ${
                  isSelected
                    ? `ring-1 ring-inset ring-primary ${moodBg ? "" : "bg-primary/10"}`
                    : ""
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-xs leading-none ${
                    isToday
                      ? "bg-primary font-medium text-primary-foreground"
                      : isCurrentMonth ? "font-medium" : "text-muted-foreground"
                  }`}
                >
                  {day}
                </span>
                <span className={`h-4 text-sm leading-none ${isCurrentMonth ? "" : "opacity-40"}`} aria-hidden>
                  {moodLevel ? moodLevel.emoji : ""}
                </span>
                <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                  {counts && counts.open > 0 && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  {counts && counts.done > 0 && <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* mood color legend */}
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        {health && <><span>{t("overview.moodLow")}</span>
        <div className="flex overflow-hidden rounded-full">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`h-3 w-4 ${MOOD_BG[i + 1]}`} />
          ))}
        </div>
        <span>{t("overview.moodHigh")}</span></>}
        <span className="ml-3 inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-primary" />{t("month.hasTasks")}</span>
      </div>

      {/* day detail */}
      {selectedDate && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {format(new Date(selectedDate + "T00:00:00"), "d MMMM EEEE", { locale })}
                {selectedDate === today && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{t("common.today")}</span>
                )}
              </CardTitle>
              <Button asChild variant="outline" size="sm">
                <Link to={selectedDate === today ? "/today" : `/today?date=${selectedDate}`}>
                  {t("month.openDay")}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {loadingDay ? (
              <SkeletonRows rows={3} label={t("day.loading")} />
            ) : (
              <div className="space-y-5">

                {/* tasks */}
                <section>
                  <p className="mb-2 text-sm font-semibold text-foreground">
                    {t("day.tasks")}
                    {selectedTasks.length > 0 && (
                      <span className="ml-2 font-normal normal-case">
                        {t("common.doneCount", { done: selectedTasks.filter((task) => task.is_completed).length, total: selectedTasks.length })}
                      </span>
                    )}
                  </p>
                  {selectedTasks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("overview.noTasks")}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedTasks.map((task) => (
                        <div key={task.id} className="flex items-center gap-2">
                          {task.is_completed
                            ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                            : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                          <span className={`flex-1 text-sm ${task.is_completed ? "line-through text-muted-foreground" : ""}`}>
                            {task.title}
                          </span>
                          <Badge
                            variant={PRIORITY_COLORS[task.priority as keyof typeof PRIORITY_COLORS] ?? "outline"}
                            className="shrink-0 text-xs"
                          >
                            {t(`priority.${task.priority}`)}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* mood and health */}
                {health && <>
                <section>
                  <p className="mb-2 text-sm font-semibold text-foreground">{t("tracking.mood")}</p>
                  {!selectedMood ? (
                    <p className="text-sm text-muted-foreground">{t("overview.noMood")}</p>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span className="text-3xl leading-none" aria-hidden>{levelFor(selectedMood.mood_score)?.emoji}</span>
                      <div>
                        <p className="text-sm">
                          {t("tracking.mood")} <span className="font-semibold">{t(levelFor(selectedMood.mood_score)!.labelKey)} · {levelFor(selectedMood.mood_score)!.level}/5</span>
                          <span className="mx-1.5 text-muted-foreground">·</span>
                          {t("tracking.energy")} <span className="font-semibold">{t(levelFor(selectedMood.energy_score, ENERGY_LEVELS)!.labelKey)} · {levelFor(selectedMood.energy_score, ENERGY_LEVELS)!.level}/5</span>
                        </p>
                        {selectedMood.notes && (
                          <p className="mt-1 text-sm text-muted-foreground">{selectedMood.notes}</p>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* health */}
                <section>
                  <p className="mb-2 text-sm font-semibold text-foreground">{t("tracking.tabHealth")}</p>
                  {!selectedHealth ? (
                    <p className="text-sm text-muted-foreground">{t("overview.noHealth")}</p>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-2">
                        {selectedHealth.sleep_hours != null && (
                          <div className="rounded-md bg-sunken px-3 py-2 text-center">
                            <p className="text-lg font-semibold">{selectedHealth.sleep_hours}h</p>
                            <p className="text-xs text-muted-foreground">{t("tracking.sleepShort")}</p>
                          </div>
                        )}
                        {selectedHealth.water_glasses != null && (
                          <div className="rounded-md bg-sunken px-3 py-2 text-center">
                            <p className="text-lg font-semibold">{selectedHealth.water_glasses} <span className="text-xs font-normal text-muted-foreground">{t("unit.glasses")}</span></p>
                            <p className="text-xs text-muted-foreground">{t("tracking.waterShort")}</p>
                          </div>
                        )}
                        {selectedHealth.exercise_minutes != null && (
                          <div className="rounded-md bg-sunken px-3 py-2 text-center">
                            <p className="text-lg font-semibold">{selectedHealth.exercise_minutes}m</p>
                            <p className="text-xs text-muted-foreground">{t("tracking.exerciseShort")}</p>
                          </div>
                        )}
                        {selectedHealth.weight_kg != null && (
                          <div className="rounded-md bg-sunken px-3 py-2 text-center">
                            <p className="text-lg font-semibold">{selectedHealth.weight_kg}kg</p>
                            <p className="text-xs text-muted-foreground">{t("tracking.weightShort")}</p>
                          </div>
                        )}
                        {selectedHealth.steps != null && (
                          <div className="rounded-md bg-sunken px-3 py-2 text-center">
                            <p className="text-lg font-semibold">{selectedHealth.steps.toLocaleString()}</p>
                            <p className="text-xs text-muted-foreground">{t("tracking.steps")}</p>
                          </div>
                        )}
                      </div>
                      {selectedHealth.notes && (
                        <p className="text-sm text-muted-foreground">{selectedHealth.notes}</p>
                      )}
                    </div>
                  )}
                </section>
                </>}

              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
