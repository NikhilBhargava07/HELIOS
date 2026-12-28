/** Presentation helpers. Null means "not measured yet", which is not the same as zero. */

export const DASH = "\u2014";

export function currency(value: number | null): string {
  if (value === null) {
    return DASH;
  }
  const sign = value < 0 ? "-" : value > 0 ? "+" : "";
  return `${sign}$${Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function percent(value: number | null, digits = 1): string {
  return value === null ? DASH : `${value.toFixed(digits)}%`;
}

/** A 0-1 ratio rendered as a percentage. */
export function ratioAsPercent(value: number | null, digits = 0): string {
  return value === null ? DASH : `${(value * 100).toFixed(digits)}%`;
}

export function shortDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime())
    ? DASH
    : parsed.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** "candidate_working_so_far" -> "Candidate working so far" */
export function humanize(token: string): string {
  const spaced = token.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
