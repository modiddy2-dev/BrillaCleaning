import { describe, expect, it } from "vitest";
import { cleanerJobTip, cleanerJobWage, dayOfWeekSun0, jobTip, visibleTip } from "./rules";
import { jobsFromSheetValues, mergeCalendar, parseSheetDate, rowCancelled } from "./sheet-jobs";

const HEADERS = [
  "notes",
  "calendar_event_id",
  "profit_before_gas",
  "total_labor",
  "pay_giselle",
  "pay_nancy",
  "pay_leah",
  "client_price",
  "cleaner_count",
  "team",
  "address",
  "client_name",
  "hours",
  "end",
  "start",
  "weekday",
  "date",
  "tip_total",
  "tip_leah",
  "tip_nancy",
  "tip_giselle",
];

function grid(records: Array<Record<string, unknown>>): unknown[][] {
  return [HEADERS, ...records.map((record) => HEADERS.map((header) => record[header] ?? ""))];
}

describe("jobs sheet", () => {
  it("maps the Sheets serial epoch to calendar dates", () => {
    expect(parseSheetDate(46328)).toBe("2026-11-02");
    expect(parseSheetDate(46371)).toBe("2026-12-15");
    expect(parseSheetDate(46379)).toBe("2026-12-23");
    expect(parseSheetDate(46384)).toBe("2026-12-28");
    expect(dayOfWeekSun0("2026-12-28")).toBe(1);
  });

  it("reads every row by header name, skips blanks, and sorts by date and start", () => {
    const fillers = Array.from({ length: 110 }, (_, index) => ({
      date: 46420 + (index % 3),
      start: 0.375,
      end: 0.4583333333333333,
      client_name: `Filler ${index + 1}`,
      team: "Leah",
      client_price: "",
    }));
    const jobs = jobsFromSheetValues(
      grid([
        { date: "", client_name: "No date", start: "09:00", end: "11:00", team: "Leah" },
        {},
        {
          date: "46379",
          weekday: "Wednesday",
          start: 0.5520833333333334,
          end: 0.6354166666666666,
          hours: 2,
          client_name: "Airbnb",
          address: "330 W 5th St, Dubuque, IA",
          team: "Leah",
          client_price: "",
          pay_leah: 35,
          pay_nancy: 0,
          pay_giselle: 0,
          calendar_event_id: "ujugo2ojs87ag7g98n5cap9ie0",
          notes: "Weekday turnover",
        },
        {
          date: 46379,
          start: 0.46875,
          end: 0.5520833333333334,
          client_name: "Cavanaugh",
          address: "565 Fenelon, Dubuque, IA",
          team: "Giselle & Leah",
          pay_leah: 30,
          pay_nancy: 0,
          pay_giselle: 0,
          calendar_event_id: "pvurod8vgnnlif02jb6ab4lkf0_20261223T171500Z",
          notes: "Giselle & Leah per Gabriel (Dec 15); Nancy not working it.",
        },
        {
          date: "2026-12-23",
          start: "09:00",
          end: "11:00",
          client_name: "Malm",
          team: "Leah & Nancy",
          calendar_event_id: "kcprdu4jm5mn9lg7ohagt4tnuc_20261223T150000Z",
        },
        ...fillers,
        {
          date: 46371,
          weekday: "Tuesday",
          start: 0.5520833333333334,
          end: 0.6354166666666666,
          hours: "=D2-C2",
          client_name: "1564 1/2 Central clean",
          address: "1564 1/2 Central Ave, Dubuque, IA",
          team: "Leah & Nancy",
          client_price: 120,
          pay_leah: 30,
          pay_nancy: 30,
          pay_giselle: 0,
          total_labor: 60,
          calendar_event_id: "ekt2hsrmj25nqsdjg67jq6v7pg",
          notes: "Replaces the old Dec 4 move-out placeholder.",
        },
        {
          date: 46384,
          start: 0.375,
          end: 0.5416666666666666,
          client_name: "Southridge",
          team: "Giselle & Leah",
          pay_leah: 60,
          pay_nancy: 0,
          pay_giselle: 0,
        },
        {
          date: 46384,
          start: 0.5520833333333334,
          end: 0.6354166666666666,
          client_name: "Airbnb",
          team: "Leah",
          pay_leah: 35,
        },
        {
          date: 46384,
          start: 0.375,
          end: 0.4583333333333333,
          client_name: "Hiawatha",
          team: "Giselle & Leah",
          calendar_event_id: "td7anqsm4u96tac2urc972j45i_20261230T150000Z",
          notes: "Moved from Wed Dec 30 to Mon Dec 28, 9:00–11:00.",
        },
        {
          date: 46384,
          start: 0.46875,
          end: 0.5520833333333334,
          client_name: "Terry & Angie",
          team: "Giselle & Leah",
          calendar_event_id: "2jvs6r1t60d3m8fegg7co2rgn8_20261230T171500Z",
          notes: "Moved from Wed Dec 30 to Mon Dec 28, 11:15–1:15.",
        },
        {
          date: 46351,
          client_name: "Beth's",
          start: "09:00",
          end: "11:00",
          team: "Giselle & Nancy",
          notes: "Malm cancelled this date; Beth's cleaned in that 09:00-11:00 slot.",
        },
        {
          date: "2026-12-01",
          client_name: "Dropped",
          start: "09:00",
          end: "11:00",
          team: "Leah",
          notes: "Cancelled",
          client_price: "#REF!",
        },
      ]),
    );

    expect(jobs.length).toBeGreaterThan(107);
    expect(jobs.some((job) => job.property.startsWith("Filler"))).toBe(true);
    expect(jobs.map((job) => job.date)).toEqual([...jobs.map((job) => job.date)].sort());

    const central = jobs.find((job) => job.property === "1564 1/2 Central clean");
    expect(central).toMatchObject({
      date: "2026-12-15",
      start: "13:15",
      end: "15:15",
      team: ["Leah", "Nancy"],
      price: 120,
      id: "evt:ekt2hsrmj25nqsdjg67jq6v7pg",
      source: "sheet",
    });
    expect(cleanerJobWage(central!, "Leah")).toBe(30);
    expect(cleanerJobWage(central!, "Nancy")).toBe(30);

    const dec23 = jobs.filter((job) => job.date === "2026-12-23").map((job) => [job.start, job.property, job.team.join(" & ")]);
    expect(dec23).toEqual([
      ["09:00", "Malm", "Leah & Nancy"],
      ["11:15", "Cavanaugh", "Giselle & Leah"],
      ["13:15", "Airbnb", "Leah"],
    ]);

    const dec28 = jobs.filter((job) => job.date === "2026-12-28").map((job) => [job.start, job.property, job.team.join(" & ")]);
    expect(dec28).toEqual([
      ["09:00", "Hiawatha", "Giselle & Leah"],
      ["09:00", "Southridge", "Giselle & Leah"],
      ["11:15", "Terry & Angie", "Giselle & Leah"],
      ["13:15", "Airbnb", "Leah"],
    ]);
    expect(jobs.find((job) => job.property === "Hiawatha" && job.date === "2026-12-28")?.calendarEventId).toBe(
      "td7anqsm4u96tac2urc972j45i_20261230T150000Z",
    );
    expect(jobs.find((job) => job.property === "Beth's")?.cancelled).toBe(false);
    expect(jobs.find((job) => job.property === "Dropped")).toMatchObject({ cancelled: true, price: null });
    expect(rowCancelled("Malm cancelled this date; Beth's cleaned in that slot.")).toBe(false);
  });

  it("keeps the sheet when the calendar disagrees and ignores non-cleaning events", () => {
    const sheet = jobsFromSheetValues(
      grid([
        {
          date: 46379,
          start: 0.46875,
          end: 0.5520833333333334,
          client_name: "Cavanaugh",
          team: "Giselle & Leah",
          client_price: "",
          pay_leah: 30,
          calendar_event_id: "pvurod8vgnnlif02jb6ab4lkf0_20261223T171500Z",
        },
        {
          date: 46371,
          start: "13:15",
          end: "15:15",
          client_name: "1564 1/2 Central clean",
          team: "Leah & Nancy",
          client_price: 120,
          calendar_event_id: "ekt2hsrmj25nqsdjg67jq6v7pg",
        },
        {
          date: 46384,
          start: "09:00",
          end: "11:00",
          client_name: "Hiawatha",
          team: "Giselle & Leah",
          calendar_event_id: "td7anqsm4u96tac2urc972j45i_20261230T150000Z",
          notes: "Moved from Wed Dec 30 to Mon Dec 28.",
        },
      ]),
    );
    const merged = mergeCalendar(sheet, [
      {
        id: "pvurod8vgnnlif02jb6ab4lkf0_20261223T171500Z",
        summary: "Cavanaugh Cleaning - Leah & Nancy",
        start: "2026-12-23T11:15:00-06:00",
        end: "2026-12-23T13:15:00-06:00",
      },
      {
        id: "ekt2hsrmj25nqsdjg67jq6v7pg",
        summary: "1564 1/2 Central clean - Leah & Nancy",
        location: "1564 1/2 Central Ave, Dubuque, IA",
        start: "2026-12-15T13:15:00-06:00",
        end: "2026-12-15T15:15:00-06:00",
      },
      {
        id: "td7anqsm4u96tac2urc972j45i_20261230T150000Z",
        summary: "1415 Hiawatha Cleaning - Giselle & Leah",
        start: "2026-12-30T09:00:00-06:00",
        end: "2026-12-30T11:00:00-06:00",
      },
      {
        id: "church",
        summary: "Church",
        start: "2026-12-27T09:30:00-06:00",
        end: "2026-12-27T10:30:00-06:00",
      },
      {
        id: "extra-clean",
        summary: "Extra office Cleaning - Nancy",
        location: "196 Bluff St, Dubuque, IA",
        start: "2026-12-18T09:00:00-06:00",
        end: "2026-12-18T11:00:00-06:00",
      },
    ]);

    expect(merged.find((job) => job.property === "Cavanaugh")?.team).toEqual(["Giselle", "Leah"]);
    expect(merged.filter((job) => job.calendarEventId === "pvurod8vgnnlif02jb6ab4lkf0_20261223T171500Z")).toHaveLength(1);
    expect(merged.find((job) => job.property === "1564 1/2 Central clean")).toMatchObject({ price: 120, date: "2026-12-15", source: "sheet" });
    expect(merged.find((job) => job.property === "Hiawatha")).toMatchObject({ date: "2026-12-28", source: "sheet" });
    expect(merged.some((job) => job.date === "2026-12-30")).toBe(false);
    expect(merged.some((job) => job.property === "Church")).toBe(false);
    expect(merged.find((job) => job.calendarEventId === "extra-clean")).toMatchObject({
      date: "2026-12-18",
      start: "09:00",
      end: "11:00",
      team: ["Nancy"],
      source: "calendar",
      price: null,
    });
  });

  it("fills a blank client price from the usual rate and keeps the sheet pay", () => {
    const jobs = jobsFromSheetValues(
      grid([
        { date: "2026-12-15", start: "09:00", end: "13:00", client_name: "McCoy", team: "Giselle, Leah & Nancy", pay_leah: 60, pay_nancy: 60, pay_giselle: 0 },
        { date: "2026-12-15", start: "13:15", end: "15:15", client_name: "1564 1/2 Central clean", team: "Leah & Nancy", client_price: 120, pay_leah: 30, pay_nancy: 30, pay_giselle: 0 },
        { date: "2026-12-23", start: "09:00", end: "11:00", client_name: "Malm", team: "Leah & Nancy", pay_leah: 30, pay_nancy: 30, pay_giselle: 0 },
        { date: "2026-12-23", start: "11:15", end: "13:15", client_name: "Cavanaugh", team: "Giselle & Leah", pay_leah: 30, pay_nancy: 0, pay_giselle: 0 },
        { date: "2026-12-23", start: "13:15", end: "15:15", client_name: "Airbnb", team: "Leah", notes: "2 nights, $55, Leah $35", pay_leah: 35 },
        { date: "2026-12-26", start: "11:00", end: "13:00", client_name: "Airbnb", team: "Giselle", notes: "3 nights, $75, Giselle unpaid" },
        { date: "2026-12-28", start: "09:00", end: "13:00", client_name: "Southridge", team: "Giselle & Leah", pay_leah: 60, pay_giselle: 0 },
        { date: "2026-11-24", start: "09:00", end: "14:30", client_name: "McCoy", team: "Giselle & Nancy", notes: "Client billed $330. Nancy pay $82.50.", pay_nancy: 82.5, pay_giselle: 0 },
        { date: "2026-12-13", start: "11:00", end: "13:00", client_name: "Airbnb", team: "Nancy", notes: "2 nights, $55" },
        { date: "2026-11-11", start: "13:15", end: "15:15", client_name: "Airbnb", team: "Leah & Nancy", notes: "weekday turnover" },
      ]),
    );
    const by = (date: string, property: string) => jobs.find((job) => job.date === date && job.property === property)!;
    expect(by("2026-12-15", "McCoy")).toMatchObject({ price: 360 });
    expect(cleanerJobWage(by("2026-12-15", "McCoy"), "Leah")).toBe(60);
    expect(cleanerJobWage(by("2026-12-15", "McCoy"), "Nancy")).toBe(60);
    expect(cleanerJobWage(by("2026-12-15", "McCoy"), "Giselle")).toBe(0);
    expect(by("2026-12-15", "1564 1/2 Central clean")).toMatchObject({ price: 120 });
    expect(cleanerJobWage(by("2026-12-15", "1564 1/2 Central clean"), "Leah")).toBe(30);
    expect(by("2026-12-23", "Malm").price).toBe(120);
    expect(cleanerJobWage(by("2026-12-23", "Malm"), "Leah")).toBe(30);
    expect(cleanerJobWage(by("2026-12-23", "Malm"), "Nancy")).toBe(30);
    expect(by("2026-12-23", "Cavanaugh")).toMatchObject({ price: 120 });
    expect(cleanerJobWage(by("2026-12-23", "Cavanaugh"), "Leah")).toBe(30);
    expect(cleanerJobWage(by("2026-12-23", "Cavanaugh"), "Giselle")).toBe(0);
    expect(by("2026-12-23", "Airbnb")).toMatchObject({ price: 55 });
    expect(cleanerJobWage(by("2026-12-23", "Airbnb"), "Leah")).toBe(35);
    expect(by("2026-12-26", "Airbnb")).toMatchObject({ price: 75 });
    expect(cleanerJobWage(by("2026-12-26", "Airbnb"), "Giselle")).toBe(0);
    expect(by("2026-12-28", "Southridge")).toMatchObject({ price: 225 });
    expect(cleanerJobWage(by("2026-12-28", "Southridge"), "Leah")).toBe(60);
    expect(cleanerJobWage(by("2026-12-28", "Southridge"), "Nancy")).toBe(0);
    expect(by("2026-11-24", "McCoy").price).toBe(330);
    expect(cleanerJobWage(by("2026-12-13", "Airbnb"), "Nancy")).toBe(35);
    expect(cleanerJobWage(by("2026-11-11", "Airbnb"), "Leah")).toBe(17.5);
    expect(cleanerJobWage(by("2026-11-11", "Airbnb"), "Nancy")).toBe(17.5);
  });

  it("reads tips by header and does not invent a split", () => {
    const jobs = jobsFromSheetValues(
      grid([
        { date: "2026-12-17", start: "09:00", end: "11:00", client_name: "Melrose", team: "Leah & Nancy", pay_leah: 30, pay_nancy: 30, tip_total: 30, tip_leah: 15, tip_nancy: 15 },
        { date: "2026-12-16", start: "11:15", end: "13:15", client_name: "Terry & Angie", team: "Leah & Nancy", pay_leah: 30, pay_nancy: 30, tip_leah: 30, tip_nancy: 30 },
        { date: "2026-12-18", start: "13:15", end: "15:15", client_name: "Airbnb", team: "Leah", pay_leah: 35, tip_total: 40 },
        { date: "2026-12-17", start: "11:15", end: "13:15", client_name: "Shady Oaks", team: "Leah & Nancy", pay_leah: 30, pay_nancy: 30, tip_total: 0 },
      ]),
    );
    const by = (date: string, property: string) => jobs.find((job) => job.date === date && job.property === property)!;
    expect(by("2026-12-17", "Melrose")).toMatchObject({ tipTotal: 30, tipByCleaner: { Leah: 15, Nancy: 15 } });
    expect(jobTip(by("2026-12-17", "Melrose"))).toBe(30);
    expect(cleanerJobTip(by("2026-12-17", "Melrose"), "Leah")).toBe(15);
    expect(cleanerJobTip(by("2026-12-17", "Melrose"), "Nancy")).toBe(15);
    expect(cleanerJobTip(by("2026-12-17", "Melrose"), "Giselle")).toBe(0);
    expect(by("2026-12-16", "Terry & Angie").tipTotal).toBe(60);
    expect(cleanerJobWage(by("2026-12-17", "Melrose"), "Leah")).toBe(30);
    expect(by("2026-12-18", "Airbnb")).toMatchObject({ tipTotal: 40 });
    expect(by("2026-12-18", "Airbnb").tipByCleaner).toBeUndefined();
    expect(cleanerJobTip(by("2026-12-18", "Airbnb"), "Leah")).toBe(0);
    expect(visibleTip(0)).toBeNull();
    expect(visibleTip(null)).toBeNull();
    expect(jobTip(by("2026-12-17", "Shady Oaks"))).toBe(0);
  });
});
