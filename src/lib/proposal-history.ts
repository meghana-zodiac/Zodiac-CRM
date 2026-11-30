export function proposalDates(notes: string) {
  const dates = new Set<string>();
  for (const clause of notes.split(/[\n;]+/)) {
    if (/(^|\s)(no|not|never)\s+(a\s+)?proposal/i.test(clause)) continue;
    const re =
      /\bproposal\s+(?:has\s+been\s+)?(?:sent|shared)\s+(?:(?:as\s+on|on|dated)\s+)?(\d{1,2})[./-](\d{1,2})[./-](\d{4})/gi;
    for (const m of clause.matchAll(re)) {
      const day = Number(m[1]),
        month = Number(m[2]),
        year = Number(m[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      )
        dates.add(date.toISOString().slice(0, 10));
    }
  }
  return [...dates].sort();
}
export function proposalNeedsReview(notes: string) {
  return notes
    .split(/[\n;]+/)
    .some(
      (c) =>
        /\bproposal\s+(?:has\s+been\s+)?(?:sent|shared)\b/i.test(c) &&
        !/(^|\s)(no|not|never)\s+(a\s+)?proposal/i.test(c) &&
        !proposalDates(c).length,
    );
}
