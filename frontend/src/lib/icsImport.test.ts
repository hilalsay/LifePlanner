import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IcsError, MAX_FILE_BYTES, MAX_ITEMS, cleanTitle, decodeFile, previewFile, readCalendar } from "./icsImport";

// The device is in Istanbul (+03:00 all year) unless a test says otherwise.
const home = process.env.TZ;
beforeAll(() => { process.env.TZ = "Europe/Istanbul"; });
afterAll(() => { process.env.TZ = home; });
const inZone = <T,>(tz: string, f: () => T): T => { process.env.TZ = tz; try { return f(); } finally { process.env.TZ = "Europe/Istanbul"; } };

const NOW = () => new Date("2026-12-16T09:00:00Z"); // Wednesday 12:00 in Istanbul
const cal = (...body: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//test", ...body, "END:VCALENDAR"].join("\r\n");
const ev = (...l: string[]) => ["BEGIN:VEVENT", ...l, "END:VEVENT"].join("\r\n");
const read = (text: string, days = 30, now = NOW()) => readCalendar(text, days, now);
const list = (text: string, days = 30, now = NOW()) => read(text, days, now).events.map((e) => [e.date, e.time ?? "all-day", e.title].join(" "));
const code = (f: () => unknown) => { try { f(); } catch (e) { return (e as IcsError).code; } return "no error"; };

const BERLIN = `BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE`;

describe("files from the three calendars", () => {
  it("Google: UTC times, folded lines, guests and links left out", () => {
    const p = read(cal("X-WR-TIMEZONE:Europe/Istanbul", ev(
      "DTSTART:20261218T070000Z", "DTEND:20261218T074500Z", "DTSTAMP:20261216T080000Z", "UID:abc123@google.com",
      "ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=ACCEPTED;CN=Ali Veli;X-NUM-GUESTS=0:mailto:ali@example.com",
      "ORGANIZER;CN=Ali:mailto:ali@example.com", "X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij",
      "DESCRIPTION:Katıl: https://meet.google.com/abc-defg-hij\\nGizli not", "LOCATION:https://zoom.us/j/123",
      "SEQUENCE:0", "STATUS:CONFIRMED", "SUMMARY:Proje toplantısı\\, haftalık de", " ğerlendirme https://meet.google.com/abc-defg-hij",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:This is an event reminder", "SUMMARY:alarm", "TRIGGER:-P0DT0H10M0S", "END:VALARM",
    )));
    expect(p.events).toEqual([{ key: "abc123@google.com", title: "Proje toplantısı, haftalık değerlendirme", date: "2026-12-18", time: "10:00", minutes: 45, repeats: false }]);
    expect(p.unreadable).toBe(0);
    expect(JSON.stringify(p)).not.toMatch(/ali@|meet\.google|zoom|Gizli|alarm/);
  });

  it("Apple: named time zones, quoted parameters, DURATION", () => {
    expect(list(cal(ev(
      "UID:5C1F-APPLE", "DTSTART;TZID=America/New_York:20261220T090000", "DURATION:PT1H30M",
      "X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-TITLE=\"Kafe: Moda\":geo:40.9,29.0", "SUMMARY:Aile görüşmesi",
    )))).toEqual(["2026-12-20 17:00 Aile görüşmesi"]);
  });

  it("Outlook: Windows zone names, described in the file or not", () => {
    const e = ev("UID:040000008200E00074C5B7101A82E008", "DTSTART;TZID=\"W. Europe Standard Time\":20261217T100000", "DTEND;TZID=\"W. Europe Standard Time\":20261217T110000", "SUMMARY;LANGUAGE=tr:Müşteri");
    expect(list(cal(BERLIN, e))).toEqual(["2026-12-17 12:00 Müşteri"]);
    expect(list(cal(e))).toEqual(["2026-12-17 12:00 Müşteri"]);
    const own = e.replace(/W\. Europe Standard Time/g, "Benim Saatim");
    const custom = BERLIN.replace("W. Europe Standard Time", "Benim Saatim");
    expect(list(cal(custom, own))).toEqual(["2026-12-17 12:00 Müşteri"]);
    expect(list(cal(custom, own.replace(/20261217/g, "20260715")), 30, new Date("2026-07-10T09:00:00Z"))).toEqual(["2026-07-15 11:00 Müşteri"]);
  });

  it("Outlook: an all-day event written as midnight to midnight", () => {
    expect(read(cal(ev("UID:o1", "DTSTART;TZID=Pacific Standard Time:20261221T000000", "DTEND;TZID=Pacific Standard Time:20261222T000000", "X-MICROSOFT-CDO-ALLDAYEVENT:TRUE", "SUMMARY:İzin"))).events)
      .toMatchObject([{ date: "2026-12-21", title: "İzin" }]);
  });
});

describe("range", () => {
  it("takes what is still to come today up to the last day, not more", () => {
    const at = (uid: string, t: string) => ev(`UID:${uid}`, `DTSTART:${t}`, `SUMMARY:${uid}`);
    const text = cal(at("geçti", "20261216T085900Z"), at("bugün", "20261216T090000Z"), at("son", "20270115T205900Z"), at("fazla", "20270115T210000Z"));
    expect(list(text)).toEqual(["2026-12-16 12:00 bugün", "2027-01-15 23:59 son"]);
    expect(list(text, 7)).toEqual(["2026-12-16 12:00 bugün"]);
  });
  it("uses the calendar of the device", () => {
    const text = cal(ev("UID:1", "DTSTART:20261217T230000Z", "SUMMARY:x"));
    expect(list(text)).toEqual(["2026-12-18 02:00 x"]);
    expect(inZone("America/New_York", () => list(text))).toEqual(["2026-12-17 18:00 x"]);
  });
  it("reads a time without a zone as local time", () => {
    const text = cal(ev("UID:1", "DTSTART:20261217T083000", "SUMMARY:x"));
    expect(inZone("Asia/Tokyo", () => list(text))).toEqual(["2026-12-17 08:30 x"]);
  });
});

describe("all-day events", () => {
  const text = cal(
    ev("UID:1", "DTSTART;VALUE=DATE:20261216", "DTEND;VALUE=DATE:20261217", "SUMMARY:Bugün"),
    ev("UID:2", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227", "SUMMARY:Tatil"),
    ev("UID:3", "DTSTART;VALUE=DATE:20261215", "SUMMARY:Dün"),
  );
  it("stay on their day in every time zone", () => {
    for (const tz of ["Europe/Istanbul", "Pacific/Auckland", "America/Los_Angeles"])
      expect(inZone(tz, () => list(text, 30, new Date(2026, 11, 16, 12)))).toEqual(["2026-12-16 all-day Bugün", "2026-12-24 all-day Tatil"]);
  });
  it("become one entry with the number of days", () => {
    const [one, three] = read(text).events;
    expect(one.days).toBeUndefined();
    expect(three).toMatchObject({ days: 3, date: "2026-12-24" });
    expect(three.time).toBeUndefined();
  });
  it("repeat yearly (birthdays)", () => {
    expect(list(cal(ev("UID:b", "DTSTART;VALUE=DATE:19900105", "RRULE:FREQ=YEARLY", "SUMMARY:Doğum günü")))).toEqual(["2027-01-05 all-day Doğum günü"]);
  });
});

describe("repeating events", () => {
  it("keep their clock time across a daylight saving change", () => {
    // Berlin falls back on 25 October 2026; Istanbul does not change.
    const text = cal(ev("UID:r", "DTSTART;TZID=Europe/Berlin:20260101T100000", "DTEND;TZID=Europe/Berlin:20260101T103000", "RRULE:FREQ=DAILY", "SUMMARY:x"));
    const now = new Date("2026-10-24T00:00:00Z");
    expect(list(text, 2, now)).toEqual(["2026-10-24 11:00 x", "2026-10-25 12:00 x", "2026-10-26 12:00 x"]);
    expect(inZone("Europe/Berlin", () => list(text, 2, now))).toEqual(["2026-10-24 10:00 x", "2026-10-25 10:00 x", "2026-10-26 10:00 x"]);
  });
  it("handle weekdays, intervals, COUNT and UNTIL in UTC", () => {
    expect(list(cal(ev("UID:r", "DTSTART;TZID=Europe/Istanbul:20261201T090000", "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH", "SUMMARY:x")), 14))
      .toEqual(["2026-12-17 09:00 x", "2026-12-29 09:00 x"]);
    expect(list(cal(ev("UID:r", "DTSTART;TZID=Europe/Istanbul:20261215T090000", "RRULE:FREQ=DAILY;COUNT=4", "SUMMARY:x"))))
      .toEqual(["2026-12-17 09:00 x", "2026-12-18 09:00 x"]);
    // UNTIL is 01:30 on the 19th in Istanbul, exactly the last repeat.
    expect(list(cal(ev("UID:r", "DTSTART;TZID=Europe/Istanbul:20261201T013000", "RRULE:FREQ=DAILY;UNTIL=20261218T223000Z", "SUMMARY:x"))))
      .toEqual(["2026-12-17 01:30 x", "2026-12-18 01:30 x", "2026-12-19 01:30 x"]);
    expect(list(cal(ev("UID:r", "DTSTART;VALUE=DATE:20261201", "RRULE:FREQ=DAILY;UNTIL=20261217", "SUMMARY:x"))))
      .toEqual(["2026-12-16 all-day x", "2026-12-17 all-day x"]);
  });
  it("give the same days for an old series as for counting from its start", () => {
    // With COUNT every repeat is counted from the start; without it the reader begins close to today.
    for (const rule of ["FREQ=DAILY", "FREQ=DAILY;INTERVAL=5", "FREQ=DAILY;BYDAY=MO,WE", "FREQ=WEEKLY", "FREQ=WEEKLY;INTERVAL=3;BYDAY=MO,FR,SU", "FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,TU", "FREQ=WEEKLY;BYMONTH=1;BYDAY=TH"]) {
      const text = (end: string) => cal(ev("UID:r", "DTSTART;TZID=Europe/Berlin:20190315T100000", `RRULE:${rule}${end}`, "SUMMARY:x"));
      const days = list(text(""), 90);
      expect(days.length).toBeGreaterThan(3);
      expect([rule, days]).toEqual([rule, list(text(";COUNT=9999"), 90)]);
    }
  });
  it("leave out removed repeats, however the date is written", () => {
    const base = ["UID:r", "DTSTART;TZID=Europe/Istanbul:20261217T100000", "RRULE:FREQ=DAILY;COUNT=5", "SUMMARY:x"];
    expect(list(cal(ev(...base, "EXDATE;TZID=Europe/Istanbul:20261217T100000,20261218T100000", "EXDATE:20261219T070000Z", "EXDATE;VALUE=DATE:20261220"))))
      .toEqual(["2026-12-21 10:00 x"]);
  });
  it("follow a moved, a renamed and a cancelled repeat", () => {
    const text = cal(
      ev("UID:r", "DTSTART;TZID=Europe/Istanbul:20261217T100000", "RRULE:FREQ=DAILY;COUNT=4", "SUMMARY:x"),
      ev("UID:r", "RECURRENCE-ID;TZID=Europe/Istanbul:20261217T100000", "DTSTART;TZID=Europe/Istanbul:20261217T150000", "SUMMARY:taşındı"),
      ev("UID:r", "RECURRENCE-ID:20261218T070000Z", "DTSTART:20261218T070000Z", "SUMMARY:yeni ad"),
      ev("UID:r", "RECURRENCE-ID;TZID=Europe/Istanbul:20261219T100000", "DTSTART;TZID=Europe/Istanbul:20261219T100000", "STATUS:CANCELLED", "SUMMARY:x"),
    );
    expect(list(text)).toEqual(["2026-12-17 15:00 taşındı", "2026-12-18 10:00 yeni ad", "2026-12-20 10:00 x"]);
  });
  it("bring in a repeat that was moved into the range", () => {
    expect(list(cal(
      ev("UID:r", "DTSTART:20261201T070000Z", "RRULE:FREQ=MONTHLY", "SUMMARY:x"),
      ev("UID:r", "RECURRENCE-ID:20270201T070000Z", "DTSTART:20270110T070000Z", "SUMMARY:erken"),
    ))).toEqual(["2027-01-01 10:00 x", "2027-01-10 10:00 erken"]);
  });
  it("include extra dates (RDATE)", () => {
    expect(list(cal(ev("UID:r", "DTSTART;TZID=Europe/Istanbul:20261217T100000", "RDATE;TZID=Europe/Istanbul:20261225T100000", "SUMMARY:x"))))
      .toEqual(["2026-12-17 10:00 x", "2026-12-25 10:00 x"]);
  });
});

describe("recognising the same event again", () => {
  const series = (h: string) => cal(
    ev("UID:r", `DTSTART;TZID=Europe/Istanbul:20261217T${h}0000`, "RRULE:FREQ=DAILY;COUNT=3", "SUMMARY:x"), ev("UID:s", "DTSTART:20261220T070000Z", "SUMMARY:y"));
  const keys = (t: string) => read(t).events.map((e) => e.key);
  it("gives each repeat its own key, the same on every reading, device and day", () => {
    const a = keys(series("10"));
    expect(new Set(a).size).toBe(4);
    expect(keys(series("10"))).toEqual(a);
    expect(inZone("America/New_York", () => keys(series("10")))).toEqual(a);
    expect(keys(series("11"))).toEqual(a); // the series moved by an hour
  });
  it("keeps the key of a repeat that was moved to another day", () => {
    const moved = series("10").replace("END:VCALENDAR", ev("UID:r", "RECURRENCE-ID;TZID=Europe/Istanbul:20261218T100000", "DTSTART;TZID=Europe/Istanbul:20261222T100000", "SUMMARY:x") + "\r\nEND:VCALENDAR");
    expect(keys(moved).sort()).toEqual(keys(series("10")).sort());
  });
  it("counts the newest version of an event that is in the file twice", () => {
    expect(list(cal(ev("UID:1", "SEQUENCE:2", "DTSTART:20261218T070000Z", "SUMMARY:yeni"), ev("UID:1", "SEQUENCE:1", "DTSTART:20261217T070000Z", "SUMMARY:eski"))))
      .toEqual(["2026-12-18 10:00 yeni"]);
  });
  it("hashes the UID", async () => {
    const file = new Blob([series("10")]);
    const a = (await previewFile(file, 30, NOW())).events;
    expect(a).toHaveLength(4);
    for (const e of a) expect(e.key).toMatch(/^[0-9a-f]{64}$/);
    expect((await previewFile(file, 30, NOW())).events).toEqual(a);
  });
});

describe("limits and damaged files", () => {
  it("names what is wrong with the file", () => {
    const b = (s: string) => new TextEncoder().encode(s);
    expect(code(() => decodeFile(new Uint8Array(MAX_FILE_BYTES + 1)))).toBe("too-big");
    expect(code(() => decodeFile(b("PK\u0003\u0004")))).toBe("zip");
    expect(code(() => read("<html>hello</html>"))).toBe("not-calendar");
    expect(code(() => read(""))).toBe("not-calendar");
    expect(code(() => read(cal(...Array(20_001).fill(ev("UID:1")))))).toBe("too-many");
    expect(read(cal()).events).toEqual([]);
  });
  it("cuts the list at the limit and says so", () => {
    const p = read(cal(...Array.from({ length: MAX_ITEMS + 5 }, (_, i) => ev(`UID:${i}`, "DTSTART:20261218T070000Z", `SUMMARY:${i}`))));
    expect([p.events.length, p.truncated]).toEqual([MAX_ITEMS, true]);
  });
  it("skips a damaged event and keeps the rest", () => {
    const p = read(cal(ev("UID:1", "DTSTART:saçma", "SUMMARY:a"), ev("UID:2", "SUMMARY:başlangıç yok"), ev("UID:3", "DTSTART:20261218T070000Z", "SUMMARY:b")));
    expect([p.events.map((e) => e.title), p.unreadable]).toEqual([["b"], 2]);
  });
  it("gives up on endless repeats quickly", () => {
    const t = Date.now();
    const p = read(cal(ev("UID:1", "DTSTART:20000101T000000Z", "RRULE:FREQ=SECONDLY", "SUMMARY:a"), ev("UID:2", "DTSTART:20200101T000000Z", "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30", "SUMMARY:b"), ev("UID:3", "DTSTART:20261218T070000Z", "SUMMARY:c")));
    expect(p.events.map((e) => e.title)).toEqual(["c"]);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("reads Turkish letters from UTF-8, UTF-16 and Windows-1254", () => {
    expect(decodeFile(new TextEncoder().encode("ğüşİ"))).toBe("ğüşİ");
    expect(decodeFile(new Uint8Array([0xf0, 0xfc, 0xfe, 0xdd]))).toBe("ğüşİ");
    expect(decodeFile(new Uint8Array([0xff, 0xfe, 0x1f, 0x01])).replace("\uFEFF", "")).toBe("ğ");
  });
  it("cleans titles like the server does", () => {
    for (const [raw, clean] of [
      ["Toplantı https://meet.google.com/abc-defg-hij", "Toplantı"], ["Sync (zoom.us/j/123?pwd=x) - ali@example.com", "Sync"],
      ["Ekip - teams.microsoft.com/l/meetup", "Ekip"], ["1:1 Ayşe & Ali/Veli v1.2", "1:1 Ayşe & Ali/Veli v1.2"], ["https://zoom.us/j/1", ""],
    ]) expect(cleanTitle(raw)).toBe(clean);
  });
});
