import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Faq } from "@/components/Faq";
import { areaClass, Field, fieldClass, Page, pageHead } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { createTicket } from "@/lib/orders.functions";

export const Route = createFileRoute("/support")({
  head: () => pageHead("Support — Decors", "Contact Decors support about an order, a payment or anything else."),
  component: Support,
});

const CATEGORIES = [
  { value: "general", label: "General question" },
  { value: "order", label: "An order" },
  { value: "payment", label: "A payment" },
  { value: "delivery", label: "Delivery" },
  { value: "other", label: "Something else" },
] as const;
type Category = (typeof CATEGORIES)[number]["value"];

function Support() {
  const send = useServerFn(createTicket);
  const [form, setForm] = useState({ name: "", email: "", category: "general" as Category, orderNumber: "", subject: "", message: "" });
  const [sent, setSent] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const ticket = useMutation({
    mutationFn: () => send({ data: form }),
    onSuccess: (r) => {
      if (r.ok) setSent(r.ticketNumber);
      else toast.error(r.error);
    },
    onError: () => toast.error("Please check the form and try again."),
  });

  return (
    <Page title="Support" intro="Send us a message and keep the reference you get back to follow the reply.">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass rounded-2xl p-5">
          {sent ? (
            <div className="py-8 text-center">
              <h2 className="text-xl font-bold">Request sent</h2>
              <p className="mt-2 text-sm text-muted-foreground">Your reference is</p>
              <p className="mt-1 font-mono text-lg font-semibold">{sent}</p>
              <Button variant="glass" className="mt-5" onClick={() => setSent(null)}>
                Send another
              </Button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                ticket.mutate();
              }}
            >
              <Field label="Your name">
                <input className={fieldClass} required minLength={2} maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Email">
                <input type="email" className={fieldClass} required maxLength={200} value={form.email} onChange={(e) => set({ email: e.target.value })} />
              </Field>
              <Field label="What is this about?">
                <select className={fieldClass} value={form.category} onChange={(e) => set({ category: e.target.value as Category })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Order number (optional)">
                <input className={fieldClass} maxLength={40} value={form.orderNumber} onChange={(e) => set({ orderNumber: e.target.value })} />
              </Field>
              <Field label="Subject">
                <input className={fieldClass} required minLength={4} maxLength={140} value={form.subject} onChange={(e) => set({ subject: e.target.value })} />
              </Field>
              <Field label="Message">
                <textarea className={areaClass} required minLength={10} maxLength={3000} value={form.message} onChange={(e) => set({ message: e.target.value })} />
              </Field>
              <Button type="submit" variant="glow" disabled={ticket.isPending}>
                {ticket.isPending ? "Sending…" : "Send request"}
              </Button>
            </form>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Frequently asked questions</h2>
          <Faq />
        </section>
      </div>
    </Page>
  );
}
