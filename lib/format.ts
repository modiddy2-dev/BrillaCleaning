export function formatMoney(value: number): string {
  const cents = Math.round(Math.abs(value) * 100) % 100 !== 0;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function formatTeam(team: string[]): string {
  if (team.length <= 1) return team[0] ?? "";
  if (team.length === 2) return `${team[0]} & ${team[1]}`;
  return `${team.slice(0, -1).join(", ")} & ${team[team.length - 1]}`;
}

export function formatHours(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100);
}
