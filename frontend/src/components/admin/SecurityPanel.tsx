import { useCallback, useEffect, useState } from "react";
import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { RefreshCw, ShieldCheck, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state";
import { Columns, Stat } from "@/components/admin/charts";
import { adminApi, type SecurityOverview, type Severity } from "@/lib/api";
import { cn } from "@/lib/utils";

const RANGES = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 24 * 30, label: "30 days" },
] as const;

/** What each event kind means, in plain words. */
const KIND_LABELS: Record<string, string> = {
  probe: "Attack probe",
  origin_blocked: "Cross-site request blocked",
  admin_denied: "Admin access denied",
  account_locked: "Account locked (password guessing)",
  takeover_blocked: "Account takeover blocked",
  login_failed: "Failed login",
  rate_limited: "Rate limited",
  body_too_large: "Oversized request",
  unknown_route: "Unknown API path",
  login_unverified: "Login before email confirmed",
  signup: "Sign-up",
  email_verified: "Email confirmed",
  admin_action: "Admin action",
};
const kindLabel = (k: string) => KIND_LABELS[k] ?? k;

const SEV_STYLE: Record<Severity, string> = {
  high: "bg-danger-soft text-danger",
  warn: "bg-warning-soft text-warning",
  info: "bg-sunken text-muted-foreground",
};

function SevBadge({ sev }: { sev: Severity }) {
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase", SEV_STYLE[sev])}>{sev}</span>
  );
}

const ago = (iso: string) => formatDistanceToNowStrict(parseISO(iso), { addSuffix: true });

export function SecurityPanel() {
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

  const fmt = (iso: string) => format(parseISO(iso), data?.bucket === "hour" ? "MMM d HH:00" : "MMM d");
  const tot = (k: string) => data?.totals[k] ?? 0;
  const filtered = Boolean(kind || ip || severity);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Suspicious requests seen by the backend. Request metadata only (IP, path, user agent, the email typed); never passwords or content. Kept 90 days.
        </p>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Time range" className="inline-flex rounded-lg border bg-card p-0.5">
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
                {r.label}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            aria-label="Refresh"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-card text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden />
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} retryLabel="Retry" />}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data ? (
          <>
            <Stat label="High severity" value={data.by_severity.high} hint="probes, blocked, lockouts" />
            <Stat label="Attack probes" value={tot("probe")} hint=".env, ../, scanners" />
            <Stat label="Failed logins" value={tot("login_failed")} hint={tot("account_locked") ? `${tot("account_locked")} lockouts` : undefined} />
            <Stat label="Rate limited" value={tot("rate_limited")} />
            <Stat label="Sign-ups" value={tot("signup")} hint={`${tot("email_verified")} confirmed`} />
            <Stat label="Suspicious IPs" value={data.unique_ips} />
          </>
        ) : (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[92px]" />)
        )}
      </div>

      {/* Sign-up bursts: the pattern of the Nov 11 attack */}
      {data && data.signup_bursts.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger bg-danger-soft px-4 py-3 text-sm">
          <p className="font-semibold text-danger">Several sign-ups from one IP</p>
          <ul className="mt-1 space-y-1">
            {data.signup_bursts.map((b) => (
              <li key={b.ip}>
                <button className="font-mono underline underline-offset-2" onClick={() => setIp(b.ip)}>{b.ip}</button>
                {" "}created {b.signups} accounts between {format(parseISO(b.first), "MMM d HH:mm")} and {format(parseISO(b.last), "HH:mm")}:{" "}
                <span className="text-muted-foreground">{b.emails.join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">High-severity events</CardTitle>
          </CardHeader>
          <CardContent>
            {data ? (
              <Columns data={data.series.map((s) => ({ day: s.t, value: s.high }))} unit="high-severity events" fmt={fmt} tone="danger" />
            ) : <Skeleton className="h-40" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Warnings</CardTitle>
          </CardHeader>
          <CardContent>
            {data ? (
              <Columns data={data.series.map((s) => ({ day: s.t, value: s.warn }))} unit="warnings" fmt={fmt} />
            ) : <Skeleton className="h-40" />}
          </CardContent>
        </Card>
      </div>

      {/* Top IPs */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Most suspicious IPs</CardTitle>
          <p className="text-xs text-muted-foreground">Click an IP to see only its events below.</p>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          {!data ? <div className="p-4"><Skeleton className="h-40" /></div> : data.top_ips.length === 0 ? (
            <div className="p-4"><EmptyState icon={ShieldCheck} title="Nothing suspicious in this period" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="border-y bg-sunken/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">IP</th>
                    <th className="px-3 py-2 text-right font-medium">Events</th>
                    <th className="px-3 py-2 text-right font-medium">High</th>
                    <th className="px-3 py-2 font-medium">What it did</th>
                    <th className="px-3 py-2 font-medium">Emails tried</th>
                    <th className="px-3 py-2 font-medium">Last seen</th>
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
                            <span key={k} className="rounded bg-sunken px-1.5 py-0.5 text-xs">{kindLabel(k)}</span>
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
              Event log {data && <span className="font-normal text-muted-foreground">({data.events.length}{data.events.length >= 200 ? "+" : ""})</span>}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {ip && (
                <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-1 font-mono text-xs">
                  {ip}
                  <button onClick={() => setIp("")} aria-label="Clear IP filter"><X className="h-3 w-3" aria-hidden /></button>
                </span>
              )}
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as Severity | "")}
                aria-label="Filter by severity"
                className="h-9 rounded-lg border bg-background px-2 text-sm"
              >
                <option value="">All severities</option>
                <option value="high">High</option>
                <option value="warn">Warning</option>
                <option value="info">Info</option>
              </select>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                aria-label="Filter by event type"
                className="h-9 rounded-lg border bg-background px-2 text-sm"
              >
                <option value="">All event types</option>
                {Object.keys(KIND_LABELS).map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
              </select>
              {filtered && (
                <button onClick={() => { setIp(""); setKind(""); setSeverity(""); }} className="text-sm text-primary hover:underline">
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          {!data ? <div className="p-4"><Skeleton className="h-64" /></div> : data.events.length === 0 ? (
            <div className="p-4"><EmptyState icon={ShieldCheck} title="No events match" /></div>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="sticky top-0 border-y bg-card text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Time (local)</th>
                    <th className="px-3 py-2 font-medium">Event</th>
                    <th className="px-3 py-2 font-medium">IP</th>
                    <th className="px-3 py-2 font-medium">Request</th>
                    <th className="px-3 py-2 font-medium">Email / detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((e) => (
                    <tr key={e.id} className="border-b align-top">
                      <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted-foreground" title={e.created_at}>
                        {format(parseISO(e.created_at), "MMM d HH:mm:ss")}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5">
                        <SevBadge sev={e.severity} /> <span className="ml-1">{kindLabel(e.kind)}</span>
                      </td>
                      <td className="px-3 py-1.5">
                        <button className="font-mono text-xs text-primary hover:underline" onClick={() => setIp(e.ip)}>{e.ip}</button>
                      </td>
                      <td className="max-w-[22rem] px-3 py-1.5">
                        <code className="block truncate text-xs" title={`${e.method} ${e.path}`}>
                          {e.method} {e.path}
                        </code>
                        <span className="block truncate text-xs text-muted-foreground" title={e.user_agent ?? undefined}>
                          {e.status ?? "—"} · {e.user_agent ?? "no user agent"}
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
