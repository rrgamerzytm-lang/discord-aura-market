import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { one, Pill, StatusBadge } from "@/components/admin/ui";
import { areaClass, Field, fieldClass, Page, pageHead, PageError } from "@/components/Page";
import { Stars } from "@/components/Stars";
import { Button } from "@/components/ui/button";
import { formatUsd } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
import { getAccount, getMyOrders, getMyReviews, getMyTickets, submitReview, updateProfile } from "@/lib/orders.functions";

const accountQuery = (userId: string) => queryOptions({ queryKey: ["account", userId], queryFn: () => getAccount(), staleTime: 60_000 });
const ordersQuery = queryOptions({ queryKey: ["orders", "mine"], queryFn: () => getMyOrders() });
const reviewsQuery = queryOptions({ queryKey: ["my-reviews"], queryFn: () => getMyReviews() });
const ticketsQuery = queryOptions({ queryKey: ["my-tickets"], queryFn: () => getMyTickets() });

export const Route = createFileRoute("/_authenticated/account")({
  head: () => pageHead("My account — Decors", "Your Decors profile, orders, reviews and support requests.", true),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(accountQuery(context.userId)),
      context.queryClient.ensureQueryData(ordersQuery),
      context.queryClient.ensureQueryData(reviewsQuery),
      context.queryClient.ensureQueryData(ticketsQuery),
    ]);
  },
  errorComponent: () => <PageError message="Your account couldn't be loaded. Please try again." />,
  notFoundComponent: () => <PageError message="Page not found." />,
  component: Account,
});

const paymentLabel: Record<string, string> = { pending: "Payment pending", confirmed: "Paid", expired: "Payment expired", refunded: "Refunded" };

function Account() {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: account } = useSuspenseQuery(accountQuery(userId));
  const { data: orders } = useSuspenseQuery(ordersQuery);
  const { data: reviews } = useSuspenseQuery(reviewsQuery);
  const { data: tickets } = useSuspenseQuery(ticketsQuery);
  const saveProfile = useServerFn(updateProfile);
  const sendReview = useServerFn(submitReview);
  const [name, setName] = useState(account.profile?.display_name ?? "");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [orderId, setOrderId] = useState("");

  const profile = useMutation({
    mutationFn: () => saveProfile({ data: { displayName: name } }),
    onSuccess: async () => {
      toast.success("Profile saved.");
      await queryClient.invalidateQueries({ queryKey: ["account"] });
    },
    onError: () => toast.error("Could not save your profile. Names need 2 to 40 characters."),
  });
  const review = useMutation({
    mutationFn: () => sendReview({ data: { rating, body, orderId: orderId || null } }),
    onSuccess: async (r) => {
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Thanks! Your review will appear once it's approved.");
      setBody("");
      await queryClient.invalidateQueries({ queryKey: ["my-reviews"] });
    },
    onError: () => toast.error("Reviews need at least 10 characters."),
  });

  return (
    <Page title="My account" intro={account.profile?.email ?? undefined}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <section className="glass rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Order history</h2>
            {orders.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No orders yet.{" "}
                <Link to="/shop" className="text-primary-glow underline-offset-4 hover:underline">
                  Browse the shop
                </Link>
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {orders.map((o) => {
                  const payment = one(o.payments);
                  return (
                    <li key={o.id} className="rounded-xl border border-border bg-muted/20 p-4">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{o.order_number}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(o.created_at)} · {formatUsd(Number(o.total_usd))}
                          </p>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                      <p className="mt-2 truncate text-sm text-muted-foreground">{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        {payment && (
                          <Pill tone={payment.status === "confirmed" ? "ok" : payment.status === "pending" ? "warn" : "off"}>
                            {paymentLabel[payment.status] ?? payment.status}
                            {payment.is_test ? " (test)" : ""}
                          </Pill>
                        )}
                        <Button asChild variant="glass" size="sm">
                          <Link to="/orders/$orderId" params={{ orderId: o.id }}>
                            View order
                          </Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="glass rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Leave a review</h2>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                review.mutate();
              }}
            >
              <Stars value={rating} onChange={setRating} size={24} />
              <Field label="Which order is this about? (optional)">
                <select className={fieldClass} value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">No specific order</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_number}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Your review">
                <textarea className={areaClass} required minLength={10} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
              <Button type="submit" variant="glow" disabled={review.isPending}>
                Submit review
              </Button>
            </form>
            {reviews.length > 0 && (
              <ul className="mt-6 space-y-3 border-t border-border pt-4">
                {reviews.map((r) => (
                  <li key={r.id} className="text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars value={r.rating} />
                      <Pill tone={r.status === "approved" ? "ok" : r.status === "rejected" ? "off" : "warn"}>
                        {r.status === "approved" ? "Published" : r.status === "rejected" ? "Not published" : "Awaiting approval"}
                      </Pill>
                      <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{r.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="glass rounded-2xl p-5">
            <h2 className="text-lg font-semibold">Profile</h2>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                profile.mutate();
              }}
            >
              <Field label="Display name">
                <input className={fieldClass} required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Email">
                <input className={fieldClass} value={account.profile?.email ?? ""} readOnly disabled />
              </Field>
              <Button type="submit" variant="glass" disabled={profile.isPending}>
                Save profile
              </Button>
            </form>
          </section>

          <section className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Support requests</h2>
              <Link to="/support" className="text-sm text-primary-glow underline-offset-4 hover:underline">
                New request
              </Link>
            </div>
            {tickets.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No support requests yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {tickets.map((t) => (
                  <li key={t.id} className="rounded-xl border border-border bg-muted/20 p-3 text-sm">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <p className="truncate font-medium">{t.subject}</p>
                      <Pill tone={t.status === "resolved" || t.status === "closed" ? "ok" : "warn"}>{t.status.replace("_", " ")}</Pill>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t.ticket_number} · {formatDate(t.created_at)}
                    </p>
                    {t.admin_reply && <p className="mt-2 rounded-lg bg-primary/10 p-2">{t.admin_reply}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}
