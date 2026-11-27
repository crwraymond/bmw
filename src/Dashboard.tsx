import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  Plus,
  PackageOpen,
  Wallet,
  ShoppingBag,
  TrendingUp,
  ReceiptText,
  CircleCheck,
  CircleAlert,
} from "lucide-react";
import { type DB, type Kind, money, qty, dateLabel } from "./types";
import { dashboardData } from "./dashboardData";
import { Table } from "./ui";
import "./Dashboard.css";

function Change({
  value,
  previous,
}: {
  value: number;
  previous: number | undefined;
}) {
  if (previous === undefined || previous === 0)
    return <small className="db-comparison">Belum ada pembanding</small>;
  const change = ((value - previous) / Math.abs(previous)) * 100;
  const Icon = change < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <small
      className={`db-comparison ${change < 0 ? "db-negative" : change > 0 ? "db-positive" : ""}`}
    >
      <Icon size={14} aria-hidden="true" />
      {change > 0 ? "+" : ""}
      {change.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%{" "}
      <span>dari periode sebelumnya</span>
    </small>
  );
}

type Data = ReturnType<typeof dashboardData>;
const compact = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
function Trend({ data }: { data: Data }) {
  const series = [
    { key: "revenue", label: "Penjualan bersih", className: "db-revenue" },
    { key: "profit", label: "Laba kotor", className: "db-profit" },
    { key: "received", label: "Pembayaran diterima", className: "db-received" },
  ] as const;
  const values = data.chart.flatMap((p) => series.map((s) => p[s.key]));
  const max = Math.max(1, ...values),
    min = Math.min(0, ...values);
  const x = (i: number) => 72 + (i * 660) / Math.max(1, data.chart.length - 1);
  const y = (n: number) => 24 + ((max - n) / (max - min)) * 224;
  const populated = values.some((v) => v !== 0);
  return (
    <>
      <div className="db-chart-legend">
        {series.map((s) => (
          <span key={s.key}>
            <i className={s.className} />
            {s.label}
          </span>
        ))}
      </div>
      {populated ? (
        <div className="db-chart">
          <svg
            viewBox="0 0 764 280"
            role="img"
            aria-label="Tren penjualan bersih, laba kotor, dan pembayaran diterima pada periode terpilih"
          >
            {[max, (max + min) / 2, min].map((v, i) => (
              <g key={i}>
                <line
                  x1="70"
                  x2="736"
                  y1={y(v)}
                  y2={y(v)}
                  className="db-grid-line"
                />
                <text x="60" y={y(v) + 4} textAnchor="end">
                  {compact(v)}
                </text>
              </g>
            ))}
            {min < 0 && (
              <line
                x1="70"
                x2="736"
                y1={y(0)}
                y2={y(0)}
                className="db-zero-line"
              />
            )}
            {series.map((s) => (
              <g key={s.key} className={s.className}>
                <path
                  d={data.chart
                    .map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[s.key])}`)
                    .join(" ")}
                />
                {data.chart.map((p, i) => (
                  <circle key={i} cx={x(i)} cy={y(p[s.key])} r="3.5">
                    <title>
                      {dateLabel(p.start)} — {dateLabel(p.end)}: {s.label}{" "}
                      {money(p[s.key])}
                    </title>
                  </circle>
                ))}
              </g>
            ))}
            {data.chart.map((p, i) => (
              <text key={i} x={x(i)} y="273" textAnchor="middle">
                {new Date(`${p.start}T12:00:00`).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                })}
              </text>
            ))}
          </svg>
        </div>
      ) : (
        <p className="db-empty">
          Grafik akan terisi setelah ada transaksi pada periode ini.
        </p>
      )}
      <details className="db-chart-details">
        <summary>Lihat angka per rentang</summary>
        <Table headers={["Rentang", ...series.map((s) => s.label)]}>
          {data.chart.map((p) => (
            <tr key={p.start}>
              <td>
                {dateLabel(p.start)} — {dateLabel(p.end)}
              </td>
              {series.map((s) => (
                <td key={s.key}>{money(p[s.key])}</td>
              ))}
            </tr>
          ))}
        </Table>
      </details>
      <p className="db-note">
        Pembayaran bisa berasal dari nota periode lain. Laba yang ditampilkan
        adalah laba kotor.
      </p>
    </>
  );
}

export function Dashboard({
  db,
  from,
  to,
  onNew,
  onGo,
  onReport,
}: {
  db: DB;
  from: string;
  to: string;
  onNew: (kind: Kind) => void;
  onGo: (page: string) => void;
  onReport: (report: string) => void;
}) {
  const [slowDays, setSlowDays] = useState(30);
  const [ranking, setRanking] = useState<"profit" | "revenue">("profit");
  const data = useMemo(
    () => dashboardData(db, from, to, slowDays),
    [db, from, to, slowDays],
  );
  const m = data.current;
  const products = [...data.products]
    .sort((a, b) => b[ranking] - a[ranking])
    .slice(0, 5);
  const percent =
    data.inventoryValue > 0 ? (data.slowValue / data.inventoryValue) * 100 : 0;
  const unknownPercent =
    data.inventoryValue > 0
      ? (data.unknownValue / data.inventoryValue) * 100
      : 0;
  const oldCustomers = data.customers.filter((p) => (p.oldestDays || 0) >= 30);
  const customerOrders = data.orders.filter(
    (d) => d.kind === "customer_order",
  ).length;
  const supplierOrders = data.orders.filter(
    (d) => d.kind === "supplier_order",
  ).length;
  const actions = [
    {
      count: data.low.length,
      title: "Barang mencapai batas stok",
      detail: "Periksa persediaan sebelum menerima pesanan.",
      page: "items",
      action: "Lihat stok",
    },
    {
      count: oldCustomers.length,
      title: "Customer dengan nota terbuka ≥30 hari",
      detail: `Sampai ${dateLabel(data.asOf)}. Umur dihitung dari tanggal nota.`,
      page: "payments",
      action: "Buka pelunasan",
    },
    {
      count: customerOrders,
      title: "Order customer belum selesai",
      detail: "Masih ada barang yang belum dipenuhi.",
      page: "customer_order",
      action: "Lihat order customer",
    },
    {
      count: supplierOrders,
      title: "Order pembelian belum selesai",
      detail: "Masih ada barang yang belum diterima.",
      page: "supplier_order",
      action: "Lihat order pembelian",
    },
  ].filter((a) => a.count > 0);
  return (
    <div className="shop-dashboard">
      <div className="db-welcome">
        <div>
          <h2>Penjualan dan modal toko</h2>
          <p>
            {dateLabel(from)} — {dateLabel(to)}
          </p>
        </div>
        <div className="actions">
          <button onClick={() => onNew("purchase")}>
            <Plus size={17} />
            Pembelian baru
          </button>
          <button className="primary" onClick={() => onNew("sale")}>
            <Plus size={17} />
            Penjualan baru
          </button>
        </div>
      </div>
      {!db.items.length && (
        <section className="db-setup">
          <PackageOpen size={26} />
          <div>
            <h3>Mulai dari barang pertama</h3>
            <p>
              Lengkapi profil, tambahkan barang dan customer, lalu catat
              pembelian.
            </p>
          </div>
          <button onClick={() => onGo("items")}>
            Tambah barang
            <ArrowRight size={16} />
          </button>
        </section>
      )}
      <div className="db-metrics">
        {[
          {
            label: "Total penjualan",
            value: money(m.revenue),
            note: "Bersih setelah retur",
            raw: m.revenue,
            previous: data.previous?.revenue,
            icon: ShoppingBag,
            go: () => onReport("sale"),
          },
          {
            label: "Total keuntungan",
            value: money(m.profit),
            note: "Laba kotor setelah HPP",
            raw: m.profit,
            previous: data.previous?.profit,
            icon: TrendingUp,
            go: () => onReport("profit"),
          },
          {
            label: "Jumlah transaksi",
            value: qty(m.count),
            note: "Nota penjualan final",
            raw: m.count,
            previous: data.previous?.count,
            icon: ReceiptText,
            go: () => onGo("sale"),
          },
          {
            label: "Rata-rata penjualan",
            value: money(m.average),
            note: "Per nota sebelum retur terpisah",
            raw: m.average,
            previous: data.previous?.average,
            icon: Wallet,
            go: () => onGo("sale"),
          },
        ].map(({ label, value, note, raw, previous, icon: Icon, go }) => (
          <button className="db-metric" key={label} onClick={go}>
            <span>
              {label}
              <Icon size={18} aria-hidden="true" />
            </span>
            <strong>{value}</strong>
            <span className="db-metric-note">{note}</span>
            <Change value={raw} previous={previous} />
          </button>
        ))}
      </div>
      {data.previous && (
        <p className="db-period-note">
          Pembanding {dateLabel(data.previousFrom)} —{" "}
          {dateLabel(data.previousTo)}; jumlah hari sama.
        </p>
      )}
      <div className="db-main-grid">
        <section className="db-panel db-trend">
          <div className="db-heading">
            <div>
              <h3>Penjualan, laba, dan uang masuk</h3>
              <p>Lihat hasil penjualan dan pembayaran yang diterima.</p>
            </div>
          </div>
          <Trend data={data} />
        </section>
        <section className="db-panel db-actions">
          <div className="db-heading">
            <div>
              <h3>Perlu tindakan</h3>
              <p>Stok dan order terkini; tagihan mengikuti tanggal akhir.</p>
            </div>
            <CircleAlert size={20} aria-hidden="true" />
          </div>
          {actions.length ? (
            <div className="db-action-list">
              {actions.map((a) => (
                <button key={a.page} onClick={() => onGo(a.page)}>
                  <b>{a.count}</b>
                  <span>
                    <strong>{a.title}</strong>
                    <small>{a.detail}</small>
                    <em>{a.action}</em>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : (
            <div className="db-clear">
              <CircleCheck size={30} />
              <strong>Tidak ada prioritas terbuka</strong>
              <p>
                Stok berada di atas batas minimum, tanpa order tertunda atau
                nota terbuka ≥30 hari.
              </p>
            </div>
          )}
        </section>
      </div>
      <div className="db-money-grid">
        <section className="db-panel db-inventory">
          <div className="db-heading">
            <div>
              <h3>Modal dalam barang</h3>
              <p>Nilai stok berdasarkan HPP per {dateLabel(data.now)}.</p>
            </div>
            <PackageOpen size={21} aria-hidden="true" />
          </div>
          <div className="db-stock-numbers">
            <button onClick={() => onReport("stock")}>
              <span>Modal stok tersisa</span>
              <strong>{money(data.inventoryValue)}</strong>
              <small>
                Lihat rincian stok
                <ArrowRight size={14} />
              </small>
            </button>
            <button onClick={() => onGo("purchase")}>
              <span>Total modal</span>
              <b>{money(data.historicalCapital)}</b>
              <small>Stok awal + pembelian bersih · semua waktu</small>
            </button>
          </div>
          <div className="db-capital-breakdown">
            <div className="db-capital-label">
              <strong>
                {percent.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
                modal stok tanpa penjualan ≥{slowDays} hari
              </strong>
              <label>
                Lihat
                <select
                  aria-label="Batas barang lambat terjual"
                  value={slowDays}
                  onChange={(e) => setSlowDays(Number(e.target.value))}
                >
                  {[30, 60, 90].map((n) => (
                    <option value={n} key={n}>
                      {n} hari
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div
              className="db-capital-track"
              role="img"
              aria-label={`Nilai stok ${money(data.inventoryValue)}; tanpa penjualan ${slowDays} hari ${money(data.slowValue)}; riwayat belum cukup ${money(data.unknownValue)}`}
            >
              <span
                className="db-capital-slow"
                style={{ width: `${percent}%` }}
              />
              <span
                className="db-capital-unknown"
                style={{ width: `${unknownPercent}%` }}
              />
              <span className="db-capital-rest" style={{ flex: 1 }} />
            </div>
            <div className="db-capital-key">
              <span>
                <i className="db-capital-slow" />
                Tanpa penjualan ≥{slowDays} hari <b>{money(data.slowValue)}</b>
              </span>
              <span>
                <i className="db-capital-rest" />
                Stok lainnya{" "}
                <b>
                  {money(
                    data.inventoryValue - data.slowValue - data.unknownValue,
                  )}
                </b>
              </span>
              {data.unknownValue > 0 && (
                <span>
                  <i className="db-capital-unknown" />
                  Riwayat belum cukup <b>{money(data.unknownValue)}</b>
                </span>
              )}
            </div>
          </div>
        </section>
        <section className="db-panel db-debts">
          <div className="db-heading">
            <div>
              <h3>Tagihan customer</h3>
              <p>Saldo sampai {dateLabel(data.asOf)}.</p>
            </div>
            <button className="db-link" onClick={() => onGo("payments")}>
              Pelunasan
              <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="db-debt-total">
            <span>Total piutang customer</span>
            <strong>{money(data.receivables)}</strong>
            <small>
              {data.customers.length} customer memiliki sisa tagihan
            </small>
          </div>
          {data.customers.length ? (
            <div className="db-debt-list">
              {data.customers.slice(0, 5).map((p) => (
                <div key={p.id}>
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {p.oldestDays === null
                        ? "Saldo tanpa nota terbuka"
                        : `Nota terbuka tertua ${p.oldestDays} hari`}
                      {p.deleted ? " · Customer dihapus" : ""}
                    </small>
                  </div>
                  <b>{money(p.outstanding)}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="db-empty">
              Tidak ada sisa tagihan customer pada tanggal ini.
            </p>
          )}
          <div className="db-debt-footer">
            <span>Hutang pembelian</span>
            <button className="db-link" onClick={() => onReport("payable")}>
              {money(data.payable)}
              <ArrowUpRight size={15} />
            </button>
          </div>
          <p className="db-note">
            Saldo mencakup saldo awal. Umur nota bukan keterlambatan jatuh
            tempo. Saldo kredit antar-customer tidak saling mengurangi.
          </p>
        </section>
      </div>
      <section className="db-panel db-slow-stock">
        <div className="db-heading">
          <div>
            <h3>Barang lambat terjual</h3>
            <p>
              Stok tanpa penjualan ≥{slowDays} hari, diurutkan dari nilai stok
              terbesar.
            </p>
          </div>
          <button className="db-link" onClick={() => onReport("stock")}>
            Lihat stok lengkap
            <ArrowRight size={15} />
          </button>
        </div>
        {data.slow.length ? (
          <Table headers={["Barang lambat terjual", "Stok", "Nilai stok"]}>
            {data.slow.slice(0, 5).map((i) => (
              <tr key={i.id}>
                <td>
                  <strong>{i.name}</strong>
                  <small>
                    {i.code} ·{" "}
                    {i.lastSale
                      ? `Terakhir terjual ${dateLabel(i.lastSale)}`
                      : `Belum terjual sejak pembelian pertama`}{" "}
                    · {i.idleDays} hari
                  </small>
                </td>
                <td>
                  {qty(i.qty)} {i.unit}
                </td>
                <td>{money(i.value)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="db-empty">
            Tidak ada stok dengan riwayat tanpa penjualan ≥{slowDays} hari.
          </p>
        )}
        <p className="db-note">
          Umur mengikuti penjualan terakhir, atau pembelian pertama jika belum
          pernah terjual. Stok awal tanpa tanggal riwayat tidak dianggap barang
          lama.
        </p>
      </section>
      <div className="db-equal-grid">
        <section className="db-panel">
          <div className="db-heading">
            <div>
              <h3>Produk unggulan</h3>
              <p>Mengikuti periode dan memperhitungkan retur.</p>
            </div>
            <select
              aria-label="Peringkat produk"
              value={ranking}
              onChange={(e) => setRanking(e.target.value as typeof ranking)}
            >
              <option value="profit">Laba terbesar</option>
              <option value="revenue">Penjualan terbesar</option>
            </select>
          </div>
          <div className="db-ranking">
            {products.length ? (
              products.map((p, i) => (
                <div key={p.id}>
                  <span>{i + 1}</span>
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {qty(p.qty)} {p.unit} bersih
                    </small>
                  </div>
                  <b className={p[ranking] < 0 ? "db-negative" : ""}>
                    {money(p[ranking])}
                  </b>
                </div>
              ))
            ) : (
              <p className="db-empty">
                Peringkat akan muncul setelah ada penjualan pada periode ini.
              </p>
            )}
          </div>
          <button className="db-section-link" onClick={() => onReport("sold")}>
            Lihat laporan per barang
            <ArrowRight size={16} />
          </button>
        </section>
        <section className="db-panel">
          <div className="db-heading">
            <div>
              <h3>Customer dengan pembelian terbesar</h3>
              <p>Nilai penjualan bersih pada periode ini.</p>
            </div>
          </div>
          <div className="db-ranking">
            {data.buyers.length ? (
              data.buyers.slice(0, 5).map((p, i) => (
                <div key={p.id}>
                  <span>{i + 1}</span>
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.count} nota penjualan</small>
                  </div>
                  <b>{money(p.revenue)}</b>
                </div>
              ))
            ) : (
              <p className="db-empty">
                Customer akan muncul setelah ada penjualan pada periode ini.
              </p>
            )}
          </div>
          <button className="db-section-link" onClick={() => onReport("sale")}>
            Lihat laporan penjualan
            <ArrowRight size={16} />
          </button>
        </section>
      </div>
      <section className="db-panel db-recent">
        <div className="db-heading">
          <div>
            <h3>Transaksi terbaru</h3>
            <p>Diurutkan berdasarkan tanggal penjualan.</p>
          </div>
          <button className="db-link" onClick={() => onGo("sale")}>
            Lihat semua
            <ArrowRight size={15} />
          </button>
        </div>
        {data.recent.length ? (
          <Table headers={["Nota", "Customer", "Tanggal", "Total"]}>
            {data.recent.map((d) => (
              <tr key={d.id}>
                <td>
                  <strong>{d.number}</strong>
                </td>
                <td>{d.partyName}</td>
                <td>{dateLabel(d.date)}</td>
                <td>{money(d.total)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="db-empty">
            Belum ada penjualan pada periode ini. Buat penjualan baru atau ubah
            periode.
          </p>
        )}
      </section>
    </div>
  );
}
