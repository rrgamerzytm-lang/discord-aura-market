import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_QUANTITY, PAYMENT_METHOD_KEYS } from "./catalog";
import { isVerifiedPurchase, makeReference, priceOrder } from "./orders.server";
import { getPaymentProvider } from "./payments.server";
import { createPublicClient } from "./supabase-public.server";

const ORDER_SELECT =
  "id,order_number,email,status,total_usd,created_at,updated_at,order_items(id,product_id,name,type,image,unit_price_usd,quantity),payments(id,method,network,amount_usd,crypto_amount,address,tx_reference,status,is_test,expires_at,confirmed_at),fulfillment_records(id,stage,note,delivery_info,simulated,created_at)";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, admin_] = await Promise.all([
      context.supabase.from("profiles").select("id,email,display_name,created_at").eq("id", context.userId).maybeSingle(),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    return { profile: profile.data, isAdmin: Boolean(admin_.data) };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ displayName: z.string().trim().min(2).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("profiles").update({ display_name: data.displayName }).eq("id", context.userId);
    if (error) throw new Error("Could not save your profile.");
    return { ok: true };
  });

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().email().max(200),
        method: z.enum(PAYMENT_METHOD_KEYS),
        items: z
          .array(z.object({ id: z.string().min(1).max(80), quantity: z.number().int().min(1).max(MAX_QUANTITY) }))
          .min(1)
          .max(50),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: products, error } = await db
      .from("products")
      .select("id,name,type,image_card,image_render,usd_price,sold_out,upcoming,in_current_shop,stock,source,hidden")
      .in(
        "id",
        data.items.map((i) => i.id),
      );
    if (error) return { ok: false as const, error: "We couldn't check your cart. Please try again." };
    const priced = priceOrder(data.items, products ?? []);
    if (!priced.ok) return { ok: false as const, error: priced.error };

    const orderNumber = makeReference("DCR");
    const { data: order, error: orderError } = await db
      .from("orders")
      .insert({ order_number: orderNumber, user_id: context.userId, email: data.email, total_usd: priced.total })
      .select("id")
      .single();
    if (orderError || !order) return { ok: false as const, error: "We couldn't create your order. Please try again." };

    const intent = await getPaymentProvider().createIntent({ orderNumber, amountUsd: priced.total, method: data.method });
    const results = await Promise.all([
      db.from("order_items").insert(priced.lines.map((l) => ({ ...l, order_id: order.id }))),
      db.from("payments").insert({
        order_id: order.id,
        method: intent.method,
        network: intent.network,
        amount_usd: priced.total,
        crypto_amount: intent.cryptoAmount,
        address: intent.address,
        expires_at: intent.expiresAt,
        is_test: intent.isTest,
      }),
      db.from("fulfillment_records").insert({ order_id: order.id, stage: "order_received", note: "Order placed. Waiting for payment." }),
    ]);
    if (results.some((r) => r.error)) {
      await db.from("orders").delete().eq("id", order.id);
      return { ok: false as const, error: "We couldn't create your order. Please try again." };
    }
    return { ok: true as const, orderId: order.id };
  });

export const getMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select(ORDER_SELECT)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Could not load your orders.");
    return data ?? [];
  });

export const getOrder = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // RLS limits this to the caller's own order (or any order for an admin).
    const { data: order } = await context.supabase.from("orders").select(ORDER_SELECT).eq("id", data.orderId).maybeSingle();
    return { order, testMode: getPaymentProvider().testMode };
  });

async function ownPendingPayment(
  supabase: SupabaseClient<Database>,
  orderId: string,
  userId: string,
) {
  const { data } = await supabase
    .from("orders")
    .select("id,user_id,status,payments(id,status,expires_at)")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();
  const payment = Array.isArray(data?.payments) ? data.payments[0] : data?.payments;
  if (!data || !payment) return null;
  return { order: data, payment };
}

export const submitTxReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid(), reference: z.string().trim().min(6).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const found = await ownPendingPayment(context.supabase, data.orderId, context.userId);
    if (!found || found.payment.status !== "pending") return { ok: false as const, error: "This payment can no longer be updated." };
    const db = await admin();
    await db.from("payments").update({ tx_reference: data.reference }).eq("id", found.payment.id);
    return { ok: true as const };
  });

/** Test mode only: lets the customer play through the payment screens without real funds. */
export const simulatePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid(), outcome: z.enum(["confirmed", "expired"]) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!getPaymentProvider().testMode) return { ok: false as const, error: "Simulated payments are turned off." };
    const found = await ownPendingPayment(context.supabase, data.orderId, context.userId);
    if (!found || found.payment.status !== "pending") return { ok: false as const, error: "This payment is no longer pending." };
    const db = await admin();
    const now = new Date().toISOString();
    if (data.outcome === "confirmed" && new Date(found.payment.expires_at).getTime() < Date.now()) {
      data.outcome = "expired";
    }
    if (data.outcome === "confirmed") {
      await db.from("payments").update({ status: "confirmed", confirmed_at: now }).eq("id", found.payment.id);
      await db.from("orders").update({ status: "awaiting_fulfillment", updated_at: now }).eq("id", data.orderId);
      await db.from("fulfillment_records").insert([
        { order_id: data.orderId, stage: "payment_confirmed", note: "Simulated payment confirmed (test mode)." },
        { order_id: data.orderId, stage: "awaiting_fulfillment", note: "Order added to the fulfillment queue." },
      ]);
    } else {
      await db.from("payments").update({ status: "expired" }).eq("id", found.payment.id);
      await db.from("orders").update({ status: "failed_refunded", updated_at: now }).eq("id", data.orderId);
      await db
        .from("fulfillment_records")
        .insert({ order_id: data.orderId, stage: "failed_refunded", note: "Payment window expired before payment was received." });
    }
    return { ok: true as const, outcome: data.outcome };
  });

export const submitReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        rating: z.number().int().min(1).max(5),
        body: z.string().trim().min(10).max(1000),
        orderId: z.string().uuid().nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: profile } = await context.supabase.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
    let verified = false;
    if (data.orderId) {
      const { data: order } = await context.supabase
        .from("orders")
        .select("id,payments(status,is_test)")
        .eq("id", data.orderId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!order) return { ok: false as const, error: "That order wasn't found on your account." };
      const payment = Array.isArray(order.payments) ? order.payments[0] : order.payments;
      verified = isVerifiedPurchase(payment);
    }
    const db = await admin();
    const { error } = await db.from("reviews").insert({
      user_id: context.userId,
      order_id: data.orderId,
      display_name: profile?.display_name ?? "Customer",
      rating: data.rating,
      body: data.body,
      verified_purchase: verified,
    });
    if (error) return { ok: false as const, error: "We couldn't save your review. Please try again." };
    return { ok: true as const };
  });

export const getMyReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("reviews")
      .select("id,rating,body,status,verified_purchase,created_at,order_id")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    return data ?? [];
  });

// ---------- Support ----------

async function optionalUserId(): Promise<string | null> {
  const header = getRequest().headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.split(".").length !== 3) return null;
  const { data } = await createPublicClient().auth.getClaims(token);
  return data?.claims?.sub ?? null;
}

export const createTicket = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().email().max(200),
        category: z.enum(["general", "order", "payment", "delivery", "other"]),
        orderNumber: z.string().trim().max(40).default(""),
        subject: z.string().trim().min(4).max(140),
        message: z.string().trim().min(10).max(3000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const userId = await optionalUserId();
    const db = await admin();
    const ticketNumber = makeReference("TKT");
    const { error } = await db.from("support_tickets").insert({
      ticket_number: ticketNumber,
      user_id: userId,
      name: data.name,
      email: data.email.toLowerCase(),
      category: data.category,
      order_number: data.orderNumber || null,
      subject: data.subject,
      message: data.message,
    });
    if (error) return { ok: false as const, error: "We couldn't send your request. Please try again." };
    return { ok: true as const, ticketNumber };
  });

export const trackTicket = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ ticketNumber: z.string().trim().min(5).max(40), email: z.string().trim().email().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    // Both the reference and the email must match, so a reference alone reveals nothing.
    const { data: ticket } = await db
      .from("support_tickets")
      .select("ticket_number,subject,status,admin_reply,created_at,updated_at")
      .eq("ticket_number", data.ticketNumber.toUpperCase())
      .eq("email", data.email.toLowerCase())
      .maybeSingle();
    return { ticket };
  });

export const getMyTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("support_tickets")
      .select("id,ticket_number,subject,category,order_number,message,status,admin_reply,created_at,updated_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    return data ?? [];
  });
