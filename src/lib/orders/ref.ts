// Shared by server and client code.
export const orderRef = (n: number) => `#${1000 + n}`;
export const refToNumber = (s: string) => { const d = parseInt(s.replace(/\D/g, ""), 10); return Number.isFinite(d) ? d - 1000 : NaN; };

export const STATUS_LABEL: Record<string, string> = { PENDING: "Pending", CONFIRMED: "Confirmed", PROCESSING: "Processing", DISPATCHED: "Dispatched", DELIVERED: "Delivered", CANCELLED: "Cancelled", REFUNDED: "Refunded" };
export const PAY_LABEL: Record<string, string> = { UNPAID: "Unpaid", PAID: "Paid", PARTIALLY_REFUNDED: "Part refunded", REFUNDED: "Refunded", FAILED: "Failed" };
export const FUL_LABEL: Record<string, string> = { UNFULFILLED: "Unfulfilled", FULFILLED: "Fulfilled" };

/** Statuses an admin can move an order to directly. Cancel and refund have their own actions because they also move stock and money records. */
export const NEXT_STATUS: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "PROCESSING"],
  CONFIRMED: ["PROCESSING", "DISPATCHED"],
  PROCESSING: ["DISPATCHED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
};
export const CAN_CANCEL = ["PENDING", "CONFIRMED", "PROCESSING"];
export const CAN_REFUND = ["CONFIRMED", "PROCESSING", "DISPATCHED", "DELIVERED"];
export const TERMINAL = ["CANCELLED", "REFUNDED"];
