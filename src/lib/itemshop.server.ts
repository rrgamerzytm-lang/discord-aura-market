// Server-only client for the itemshop.gg Item Shop API (https://itemshop.gg/developers).
// The live shop is copied into the products table at most once per refresh window, so
// customers never trigger an API call each; conditional requests (ETag) keep it cheap.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ATTRIBUTION, categoryForType, rarityRank } from "./catalog";

const API_BASE = "https://itemshop.gg/api/v1";
const SHOP_ENDPOINT = "/shop/discord";
const STATE_ID = "discord-shop";
const USER_AGENT = "Decors-Marketplace/1.0 (Discord cosmetics storefront)";
const REFRESH_MS = 10 * 60 * 1000;
const LOCAL_SKIP_MS = 60 * 1000;

type Admin = SupabaseClient<Database>;

export type ApiItem = {
  id: string;
  itemKey: string | null;
  name: string;
  type: string | null;
  rarity: { name: string | null; color: string | null } | null;
  price: {
    amount: number | null;
    label: string | null;
    currency: string | null;
    currencyIcon: string | null;
    regular: number | null;
  } | null;
  images: { card: string | null; render: string | null } | null;
  badge: string | null;
  availability: { from: string | null; until: string | null; untilLabel: string | null } | null;
  bundle: unknown;
  contents: unknown[] | null;
  soldOut: boolean | null;
};
export type ApiSection = { title: string | null; upcoming: boolean | null; endsAt: string | null; items: ApiItem[] };
export type ApiShop = {
  game: string;
  shopDate: string | null;
  updatedAt: string | null;
  itemCount: number | null;
  sections: ApiSection[];
};
type ApiMeta = { attribution?: { text?: string; url?: string } };

// Per-instance memo so most requests skip even the cheap "is it time?" database check.
let lastLocalCheck = 0;

async function getAdmin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function logSync(
  admin: Admin,
  row: { endpoint: string; outcome: string; http_status?: number; item_count?: number; message?: string; duration_ms: number },
) {
  await admin.from("api_sync_records").insert(row);
}

/** Refreshes the catalogue when the refresh window has passed. Safe to call on every request. */
export async function ensureCatalogueFresh(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastLocalCheck < LOCAL_SKIP_MS) return;
  lastLocalCheck = now;
  try {
    const admin = await getAdmin();
    const nowIso = new Date(now).toISOString();
    // Atomic claim: only one request wins the row update, so only one calls the API.
    let claim = admin
      .from("sync_state")
      .update({ next_check_at: new Date(now + REFRESH_MS).toISOString(), last_checked_at: nowIso })
      .eq("id", STATE_ID);
    if (!force) claim = claim.lte("next_check_at", nowIso);
    const { data: claimed } = await claim.select("etag,item_count").maybeSingle();
    if (!claimed) return;
    await runShopSync(admin, claimed.item_count ? claimed.etag : null);
  } catch (error) {
    console.error("[itemshop] refresh failed", error);
  }
}

async function runShopSync(admin: Admin, etag: string | null): Promise<void> {
  const started = Date.now();
  const startedIso = new Date(started).toISOString();
  const headers: Record<string, string> = { Accept: "application/json", "User-Agent": USER_AGENT };
  if (etag) headers["If-None-Match"] = etag;
  const key = process.env["ITEMSHOP_API_KEY"];
  if (key) headers["Authorization"] = `Bearer ${key}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${SHOP_ENDPOINT}`, { headers, signal: AbortSignal.timeout(20000) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    await admin.from("sync_state").update({ last_error: message }).eq("id", STATE_ID);
    await logSync(admin, { endpoint: SHOP_ENDPOINT, outcome: "error", message, duration_ms: Date.now() - started });
    return;
  }

  if (res.status === 304) {
    await admin.from("sync_state").update({ last_success_at: startedIso, last_error: null }).eq("id", STATE_ID);
    await logSync(admin, {
      endpoint: SHOP_ENDPOINT,
      outcome: "not_modified",
      http_status: 304,
      message: "Shop unchanged since last check",
      duration_ms: Date.now() - started,
    });
    return;
  }

  if (res.status === 429) {
    const retry = Math.max(60, Number(res.headers.get("retry-after")) || 60);
    await admin
      .from("sync_state")
      .update({ next_check_at: new Date(Date.now() + retry * 1000).toISOString(), last_error: "Rate limited by itemshop.gg" })
      .eq("id", STATE_ID);
    await logSync(admin, {
      endpoint: SHOP_ENDPOINT,
      outcome: "rate_limited",
      http_status: 429,
      message: `Retry after ${retry}s`,
      duration_ms: Date.now() - started,
    });
    return;
  }

  if (!res.ok) {
    const message = `itemshop.gg answered ${res.status}`;
    await admin.from("sync_state").update({ last_error: message }).eq("id", STATE_ID);
    await logSync(admin, {
      endpoint: SHOP_ENDPOINT,
      outcome: "error",
      http_status: res.status,
      message,
      duration_ms: Date.now() - started,
    });
    return;
  }

  const body = (await res.json()) as { data: ApiShop; meta?: ApiMeta };
  const rows = mapShop(body.data, startedIso);

  // Known ids, so first_seen_at is only set for genuinely new items.
  const known = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("products").select("id").eq("source", "api").range(from, from + 999);
    if (error) throw error;
    for (const r of data) known.add(r.id);
    if (data.length < 1000) break;
  }
  const fresh = rows.filter((r) => !known.has(r.id)).map((r) => ({ ...r, first_seen_at: startedIso }));
  const existing = rows.filter((r) => known.has(r.id));
  for (const group of [fresh, existing]) {
    for (let i = 0; i < group.length; i += 400) {
      const { error } = await admin.from("products").upsert(group.slice(i, i + 400), { onConflict: "id" });
      if (error) throw error;
    }
  }
  // Items that left the shop stay browsable but are flagged as no longer available.
  await admin.from("products").update({ in_current_shop: false }).eq("source", "api").lt("last_seen_at", startedIso);

  await admin
    .from("sync_state")
    .update({
      etag: res.headers.get("etag"),
      last_success_at: startedIso,
      shop_date: body.data.shopDate,
      source_updated_at: body.data.updatedAt,
      item_count: rows.length,
      last_error: null,
      attribution_url: body.meta?.attribution?.url ?? ATTRIBUTION.url,
    })
    .eq("id", STATE_ID);
  await logSync(admin, {
    endpoint: SHOP_ENDPOINT,
    outcome: "updated",
    http_status: 200,
    item_count: rows.length,
    message: `${fresh.length} new, ${existing.length} refreshed`,
    duration_ms: Date.now() - started,
  });
}

function mapShop(shop: ApiShop, seenAt: string) {
  const out = new Map<string, ReturnType<typeof mapItem>>();
  let position = 0;
  for (const section of shop.sections ?? []) {
    for (const item of section.items ?? []) {
      if (!item?.id || !item.name || out.has(item.id)) continue;
      out.set(item.id, mapItem(item, section, position++, seenAt));
    }
  }
  return [...out.values()];
}

function mapItem(item: ApiItem, section: ApiSection, position: number, seenAt: string) {
  return {
    id: String(item.id),
    source: "api",
    name: item.name,
    type: item.type ?? "Unknown",
    category: categoryForType(item.type),
    rarity_name: item.rarity?.name ?? null,
    rarity_color: item.rarity?.color ?? null,
    rarity_rank: rarityRank(item.rarity?.name),
    price_amount: item.price?.amount ?? null,
    price_label: item.price?.label ?? null,
    price_currency: item.price?.currency ?? null,
    price_regular: item.price?.regular ?? null,
    image_card: item.images?.card ?? null,
    image_render: item.images?.render ?? null,
    badge: item.badge ?? null,
    section_title: section.title ?? null,
    available_from: item.availability?.from ?? null,
    available_until: item.availability?.until ?? section.endsAt ?? null,
    until_label: item.availability?.untilLabel ?? null,
    sold_out: Boolean(item.soldOut),
    upcoming: Boolean(section.upcoming),
    bundle: (item.bundle ?? null) as never,
    contents: (item.contents ?? []) as never,
    in_current_shop: true,
    position,
    last_seen_at: seenAt,
    updated_at: seenAt,
  };
}

// ---------- Historical shop (needs ITEMSHOP_API_KEY, server-side only) ----------

export type HistoryItem = {
  id: string;
  name: string;
  type: string;
  category: string;
  rarity_name: string | null;
  rarity_color: string | null;
  price_amount: number | null;
  price_label: string | null;
  price_currency: string | null;
  image: string | null;
  section: string | null;
};
export type HistoryResult<T> =
  | { ok: true; data: T; attributionUrl: string }
  | { ok: false; reason: "missing_key" | "invalid_key" | "not_recorded" | "rate_limited" | "unavailable" };

const HISTORY_TTL_MS = 30 * 60 * 1000;
let datesCache: { at: number; dates: string[] } | null = null;
const dayCache = new Map<string, { at: number; shopDate: string; exact: boolean; items: HistoryItem[] }>();

async function keyedGet(path: string): Promise<{ ok: true; body: unknown } | { ok: false; reason: Exclude<HistoryResult<never>, { ok: true }>["reason"] }> {
  const key = process.env["ITEMSHOP_API_KEY"];
  if (!key) return { ok: false, reason: "missing_key" };
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (res.status === 401) return { ok: false, reason: "invalid_key" };
  if (res.status === 404) return { ok: false, reason: "not_recorded" };
  if (res.status === 429) return { ok: false, reason: "rate_limited" };
  if (!res.ok) return { ok: false, reason: "unavailable" };
  return { ok: true, body: await res.json() };
}

export async function fetchHistoryDates(): Promise<HistoryResult<string[]>> {
  if (datesCache && Date.now() - datesCache.at < HISTORY_TTL_MS) {
    return { ok: true, data: datesCache.dates, attributionUrl: ATTRIBUTION.url };
  }
  const res = await keyedGet("/history/discord");
  if (!res.ok) {
    // Serve the last list we got if the API is briefly unavailable.
    if (datesCache && res.reason !== "missing_key" && res.reason !== "invalid_key") {
      return { ok: true, data: datesCache.dates, attributionUrl: ATTRIBUTION.url };
    }
    return res;
  }
  const dates = ((res.body as { data?: unknown }).data ?? []) as string[];
  datesCache = { at: Date.now(), dates: dates.filter((d) => typeof d === "string") };
  return { ok: true, data: datesCache.dates, attributionUrl: ATTRIBUTION.url };
}

export async function fetchHistoryDay(
  date: string,
): Promise<HistoryResult<{ shopDate: string; exact: boolean; items: HistoryItem[] }>> {
  const cached = dayCache.get(date);
  if (cached) return { ok: true, data: cached, attributionUrl: ATTRIBUTION.url };
  const res = await keyedGet(`/history/discord/${date}`);
  if (!res.ok) return res;
  const data = (res.body as { data?: { shopDate?: string; exact?: boolean; shop?: ApiShop } }).data;
  const items: HistoryItem[] = [];
  for (const section of data?.shop?.sections ?? []) {
    for (const item of section.items ?? []) {
      if (!item?.id || !item.name) continue;
      items.push({
        id: String(item.id),
        name: item.name,
        type: item.type ?? "Unknown",
        category: categoryForType(item.type),
        rarity_name: item.rarity?.name ?? null,
        rarity_color: item.rarity?.color ?? null,
        price_amount: item.price?.amount ?? null,
        price_label: item.price?.label ?? null,
        price_currency: item.price?.currency ?? null,
        image: item.images?.card ?? item.images?.render ?? null,
        section: section.title ?? null,
      });
    }
  }
  const entry = { at: Date.now(), shopDate: data?.shopDate ?? date, exact: data?.exact ?? true, items };
  // Past days never change; keep only the two most recent to stay within server memory.
  if (dayCache.size >= 2) {
    const oldest = [...dayCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) dayCache.delete(oldest[0]);
  }
  dayCache.set(date, entry);
  return { ok: true, data: entry, attributionUrl: ATTRIBUTION.url };
}
