/** Dates are ISO days, such as 2026-12-23. */

export const today = () => process.env.THROWLIST_DATE ?? new Date().toISOString().slice(0, 10);

/** Whole days from one date to a later one. @param {string} from @param {string} to */
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** @param {string | null | undefined} a @param {string | null | undefined} b */
export const minDate = (a, b) => (!a ? b : !b ? a : a < b ? a : b);

/** @param {string | null | undefined} a @param {string | null | undefined} b */
export const maxDate = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
