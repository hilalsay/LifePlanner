import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CalendarDays, Check, Clock, Flag, Flame, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tug, useEngine, useLive } from "./motion";

const TYPED = "Call the dentist today 4pm !high";
// The chip each typed word fills in, by number of characters typed.
const CHIPS = [
  { at: 22, Icon: CalendarDays, empty: "Date", label: "Today", cls: "bg-info-soft text-info" },
  { at: 26, Icon: Clock, empty: "Time", label: "4:00 PM", cls: "bg-warning-soft text-warning" },
  { at: 32, Icon: Flag, empty: "Priority", label: "High", cls: "bg-danger-soft text-danger" },
];

interface DemoTask { id: string; text: string; meta?: string; pri?: "High" | "Medium" }
const NEW_TASK: DemoTask = { id: "dentist", text: "Call the dentist", meta: "Due 4:00 PM", pri: "High" };
const TASKS: DemoTask[] = [
  { id: "budget", text: "Send the budget draft", meta: "Due 5:00 PM", pri: "High" },
  { id: "read", text: "Read 30 pages of Deep Work", pri: "Medium" },
  { id: "run", text: "Morning run, 5 km" },
];
const HABITS = ["Meditate", "Read", "No sugar"];
const spring = { type: "spring", stiffness: 420, damping: 36 } as const;

const toggled = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

/** Small paper scraps thrown once when the day is finished. */
function Confetti() {
  const colors = ["bg-primary", "bg-warning", "bg-info", "bg-danger"];
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-24 z-10">
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const r = 90 + (i * 37) % 80;
        return (
          <m.span
            key={i}
            className={cn("absolute h-3 w-2 rounded-[2px]", colors[i % 4])}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x: Math.cos(a) * r * 1.5, y: [0, Math.sin(a) * r - 50, Math.sin(a) * r + 90], opacity: [1, 1, 0], rotate: 200 + i * 40 }}
            transition={{ duration: 1.7, ease: "easeOut", times: [0, 0.4, 1], opacity: { duration: 1.7, times: [0, 0.7, 1] } }}
          />
        );
      })}
    </span>
  );
}

/**
 * Types one line, then hands the task to the list. Kept apart so each keystroke redraws only this box.
 * The box loses exactly one row of height when the list gains one, so the card never jumps.
 */
function QuickAdd({ added, onDone }: { added: boolean; onDone: () => void }) {
  const live = useLive();
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (!live || added) return;
    const ended = typed >= TYPED.length;
    const t = setTimeout(
      () => (ended ? onDone() : setTyped(typed + 1)),
      ended ? 900 : typed === 0 ? 400 : TYPED[typed - 1] === " " ? 110 : 48,
    );
    return () => clearTimeout(t);
  }, [live, added, typed, onDone]);
  return (
    <div aria-hidden className={cn("mt-4 overflow-hidden rounded-xl border bg-background px-3 transition-[height] duration-300 ease-out", added ? "h-11" : "h-[88px]")}>
      <p className="flex h-[42px] items-center whitespace-pre text-sm">
        {typed > 0 && !added ? TYPED.slice(0, typed) : null}
        {!added && <span className="ml-px inline-block h-4 w-px animate-pulse bg-foreground" />}
        {(typed === 0 || added) && <span className="text-muted-foreground">Add a task…</span>}
      </p>
      <div className={cn("flex gap-1.5 text-[11px] font-semibold transition-opacity duration-200", added && "opacity-0")}>
        {CHIPS.map(({ at, Icon, empty, label, cls }) => {
          const on = typed >= at;
          return (
            <span key={empty} className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-[background-color,color,transform] duration-300",
              on ? cls : "scale-95 bg-secondary text-muted-foreground",
            )}>
              <Icon className="h-3 w-3" />{on ? label : empty}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function HeroDemo() {
  const live = useLive();
  const still = useEngine() !== "loading" && !live;
  const [landed, setLanded] = useState(false);
  const [done, setDone] = useState(() => new Set(["run"]));
  const [habits, setHabits] = useState(() => new Set(["Meditate", "Read"]));
  const [touched, setTouched] = useState(false);

  const land = useCallback(() => setLanded(true), []);

  const added = landed || still;
  const tasks = added ? [NEW_TASK, ...TASKS] : TASKS;
  const doneCount = tasks.filter((t) => done.has(t.id)).length;
  const pct = Math.round((doneCount / tasks.length) * 100);
  const all = added && doneCount === tasks.length;

  const note = all
    ? "That's everything for today. Close the laptop, the evening is yours."
    : done.has("budget")
      ? "The budget draft is finally out. You've got the hour before 5pm back. Maybe read?"
      : done.has("dentist")
        ? "Nice, that call is off your mind. The budget draft is next. It's due at 5pm."
        : "The budget draft has slipped twice. You have a free hour before 5pm. Want me to block it?";

  const reset = () => { setDone(new Set(["run"])); setHabits(new Set(["Meditate", "Read"])); };

  return (
    <div className="relative mx-auto w-full max-w-sm lg:max-w-md">
      <Tug>
        <section aria-label="Try the Today screen" className="relative rounded-2xl border bg-card p-5 pb-11 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-primary">Friday <span className="ml-1 rounded-full bg-primary-soft px-2 py-0.5">Today</span></p>
              <p className="mt-1 font-display text-2xl font-semibold">13 November</p>
            </div>
            {all ? (
              <button type="button" onClick={reset} className="-mr-2 -mt-1 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />Start over
              </button>
            ) : (
              <p className={cn("text-xs text-muted-foreground transition-opacity duration-300", touched && "opacity-0")}>Try it: tick a task</p>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs tabular-nums">
            <span className="font-medium">{doneCount} / {tasks.length} done</span>
            <span className="text-muted-foreground">{pct}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out" style={{ transform: `scaleX(${pct / 100})` }} />
          </div>

          <QuickAdd added={added} onDone={land} />

          <ul className="mt-2">
            {tasks.map((t) => {
              const checked = done.has(t.id);
              return (
                <m.li
                  key={t.id}
                  layout={live ? "position" : false}
                  initial={live && t.id === NEW_TASK.id ? { opacity: 0, y: -40, scale: 0.96 } : false}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={spring}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => { setTouched(true); setDone(toggled(done, t.id)); }}
                    className="group flex h-11 w-full items-center gap-2.5 rounded-lg text-left"
                  >
                    <span className={cn(
                      "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color,transform] duration-200 group-active:scale-75",
                      checked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 group-hover:border-primary",
                    )}>
                      <Check className={cn("h-3 w-3 transition-transform duration-200", checked ? "scale-100" : "scale-0")} strokeWidth={3} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className={cn("block truncate text-sm transition-colors", checked && "text-muted-foreground line-through")}>{t.text}</span>
                      {t.meta && !checked && <span className="text-[11px] font-semibold text-warning">{t.meta}</span>}
                    </span>
                    {t.pri && !checked && (
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", t.pri === "High" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>{t.pri}</span>
                    )}
                  </button>
                </m.li>
              );
            })}
          </ul>

          <div className="mt-2 border-t pt-3">
            <p className="flex items-center gap-1 text-xs font-semibold"><Flame className="h-3.5 w-3.5 text-warning" aria-hidden />Habits · {habits.size}/{HABITS.length}</p>
            <div className="mt-1 flex flex-wrap gap-x-1.5">
              {HABITS.map((h) => {
                const on = habits.has(h);
                return (
                  <button key={h} type="button" aria-pressed={on} onClick={() => { setTouched(true); setHabits(toggled(habits, h)); }} className="group py-1.5">
                    <span className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-[background-color,color,transform] duration-200 group-active:scale-95",
                      on ? "border-transparent bg-primary text-primary-foreground" : "bg-card group-hover:bg-accent",
                    )}>
                      {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}{h}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {all && live && <Confetti />}
        </section>
      </Tug>

      <div className="-mt-7 ml-auto w-[88%] translate-x-1 sm:translate-x-6">
        <Tug>
          <div className="rounded-2xl border bg-card p-4 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-soft text-primary"><Sparkles className="h-3.5 w-3.5" aria-hidden /></span>
              AIzen
            </p>
            <div className="mt-2 min-h-[69px] text-sm leading-relaxed text-muted-foreground" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <m.p key={note} initial={live ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} exit={live ? { opacity: 0, transition: { duration: 0.12 } } : undefined} transition={{ duration: 0.3 }}>
                  {note}
                </m.p>
              </AnimatePresence>
            </div>
          </div>
        </Tug>
      </div>
    </div>
  );
}
