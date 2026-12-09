import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleCheck, Clock, Copy, TimerOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { one } from "@/components/admin/ui";
import { fieldClass, Page, pageHead, PageError } from "@/components/Page";
import { StatusTimeline } from "@/components/StatusTimeline";
import { Button } from "@/components/ui/button";
import { formatUsd, orderStatusLabel } from "@/lib/catalog";
import { formatDateTime } from "@/lib/format";
import { getOrder, simulatePayment, submitTxReference } from "@/lib/orders.functions";

const orderQuery = (orderId: string) => queryOptions({ queryKey: ["orders", orderId], queryFn: () => getOrder({ data: { orderId } }) });

export const Route = createFileRoute("/_authenticated/orders/$orderId")({
  head: () => pageHead("Order status — Decors", "Follow your Decors order from payment to delivery.", true),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(orderQuery(params.orderId)),
  errorComponent: () => <PageError message="This order couldn't be loaded. Please try again." />,
  notFoundComponent: () => <PageError message="Order not found." />,
  component: OrderPage,
});

function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(until).getTime() - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [until]);
  if (left == null) return null;
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return <span className="font-mono font-semibold">{left === 0 ? "expired" : `${m}:${String(s).padStart(2, "0")}`}</span>;
}

function OrderPage() {
  const { orderId } = Route.useParams();
  const { data } = useSuspenseQuery(orderQuery(orderId));
  const queryClient = useQueryClient();
  const simulate = useServerFn(simulatePayment);
  const sendReference = useServerFn(submitTxReference);
  const [reference, setReference] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["orders"] });

  const pay = useMutation({
    mutationFn: (outcome: "confirmed" | "expired") => simulate({ data: { orderId, outcome } }),
    onSuccess: async (r) => {
      if (!r.ok) toast.error(r.error);
      await refresh();
    },
    onError: () => toast.error("That didn't work. Please try again."),
  });
  const saveRef = useMutation({
    mutationFn: () => sendReference({ data: { orderId, reference } }),
    onSuccess: async (r) => {
      if (r.ok) toast.success("Transaction reference saved.");
      else toast.error(r.error);
      await refresh();
    },
    onError: () => toast.error("That didn't work. Please try again."),
  });

  const order = data.order;
  if (!order) {
    return (
      <Page title="Order not found">
        <Button asChild variant="glow">
          <Link to="/account">Go to my account</Link>
        </Button>
      </Page>
    );
  }
  const payment = one(order.payments);
  const records = [...(order.fulfillment_records ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <Page title={`Order ${order.order_number}`} intro={`Placed ${formatDateTime(order.created_at)} · ${orderStatusLabel(order.status)}`}>
      <StatusTimeline status={order.status} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          {payment?.status === "pending" && (
            <section className="glass space-y-5 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Clock className="size-5 text-warning" /> Payment pending
                </h2>
                <p className="text-sm text-muted-foreground">
                  Time left: <Countdown until={payment.expires_at} />
                </p>
              </div>
              {payment.is_test && (
                <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                  Test mode — this address is not real. Do not send any funds.
                </p>
              )}
              <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
                <div className="qr-placeholder flex size-40 items-center justify-center rounded-xl" role="img" aria-label="QR code placeholder">
                  <span className="rounded bg-background px-2 py-1 text-[10px] font-semibold uppercase tracking-wide">QR placeholder</span>
                </div>
                <dl className="min-w-0 space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Send exactly</dt>
                    <dd className="font-display text-xl font-bold">{payment.crypto_amount}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Network</dt>
                    <dd>{payment.network}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">To this address</dt>
                    <dd className="flex items-center gap-2">
                      <code className="min-w-0 break-all rounded bg-muted/50 px-2 py-1 text-xs">{payment.address}</code>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Copy address"
                        onClick={() => void navigator.clipboard.writeText(payment.address ?? "").then(() => toast.success("Address copied"))}
                      >
                        <Copy />
                      </Button>
                    </dd>
                  </div>
                </dl>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Send the exact amount on the network shown, before the timer runs out.</li>
                <li>Paste your transaction reference below so we can match the payment.</li>
                <li>This page updates once the payment is confirmed.</li>
              </ol>
              <form
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRef.mutate();
                }}
              >
                <input
                  className={fieldClass}
                  required
                  minLength={6}
                  maxLength={200}
                  placeholder={payment.tx_reference ?? "Transaction reference (hash)"}
                  aria-label="Transaction reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
                <Button type="submit" variant="glass" disabled={saveRef.isPending}>
                  Save
                </Button>
              </form>
              {data.testMode && (
                <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                  <Button variant="glow" disabled={pay.isPending} onClick={() => pay.mutate("confirmed")}>
                    Simulate payment received
                  </Button>
                  <Button variant="glass" disabled={pay.isPending} onClick={() => pay.mutate("expired")}>
                    Simulate expiry
                  </Button>
                </div>
              )}
            </section>
          )}
          {payment?.status === "confirmed" && (
            <section className="glass rounded-2xl border-success/40 p-6 text-center">
              <CircleCheck className="mx-auto size-10 text-success" />
              <h2 className="mt-3 text-xl font-bold">Payment confirmed</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {payment.is_test ? "Simulated in test mode — no real funds moved. " : ""}Confirmed {formatDateTime(payment.confirmed_at)}. Your order is in the
                delivery queue.
              </p>
            </section>
          )}
          {payment && (payment.status === "expired" || payment.status === "refunded") && (
            <section className="glass rounded-2xl border-destructive/40 p-6 text-center">
              <TimerOff className="mx-auto size-10 text-destructive" />
              <h2 className="mt-3 text-xl font-bold">{payment.status === "refunded" ? "Payment refunded" : "Payment expired"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {payment.status === "refunded" ? "This order was cancelled and refunded." : "The payment window closed before a payment arrived. Place a new order to try again."}
              </p>
              <Button asChild variant="glow" className="mt-4">
                <Link to="/shop">Back to the shop</Link>
              </Button>
            </section>
          )}

          <section className="glass rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Delivery updates</h2>
            <ul className="mt-4 space-y-3">
              {records.map((r) => (
                <li key={r.id} className="border-l-2 border-primary/50 pl-4 text-sm">
                  <p className="font-medium">{orderStatusLabel(r.stage)}</p>
                  {r.note && <p className="text-muted-foreground">{r.note}</p>}
                  {r.delivery_info && <p className="mt-1 rounded-lg bg-muted/40 p-2">{r.delivery_info}</p>}
                  <p className="text-xs text-muted-foreground">{formatDateTime(r.created_at)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="glass h-fit space-y-4 rounded-2xl p-5">
          <h2 className="text-lg font-semibold">Items</h2>
          <ul className="space-y-3">
            {order.order_items.map((item) => (
              <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <div className="flex size-12 items-center justify-center overflow-hidden rounded-lg bg-muted/40">
                  {item.image && <img src={item.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.quantity} × {formatUsd(Number(item.unit_price_usd))}
                  </p>
                </div>
                <span className="font-semibold">{formatUsd(Number(item.unit_price_usd) * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-border pt-4 font-display text-lg font-bold">
            <span>Total</span>
            <span>{formatUsd(Number(order.total_usd))}</span>
          </div>
          <p className="text-xs text-muted-foreground">Updates go to {order.email}</p>
          <Button asChild variant="glass" className="w-full">
            <Link to="/support">Need help with this order?</Link>
          </Button>
        </aside>
      </div>
    </Page>
  );
}
