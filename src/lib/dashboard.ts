import "server-only";
import type { OrderStatus } from "@prisma/client";
import { db } from "./db";
import { dayKey } from "./range";

const DAY = 86_400_000;
// "Sales" exclude cancelled and refunded orders.
const LIVE: OrderStatus[] = ["CANCELLED", "REFUNDED"];

export async function loadDashboard(start: Date, end: Date, days: number) {
  const inRange = { gte: start, lte: end };
  const [agg, byStatus, products, low, recent, best, daily, customers] = await Promise.all([
    db.order.aggregate({ where: { createdAt: inRange, status: { notIn: LIVE } }, _sum: { totalPence: true }, _count: { _all: true } }),
    db.order.groupBy({ by: ["status"], where: { createdAt: inRange }, _count: { _all: true } }),
    db.product.count(),
    db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*)::bigint AS n FROM "Variant" WHERE "trackStock" = true AND stock <= "lowStockAt"`,
    db.order.findMany({
      orderBy: { createdAt: "desc" }, take: 8,
      select: { id: true, number: true, email: true, status: true, paymentStatus: true, totalPence: true, createdAt: true },
    }),
    db.$queryRaw<{ title: string; sku: string; qty: number; revenue: bigint }[]>`
      SELECT oi.title, oi.sku, SUM(oi.quantity)::int AS qty, SUM(oi."pricePence" * oi.quantity)::bigint AS revenue
      FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
      WHERE o."createdAt" >= ${start} AND o."createdAt" <= ${end} AND o.status NOT IN ('CANCELLED','REFUNDED')
      GROUP BY oi.title, oi.sku ORDER BY qty DESC LIMIT 5`,
    db.$queryRaw<{ day: Date; total: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, SUM("totalPence")::bigint AS total
      FROM "Order" WHERE "createdAt" >= ${start} AND "createdAt" <= ${end} AND status NOT IN ('CANCELLED','REFUNDED')
      GROUP BY 1 ORDER BY 1`,
    db.customer.findMany({
      orderBy: { createdAt: "desc" }, take: 6,
      select: { id: true, email: true, firstName: true, lastName: true, createdAt: true, _count: { select: { orders: true } } },
    }),
  ]);

  const count = (...s: OrderStatus[]) => byStatus.filter((r) => s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
  const totals = new Map(daily.map((d) => [dayKey(new Date(d.day)), Number(d.total)]));
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY), k = dayKey(d);
    return { day: k, pence: totals.get(k) ?? 0 };
  });

  return {
    salesPence: agg._sum.totalPence ?? 0,
    orders: agg._count._all,
    pending: count("PENDING"),
    processing: count("CONFIRMED", "PROCESSING", "DISPATCHED"),
    completed: count("DELIVERED"),
    cancelled: count("CANCELLED"),
    products,
    lowStock: Number(low[0]?.n ?? 0),
    recent,
    best: best.map((b) => ({ ...b, revenue: Number(b.revenue) })),
    series,
    customers,
  };
}
