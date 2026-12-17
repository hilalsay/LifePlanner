import { useEffect, useRef, useState } from "react";
import { useInView, usePageInView } from "motion/react";
import * as m from "motion/react-m";
import { Pause, Play, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tug, useLive } from "./motion";

// Every talk is: question, answer, reply, result. These are written examples, not live AI.
const TALKS = [
  {
    ask: "What should I focus on?",
    lines: [
      "What should I focus on this week?",
      "Your gym habit dropped to 2 of 7 last week, and “Deep Work” has been on your list for 12 days. Wednesday evening is open. Shall I add gym on Wed and Fri, and reading time on Thursday?",
      "Yes, add them.",
      "Done. Gym on Wed and Fri at 6pm, reading Thu 2–4pm.",
    ],
  },
  {
    ask: "Plan my week",
    lines: [
      "Plan my week around three runs.",
      "Tuesday, Friday and Sunday mornings are free. I'd keep Sunday for the long one and leave Thursday empty, since your energy was low the last two Thursdays.",
      "Perfect, do that.",
      "Added: 3 km on Tuesday, 5 km on Friday, 6 km on Sunday. All at 7am.",
    ],
  },
  {
    ask: "Why am I stuck?",
    lines: [
      "Why do I keep putting off the budget draft?",
      "It has moved twice, both times to the evening of a full day. You finish most of your writing before 11am. Want to try tomorrow at 9?",
      "OK, 9 works.",
      "Moved to tomorrow, 9am, high priority. I kept the hour after it free.",
    ],
  },
] as const;
const WORD_MS = 45;
const words = (s: string) => s.split(" ");

function Bubble({ me, text, live }: { me: boolean; text: string; live: boolean }) {
  return (
    <m.div
      layout={live ? "position" : false}
      initial={live ? { opacity: 0, y: 14, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      style={{ originX: me ? 1 : 0 }}
      className={cn("flex gap-2.5", me ? "justify-end" : "items-start")}
    >
      {!me && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
        </span>
      )}
      <p className={cn(
        "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
        me ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-tl-sm border bg-card",
      )}>
        <span className="sr-only">{me ? "You: " : "AIzen: "}</span>
        {me || !live ? text : words(text).map((w, i) => (
          <span key={i} className="word-in" style={{ animationDelay: `${i * WORD_MS}ms` }}>{w} </span>
        ))}
      </p>
    </m.div>
  );
}

function Typing() {
  return (
    <div aria-hidden className="flex items-start gap-2.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><Sparkles className="h-3.5 w-3.5" /></span>
      <span className="flex h-[42px] items-center gap-1 rounded-2xl rounded-tl-sm border bg-card px-4">
        {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 160}ms` }} />)}
      </span>
    </div>
  );
}

export function ChatDemo() {
  const live = useLive();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.35 });
  const pageVisible = usePageInView();
  const [talk, setTalk] = useState(0);
  const [step, setStep] = useState(4); // lines shown; starts complete so the page reads without scripts
  const [auto, setAuto] = useState(true); // keeps moving on to the next talk until the visitor picks or pauses
  const [picked, setPicked] = useState(false);
  const [run, setRun] = useState(0);
  const lines = TALKS[talk].lines;

  useEffect(() => { if (live) setStep(0); }, [live]);

  const playing = live && inView && pageVisible && (auto || picked);
  useEffect(() => {
    if (!playing) return;
    const last = step > 0 ? lines[step - 1] : "";
    // After an answer, leave time for it to appear and be read.
    const read = step % 2 === 0 && step > 0 ? words(last).length * WORD_MS + 1100 : 0;
    if (step === 4) {
      if (!auto) return;
      const t = setTimeout(() => { setTalk((talk + 1) % TALKS.length); setStep(0); setRun((r) => r + 1); }, read + 3200);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setStep(step + 1), step % 2 === 1 ? 1500 : step === 0 ? 400 : read);
    return () => clearTimeout(t);
  }, [playing, auto, step, talk, lines]);

  const pick = (i: number) => {
    setTalk(i); setStep(live ? 1 : 4); setAuto(false); setPicked(true); setRun((r) => r + 1);
  };
  const toggle = () => {
    if (auto) { setAuto(false); setPicked(false); } else { setAuto(true); setPicked(false); }
  };

  return (
    <Tug>
      <div ref={ref} className="overflow-hidden rounded-2xl border bg-background shadow-lg">
        <div className="flex items-center gap-2.5 border-b bg-card px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary"><Sparkles className="h-4 w-4" aria-hidden /></span>
          <div className="flex-1">
            <p className="text-sm font-semibold">AIzen</p>
            <p className="text-xs text-muted-foreground">Example conversation</p>
          </div>
          {live && (
            <button type="button" onClick={toggle} aria-label={auto ? "Pause the conversation" : "Play the conversation"} className="-mr-2 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">
              {auto ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>
        <div role="log" aria-label="Example conversation with AIzen" aria-live={picked ? "polite" : "off"} className="flex h-[430px] flex-col justify-end gap-3 overflow-hidden p-4 sm:h-[340px]">
          {lines.slice(0, step).map((text, i) => <Bubble key={`${run}-${i}`} me={i % 2 === 0} text={text} live={live} />)}
          {live && step % 2 === 1 && <Typing />}
        </div>
        <div className="border-t bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Pick a question</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TALKS.map(({ ask }, i) => (
              <button key={ask} type="button" aria-pressed={picked && talk === i} onClick={() => pick(i)} className={cn(
                "h-10 rounded-full border px-3.5 text-sm font-medium transition-[background-color,border-color,transform] duration-150 active:scale-95",
                picked && talk === i ? "border-primary bg-primary-soft" : "bg-background hover:border-primary",
              )}>{ask}</button>
            ))}
          </div>
        </div>
      </div>
    </Tug>
  );
}
