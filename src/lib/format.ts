// Currency is GBP for now; it becomes a Store Setting in a later stage.
const gbpFmt = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const gbp = (pence: number) => gbpFmt.format(pence / 100);
export const num = (n: number) => new Intl.NumberFormat("en-GB").format(n);
export const dateTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(d);
export const dateOnly = (d: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(d);
