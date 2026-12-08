import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { CATEGORIES, ORDER_STATUS_KEYS, rarityRank } from "./catalog";
import { ensureCatalogueFresh } from "./itemshop.server";
import { makeReference } from "./orders.server";

type Db = SupabaseClient<Database>;

// Every admin function re-checks the role on the server; the page guard alone protects nothing.
async function assertAdmin(supabase: Db, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden: admin access required");
}

const ADMIN_ORDER_SELECT =
  "id,order_number,user_id,email,status,total_usd,created_at,updated_at,order_items(id,name,type,image,unit_price_usd,quantity),payments(id,method,network,amount_usd,crypto_amount,tx_reference,status,is_test,expires_at,confirmed_at),fulfillment_records(id,stage,note,delivery_info,created_at)";

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = context.supabase;
    const [orders, sync, log, productCounts, manualCount, hiddenCount, customers] = await Promise.all([
      db.from("orders").select("id,order_number,email,status,total_usd,created_at,payments(status,method,is_test)").order("created_at", { ascending: false }).limit(1000),
      db.from("sync_state").select("*").eq("id", "discord-shop").maybeSingle(),
      db.from("api_sync_records").select("id,endpoint,outcome,http_status,item_count,message,duration_ms,created_at").order("created_at", { ascending: false }).limit(15),
      db.from("products").select("id", { count: "exact", head: true }).eq("source", "api"),
      db.from("products").select("id", { count: "exact", head: true }).eq("source", "manual"),
      db.from("products").select("id", { count: "exact", head: true }).eq("hidden", true),
      db.from("profiles").select("id", { count: "exact", head: true }),
    ]);
    const list = orders.data ?? [];
    const paid = (o: (typeof list)[number]) => {
      const p = Array.isArray(o.payments) ? o.payments[0] : o.payments;
      return p?.status === "confirmed";
    };
    const days: { day: string; revenue: number; orders: number }[] = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      days.push({ day: d.toISOString().slice(0, 10), revenue: 0, orders: 0 });
    }
    for (const o of list) {
      const bucket = days.find((d) => d.day === o.created_at.slice(0, 10));
      if (bucket) {
        bucket.orders += 1;
        if (paid(o)) bucket.revenue += Number(o.total_usd);
      }
    }
    return {
      totals: {
        orders: list.length,
        revenue: Math.round(list.filter(paid).reduce((s, o) => s + Number(o.total_usd), 0) * 100) / 100,
        completed: list.filter((o) => o.status === "completed").length,
        pending: list.filter((o) => !["completed", "failed_refunded"].includes(o.status)).length,
        failed: list.filter((o) => o.status === "failed_refunded").length,
        customers: customers.count ?? 0,
        apiProducts: productCounts.count ?? 0,
        manualProducts: manualCount.count ?? 0,
        hiddenProducts: hiddenCount.count ?? 0,
      },
      recent: list.slice(0, 8),
      days,
      sync: sync.data,
      syncLog: log.data ?? [],
      historyKeyConfigured: Boolean(process.env["ITEMSHOP_API_KEY"]),
    };
  });

export const adminOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ status: z.string().max(30).default("") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    let q = context.supabase.from("orders").select(ADMIN_ORDER_SELECT).order("created_at", { ascending: false }).limit(200);
    if (data.status === "queue") q = q.in("status", ["awaiting_fulfillment", "processing"]);
    else if (data.status) q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load orders.");
    return rows ?? [];
  });

export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        orderId: z.string().uuid(),
        status: z.enum(ORDER_STATUS_KEYS),
        note: z.string().trim().max(500).default(""),
        deliveryInfo: z.string().trim().max(1000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = context.supabase;
    const now = new Date().toISOString();
    const { data: order } = await db.from("orders").select("id,payments(id,status)").eq("id", data.orderId).maybeSingle();
    if (!order) return { ok: false as const, error: "Order not found." };
    const payment = Array.isArray(order.payments) ? order.payments[0] : order.payments;
    const { error } = await db.from("orders").update({ status: data.status, updated_at: now }).eq("id", data.orderId);
    if (error) return { ok: false as const, error: "Could not update the order." };
    if (payment) {
      // An admin moving an order forward is the manual payment check, so it is no longer a test confirmation.
      if (data.status !== "order_received" && data.status !== "failed_refunded" && payment.status !== "confirmed") {
        await db.from("payments").update({ status: "confirmed", confirmed_at: now, is_test: false }).eq("id", payment.id);
      } else if (data.status === "payment_confirmed" && payment.status === "confirmed") {
        await db.from("payments").update({ is_test: false }).eq("id", payment.id);
      } else if (data.status === "failed_refunded") {
        await db.from("payments").update({ status: payment.status === "confirmed" ? "refunded" : "expired" }).eq("id", payment.id);
      }
    }
    await db.from("fulfillment_records").insert({
      order_id: data.orderId,
      stage: data.status,
      note: data.note || null,
      delivery_info: data.deliveryInfo || null,
      created_by: context.userId,
    });
    return { ok: true as const };
  });

export const adminProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ q: z.string().max(80).default(""), source: z.string().max(10).default(""), page: z.number().int().min(1).default(1) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    let q = context.supabase
      .from("products")
      .select(
        "id,source,name,type,category,rarity_name,rarity_color,price_amount,price_currency,override_price_usd,usd_price,image_card,description,hidden,stock,sold_out,in_current_shop",
        { count: "exact" },
      );
    if (data.source === "api" || data.source === "manual") q = q.eq("source", data.source);
    if (data.source === "hidden") q = q.eq("hidden", true);
    const term = data.q.replace(/[%_\\]/g, " ").trim();
    if (term) q = q.ilike("name", `%${term}%`);
    const from = (data.page - 1) * 25;
    const { data: rows, count } = await q.order("source", { ascending: false }).order("position").order("name").range(from, from + 24);
    return { items: rows ?? [], total: count ?? 0, pageSize: 25 };
  });

const productInput = z.object({
  id: z.string().max(80).nullable().default(null),
  name: z.string().trim().min(2).max(120),
  type: z.string().trim().min(2).max(60),
  category: z.enum(CATEGORIES.map((c) => c.slug) as [string, ...string[]]),
  rarityName: z.string().trim().max(40).default(""),
  rarityColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .or(z.literal(""))
    .default(""),
  priceUsd: z.number().min(0).max(100000).nullable().default(null),
  imageUrl: z.string().trim().url().max(500).or(z.literal("")).default(""),
  description: z.string().trim().max(2000).default(""),
  hidden: z.boolean().default(false),
  stock: z.number().int().min(0).max(1000000).nullable().default(null),
});

export const adminSaveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => productInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = context.supabase;
    const now = new Date().toISOString();
    if (data.id) {
      const { data: existing } = await db.from("products").select("id,source").eq("id", data.id).maybeSingle();
      if (!existing) return { ok: false as const, error: "Product not found." };
      // API items keep their itemshop.gg name, image and recorded price; only store-side fields change.
      const shared = {
        override_price_usd: data.priceUsd,
        description: data.description || null,
        hidden: data.hidden,
        stock: data.stock,
        updated_at: now,
      };
      const patch =
        existing.source === "manual"
          ? {
              ...shared,
              name: data.name,
              type: data.type,
              category: data.category,
              rarity_name: data.rarityName || null,
              rarity_color: data.rarityColor || null,
              rarity_rank: rarityRank(data.rarityName),
              image_card: data.imageUrl || null,
            }
          : shared;
      const { error } = await db.from("products").update(patch).eq("id", data.id);
      if (error) return { ok: false as const, error: "Could not save the product." };
      return { ok: true as const };
    }
    const { error } = await db.from("products").insert({
      id: makeReference("manual").toLowerCase(),
      source: "manual",
      name: data.name,
      type: data.type,
      category: data.category,
      rarity_name: data.rarityName || null,
      rarity_color: data.rarityColor || null,
      rarity_rank: rarityRank(data.rarityName),
      override_price_usd: data.priceUsd,
      image_card: data.imageUrl || null,
      description: data.description || null,
      hidden: data.hidden,
      stock: data.stock,
      position: -1,
    });
    if (error) return { ok: false as const, error: "Could not add the product." };
    return { ok: true as const };
  });

export const adminDeleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("products").delete().eq("id", data.id).eq("source", "manual");
    return { ok: !error };
  });

export const adminReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data } = await context.supabase
      .from("reviews")
      .select("id,display_name,rating,body,verified_purchase,status,created_at,order_id")
      .order("created_at", { ascending: false })
      .limit(200);
    return data ?? [];
  });

export const adminModerateReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), action: z.enum(["approved", "rejected", "pending", "delete"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } =
      data.action === "delete"
        ? await context.supabase.from("reviews").delete().eq("id", data.id)
        : await context.supabase.from("reviews").update({ status: data.action }).eq("id", data.id);
    return { ok: !error };
  });

export const adminTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data } = await context.supabase
      .from("support_tickets")
      .select("id,ticket_number,name,email,category,order_number,subject,message,status,admin_reply,created_at,updated_at")
      .order("created_at", { ascending: false })
      .limit(200);
    return data ?? [];
  });

export const adminUpdateTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["open", "in_progress", "resolved", "closed"]),
        reply: z.string().trim().max(3000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("support_tickets")
      .update({ status: data.status, admin_reply: data.reply || null, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    return { ok: !error };
  });

export const adminCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const [profiles, orders, roles] = await Promise.all([
      context.supabase.from("profiles").select("id,email,display_name,created_at").order("created_at", { ascending: false }).limit(500),
      context.supabase.from("orders").select("user_id,total_usd,status").limit(1000),
      context.supabase.from("user_roles").select("user_id,role").eq("role", "admin"),
    ]);
    const admins = new Set((roles.data ?? []).map((r) => r.user_id));
    return (profiles.data ?? []).map((p) => {
      const mine = (orders.data ?? []).filter((o) => o.user_id === p.id);
      return {
        ...p,
        isAdmin: admins.has(p.id),
        orders: mine.length,
        spent: Math.round(mine.filter((o) => o.status !== "failed_refunded" && o.status !== "order_received").reduce((s, o) => s + Number(o.total_usd), 0) * 100) / 100,
      };
    });
  });

export const adminSyncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    await ensureCatalogueFresh(true);
    return { ok: true };
  });
