import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Attribution } from "@/components/Attribution";
import { CustomersPanel, ReviewsPanel, TicketsPanel } from "@/components/admin/MorePanels";
import { OrdersPanel } from "@/components/admin/OrdersPanel";
import { ProductsPanel } from "@/components/admin/ProductsPanel";
import { one, Pill, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { adminOverview, adminSyncNow } from "@/lib/admin.functions";
import { formatUsd } from "@/lib/catalog";
import { formatDate, formatDateTime } from "@/lib/format";
import { getAccount } from "@/lib/orders.functions";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "orders", label: "Orders" },
  { key: "products", label: "Products" },
  { key: "reviews", label: "Reviews" },
  { key: "support", label: "Support" },
  { key: "customers", label: "Customers" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const accountOptions = (userId: string) => queryOptions({ queryKey: ["account", userId], queryFn: () => getAccount(), staleTime: 60_000 });
const overviewOptions = queryOptions({ queryKey: ["admin", "overview"], queryFn: () => adminOverview() });

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { tab?: TabKey } => {
    const tab = TABS.find((t) => t.key === s["tab"])?.key;
    return tab && tab !== "overview" ? { tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Admin — Decors" },
      { name: "description", content: "Manage Decors orders, products, reviews and customers." },
      { property: "og:title", content: "Admin — Decors" },
      { property: "og:description", content: "Manage Decors orders, products, reviews and customers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context }) => {
    const account = await context.queryClient.ensureQueryData(accountOptions(context.userId));
    // The server checks the admin role again on every admin request; this only picks what to show.
    if (account.isAdmin) await context.queryClient.ensureQueryData(overviewOptions);
    return { isAdmin: account.isAdmin, email: account.profile?.email ?? null };
  },
  errorComponent: AdminError,
  notFoundComponent: () => <div className="mx-auto max-w-md px-4 py-20 text-center text-muted-foreground">Page not found.</div>,
  component: AdminPage,
});

function AdminError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-xl font-semibold">The admin page didn't load</h1>
      <p className="mt-2 text-sm text-muted-foreground">Please try again in a moment.</p>
      <Button
        className="mt-5"
        variant="glow"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function AdminPage() {
  const { isAdmin, email } = Route.useLoaderData();
  const { tab = "overview" } = Route.useSearch();

  if (!isAdmin) {
    return (
      <div className="page-enter mx-auto max-w-md px-4 py-20 text-center">
        <ShieldAlert className="mx-auto size-10 text-warning" />
        <h1 className="mt-4 text-2xl font-bold">No admin access</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {email ? `You're signed in as ${email}, which` : "This account"} isn't an admin account. Sign out and sign in with the admin account to manage the shop.
        </p>
        <Button asChild variant="glow" className="mt-6">
          <Link to="/">Back to the shop</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">Admin</h1>
      <p className="mt-1 text-sm text-muted-foreground">Payments and delivery are in test mode — no real money moves.</p>
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-border pb-px" aria-label="Admin sections">
        {TABS.map((t) => (
          <Link
            key={t.key}
            to="/admin"
            search={t.key === "overview" ? {} : { tab: t.key }}
            aria-current={tab === t.key ? "page" : undefined}
            className={`shrink-0 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        {tab === "overview" && <Overview />}
        {tab === "orders" && <OrdersPanel />}
        {tab === "products" && <ProductsPanel />}
        {tab === "reviews" && <ReviewsPanel />}
        {tab === "support" && <TicketsPanel />}
        {tab === "customers" && <CustomersPanel />}
      </div>
    </div>
  );
}

function Overview() {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(overviewOptions);
  const sync = useServerFn(adminSyncNow);
  const refresh = useMutation({
    mutationFn: () => sync(),
    onSuccess: async () => {
      toast.success("Catalogue refresh finished.");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => toast.error("The catalogue couldn't be refreshed."),
  });
  const t = data.totals;
  const stats = [
    { label: "Revenue", value: formatUsd(t.revenue) },
    { label: "Orders", value: String(t.orders) },
    { label: "In progress", value: String(t.pending) },
    { label: "Completed", value: String(t.completed) },
    { label: "Failed / refunded", value: String(t.failed) },
    { label: "Customers", value: String(t.customers) },
    { label: "Live products", value: String(t.apiProducts) },
    { label: "Your products", value: String(t.manualProducts) },
  ];
  const peak = Math.max(1, ...data.days.map((d) => d.revenue));

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="glass rounded-2xl p-4">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 truncate text-2xl font-bold">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass rounded-2xl p-5">
          <h2 className="font-semibold">Revenue, last 14 days</h2>
          <div className="mt-4 flex h-40 items-end gap-1.5" role="img" aria-label="Daily revenue for the last 14 days">
            {data.days.map((d) => (
              <div key={d.day} className="flex h-full flex-1 items-end" title={`${formatDate(d.day)}: ${formatUsd(d.revenue)}, ${d.orders} orders`}>
                <div className="w-full rounded-t bg-gradient-primary" style={{ height: `${Math.max(3, (d.revenue / peak) * 100)}%`, opacity: d.revenue > 0 ? 1 : 0.25 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>{formatDate(data.days[0]?.day)}</span>
            <span>{formatDate(data.days.at(-1)?.day)}</span>
          </div>
        </section>

        <section className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Recent orders</h2>
            <Link to="/admin" search={{ tab: "orders" }} className="text-sm font-medium text-primary-glow underline-offset-4 hover:underline">
              View all
            </Link>
          </div>
          {data.recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {data.recent.map((o) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{o.order_number}</span>
                      <StatusBadge status={o.status} />
                      {one(o.payments)?.is_test && <Pill tone="warn">Test</Pill>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{o.email}</span>
                  </span>
                  <span className="font-semibold">{formatUsd(Number(o.total_usd))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Live catalogue</h2>
            <Attribution className="mt-1" />
          </div>
          <Button variant="outline" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
            <RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
            {refresh.isPending ? "Refreshing…" : "Refresh now"}
          </Button>
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">Last updated</dt>
            <dd>{formatDateTime(data.sync?.last_success_at)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last checked</dt>
            <dd>{formatDateTime(data.sync?.last_checked_at)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Items in shop</dt>
            <dd>{data.sync?.item_count ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Past shops</dt>
            <dd>{data.historyKeyConfigured ? "Connected" : "Needs an itemshop.gg key"}</dd>
          </div>
        </dl>
        {data.sync?.last_error && <p className="mt-3 text-sm text-warning">Last problem: {data.sync.last_error}</p>}
        {data.syncLog.length > 0 && (
          <ul className="mt-4 divide-y divide-border text-sm">
            {data.syncLog.map((l) => (
              <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                <span className="min-w-0 truncate text-muted-foreground">
                  <span className="font-medium capitalize text-foreground">{l.outcome.replace(/_/g, " ")}</span>
                  {l.item_count != null && ` · ${l.item_count} items`}
                  {l.message && ` · ${l.message}`}
                </span>
                <span className="text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
