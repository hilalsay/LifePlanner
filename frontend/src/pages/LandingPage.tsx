import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LazyMotion } from "motion/react";
import { ArrowRight, Check, Github } from "lucide-react";
import { ChatDemo } from "@/components/landing/ChatDemo";
import { FeatureCards } from "@/components/landing/FeatureCards";
import { HeroDemo } from "@/components/landing/HeroDemo";
import { Reveal, loadFeatures } from "@/components/landing/motion";
import { ZoomStory } from "@/components/landing/ZoomStory";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

// Copy is English-only, like the rest of the public page.
// ── Page ──────────────────────────────────────────────────────────────────────

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export function LandingPage() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!isLoading && user) navigate("/today", { replace: true });
  }, [user, isLoading, navigate]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // While the session check runs, show the page itself (it is also prerendered into index.html,
  // so a spinner here would make the page flash). Signed-in people are redirected once it finishes.
  if (user) return null;

  return (
    <LazyMotion features={loadFeatures} strict>
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Nav ── */}
      <header className={cn(
        "sticky top-0 z-50 border-b transition-colors duration-200",
        scrolled ? "border-border bg-background/90 backdrop-blur" : "border-transparent",
      )}>
        <div className={cn(container, "flex h-16 items-center gap-4 md:gap-8")}>
          <a href="/" className="flex shrink-0 items-center gap-2.5">
            <img src="/android-chrome-192x192.png" alt="" className="h-7 w-7 rounded-lg dark:invert" />
            <span className="font-display text-lg font-semibold">Life Planner</span>
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#aizen" className="hover:text-foreground">AIzen</a>
            <a href="#open-source" className="hover:text-foreground">Open source</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/login">Log in</Link></Button>
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to="/register">Get started <ArrowRight className="hidden h-4 w-4 sm:block" aria-hidden /></Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="relative overflow-hidden">
          <div className={cn(container, "grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16")}>
            <div>
              <h1 className="text-balance font-display text-[44px] font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
                <span className="block">Plan everything.</span>
                <span className="block text-primary">Act on what&nbsp;matters.</span>
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
                Life Planner connects your biggest goals to today's task list. Habits, mood and reading live in the same place,
                and AIzen helps you turn plans into steady daily action.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="rounded-full">
                  <Link to="/register">Start planning free <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="rounded-full">
                  <Link to="/login">Sign in</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">Free to use · No credit card · English and Türkçe</p>
            </div>

            <HeroDemo />
          </div>
        </section>

        {/* ── How it fits together ── */}
        <ZoomStory />

        {/* ── Features ── */}
        <section id="features" className="defer-paint [--h:2200px] md:[--h:1360px] lg:[--h:1330px] py-16 md:py-24">
          <div className={container}>
            <Reveal as="h2" className="max-w-xl font-display text-3xl font-semibold leading-tight md:text-4xl">
              Small daily rituals, one calm place
            </Reveal>
            <FeatureCards />
          </div>
        </section>

        {/* ── AIzen ── */}
        <section id="aizen" className="defer-paint [--h:1190px] md:[--h:1040px] lg:[--h:690px] border-y bg-sunken py-16 md:py-24">
          <div className={cn(container, "grid items-center gap-12 lg:grid-cols-2 lg:gap-16")}>
            <div>
              <Reveal as="h2" className="font-display text-3xl font-semibold leading-tight md:text-4xl">Meet AIzen</Reveal>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted-foreground">
                AIzen sees your monthly focus, weekly priorities, habits and today's tasks. Ask it to suggest priorities or think
                a decision through, and it answers from <em className="font-display text-foreground">your actual plan</em>, not generic advice.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Knows your habits and today's tasks",
                  "Connects daily tasks to your long-range goals",
                  "Writes a weekly review of how things went",
                  "Drag any task or goal into the chat to discuss it",
                  "Off until you switch it on, and it never gets your mood or health records",
                ].map((p) => (
                  <li key={p} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                    </span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
            <ChatDemo />
          </div>
        </section>

        {/* ── Open source ── */}
        <section id="open-source" className="py-16 md:py-20">
          <div className={cn(container, "max-w-xl text-center")}>
            <Reveal as="h2" className="font-display text-3xl font-semibold">Free and open source</Reveal>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Life Planner is free to use and the code is on GitHub. Host it yourself, fork it, or contribute a feature.
            </p>
            <Button asChild variant="outline" className="mt-6 rounded-full">
              <a href="https://github.com/hilalsay/LifePlanner" target="_blank" rel="noopener noreferrer">
                <Github className="h-4 w-4" aria-hidden />View on GitHub
              </a>
            </Button>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className={cn(container, "pb-16 md:pb-24")}>
          <div className="rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground md:py-16">
            <Reveal as="h2" className="text-balance font-display text-4xl font-semibold leading-tight md:text-5xl">Start planning today.</Reveal>
            <p className="mx-auto mt-3 max-w-md text-lg opacity-85">Your goals deserve a system you'll actually open every morning.</p>
            <Button asChild size="lg" variant="secondary" className="mt-8 rounded-full">
              <Link to="/register">Create your free account <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </Button>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t">
        <div className={cn(container, "flex flex-wrap items-center justify-between gap-4 py-6 text-sm text-muted-foreground")}>
          <span className="flex items-center gap-2">
            <img src="/android-chrome-192x192.png" alt="" className="h-5 w-5 rounded dark:invert" />
            © {new Date().getFullYear()} Life Planner
          </span>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link to="/aydinlatma" className="hover:text-foreground">Privacy notice</Link>
            <Link to="/acik-riza" className="hover:text-foreground">Health data consent</Link>
            <Link to="/cerezler" className="hover:text-foreground">Cookies</Link>
            <Link to="/kullanim-kosullari" className="hover:text-foreground">Terms</Link>
            <Link to="/yardim" className="hover:text-foreground">Help</Link>
            <a href="https://github.com/hilalsay/LifePlanner" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">GitHub</a>
            <Link to="/login" className="hover:text-foreground">Sign in</Link>
            <Link to="/register" className="hover:text-foreground">Register</Link>
          </nav>
        </div>
      </footer>
    </div>
    </LazyMotion>
  );
}
