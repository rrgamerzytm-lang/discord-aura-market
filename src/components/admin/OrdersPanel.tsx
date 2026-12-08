import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ProductImage } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { adminOrders, adminUpdateOrder } from "@/lib/admin.functions";
import { formatUsd, type OrderStatus } from "@/lib/catalog";
import { formatDateTime } from "@/lib/format";
import { areaClass, fieldClass, one, ORDER_STATUS_OPTIONS, PanelState, Pill, StatusBadge } from "./ui";

type Order = Awaited<ReturnType<typeof adminOrders>>[number];

const FILTERS = [{ value: "", label: "All orders" }, { value: "queue", label: "Fulfillment queue" }, ...ORDER_STATUS_OPTIONS];

export function OrdersPanel() {
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = useServerFn(adminOrders);
  const orders = useQuery({ queryKey: ["admin", "orders", status], queryFn: () => load({ data: { status } }) });
  const list = orders.data ?? [];

  return (
    <div className="space-y-4">
      <label className="block max-w-xs text-sm">
        <span className="mb-1 block text-muted-foreground">Show</span>
        <select className={fieldClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <PanelState loading={orders.isPending} error={orders.isError} empty={list.length === 0 && "No orders here yet."}>
        <ul className="space-y-3">
          {list.map((o) => (
            <li key={o.id} className="glass rounded-2xl">
              <button
                type="button"
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left"
                aria-expanded={open === o.id}
                onClick={() => setOpen(open === o.id ? null : o.id)}
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{o.order_number}</span>
                    <StatusBadge status={o.status} />
                    {one(o.payments)?.is_test && <Pill tone="warn">Test payment</Pill>}
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted-foreground">
                    {o.email} · {formatDateTime(o.created_at)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold">{formatUsd(Number(o.total_usd))}</span>
                  <ChevronDown className={`size-4 text-muted-foreground transition-transform ${open === o.id ? "rotate-180" : ""}`} />
                </span>
              </button>
              {open === o.id && <OrderDetail order={o} />}
            </li>
          ))}
        </ul>
      </PanelState>
    </div>
  );
}

function OrderDetail({ order }: { order: Order }) {
  const queryClient = useQueryClient();
  const update = useServerFn(adminUpdateOrder);
  const [status, setStatus] = useState<OrderStatus>(order.status as OrderStatus);
  const [note, setNote] = useState("");
  const [deliveryInfo, setDeliveryInfo] = useState("");
  const payment = one(order.payments);
  const history = [...(order.fulfillment_records ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

  const save = useMutation({
    mutationFn: () => update({ data: { orderId: order.id, status, note, deliveryInfo } }),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Order updated.");
      setNote("");
      setDeliveryInfo("");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => toast.error("Could not update the order."),
  });

  return (
    <div className="grid gap-6 border-t border-border p-4 lg:grid-cols-2">
      <div className="space-y-5">
        <div>
          <h3 className="text-sm font-semibold">Items</h3>
          <ul className="mt-2 space-y-2">
            {(order.order_items ?? []).map((item) => (
              <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <ProductImage src={item.image} alt={item.name} className="size-10 rounded-lg" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.type}</span>
                </span>
                <span className="text-muted-foreground">
                  {item.quantity} × {formatUsd(Number(item.unit_price_usd))}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Payment</h3>
          {payment ? (
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Method</dt>
              <dd>
                {payment.method} · {payment.network}
              </dd>
              <dt className="text-muted-foreground">Amount</dt>
              <dd>
                {formatUsd(Number(payment.amount_usd))}
                {payment.crypto_amount != null && ` (${payment.crypto_amount} ${payment.method})`}
              </dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="capitalize">
                {payment.status}
                {payment.is_test ? " (test mode)" : ""}
              </dd>
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="truncate">{payment.tx_reference ?? "—"}</dd>
              <dt className="text-muted-foreground">Confirmed</dt>
              <dd>{formatDateTime(payment.confirmed_at)}</dd>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No payment recorded.</p>
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold">History</h3>
          <ol className="mt-2 space-y-2 text-sm">
            {history.map((h) => (
              <li key={h.id} className="rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={h.stage} />
                  <span className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</span>
                </div>
                {h.note && <p className="mt-2 text-muted-foreground">{h.note}</p>}
                {h.delivery_info && <p className="mt-1 break-words">Delivery: {h.delivery_info}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <form
        className="space-y-3 self-start rounded-xl border border-border bg-muted/20 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h3 className="text-sm font-semibold">Update order</h3>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Status</span>
          <select className={fieldClass} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
            {ORDER_STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Note for the customer (optional)</span>
          <textarea className={areaClass} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Delivery details (optional)</span>
          <textarea className={areaClass} maxLength={1000} value={deliveryInfo} onChange={(e) => setDeliveryInfo(e.target.value)} />
        </label>
        <Button type="submit" variant="glow" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save update"}
        </Button>
      </form>
    </div>
  );
}
