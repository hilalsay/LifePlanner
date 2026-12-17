import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Plus, Flame, MoreVertical, Pencil, Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { format, subDays, addDays, isAfter, startOfDay, startOfWeek } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { habitsApi, type Habit, type HabitEntry } from "@/lib/api";
import { toDateString } from "@/lib/utils";
import { setChatDragItem } from "@/lib/dragItem";
import { useI18n } from "@/contexts/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { dateLocale } from "@/lib/dateLocale";

export function HabitTracker() {
  const { t, lang } = useI18n();
  const locale = dateLocale(lang);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<HabitEntry[]>([]);
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  const [newName, setNewName] = useState("");
  const [menu, setMenu] = useState<{ habit: Habit; top: number; right: number; trigger: HTMLElement } | null>(null);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState<Habit | null>(null);

  // `anchor` is the Monday of the visible week (Mon–Sun, same as the Week page).
  // The user can page backwards without limit; forward stops at the current week.
  const todayDate = startOfDay(new Date());
  const thisWeek = startOfWeek(todayDate, { weekStartsOn: 1 });
  const [anchor, setAnchor] = useState(() => thisWeek);

  const today = toDateString(new Date());
  const days = Array.from({ length: 7 }, (_, i) => toDateString(addDays(anchor, i)));
  const from = days[0];
  const to = days[6];
  const atToday = !isAfter(thisWeek, anchor); // already on the current week

  // Close the row menu on Escape, scroll or resize (it is positioned to the viewport).
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      menu.trigger.focus();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    document.getElementById("main")?.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      document.getElementById("main")?.removeEventListener("scroll", close);
    };
  }, [menu]);

  useEffect(() => {
    habitsApi.getHabits().then(setHabits).catch(console.error);
  }, []);

  // Load completion entries for the currently visible window.
  useEffect(() => {
    habitsApi.getEntries(undefined, from, to).then(setEntries).catch(console.error);
  }, [from, to]);

  useEffect(() => {
    habits.forEach(async (h) => {
      try {
        const s = await habitsApi.getStreak(h.id);
        setStreaks((prev) => ({ ...prev, [h.id]: s.current_streak }));
      } catch {}
    });
  }, [habits]);

  const goPrev = () => setAnchor((a) => subDays(a, 7));
  const goNext = () =>
    setAnchor((a) => {
      const next = addDays(a, 7);
      return isAfter(next, thisWeek) ? thisWeek : next;
    });

  const isCompleted = (habitId: string, date: string) =>
    entries.some((e) => e.habit_id === habitId && e.entry_date === date && e.completed);

  const toggle = async (habit: Habit, date: string) => {
    const current = isCompleted(habit.id, date);
    const entry = await habitsApi.upsertEntry({
      habit_id: habit.id,
      entry_date: date,
      completed: !current,
      count: !current ? 1 : 0,
    });
    setEntries((es) => {
      const idx = es.findIndex((e) => e.habit_id === habit.id && e.entry_date === date);
      if (idx >= 0) {
        const copy = [...es];
        copy[idx] = entry;
        return copy;
      }
      return [...es, entry];
    });
    const s = await habitsApi.getStreak(habit.id);
    setStreaks((prev) => ({ ...prev, [habit.id]: s.current_streak }));
  };

  const addHabit = async () => {
    if (!newName.trim()) return;
    const h = await habitsApi.createHabit({ name: newName.trim() });
    setHabits((hs) => [...hs, h]);
    setNewName("");
  };

  const rangeLabel = `${format(new Date(from + "T00:00:00"), "d MMM", { locale })} – ${format(
    new Date(to + "T00:00:00"),
    "d MMM",
    { locale },
  )}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">{t("habits.trackerTitle")}</CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-7 w-7" onClick={goPrev} title={t("habits.prevWeek")} aria-label={t("habits.prevWeek")}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[7.5rem] text-center text-xs font-medium text-muted-foreground">
                {rangeLabel}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                onClick={goNext}
                disabled={atToday}
                title={t("habits.nextWeek")} aria-label={t("habits.nextWeek")}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="pb-2 text-left font-medium text-muted-foreground">{t("habits.habitCol")}</th>
                  {days.map((d) => (
                    <th key={d} className={`w-10 pb-2 text-center text-xs font-medium ${d === today ? "text-primary" : "text-muted-foreground"}`}>
                      {format(new Date(d + "T00:00:00"), "EEE", { locale })}
                      <br />
                      <span className="text-xs">{format(new Date(d + "T00:00:00"), "d", { locale })}</span>
                    </th>
                  ))}
                  <th className="w-10 pb-2 text-center text-xs font-medium text-muted-foreground" title={t("habits.streak")}>
                    <Flame className="mx-auto h-4 w-4 text-warning" aria-label={t("habits.streak")} />
                  </th>
                  <th className="w-8 pb-2"><span className="sr-only">{t("habits.options")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {habits.map((habit) => (
                  <tr key={habit.id}>
                    <td className="py-2 pr-4 font-medium">
                      <div
                        draggable
                        onDragStart={(e) =>
                          setChatDragItem(e, {
                            kind: "habit",
                            title: habit.name,
                            description: habit.description,
                          })
                        }
                        className="flex cursor-grab items-center gap-2 active:cursor-grabbing"
                        title={t("habits.dragHint")}
                      >
                        <div
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        {habit.name}
                      </div>
                    </td>
                    {days.map((d) => {
                      const done = isCompleted(habit.id, d);
                      const future = d > today;
                      return (
                        <td key={d} className="w-10 py-2 text-center">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={done}
                            disabled={future}
                            aria-label={`${habit.name}, ${format(new Date(d + "T00:00:00"), "EEEE d MMMM", { locale })}`}
                            onClick={() => toggle(habit, d)}
                            className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              done
                                ? "text-white"
                                : "bg-muted hover:bg-muted-foreground/20"
                            } ${d === today ? "ring-2 ring-primary/40 ring-offset-1 ring-offset-card" : ""}`}
                            style={done ? { backgroundColor: habit.color } : {}}
                          >
                            {done && <span className="text-xs">✓</span>}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2 text-center">
                      <span className="text-sm font-semibold text-warning">
                        {streaks[habit.id] ?? 0}
                      </span>
                    </td>
                    <td className="py-2 text-center">
                      <button
                        type="button"
                        aria-label={t("habits.options")}
                        aria-haspopup="menu"
                        aria-expanded={menu?.habit.id === habit.id}
                        onClick={(e) => {
                          const trigger = e.currentTarget;
                          const r = trigger.getBoundingClientRect();
                          setMenu((m) => (m?.habit.id === habit.id ? null : { habit, top: r.bottom + 4, right: window.innerWidth - r.right, trigger }));
                        }}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={t("habits.options")}
                      >
                        <MoreVertical className="h-4 w-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addHabit()}
              placeholder={t("habits.addPlaceholder")}
              className="flex-1 rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <Button aria-label={t("common.add")} size="sm" onClick={addHabit}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {menu && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
          <div
            role="menu"
            style={{ top: Math.min(menu.top, window.innerHeight - 100), right: Math.max(8, menu.right) }}
            className="fixed z-50 w-40 overflow-hidden rounded-md border bg-card shadow-md"
          >
            <button
              role="menuitem"
              autoFocus
              // Focus the trigger first: the dialog returns focus there when it closes.
              onClick={() => { menu.trigger.focus(); setEditing(menu.habit); setMenu(null); }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden /> {t("habits.edit")}
            </button>
            <button
              role="menuitem"
              onClick={() => { menu.trigger.focus(); setDeleting(menu.habit); setMenu(null); }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-danger hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> {t("habits.delete")}
            </button>
          </div>
        </>,
        document.body,
      )}

      {editing && (
        <HabitEditModal
          habit={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setHabits((hs) => hs.map((h) => (h.id === updated.id ? updated : h)));
            setEditing(null);
          }}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          habit={deleting}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            await habitsApi.deleteHabit(deleting.id);
            setHabits((hs) => hs.filter((h) => h.id !== deleting.id));
            setDeleting(null);
          }}
        />
      )}
    </div>
  );
}

function HabitEditModal({
  habit,
  onClose,
  onSaved,
}: {
  habit: Habit;
  onClose: () => void;
  onSaved: (h: Habit) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(habit.name);
  const [description, setDescription] = useState(habit.description ?? "");
  const [frequency, setFrequency] = useState(habit.frequency);
  const [target, setTarget] = useState(habit.target_count);
  const [color, setColor] = useState(habit.color);
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose);

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const updated = await habitsApi.updateHabit(habit.id, {
        name: name.trim(),
        description: description.trim(),
        frequency,
        target_count: target,
        color,
      });
      onSaved(updated);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-edit-title"
        className="w-full max-w-sm rounded-xl border bg-card p-4 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 id="habit-edit-title" className="font-semibold">{t("habits.editTitle")}</h3>
          <button aria-label={t("common.close")} onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="habit-name" className="mb-1 block text-xs font-medium text-muted-foreground">{t("habits.name")}</label>
            <input
              id="habit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label htmlFor="habit-description" className="mb-1 block text-xs font-medium text-muted-foreground">{t("habits.description")}</label>
            <input
              id="habit-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="habit-frequency" className="mb-1 block text-xs font-medium text-muted-foreground">{t("habits.frequency")}</label>
              <select
                id="habit-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="daily">{t("habits.daily")}</option>
                <option value="weekly">{t("habits.weekly")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="habit-target" className="mb-1 block text-xs font-medium text-muted-foreground">{t("habits.target")}</label>
              <input
                id="habit-target"
                type="number"
                min={1}
                value={target}
                onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div>
            <label htmlFor="habit-color" className="mb-1 block text-xs font-medium text-muted-foreground">{t("habits.color")}</label>
            <input
              id="habit-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-16 cursor-pointer rounded-md border bg-background p-1"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t("habits.cancel")}
          </Button>
          <Button size="sm" onClick={save} disabled={saving || !name.trim()}>
            {t("habits.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDeleteModal({
  habit,
  onCancel,
  onConfirm,
}: {
  habit: Habit;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(dialogRef, onCancel, { initialFocus: cancelRef });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="habit-delete-title"
        aria-describedby="habit-delete-body"
        className="w-full max-w-sm rounded-xl border bg-card p-4 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="habit-delete-title" className="font-semibold">{t("habits.deleteTitle")}</h3>
        <p id="habit-delete-body" className="mt-2 text-sm text-muted-foreground">{t("habits.deleteBody", { name: habit.name })}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button ref={cancelRef} variant="outline" size="sm" onClick={onCancel}>
            {t("habits.cancel")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {t("habits.delete")}
          </Button>
        </div>
      </div>
    </div>
  );
}
