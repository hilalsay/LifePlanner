import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { Calendar, CalendarDays, CalendarRange, Check, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal, useEngine } from "./motion";

const LADDER = [
  { Icon: Target, label: "Vision", text: "Life areas and the few goals that matter this year." },
  { Icon: Calendar, label: "Month", text: "Monthly focuses that move each goal forward." },
  { Icon: CalendarRange, label: "Week", text: "Priorities for the week, one tap from today's list." },
  { Icon: CalendarDays, label: "Today", text: "Tasks, habits and a 30-second check-in." },
] as const;
const TITLE = "From the life you want to what you do today";

// Scroll ranges in which one level opens into the next.
const CUTS = [[0.14, 0.3], [0.4, 0.56], [0.66, 0.82]] as const;
const TICK_AT = 0.9;

const MONTHS: [string, string?][] = [
  ["Jan"], ["Feb"], ["Mar"], ["Apr"], ["May"], ["Jun"],
  ["Jul", "2 km"], ["Aug", "3 km"], ["Sep", "5 km"], ["Oct", "6 km"], ["Nov", "8 km"], ["Dec", "10 km"],
];
const RUNS: Record<number, string> = { 10: "3 km", 13: "5 km", 15: "6 km" };
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const PATH = [["This week", "2 of 3 runs"], ["November", "Reach 8 km"], ["This year", "First 10K"]];

type Box = { t: number; r: number; b: number; l: number };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => 1 - Math.pow(1 - k, 3);
const within = (p: number, [a, b]: readonly [number, number]) => Math.min(1, Math.max(0, (p - a) / (b - a)));

/** One level. It opens out of its tile in the level before, and is pushed past as the next one opens. */
function Level({ i, p, from, focus, children }: { i: number; p: MotionValue<number>; from?: Box; focus?: Box; children: ReactNode }) {
  const enter = (v: number) => (i === 0 ? 1 : within(v, CUTS[i - 1]));
  const leave = (v: number) => (i === 3 ? 0 : within(v, CUTS[i]));
  const opacity = useTransform(p, (v) => Math.min(1, enter(v) * 3.5) * (leave(v) >= 1 ? 0 : 1));
  // Levels that can't be seen aren't painted.
  const visibility = useTransform(opacity, (o) => (o > 0 ? "visible" : "hidden"));
  const scale = useTransform(p, (v) => 1 + 0.35 * ease(leave(v)));
  const clipPath = useTransform(p, (v) => {
    const k = ease(enter(v));
    if (!from || k >= 1) return "inset(0% 0% 0% 0% round 16px)";
    return `inset(${mix(from.t, 0, k)}% ${mix(from.r, 0, k)}% ${mix(from.b, 0, k)}% ${mix(from.l, 0, k)}% round 16px)`;
  });
  // The tile grows as a plain green sheet first; its content appears once there is room for it.
  const sheet = useTransform(p, (v) => 1 - within(enter(v), [0.3, 0.7]));
  const origin = focus ? `${(focus.l + 100 - focus.r) / 2}% ${(focus.t + 100 - focus.b) / 2}%` : "50% 50%";
  return (
    <m.div data-level className="absolute inset-0 flex flex-col bg-card p-4 sm:p-6" style={{ opacity, visibility, scale, clipPath, transformOrigin: origin }}>
      {children}
      {i > 0 && <m.div className="pointer-events-none absolute inset-0 bg-primary" style={{ opacity: sheet }} />}
    </m.div>
  );
}

const Head = ({ kicker, title }: { kicker: ReactNode; title: string }) => (
  <div className="mb-3 sm:mb-5">
    <p className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{title}</p>
    <p className="mt-0.5 text-sm text-muted-foreground">{kicker}</p>
  </div>
);

function Story() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress: p } = useScroll({ target: track, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  const [ticked, setTicked] = useState(false);
  const [boxes, setBoxes] = useState<Box[]>([]);

  useMotionValueEvent(p, "change", (v) => {
    setActive(CUTS.filter(([a, b]) => v > (a + b) / 2).length);
    setTicked(v > TICK_AT);
  });

  // Where each level's highlighted tile sits, so the next level can open from it.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setBoxes([...el.querySelectorAll<HTMLElement>("[data-focus]")].map((f) => {
      let x = 0, y = 0;
      for (let n: HTMLElement | null = f; n && !n.hasAttribute("data-level"); n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop; }
      const W = el.clientWidth, H = el.clientHeight;
      return { l: (x / W) * 100, t: (y / H) * 100, r: (1 - (x + f.offsetWidth) / W) * 100, b: (1 - (y + f.offsetHeight) / H) * 100 };
    }));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={track} className="relative h-[380svh]">
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden pt-16">
        <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 sm:px-6 lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-16">
          <div>
            <h2 className="max-w-xl text-balance font-display text-3xl font-semibold leading-tight md:text-4xl">{TITLE}</h2>
            {/* Phones show the current step only; wide screens show the whole ladder. */}
            <ol className="mt-4 grid lg:mt-10 lg:gap-1">
              {LADDER.map(({ Icon, label, text }, i) => (
                <li key={label} aria-current={active === i ? "step" : undefined} className={cn(
                  "rounded-xl transition-[opacity,background-color,transform] duration-300 max-lg:col-start-1 max-lg:row-start-1 lg:px-4 lg:py-3.5",
                  active === i ? "lg:bg-primary-soft" : "max-lg:opacity-0",
                )}>
                  <h3 className={cn("flex items-center gap-2 font-semibold transition-colors duration-300", active !== i && "text-muted-foreground")}>
                    <Icon className={cn("h-5 w-5 transition-colors duration-300", active === i && "text-primary")} aria-hidden />
                    {label}
                  </h3>
                  <p className={cn("mt-0.5 text-sm leading-relaxed lg:pl-7", active === i ? "text-foreground/80" : "text-muted-foreground")}>{text}</p>
                </li>
              ))}
            </ol>
          </div>

          <div ref={stage} aria-hidden className="relative h-[min(360px,50svh)] w-full overflow-hidden rounded-2xl border bg-card shadow-lg sm:h-[min(480px,64svh)]">
            <Level i={0} p={p} focus={boxes[0]}>
              <Head title="Run my first 10K" kicker="Health · this year's goal" />
              <div className="grid flex-1 grid-cols-4 grid-rows-3 gap-1.5 sm:gap-2.5">
                {MONTHS.map(([name, km], i) => (
                  <div key={name} data-focus={i === 10 ? "" : undefined} className={cn(
                    "flex flex-col justify-between rounded-lg p-2 sm:p-3",
                    i === 10 ? "bg-primary text-primary-foreground" : km ? "bg-primary-soft" : "bg-sunken text-muted-foreground",
                  )}>
                    <span className="text-xs font-medium sm:text-sm">{name}</span>
                    {km && <span className="font-display text-base font-semibold leading-none sm:text-xl">{km}</span>}
                  </div>
                ))}
              </div>
            </Level>

            <Level i={1} p={p} from={boxes[0]} focus={boxes[1]}>
              <Head title="November" kicker="Monthly focus: reach 8 km" />
              <div className="flex flex-1 flex-col gap-1">
                {/* November 2026 starts on a Sunday. */}
                {Array.from({ length: 6 }, (_, w) => (
                  <div key={w} data-focus={w === 2 ? "" : undefined} className={cn("grid flex-1 grid-cols-7 items-center rounded-lg text-center text-sm tabular-nums", w === 2 && "bg-primary font-semibold text-primary-foreground")}>
                    {Array.from({ length: 7 }, (_, d) => {
                      const n = w * 7 + d - 5;
                      const run = n > 0 && n <= 30 && (d === 1 || d === 4 || d === 6);
                      return (
                        <span key={d} className="flex flex-col items-center gap-0.5">
                          {n > 0 && n <= 30 ? n : ""}
                          <span className={cn("h-1 w-1 rounded-full", run && (w === 2 ? "bg-primary-foreground" : "bg-primary"))} />
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Level>

            <Level i={2} p={p} from={boxes[1]} focus={boxes[2]}>
              <Head title="9 to 15 November" kicker="Top priority: three runs" />
              <div className="grid flex-1 grid-cols-7 gap-1 sm:gap-2">
                {WEEK.map((d, i) => {
                  const n = 9 + i, run = RUNS[n], focus = n === 13;
                  return (
                    <div key={d} data-focus={focus ? "" : undefined} className={cn(
                      "flex flex-col items-center rounded-lg py-2.5 text-xs sm:py-4 sm:text-sm",
                      focus ? "bg-primary text-primary-foreground" : run ? "bg-primary-soft" : "bg-sunken text-muted-foreground",
                    )}>
                      <span className="font-medium">{d}</span>
                      <span className="font-display text-lg font-semibold sm:text-2xl">{n}</span>
                      {run && <span className="mt-auto whitespace-nowrap font-semibold">{run}</span>}
                    </div>
                  );
                })}
              </div>
            </Level>

            <Level i={3} p={p} from={boxes[2]}>
              <Head title="13 November" kicker="Friday, today" />
              <div className="flex flex-1 flex-col justify-center">
                <div className="flex items-center gap-3 sm:gap-4">
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-300 sm:h-11 sm:w-11", ticked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50")}>
                    <Check className={cn("h-5 w-5 transition-transform duration-300 ease-out sm:h-6 sm:w-6", ticked ? "scale-100" : "scale-0")} strokeWidth={3} />
                  </span>
                  <p className="relative font-display text-2xl font-semibold leading-tight sm:text-4xl">
                    Morning run, 5 km
                    <span className={cn("absolute left-0 top-1/2 h-0.5 w-full origin-left bg-foreground/60 transition-transform duration-500 ease-out", ticked ? "scale-x-100" : "scale-x-0")} />
                  </p>
                </div>
              </div>
              {/* The tick travels back up to the goal. */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {PATH.map(([when, what], i) => (
                  <div key={when} className={cn("rounded-lg p-2.5 transition-colors duration-500 sm:p-4", ticked ? "bg-primary-soft" : "bg-sunken")} style={{ transitionDelay: ticked ? `${250 + i * 220}ms` : "0ms" }}>
                    <p className="text-xs text-muted-foreground sm:text-sm">{when}</p>
                    <p className="mt-0.5 font-display text-base font-semibold leading-tight sm:text-xl">{what}</p>
                  </div>
                ))}
              </div>
            </Level>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The goal → month → week → today zoom, or the same four steps as plain cards. */
export function ZoomStory() {
  const reduce = useReducedMotion();
  const engine = useEngine();
  const short = typeof window !== "undefined" && window.matchMedia("(max-height: 560px)").matches;
  if (!reduce && engine !== "failed" && !short) {
    return <section id="how">
      <Story />
    </section>;
  }
  return (
    <section id="how" className="border-y bg-card py-16 md:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Reveal as="h2" className="max-w-xl font-display text-3xl font-semibold leading-tight md:text-4xl">{TITLE}</Reveal>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LADDER.map(({ Icon, label, text }) => (
            <li key={label} className="rounded-xl border bg-background p-5">
              <h3 className="flex items-center gap-2 font-semibold"><Icon className="h-5 w-5 text-primary" aria-hidden />{label}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
