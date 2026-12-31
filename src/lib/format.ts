const asDate = (value: string) => new Date(value.length === 10 ? `${value}T00:00` : value);
export const formatDate = (value: string) => asDate(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const formatDateTime = (value: string) =>
  asDate(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function formatAgo(value: string, now: Date) {
  const mins = Math.max(0, Math.floor((now.getTime() - Date.parse(value)) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 120) return `${mins} min ago`;
  if (mins < 2880) return `${Math.floor(mins / 60)} hours ago`;
  return `${Math.floor(mins / 1440)} days ago`;
}

/** ISO time to the value a datetime-local input expects, and back. */
export function toInputValue(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
export const fromInputValue = (value: string) => (value ? new Date(value).toISOString() : null);
