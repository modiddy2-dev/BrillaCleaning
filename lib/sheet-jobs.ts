import { fromMinutes, knownClientPrice, roundMoney, toMinutes, type JobType, type ScheduleJob } from "./rules";

/**
 * One row of the jobs tab, keyed by header name. Dates may be YYYY-MM-DD or a
 * Sheets serial. Times may be 24-hour HH:MM or a fraction of a day. Formula
 * cells are expected to already be their results; a leading "=" is ignored.
 */
export type CalendarEventInput = {
  id: string;
  summary: string;
  location?: string | null;
  start: string;
  end: string;
  status?: string;
};

const SHEETS_EPOCH_MS = Date.UTC(1899, 11, 30);
const CLEANERS = ["Giselle", "Leah", "Nancy"] as const;

const HEADER_ALIASES: Record<string, string> = {
  date: "date",
  weekday: "weekday",
  day: "weekday",
  start: "start",
  start_time: "start",
  end: "end",
  end_time: "end",
  hours: "hours",
  client_name: "client",
  client: "client",
  name: "client",
  property: "client",
  address: "address",
  team: "team",
  cleaner_count: "count",
  count: "count",
  client_price: "price",
  price: "price",
  pay_leah: "pay_leah",
  leah_pay: "pay_leah",
  pay_nancy: "pay_nancy",
  nancy_pay: "pay_nancy",
  pay_giselle: "pay_giselle",
  giselle_pay: "pay_giselle",
  total_labor: "labor",
  labor: "labor",
  profit_before_gas: "profit",
  profit: "profit",
  calendar_event_id: "event_id",
  event_id: "event_id",
  google_calendar_event_id: "event_id",
  notes: "notes",
  note: "notes",
  tip_total: "tip_total",
  tips: "tip_total",
  tip_leah: "tip_leah",
  leah_tip: "tip_leah",
  tip_nancy: "tip_nancy",
  nancy_tip: "tip_nancy",
  tip_giselle: "tip_giselle",
  giselle_tip: "tip_giselle",
};

export class SheetShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetShapeError";
  }
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function cellText(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function isFormulaOrError(text: string): boolean {
  return text.startsWith("=") || text.startsWith("#");
}

/** Sheets serial 46328 is 2026-11-02. The epoch is 1899-12-30. */
export function parseSheetDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    const days = Math.floor(value);
    if (days < 20000 || days > 80000) return null;
    const date = new Date(SHEETS_EPOCH_MS + days * 86400000);
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || isFormulaOrError(text)) return null;
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
  const mdy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${pad(Number(mdy[1]))}-${pad(Number(mdy[2]))}`;
  if (/^\d+(\.\d+)?$/.test(text)) return parseSheetDate(Number(text));
  return null;
}

export function parseSheetTime(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    let fraction = value;
    if (Math.abs(value) >= 1) fraction = value - Math.floor(value);
    if (fraction < 0 || fraction >= 1) return null;
    const minutes = Math.round(fraction * 24 * 60) % (24 * 60);
    return fromMinutes(minutes);
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || isFormulaOrError(text)) return null;
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/);
  if (clock) {
    let hour = Number(clock[1]);
    const minute = Number(clock[2]);
    const meridiem = clock[3]?.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return null;
    return `${pad(hour)}:${pad(minute)}`;
  }
  if (/^\d+(\.\d+)?$/.test(text)) return parseSheetTime(Number(text));
  return null;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || isFormulaOrError(text)) return null;
  const n = Number(text.replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function parseTeam(value: unknown): string[] {
  const text = cellText(value);
  if (!text) return [];
  return CLEANERS.filter((name) => text.toLowerCase().includes(name.toLowerCase())).sort(
    (a, b) => text.toLowerCase().indexOf(a.toLowerCase()) - text.toLowerCase().indexOf(b.toLowerCase()),
  );
}

/** True only when this row itself was cancelled. "Malm cancelled" on Beth's row is not. */
export function rowCancelled(note: string): boolean {
  const text = note.trim();
  if (!text) return false;
  if (/\bmoved\b/i.test(text) || /\breplac/i.test(text)) return false;
  if (/^(?:cancelled|canceled)\b/i.test(text)) return true;
  if (/\b(?:this|the)\s+(?:visit|job|clean|cleaning)\s+(?:was\s+|is\s+)?(?:cancelled|canceled)\b/i.test(text)) return true;
  if (/\b(?:visit|job|clean|cleaning)\s+(?:was\s+)?(?:cancelled|canceled)\b/i.test(text)) return true;
  return false;
}

function classify(name: string, note: string, address: string): { type: JobType; rentalKey: string | null } {
  const blob = `${name} ${note} ${address}`;
  if (/\b(airbnb|vrbo|turnover)\b/i.test(blob) || /330\s+W\s+5th/i.test(address)) {
    return { type: "turnover", rentalKey: "airbnb" };
  }
  if (/southridge/i.test(name)) return { type: "turnover", rentalKey: "southridge" };
  if (/\b(on request|one-off|deep clean)\b/i.test(note)) return { type: "on-request", rentalKey: null };
  return { type: "recurring", rentalKey: null };
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "job";
}

export function compareScheduleJobs(a: ScheduleJob, b: ScheduleJob): number {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.property.localeCompare(b.property) || a.id.localeCompare(b.id);
}

function columnIndex(headers: unknown[]): Map<string, number> {
  const index = new Map<string, number>();
  headers.forEach((header, position) => {
    const canonical = HEADER_ALIASES[normalizeHeader(header)];
    if (canonical && !index.has(canonical)) index.set(canonical, position);
  });
  if (!index.has("date") || !index.has("client")) {
    throw new SheetShapeError("The jobs tab needs a date column and a client name column in row 1.");
  }
  return index;
}

function readCell(row: unknown[], index: Map<string, number>, key: string): unknown {
  const position = index.get(key);
  if (position == null) return "";
  return row[position] ?? "";
}

/**
 * Reads every data row. Row order is not date order, and the row number is not
 * an id. Column P's event id is the stable key when the cell has one.
 */
export function jobsFromSheetValues(rows: unknown[][]): ScheduleJob[] {
  if (rows.length === 0) return [];
  const index = columnIndex(rows[0] ?? []);
  const used = new Set<string>();
  const jobs: ScheduleJob[] = [];

  for (const row of rows.slice(1)) {
    if (!row || row.every((cell) => cellText(cell) === "")) continue;
    const date = parseSheetDate(readCell(row, index, "date"));
    if (!date) continue;

    const client = cellText(readCell(row, index, "client"));
    const address = cellText(readCell(row, index, "address"));
    const note = cellText(readCell(row, index, "notes"));
    const eventId = cellText(readCell(row, index, "event_id"));
    const team = parseTeam(readCell(row, index, "team"));
    const sheetPrice = parseNumber(readCell(row, index, "price"));
    const price = sheetPrice != null ? sheetPrice : knownClientPrice(client, note);
    const hours = parseNumber(readCell(row, index, "hours"));
    let start = parseSheetTime(readCell(row, index, "start"));
    let end = parseSheetTime(readCell(row, index, "end"));
    if (!client && !eventId && !address && !start && team.length === 0 && price == null) continue;
    if (!start && end) start = end;
    if (!start) start = "00:00";
    if (!end && hours != null && hours > 0) end = fromMinutes(toMinutes(start) + Math.round(hours * 60));
    if (!end) end = start;

    const payByCleaner: ScheduleJob["payByCleaner"] = {};
    const leah = parseNumber(readCell(row, index, "pay_leah"));
    const nancy = parseNumber(readCell(row, index, "pay_nancy"));
    const giselle = parseNumber(readCell(row, index, "pay_giselle"));
    if (leah != null) payByCleaner.Leah = leah;
    if (nancy != null) payByCleaner.Nancy = nancy;
    if (giselle != null) payByCleaner.Giselle = giselle;

    const tipByCleaner: NonNullable<ScheduleJob["tipByCleaner"]> = {};
    const tipLeah = parseNumber(readCell(row, index, "tip_leah"));
    const tipNancy = parseNumber(readCell(row, index, "tip_nancy"));
    const tipGiselle = parseNumber(readCell(row, index, "tip_giselle"));
    if (tipLeah != null) tipByCleaner.Leah = tipLeah;
    if (tipNancy != null) tipByCleaner.Nancy = tipNancy;
    if (tipGiselle != null) tipByCleaner.Giselle = tipGiselle;
    const recordedTip = parseNumber(readCell(row, index, "tip_total"));
    const splitTip = Object.values(tipByCleaner).reduce((sum, amount) => sum + amount, 0);
    const tipTotal = recordedTip != null ? roundMoney(recordedTip) : Object.keys(tipByCleaner).length ? roundMoney(splitTip) : null;

    const kind = classify(client || "Job", note, address);
    const baseId = eventId
      ? `evt:${eventId}`
      : `job:${date}|${start}|${end}|${slug(client)}|${slug(address)}`;
    let id = baseId;
    let n = 2;
    while (used.has(id)) {
      id = `${baseId}#${n}`;
      n += 1;
    }
    used.add(id);

    jobs.push({
      id,
      date,
      start,
      end,
      property: client || "Job",
      address,
      team,
      type: kind.type,
      price,
      note: note || null,
      sameDay: /same[- ]day/i.test(note),
      unconfirmed: /\b(unconfirmed|pending)\b/i.test(note),
      cancelled: rowCancelled(note),
      reminderContact: null,
      reminders: false,
      clientId: null,
      rentalKey: kind.rentalKey,
      payByCleaner: Object.keys(payByCleaner).length ? payByCleaner : undefined,
      tipTotal,
      tipByCleaner: Object.keys(tipByCleaner).length ? tipByCleaner : undefined,
      calendarEventId: eventId || null,
      source: "sheet",
    });
  }

  jobs.sort(compareScheduleJobs);
  return jobs;
}

export function samePlace(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (!left || !right) return false;
  if (left === right || left.includes(right) || right.includes(left)) {
    const shorter = Math.min(left.length, right.length);
    return shorter >= 4;
  }
  return false;
}

function isCleaningEvent(summary: string): boolean {
  return /\b(clean|cleaning|turnover|airbnb|southridge)\b/i.test(summary);
}

function chicagoParts(iso: string): { date: string; time: string } | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  let hour = pick("hour");
  if (hour === "24") hour = "00";
  return { date: `${pick("year")}-${pick("month")}-${pick("day")}`, time: `${hour}:${pick("minute")}` };
}

function teamFromTitle(summary: string): string[] {
  return parseTeam(summary);
}

function propertyFromTitle(summary: string): string {
  const cleaned = summary.replace(/\s+-\s+.*$/, "").replace(/\bcleaning\b/i, "").replace(/\bclean\b/i, "").trim();
  return cleaned || summary.trim() || "Calendar job";
}

/**
 * Sheet rows stay as written. A calendar event is added only when it is a
 * cleaning and its id is not already on a sheet row. Same id, or the same
 * place on the same day, keeps the sheet version.
 */
export function mergeCalendar(sheetJobs: ScheduleJob[], events: CalendarEventInput[]): ScheduleJob[] {
  const claimed = new Set(sheetJobs.map((job) => job.calendarEventId).filter((id): id is string => Boolean(id)));
  const extras: ScheduleJob[] = [];
  for (const event of events) {
    if (!event.id || event.status === "cancelled") continue;
    if (claimed.has(event.id)) continue;
    if (!isCleaningEvent(event.summary)) continue;
    const startParts = chicagoParts(event.start);
    const endParts = chicagoParts(event.end);
    if (!startParts || !endParts) continue;
    const property = propertyFromTitle(event.summary);
    const duplicate = sheetJobs.some((job) => job.date === startParts.date && (samePlace(job.property, property) || samePlace(job.property, event.summary)));
    if (duplicate) continue;
    const kind = classify(property, event.summary, event.location ?? "");
    extras.push({
      id: `evt:${event.id}`,
      date: startParts.date,
      start: startParts.time,
      end: endParts.date === startParts.date ? endParts.time : startParts.time,
      property,
      address: event.location?.trim() || "",
      team: teamFromTitle(event.summary),
      type: kind.type,
      price: null,
      note: null,
      sameDay: /same[- ]day/i.test(event.summary),
      unconfirmed: false,
      cancelled: false,
      reminderContact: null,
      reminders: false,
      clientId: null,
      rentalKey: kind.rentalKey,
      calendarEventId: event.id,
      source: "calendar",
    });
  }
  return [...sheetJobs, ...extras].sort(compareScheduleJobs);
}
