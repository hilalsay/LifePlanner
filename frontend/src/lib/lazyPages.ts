import { lazy, type ComponentType } from "react";
import { PageLoadError } from "@/components/PageLoadError";

// Each page is its own file, so a visitor of the landing page doesn't download the whole app.
const load = {
  Layout: () => import("@/components/layout/Layout").then((m) => ({ default: m.Layout })),
  LoginPage: () => import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
  RegisterPage: () => import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
  VerifyEmailPage: () => import("@/pages/VerifyEmailPage").then((m) => ({ default: m.VerifyEmailPage })),
  DayView: () => import("@/pages/DayView").then((m) => ({ default: m.DayView })),
  WeekView: () => import("@/pages/WeekView").then((m) => ({ default: m.WeekView })),
  MonthView: () => import("@/pages/MonthView").then((m) => ({ default: m.MonthView })),
  VisionBoard: () => import("@/pages/VisionBoard").then((m) => ({ default: m.VisionBoard })),
  HabitTracker: () => import("@/pages/HabitTracker").then((m) => ({ default: m.HabitTracker })),
  ReadingPage: () => import("@/pages/ReadingPage").then((m) => ({ default: m.ReadingPage })),
  SettingsPage: () => import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
  AdminPage: () => import("@/pages/AdminPage").then((m) => ({ default: m.AdminPage })),
};

type PageModule = { default: ComponentType };
const RELOADED_AT = "page-reload";

/**
 * After a deploy, a tab left open asks for files that are gone: reload once to
 * get the new version. If that just happened, or there is no connection, show
 * an error instead, so it can't loop.
 */
function page(load: () => Promise<PageModule>) {
  return lazy(() =>
    load().catch((): PageModule | Promise<PageModule> => {
      const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
      if (!navigator.onLine || Date.now() - last < 30_000) return { default: PageLoadError };
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      window.location.reload();
      return new Promise(() => {}); // keep the loading sign until the reload
    }),
  );
}

export const Layout = page(load.Layout);
export const LoginPage = page(load.LoginPage);
export const RegisterPage = page(load.RegisterPage);
export const VerifyEmailPage = page(load.VerifyEmailPage);
export const DayView = page(load.DayView);
export const WeekView = page(load.WeekView);
export const MonthView = page(load.MonthView);
export const VisionBoard = page(load.VisionBoard);
export const HabitTracker = page(load.HabitTracker);
export const ReadingPage = page(load.ReadingPage);
export const SettingsPage = page(load.SettingsPage);
export const AdminPage = page(load.AdminPage);

/** Fetch the other everyday pages in the background, so moving between them is instant. */
export function preloadPages() {
  const run = () => {
    for (const get of [load.DayView, load.WeekView, load.MonthView, load.VisionBoard, load.HabitTracker, load.ReadingPage, load.SettingsPage]) get().catch(() => {});
  };
  // Safari has no requestIdleCallback.
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
