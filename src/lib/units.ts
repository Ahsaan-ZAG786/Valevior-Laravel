// Weight is stored in grams and dimensions in millimetres; the admin edits them in the unit of choice.
export const WEIGHT_UNITS = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 } as const;
export const DIM_UNITS = { mm: 1, cm: 10, in: 25.4 } as const;
export type WeightUnit = keyof typeof WEIGHT_UNITS;
export type DimUnit = keyof typeof DIM_UNITS;
export const toGrams = (v: number | null | undefined, u: WeightUnit) => (v == null ? null : Math.round(v * WEIGHT_UNITS[u]));
export const fromGrams = (g: number | null, u: WeightUnit) => (g == null ? null : Math.round((g / WEIGHT_UNITS[u]) * 100) / 100);
export const toMm = (v: number | null | undefined, u: DimUnit) => (v == null ? null : Math.round(v * DIM_UNITS[u]));
export const fromMm = (m: number | null, u: DimUnit) => (m == null ? null : Math.round((m / DIM_UNITS[u]) * 100) / 100);
export const toPence = (s: string | null | undefined) => (s == null || s.trim() === "" ? null : Math.round(parseFloat(s) * 100));
export const penceToStr = (p: number | null | undefined) => (p == null ? "" : (p / 100).toFixed(2));
