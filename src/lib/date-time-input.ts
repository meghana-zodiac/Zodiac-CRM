/** datetime-local inputs use the browser's local clock, never a UTC string. */
export function localDateTimeInput(raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
