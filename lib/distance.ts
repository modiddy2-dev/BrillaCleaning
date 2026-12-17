import { roundMiles } from "./rules";

/**
 * Road miles from the office at 196 Bluff St. The Nov 2–8 legs are the handoff
 * figures. Later Dubuque legs are driving miles for the addresses on the jobs
 * sheet, so Nancy's $0.50/mi gas is not left blank. Unknown pairs still fall
 * through to Google Distance Matrix or OSRM when configured.
 */
export const KNOWN_LEG_MILES: Record<string, number> = {
  "office|southridge": 27.0,
  "southridge|office": 26.9,
  "office|mccoy": 4.0,
  "mccoy|office": 3.9,
  "office|hiawatha": 8.8,
  "hiawatha|terry": 9.4,
  "terry|office": 0.6,
  "office|melrose": 0.9,
  "melrose|shady": 2.8,
  "shady|office": 2.0,
  "office|airbnb": 0.3,
  "airbnb|office": 0.2,
  "office|malm": 4.6,
  "malm|office": 4.5,
  "office|cavanaugh": 0.6,
  "cavanaugh|office": 0.5,
  "office|beacon": 2.8,
  "beacon|office": 2.9,
  "office|beth": 3.0,
  "beth|office": 3.1,
  "office|central": 1.1,
  "central|office": 1.0,
  "office|bridget": 4.9,
  "bridget|office": 4.8,
  "office|aranzatxa": 3.9,
  "aranzatxa|office": 3.3,
  "bridget|aranzatxa": 2.3,
  "aranzatxa|bridget": 2.3,
  "aranzatxa|airbnb": 3.1,
  "airbnb|aranzatxa": 3.1,
  "office|zach": 0.1,
  "zach|office": 0.2,
  "mccoy|airbnb": 4.1,
  "airbnb|mccoy": 4.0,
  "mccoy|central": 4.9,
  "central|mccoy": 4.7,
  "malm|central": 4.0,
  "central|malm": 4.1,
  "malm|airbnb": 4.2,
  "airbnb|malm": 4.2,
  "beacon|airbnb": 3.0,
  "airbnb|beacon": 2.7,
  "beacon|beth": 0.5,
  "beth|beacon": 0.5,
  "central|airbnb": 0.9,
  "airbnb|central": 0.9,
  "bridget|airbnb": 4.5,
  "airbnb|bridget": 4.5,
};

export function placeKey(addressOrLabel: string): string {
  const s = addressOrLabel.toLowerCase();
  if (s.includes("bluff") || s === "office") return "office";
  if (s.includes("southridge")) return "southridge";
  if (s.includes("creek wood") || s.includes("creekwood") || s === "mccoy") return "mccoy";
  if (s.includes("hiawatha")) return "hiawatha";
  if (s.includes("3rd") || s.includes("terry") || s.includes("angie")) return "terry";
  if (s.includes("shady")) return "shady";
  if (s.includes("melrose")) return "melrose";
  if (s.includes("castle") || s === "malm") return "malm";
  if (s.includes("fenelon") || s.includes("cavanaugh")) return "cavanaugh";
  if (s.includes("beacon")) return "beacon";
  if (s.includes("barbaralee") || s.includes("fischer") || s.startsWith("beth")) return "beth";
  if (s.includes("carter") || s.includes("aranzatxa")) return "aranzatxa";
  if (s.includes("5th") || s.includes("airbnb") || s.includes("dubuque house")) return "airbnb";
  if (s.includes("central")) return "central";
  if (s.includes("caroline") || s.includes("bodine")) return "bridget";
  if (s.includes("locust") || s.includes("dungeon") || s.includes("meyers")) return "zach";
  return s;
}

export function cachedMiles(from: string, to: string): number | null {
  const miles = KNOWN_LEG_MILES[`${placeKey(from)}|${placeKey(to)}`];
  return miles == null ? null : miles;
}

type LatLon = { lat: number; lon: number };

async function geocode(query: string): Promise<LatLon | null> {
  const base = process.env.GEOCODER_URL;
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) return null;
  const data = (await res.json()) as Array<{ lat: string; lon: string }>;
  const hit = data[0];
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

async function googleMiles(from: string, to: string): Promise<number | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;
  const url = new URL("https://maps.googleapis.com/maps/api/distancematrix/json");
  url.searchParams.set("origins", from);
  url.searchParams.set("destinations", to);
  url.searchParams.set("units", "imperial");
  url.searchParams.set("key", key);
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    rows?: Array<{ elements?: Array<{ distance?: { value?: number } }> }>;
  };
  const meters = data.rows?.[0]?.elements?.[0]?.distance?.value;
  if (typeof meters !== "number") return null;
  return roundMiles(meters / 1609.344);
}

async function osrmMiles(from: string, to: string): Promise<number | null> {
  const base = process.env.OSRM_BASE_URL;
  if (!base) return null;
  const [a, b] = await Promise.all([geocode(from), geocode(to)]);
  if (!a || !b) return null;
  const root = base.replace(/\/$/, "");
  const url = `${root}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as { routes?: Array<{ distance?: number }> };
  const meters = data.routes?.[0]?.distance;
  if (typeof meters !== "number") return null;
  return roundMiles(meters / 1609.344);
}

/** Live miles for a pair the cache does not already know. Never throws. */
export async function liveMiles(from: string, to: string): Promise<number | null> {
  try {
    const google = await googleMiles(from, to);
    if (google != null) return google;
    return await osrmMiles(from, to);
  } catch {
    return null;
  }
}
