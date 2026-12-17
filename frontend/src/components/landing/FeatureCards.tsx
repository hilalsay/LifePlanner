import { useEffect, useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import { Check, Droplet, Flame, Plus } from "lucide-react";
import { MOOD_LEVELS } from "@/lib/mood";
import { cn } from "@/lib/utils";
import { Reveal, Tug, useLive, usePlayOnce } from "./motion";

/** Counts up to `target` once `on`; jumps straight there when motion is off. */
function useCount(target: number, on: boolean) {
  const live = useLive();
  const [n, setN] = useState(target);
  useEffect(() => {
    if (!live) return setN(target);
    if (!on) return setN(0);
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 1100);
      setN(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [live, on, target]);
  return n;
}

function Card({ title, text, className, delay, children }: { title: string; text: string; className?: string; delay?: number; children: ReactNode }) {
  return (
    <Reveal delay={delay} className={className}>
      <Tug className="h-full">
        <div className="flex h-full flex-col rounded-2xl border bg-card p-5 sm:p-6">
          <h3 className="text-lg font-semibold">{title}</h3>
          <p className="mt-1 max-w-md leading-relaxed text-muted-foreground">{text}</p>
          <div className="mt-auto pt-6">{children}</div>
        </div>
      </Tug>
    </Reveal>
  );
}

// Last 14 days per habit, oldest first; today is left open for the visitor.
const HABITS = [
  { name: "Meditate", days: "11011111111111", streak: 11 },
  { name: "Read", days: "01101110111110", streak: 5 },
  { name: "Gym", days: "10010010010011", streak: 2 },
];

function Habits() {
  const { ref, on } = usePlayOnce<HTMLDivElement>();
  const [read, setRead] = useState(false);
  return (
    <div ref={ref} className="space-y-1">
      {HABITS.map(({ name, days, streak }, row) => (
        <div key={name} className="flex items-center gap-3">
          <span className="w-[68px] shrink-0 text-sm font-medium">{name}</span>
          <div className="grid flex-1 grid-cols-7 gap-1 sm:grid-cols-[repeat(14,minmax(0,1fr))] sm:gap-1.5">
            {[...days].map((d, i) => {
              const open = name === "Read" && i === 13;
              const filled = d === "1" || (open && read);
              const cell = cn(
                "h-7 w-full rounded-md transition-[background-color,transform] duration-300 ease-out",
                filled && on ? "scale-100 bg-primary" : "scale-90 bg-secondary",
                i < 7 && "hidden sm:block",
              );
              const style = { transitionDelay: open ? "0ms" : `${i * 45 + row * 120}ms` };
              if (!open) return <span key={i} aria-hidden className={cell} style={style} />;
              return (
                <button key={i} type="button" aria-label="Tick Read for today" aria-pressed={read} onClick={() => setRead(!read)}
                  className={cn(cell, "relative flex items-center justify-center text-primary ring-2 ring-primary ring-offset-2 ring-offset-card before:absolute before:-inset-2 hover:scale-105 active:scale-90", read && "text-primary-foreground")} style={style}>
                  {read ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />}
                </button>
              );
            })}
          </div>
          <span className="flex h-10 w-11 shrink-0 items-center justify-end gap-1 text-sm font-semibold tabular-nums">
            <Flame className="h-4 w-4 text-warning" aria-hidden />
            <m.span key={`${name}-${read}`} initial={name === "Read" && read ? { y: -10, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }}>
              {streak + (name === "Read" && read ? 1 : 0)}
            </m.span>
            <span className="sr-only">day streak</span>
          </span>
        </div>
      ))}
    </div>
  );
}

const MOOD_NAMES = ["Awful", "Low", "Okay", "Good", "Great"];
const MOOD_REPLY = [
  "Saved. Go easy on yourself today.",
  "Saved. A short list is fine today.",
  "Saved. Steady counts too.",
  "Saved. Four good days in a row.",
  "Saved. Worth noting what helped.",
];

function CheckIn() {
  const { ref, on } = usePlayOnce<HTMLDivElement>();
  const [mood, setMood] = useState<number | null>(null);
  return (
    <div ref={ref}>
      <div role="group" aria-label="How do you feel?" className="flex justify-between">
        {MOOD_LEVELS.map(({ emoji, level }, i) => (
          <button key={level} type="button" aria-label={MOOD_NAMES[i]} aria-pressed={mood === i} onClick={() => setMood(i)}
            className={cn("flex h-11 w-11 items-center justify-center rounded-full text-2xl transition-[background-color,transform] duration-200 ease-out hover:scale-110 active:scale-90", mood === i && "scale-110 bg-primary-soft")}>
            <span aria-hidden>{emoji}</span>
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-2 h-5 text-sm text-muted-foreground">{mood === null ? "How do you feel right now?" : MOOD_REPLY[mood]}</p>
      <div aria-hidden className="mt-4 flex items-center justify-between border-t pt-4 text-info">
        {Array.from({ length: 8 }, (_, i) => (
          <Droplet key={i} className={cn("h-5 w-5 transition-[fill,opacity] duration-300", i < 5 && on ? "fill-current" : "fill-transparent opacity-40")} style={{ transitionDelay: `${400 + i * 110}ms` }} />
        ))}
      </div>
    </div>
  );
}

// Mood per day of November, 1 (bad) to 5 (great), in the app's own tints.
const MONTH = "433245543344554423345544455345";
const TINT = ["", "bg-danger/20", "bg-warning/[0.18]", "bg-success/10", "bg-success/[0.22]", "bg-success/[0.36]"];

function Month() {
  const { ref, on } = usePlayOnce<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums sm:gap-1.5">
      {[...MONTH].map((v, i) => (
        <span key={i} style={{ transitionDelay: `${(Math.floor((i + 6) / 7) + ((i + 6) % 7)) * 70}ms`, gridColumnStart: i === 0 ? 7 : undefined }}
          className={cn("flex h-8 items-center justify-center rounded-md transition-[background-color] duration-500", on ? TINT[+v] : "bg-sunken", i === 12 && "font-semibold ring-2 ring-inset ring-primary")}>
          {i + 1}
        </span>
      ))}
    </div>
  );
}

const GOALS = [
  { area: "Health", goal: "Run my first 10K", pct: 80, cls: "bg-primary" },
  { area: "Work", goal: "Lead a project end to end", pct: 45, cls: "bg-info" },
  { area: "Learning", goal: "Read 24 books", pct: 62, cls: "bg-warning" },
];

function Vision() {
  const { ref, on } = usePlayOnce<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className="space-y-7 pb-1">
      {GOALS.map(({ area, goal, pct, cls }, i) => (
        <div key={area}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold">{goal}</span>
            <span className="text-muted-foreground">{area}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
            <div className={cn("h-full origin-left rounded-full transition-transform duration-1000 ease-out", cls)} style={{ transform: `scaleX(${on ? pct / 100 : 0})`, transitionDelay: `${i * 160}ms` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Reading() {
  const { ref, on } = usePlayOnce<HTMLDivElement>();
  const page = useCount(184, on);
  return (
    <div ref={ref} aria-hidden className="flex items-end gap-4">
      <div className="flex h-28 w-20 shrink-0 flex-col justify-between rounded-md bg-primary p-2.5 text-primary-foreground shadow-md">
        <span className="font-display text-base font-semibold leading-tight">Deep Work</span>
        <span className="text-[10px]">Cal Newport</span>
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <p className="text-sm tabular-nums text-muted-foreground">Page <span className="font-display text-3xl font-semibold text-foreground">{page}</span> of 304</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
          <div className="h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${page / 304})` }} />
        </div>
      </div>
    </div>
  );
}

const LEFTOVERS = ["Book train tickets", "Reply to Selin", "Water the plants"];

function MoveToToday() {
  const live = useLive();
  const [moved, setMoved] = useState<string[]>([LEFTOVERS[2]]);
  const column = (title: string, items: string[], today: boolean) => (
    <div className={cn("min-w-0 rounded-xl p-2", today ? "bg-primary-soft" : "bg-sunken")}>
      <p className="px-2 py-1 text-xs font-semibold">{title}</p>
      <ul className="h-[138px]">
        {items.map((t) => (
          <m.li key={t} layoutId={live ? `left-${t}` : undefined} transition={{ type: "spring", stiffness: 380, damping: 32 }} className="pb-1.5">
            <button type="button" onClick={() => setMoved(today ? moved.filter((x) => x !== t) : [...moved, t])}
              aria-label={today ? `${t}: move back` : `${t}: move to today`}
              className="flex h-10 w-full items-center rounded-lg border bg-card px-2.5 text-left text-[13px] font-medium hover:border-primary sm:px-3 sm:text-sm">
              <span className="truncate">{t}</span>
            </button>
          </m.li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3">
      {column("Earlier this week", LEFTOVERS.filter((t) => !moved.includes(t)), false)}
      {column("Today", moved, true)}
    </div>
  );
}

export function FeatureCards() {
  return (
    <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
      <Card className="lg:col-span-4" title="Habits that stick" text="Check off today's habits right next to your tasks. Streaks and a weekly grid show where you're consistent."><Habits /></Card>
      <Card className="lg:col-span-2" delay={90} title="Daily check-in" text="Mood, energy, sleep and water in a few taps. It saves as you go."><CheckIn /></Card>
      <Card className="lg:col-span-3" title="Month at a glance" text="A calendar tinted by mood. Tap any day to see what you did and how you felt."><Month /></Card>
      <Card className="lg:col-span-3" delay={90} title="Vision board" text="Group goals into life areas, break them into monthly milestones, and track progress."><Vision /></Card>
      <Card className="lg:col-span-2" title="Reading list" text="Search any book, track pages, rate it and keep your notes."><Reading /></Card>
      <Card className="lg:col-span-4" delay={90} title="Today, in one screen" text="Type “Call Ali tomorrow 10am !high” and it's scheduled. Unfinished tasks from earlier in the week are one tap from today."><MoveToToday /></Card>
    </div>
  );
}
