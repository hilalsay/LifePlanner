import { useState } from "react";
import { Card } from "@/components/ui/card";
import { useAdminText } from "@/components/admin/text";
import { cn } from "@/lib/utils";

export function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

/** Single-series column chart with a hover readout. */
export function Columns({
  data, unit, height = 120, fmt: fmtProp, tone = "primary",
}: {
  data: { day: string; value: number }[];
  unit: string;
  height?: number;
  /** Formats a bucket's ISO timestamp for the readout and axis. */
  fmt?: (iso: string) => string;
  tone?: "primary" | "danger";
}) {
  const { at, day } = useAdminText();
  const fmt = fmtProp ?? day;
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = hover != null ? data[hover] : null;
  return (
    <div>
      <p className="mb-2 h-5 text-sm tabular-nums text-muted-foreground" aria-live="polite">
        {shown ? (
          <><span className="font-semibold text-foreground">{shown.value}</span> {unit} · {fmt(shown.day)}</>
        ) : (
          <>{at("peak")} <span className="font-semibold text-foreground">{max === 1 && total === 0 ? 0 : max}</span> · {at("hoverColumn")}</>
        )}
      </p>
      <div
        role="img"
        aria-label={at("chartLabel", { unit, n: data.length, total, max })}
        className="relative flex items-end gap-[2px] border-b border-border"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
      >
        {data.map((d, i) => (
          <div
            key={d.day}
            className="flex h-full flex-1 cursor-default items-end"
            onMouseEnter={() => setHover(i)}
          >
            <div
              className={cn(
                "w-full rounded-t-[4px] transition-colors",
                tone === "danger"
                  ? hover === i ? "bg-danger" : "bg-danger opacity-70"
                  : hover === i ? "bg-primary" : "bg-primary/70",
                d.value === 0 && "bg-transparent"
              )}
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      {data.length > 0 && (
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{fmt(data[0].day)}</span>
          <span>{fmt(data[data.length - 1].day)}</span>
        </div>
      )}
    </div>
  );
}

/** Horizontal magnitude bar with the number beside it (one hue). */
export function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="h-2 w-full rounded-full bg-sunken">
      <div className="h-2 rounded-full bg-primary/80" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

