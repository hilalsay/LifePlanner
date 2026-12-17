import { useEffect, useRef, useState, type ReactNode } from "react";
import { useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";

type Engine = "loading" | "ready" | "failed";
let engine: Engine = "loading";

/** The page's own content comes first; the engine waits until the browser has nothing better to do. */
const whenIdle = () => new Promise<void>((done) => {
  const idle = () => ("requestIdleCallback" in window ? window.requestIdleCallback(() => done(), { timeout: 2000 }) : setTimeout(done, 300));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
});

/** Passed to LazyMotion. If the file can't be fetched the page simply stays still. */
export const loadFeatures = () =>
  whenIdle().then(() => import("./motionFeatures")).then(
    (mod) => { engine = "ready"; notify(); return mod.default; },
    () => { engine = "failed"; notify(); return {} as never; },
  );

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function useEngine(): Engine {
  const [state, setState] = useState<Engine>(engine);
  useEffect(() => {
    const update = () => setState(engine);
    update();
    listeners.add(update);
    return () => { listeners.delete(update); };
  }, []);
  return state;
}

/** True once demos may play by themselves; false = show them finished. */
export function useLive(): boolean {
  const reduce = useReducedMotion();
  return useEngine() === "ready" && !reduce;
}

/** A finished picture until motion is available, then empty until scrolled to, then filled in. */
export function usePlayOnce<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const live = useLive();
  const seen = useInView(ref, { once: true, amount: 0.4 });
  return { ref, on: !live || seen };
}

/** A surface that can be pulled a little and springs back when let go. */
export function Tug({ children, className }: { children: ReactNode; className?: string }) {
  const live = useLive();
  // On touch screens only sideways, so a finger can always scroll the page.
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  return (
    <m.div
      drag={live ? (touch ? "x" : true) : false}
      dragConstraints={{ top: 0, right: 0, bottom: 0, left: 0 }}
      dragElastic={0.16}
      dragTransition={{ bounceStiffness: 380, bounceDamping: 20 }}
      whileDrag={{ scale: 1.015, zIndex: 20 }}
      className={cn("relative", live && "cursor-grab active:cursor-grabbing", className)}
    >
      {children}
    </m.div>
  );
}

/**
 * Settles into place when scrolled to. Visible by default: only elements still
 * below the screen once the script runs are hidden, so nothing depends on it.
 */
export function Reveal({ children, className, delay = 0, as: Tag = "div" }: {
  children: ReactNode; className?: string; delay?: number; as?: "div" | "h2" | "li";
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [state, setState] = useState<"idle" | "wait" | "in">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce || el.getBoundingClientRect().top < window.innerHeight) return;
    setState("wait");
    const io = new IntersectionObserver(([e]) => {
      // Also when jumped past (anchor links, End key).
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      setState("in");
      io.disconnect();
    }, { rootMargin: "0px 0px -12% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [reduce]);
  return (
    <Tag
      ref={ref as never}
      className={cn(className, state === "wait" && "reveal-wait", state === "in" && "reveal-in")}
      style={state === "in" && delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  );
}
