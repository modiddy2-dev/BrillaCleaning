import { createSign } from "crypto";
import { jobsFromSheetValues, mergeCalendar, type CalendarEventInput } from "./sheet-jobs";
import type { ScheduleJob } from "./rules";

/** Brilla Cleaning – Data, tab `jobs`. Not a secret. Override only for a copy of the same sheet. */
export const JOBS_SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "1QHY-XLYgEBGQ0E3zGC_jaGCcbmiGiqgxrAX-f5qXvZ4";
export const BRILLA_CALENDAR_ID =
  process.env.GOOGLE_CALENDAR_ID || "mozenarealtygroup.com_6j5bdeppqb5irrhp7ogqq1luo8@group.calendar.google.com";

const SHEET_RANGE = "jobs!A:Q";
const READONLY_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/calendar.readonly";

export class MissingGoogleAuthError extends Error {
  constructor() {
    super("missing google auth");
    this.name = "MissingGoogleAuthError";
  }
}

export type ScheduleRead = {
  jobs: ScheduleJob[];
  /** ISO time the sheet read finished. Null when the sheet could not be read. */
  syncedAt: string | null;
  /** "unconfigured" or "sheet". Null when the sheet read succeeded. */
  error: "unconfigured" | "sheet" | null;
  /** True when the sheet loaded and the calendar read did not. */
  calendarWarning: boolean;
};

function b64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function normalizePrivateKey(key: string): string {
  return key.replace(/\\n/g, "\n");
}

async function tokenFromAssertion(assertion: string): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`google token ${response.status}`);
  const json = (await response.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("google token missing");
  return json.access_token;
}

function serviceAccountAssertion(email: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: email,
      scope: READONLY_SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(normalizePrivateKey(privateKey)).toString("base64url")}`;
}

async function accessToken(): Promise<string> {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (json) {
    const parsed = JSON.parse(json) as { client_email?: string; private_key?: string };
    if (!parsed.client_email || !parsed.private_key) throw new MissingGoogleAuthError();
    return tokenFromAssertion(serviceAccountAssertion(parsed.client_email, parsed.private_key));
  }
  const email = process.env.GOOGLE_CLIENT_EMAIL?.trim();
  const key = process.env.GOOGLE_PRIVATE_KEY?.trim();
  if (email && key) return tokenFromAssertion(serviceAccountAssertion(email, key));

  const refresh = process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim();
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (refresh && clientId && clientSecret) {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refresh,
      client_id: clientId,
      client_secret: clientSecret,
    });
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`google refresh ${response.status}`);
    const parsed = (await response.json()) as { access_token?: string };
    if (!parsed.access_token) throw new Error("google refresh missing");
    return parsed.access_token;
  }
  throw new MissingGoogleAuthError();
}

async function readJobsGrid(token: string): Promise<unknown[][]> {
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(JOBS_SPREADSHEET_ID)}/values/${encodeURIComponent(SHEET_RANGE)}`);
  url.searchParams.set("valueRenderOption", "UNFORMATTED_VALUE");
  url.searchParams.set("majorDimension", "ROWS");
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`sheets ${response.status}`);
  const body = (await response.json()) as { values?: unknown[][] };
  return body.values ?? [];
}

async function readCalendar(token: string): Promise<CalendarEventInput[]> {
  const events: CalendarEventInput[] = [];
  let pageToken = "";
  for (let page = 0; page < 40; page += 1) {
    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(BRILLA_CALENDAR_ID)}/events`);
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("showDeleted", "false");
    url.searchParams.set("timeMin", "2025-01-01T00:00:00-06:00");
    url.searchParams.set("timeMax", "2028-01-01T00:00:00-06:00");
    url.searchParams.set("maxResults", "250");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`calendar ${response.status}`);
    const body = (await response.json()) as {
      nextPageToken?: string;
      items?: Array<{
        id?: string;
        status?: string;
        summary?: string;
        location?: string;
        start?: { dateTime?: string };
        end?: { dateTime?: string };
      }>;
    };
    for (const item of body.items ?? []) {
      if (!item.id || !item.start?.dateTime || !item.end?.dateTime) continue;
      events.push({
        id: item.id,
        summary: item.summary ?? "",
        location: item.location ?? null,
        start: item.start.dateTime,
        end: item.end.dateTime,
        status: item.status,
      });
    }
    if (!body.nextPageToken) return events;
    pageToken = body.nextPageToken;
  }
  return events;
}

/** Full jobs!A:Q read, then the calendar. Nothing is memoized. The sheet wins on conflict. */
export async function readLiveSchedule(): Promise<ScheduleRead> {
  try {
    const token = await accessToken();
    const grid = await readJobsGrid(token);
    const sheetJobs = jobsFromSheetValues(grid);
    try {
      const events = await readCalendar(token);
      return {
        jobs: mergeCalendar(sheetJobs, events),
        syncedAt: new Date().toISOString(),
        error: null,
        calendarWarning: false,
      };
    } catch {
      return {
        jobs: sheetJobs,
        syncedAt: new Date().toISOString(),
        error: null,
        calendarWarning: true,
      };
    }
  } catch (error) {
    return {
      jobs: [],
      syncedAt: null,
      error: error instanceof MissingGoogleAuthError ? "unconfigured" : "sheet",
      calendarWarning: false,
    };
  }
}
