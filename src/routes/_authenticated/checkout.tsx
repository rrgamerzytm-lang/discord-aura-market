import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, fieldClass, Page, pageHead, PageError } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { formatUsd, PAYMENT_METHODS, type PaymentMethodKey } from "@/lib/catalog";
import { createOrder } from "@/lib/orders.functions";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => pageHead("Checkout — Decors", "Review your order and choose a cryptocurrency to pay with.", true),
  errorComponent: () => <PageError message="Checkout couldn't be loaded. Please try again." />,
  notFoundComponent: () => <PageError message="Page not found." />,
  component: Checkout,
});

function Checkout() {
  const { items, total, ready, clear } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const place = useServerFn(createOrder);
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState<PaymentMethodKey>("USDT");

  useEffect(() => {
    if (user?.email) setEmail((prev) => prev || (user.email ?? ""));
  }, [user]);

  const order = useMutation({
    mutationFn: () => place({ data: { email, method, items: items.map((i) => ({ id: i.id, quantity: i.quantity })) } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      await navigate({ to: "/orders/$orderId", params: { orderId: result.orderId } });
      clear();
    },
    onError: () => toast.error("We couldn't place your order. Please try again."),
  });

  if (!ready) return <div className="mx-auto max-w-5xl px-4 py-10"><div className="shimmer h-64 rounded-2xl" /></div>;
  if (items.length === 0) {
    return (
      <Page title="Checkout">
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-muted-foreground">Your cart is empty.</p>
          <Button asChild variant="glow" className="mt-5">
            <Link to="/shop">Browse Shop</Link>
          </Button>
        </div>
      </Page>
    );
  }

  return (
    <Page title="Checkout" intro="Payments are in test mode: nothing is charged and no real funds are requested.">
      <form
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
        onSubmit={(e) => {
          e.preventDefault();
          order.mutate();
        }}
      >
        <div className="space-y-6">
          <section className="glass space-y-4 rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Contact</h2>
            <Field label="Email for order updates">
              <input type="email" required maxLength={200} className={fieldClass} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          </section>
          <section className="glass space-y-4 rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Payment method</h2>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={method === m.key}
                  onClick={() => setMethod(m.key)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    method === m.key ? "border-primary bg-primary/15 shadow-glow" : "border-border bg-muted/30 hover:border-primary/50"
                  }`}
                >
                  <span className="block font-semibold">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.network}</span>
                </button>
              ))}
            </div>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
              We never ask for your wallet's private keys or seed phrase.
            </p>
          </section>
        </div>

        <aside className="glass h-fit space-y-4 rounded-2xl p-5">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <div className="flex size-12 items-center justify-center overflow-hidden rounded-lg bg-muted/40">
                  {item.image && <img src={item.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">Qty {item.quantity}</p>
                </div>
                <span className="font-semibold">{formatUsd(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-border pt-4 font-display text-lg font-bold">
            <span>Total</span>
            <span>{formatUsd(total)}</span>
          </div>
          <p className="text-xs text-muted-foreground">The final total is confirmed from the current shop prices when you place the order.</p>
          <Button type="submit" variant="glow" className="w-full" disabled={order.isPending}>
            {order.isPending ? "Placing order…" : "Place order"}
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link to="/cart">Back to cart</Link>
          </Button>
        </aside>
      </form>
    </Page>
  );
}
