import { type DB, compareDocumentDates, today } from "./types";
import {
  activeDocs,
  balance,
  due,
  isOrder,
  linesOf,
  metrics,
  orderRemaining,
  stock,
  totalCapital,
} from "./domain";

const day = 86400000;
const stamp = (date: string) => Date.parse(`${date}T12:00:00Z`);
const shift = (date: string, days: number) =>
  new Date(stamp(date) + days * day).toISOString().slice(0, 10);

export function dashboardData(
  db: DB,
  from: string,
  to: string,
  slowDays: number,
) {
  const now = today();
  const asOf = to < now ? to : now;
  const days = Math.max(1, Math.round((stamp(to) - stamp(from)) / day) + 1);
  const previousFrom = shift(from, -days);
  const previousTo = shift(from, -1);
  const current = metrics(db, from, to);
  const previous =
    from > "2000-01-01" ? metrics(db, previousFrom, previousTo) : null;
  const active = activeDocs(db);
  const period = active.filter((d) => d.date >= from && d.date <= to);
  const dated = {
    ...db,
    documents: db.documents.filter((d) => d.date <= asOf),
    payments: db.payments.filter((p) => p.date <= asOf),
  };
  const customers = db.parties
    .filter((p) => p.kind === "customer")
    .map((party) => {
      const invoices = activeDocs(dated)
        .filter(
          (d) =>
            d.kind === "sale" && d.partyId === party.id && due(dated, d.id) > 0,
        )
        .sort(compareDocumentDates);
      return {
        ...party,
        outstanding: Math.max(0, balance(db, party.id, asOf)),
        oldestDays: invoices.length
          ? Math.max(
              0,
              Math.floor((stamp(asOf) - stamp(invoices[0].date)) / day),
            )
          : null,
      };
    })
    .filter((p) => p.outstanding > 0)
    .sort(
      (a, b) => b.outstanding - a.outstanding || a.code.localeCompare(b.code),
    );
  const receivables = customers.reduce((sum, p) => sum + p.outstanding, 0);
  const payable = db.parties
    .filter((p) => p.kind === "supplier")
    .reduce((sum, p) => sum + Math.max(0, balance(db, p.id, asOf)), 0);
  const lastSales = new Map<string, string>();
  const firstReceipts = new Map<string, string>();
  for (const doc of active.filter(
    (d) => d.date <= now && ["sale", "purchase"].includes(d.kind),
  )) {
    for (const line of linesOf(db, doc.id)) {
      if (doc.kind === "sale" && doc.date > (lastSales.get(line.itemId) || ""))
        lastSales.set(line.itemId, doc.date);
      if (
        doc.kind === "purchase" &&
        doc.date < (firstReceipts.get(line.itemId) || "9999-12-31")
      )
        firstReceipts.set(line.itemId, doc.date);
    }
  }
  const inventory = db.items.map((item) => {
    const holding = stock(db, item.id, now);
    const lastSale = lastSales.get(item.id);
    const reference = lastSale || firstReceipts.get(item.id);
    const idleDays = reference
      ? Math.max(0, Math.floor((stamp(now) - stamp(reference)) / day))
      : null;
    return { ...item, ...holding, lastSale, idleDays };
  });
  const inventoryValue = inventory.reduce((sum, i) => sum + i.value, 0);
  const slow = inventory
    .filter((i) => i.qty > 0 && i.idleDays !== null && i.idleDays >= slowDays)
    .sort((a, b) => b.value - a.value || (b.idleDays || 0) - (a.idleDays || 0));
  const slowValue = slow.reduce((sum, i) => sum + i.value, 0);
  const unknownValue = inventory
    .filter((i) => i.qty > 0 && i.idleDays === null)
    .reduce((sum, i) => sum + i.value, 0);
  const low = inventory
    .filter((i) => i.active && i.qty <= i.minStock)
    .sort((a, b) => a.qty - b.qty);
  const orders = active.filter(
    (d) => isOrder(d.kind) && d.date <= now && orderRemaining(db, d) > 0,
  );
  const products = new Map<
    string,
    {
      id: string;
      name: string;
      unit: string;
      revenue: number;
      profit: number;
      qty: number;
    }
  >();
  const buyers = new Map<
    string,
    { id: string; name: string; revenue: number; count: number }
  >();
  for (const doc of period.filter((d) =>
    ["sale", "sale_return"].includes(d.kind),
  )) {
    const sign = doc.kind === "sale" ? 1 : -1;
    const buyer = buyers.get(doc.partyId) || {
      id: doc.partyId,
      name: doc.partyName,
      revenue: 0,
      count: 0,
    };
    buyer.revenue += sign * doc.total;
    buyer.count += doc.kind === "sale" ? 1 : 0;
    buyers.set(doc.partyId, buyer);
    for (const line of linesOf(db, doc.id)) {
      const product = products.get(line.itemId) || {
        id: line.itemId,
        name: line.name,
        unit: line.unit,
        revenue: 0,
        profit: 0,
        qty: 0,
      };
      product.revenue += sign * line.total;
      product.profit += sign * (line.total - line.cost);
      product.qty += sign * line.qty;
      products.set(line.itemId, product);
    }
  }
  const bins = Math.min(7, days);
  const chart = Array.from({ length: bins }, (_, i) => {
    const start = shift(from, Math.floor((days * i) / bins));
    const end = shift(from, Math.floor((days * (i + 1)) / bins) - 1);
    return { start, end, ...metrics(db, start, end) };
  });
  return {
    now,
    asOf,
    current,
    previous,
    previousFrom,
    previousTo,
    chart,
    inventoryValue,
    slowValue,
    unknownValue,
    slow,
    low,
    customers,
    receivables,
    payable,
    orders,
    historicalCapital: totalCapital(db),
    products: [...products.values()],
    buyers: [...buyers.values()].sort((a, b) => b.revenue - a.revenue),
    recent: period
      .filter((d) => d.kind === "sale")
      .sort((a, b) => compareDocumentDates(b, a))
      .slice(0, 5),
  };
}
