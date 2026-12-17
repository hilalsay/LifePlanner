import { useCallback, useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { RefreshCw, ShieldCheck, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state";
import { Columns, Stat } from "@/components/admin/charts";
import { useAdminText } from "@/components/admin/text";
import { adminApi, type SecurityOverview, type Severity } from "@/lib/api";
import { cn } from "@/lib/utils";

const RANGES = [
  { hours: 24, label: "nHours", n: 24 },
  { hours: 24 * 7, label: "nDays", n: 7 },
  { hours: 24 * 30, label: "nDays", n: 30 },
] as const;

const KINDS = [
  "probe", "origin_blocked", "admin_denied", "account_locked", "takeover_blocked", "login_failed", "rate_limited",
  "body_too_large", "unknown_route", "login_unverified", "signup", "email_verified", "admin_action",
] as const;

const SEV_STYLE: Record<Severity, string> = {
  high: "bg-danger-soft text-danger",
  warn: "bg-warning-soft text-warning",
  info: "bg-sunken text-muted-foreground",
};

function SevBadge({ sev }: { sev: Severity }) {
  const { named } = useAdminText();
  return (
    <span className={cn("rounded px-2 py-0.5 text-[11px] font-semibold uppercase", SEV_STYLE[sev])}>{named("sev", sev)}</span>
  );
}

export function SecurityPanel() {
  const { at, named, day, dayHour, dayMinute, daySecond, ago } = useAdminText();
  const [hours, setHours] = useState<number>(24);
  const [kind, setKind] = useState<string>("");
  const [ip, setIp] = useState<string>("");
  const [severity, setSeverity] = useState<Severity | "">("");
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    adminApi
      .security({ hours, kind: kind || undefined, ip: ip || undefined, severity: severity || undefined })
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setLoading(false));
  }, [hours, kind, ip, severity]);

  useEffect(() => { load(); }, [load]);

  const fmt = (iso: string) => (data?.bucket === "hour" ? dayHour(iso) : day(iso));
  const tot = (k: string) => data?.totals[k] ?? 0;
  const filtered = Boolean(kind || ip || severity);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {at("securityIntro")}
        </p>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={at("timeRange")} className="inline-flex rounded-lg border bg-card p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.hours}
                onClick={() => setHours(r.hours)}
                aria-pressed={hours === r.hours}
                className={cn(
                  "min-h-[36px] rounded-md px-3 text-sm font-medium transition-colors",
                  hours === r.hours ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {at(r.label, { n: r.n })}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            aria-label={at("refresh")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-card text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden />
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} retryLabel={at("retry")} />}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data ? (
          <>
            <Stat label={at("highSeverity")} value={data.by_severity.high} hint={at("highSeverityHint")} />
            <Stat label={at("probes")} value={tot("probe")} hint={at("probesHint")} />
            <Stat label={at("failedLogins")} value={tot("login_failed")} hint={tot("account_locked") ? at("lockouts", { n: tot("account_locked") }) : undefined} />
            <Stat label={at("rateLimited")} value={tot("rate_limited")} />
            <Stat label={at("signups")} value={tot("signup")} hint={at("nConfirmed", { n: tot("email_verified") })} />
            <Stat label={at("suspiciousIps")} value={data.unique_ips} />
          </>
        ) : (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[92px]" />)
        )}
      </div>

      {/* Sign-up bursts: the pattern of the Nov 11 attack */}
      {data && data.signup_bursts.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger bg-danger-soft px-4 py-3 text-sm">
          <p className="font-semibold text-danger">{at("burstTitle")}</p>
          <ul className="mt-1 space-y-1">
            {data.signup_bursts.map((b) => (
              <li key={b.ip}>
                <button className="font-mono underline underline-offset-2" onClick={() => setIp(b.ip)}>{b.ip}</button>
                {" "}{at("burstBody", { n: b.signups, from: dayMinute(b.first), to: format(parseISO(b.last), "HH:mm") })}{" "}
                <span className="text-muted-foreground">{b.emails.join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{at("highEvents")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data ? (
              <Columns data={data.series.map((s) => ({ day: s.t, value: s.high }))} unit={at("highEventsUnit")} fmt={fmt} tone="danger" />
            ) : <Skeleton className="h-40" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{at("warnings")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data ? (
              <Columns data={data.series.map((s) => ({ day: s.t, value: s.warn }))} unit={at("warningsUnit")} fmt={fmt} />
            ) : <Skeleton className="h-40" />}
          </CardContent>
        </Card>
      </div>

      {/* Top IPs */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{at("topIps")}</CardTitle>
          <p className="text-xs text-muted-foreground">{at("topIpsHint")}</p>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          {!data ? <div className="p-4"><Skeleton className="h-40" /></div> : data.top_ips.length === 0 ? (
            <div className="p-4"><EmptyState icon={ShieldCheck} title={at("nothingSuspicious")} /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="border-y bg-sunken/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">IP</th>
                    <th className="px-3 py-2 text-right font-medium">{at("events")}</th>
                    <th className="px-3 py-2 text-right font-medium">{at("high")}</th>
                    <th className="px-3 py-2 font-medium">{at("whatItDid")}</th>
                    <th className="px-3 py-2 font-medium">{at("emailsTried")}</th>
                    <th className="px-3 py-2 font-medium">{at("lastSeen")}</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {data.top_ips.map((r) => (
                    <tr key={r.ip} className={cn("border-b align-top", ip === r.ip && "bg-accent/40")}>
                      <td className="px-3 py-2">
                        <button className="font-mono text-primary hover:underline" onClick={() => setIp(ip === r.ip ? "" : r.ip)}>{r.ip}</button>
                        {r.user_agent && <span className="block max-w-[14rem] truncate text-xs text-muted-foreground" title={r.user_agent}>{r.user_agent}</span>}
                      </td>
                      <td className="px-3 py-2 text-right">{r.events}</td>
                      <td className={cn("px-3 py-2 text-right", r.high > 0 && "font-semibold text-danger")}>{r.high}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.kinds.map((k) => (
                            <span key={k} className="rounded bg-sunken px-1.5 py-0.5 text-xs">{named("kind", k)}</span>
                          ))}
                        </div>
                      </td>
                      <td className="max-w-[16rem] px-3 py-2 text-xs text-muted-foreground">{r.emails.join(", ") || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground" title={r.last_seen}>{ago(r.last_seen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event log */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">
              {at("eventLog")} {data && <span className="font-normal text-muted-foreground">({data.events.length}{data.events.length >= 200 ? "+" : ""})</span>}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {ip && (
                <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-1 font-mono text-xs">
                  {ip}
                  <button onClick={() => setIp("")} aria-label={at("clearIp")}><X className="h-3 w-3" aria-hidden /></button>
                </span>
              )}
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as Severity | "")}
                aria-label={at("filterSeverity")}
                className="h-9 rounded-lg border bg-background px-2 text-sm"
              >
                <option value="">{at("allSeverities")}</option>
                <option value="high">{at("sev.high")}</option>
                <option value="warn">{at("sev.warn")}</option>
                <option value="info">{at("sev.info")}</option>
              </select>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                aria-label={at("filterKind")}
                className="h-9 rounded-lg border bg-background px-2 text-sm"
              >
                <option value="">{at("allKinds")}</option>
                {KINDS.map((k) => <option key={k} value={k}>{named("kind", k)}</option>)}
              </select>
              {filtered && (
                <button onClick={() => { setIp(""); setKind(""); setSeverity(""); }} className="text-sm text-primary hover:underline">
                  {at("clearFilters")}
                </button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          {!data ? <div className="p-4"><Skeleton className="h-64" /></div> : data.events.length === 0 ? (
            <div className="p-4"><EmptyState icon={ShieldCheck} title={at("noEvents")} /></div>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="sticky top-0 border-y bg-card text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{at("time")}</th>
                    <th className="px-3 py-2 font-medium">{at("event")}</th>
                    <th className="px-3 py-2 font-medium">IP</th>
                    <th className="px-3 py-2 font-medium">{at("request")}</th>
                    <th className="px-3 py-2 font-medium">{at("emailDetail")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((e) => (
                    <tr key={e.id} className="border-b align-top">
                      <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted-foreground" title={e.created_at}>
                        {daySecond(e.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5">
                        <SevBadge sev={e.severity} /> <span className="ml-1">{named("kind", e.kind)}</span>
                      </td>
                      <td className="px-3 py-1.5">
                        <button className="font-mono text-xs text-primary hover:underline" onClick={() => setIp(e.ip)}>{e.ip}</button>
                      </td>
                      <td className="max-w-[22rem] px-3 py-1.5">
                        <code className="block truncate text-xs" title={`${e.method} ${e.path}`}>
                          {e.method} {e.path}
                        </code>
                        <span className="block truncate text-xs text-muted-foreground" title={e.user_agent ?? undefined}>
                          {e.status ?? "—"} · {e.user_agent ?? at("noUserAgent")}
                        </span>
                      </td>
                      <td className="max-w-[16rem] px-3 py-1.5 text-xs">
                        {e.email && <span className="block truncate">{e.email}</span>}
                        {e.detail && <span className="block truncate text-muted-foreground" title={e.detail}>{e.detail}</span>}
                        {!e.email && !e.detail && <span className="text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
