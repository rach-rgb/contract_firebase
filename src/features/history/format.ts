const parse = (date: string) => new Date(`${date}T00:00:00`);

/** "Nov 12" */
export const shortDate = (date: string) =>
  parse(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "November 2026" */
export const monthLabel = (date: string) =>
  parse(date).toLocaleDateString("en-US", { month: "long", year: "numeric" });
