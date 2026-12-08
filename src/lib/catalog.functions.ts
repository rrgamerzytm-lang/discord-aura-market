import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CATEGORIES, PRODUCT_SUMMARY_COLUMNS, type ProductSummary } from "./catalog";
import { ensureCatalogueFresh, fetchHistoryDates, fetchHistoryDay } from "./itemshop.server";
import { createPublicClient } from "./supabase-public.server";

const PAGE_SIZE = 24;

export type SyncInfo = {
  lastSuccessAt: string | null;
  lastCheckedAt: string | null;
  sourceUpdatedAt: string | null;
  shopDate: string | null;
  itemCount: number | null;
  stale: boolean;
  attributionUrl: string;
};

async function readSyncInfo(db: ReturnType<typeof createPublicClient>): Promise<SyncInfo> {
  const { data } = await db
    .from("sync_state")
    .select("last_success_at,last_checked_at,source_updated_at,shop_date,item_count,last_error,attribution_url")
    .eq("id", "discord-shop")
    .maybeSingle();
  return {
    lastSuccessAt: data?.last_success_at ?? null,
    lastCheckedAt: data?.last_checked_at ?? null,
    sourceUpdatedAt: data?.source_updated_at ?? null,
    shopDate: data?.shop_date ?? null,
    itemCount: data?.item_count ?? null,
    stale: Boolean(data?.last_error),
    attributionUrl: data?.attribution_url ?? "https://itemshop.gg/discord",
  };
}

const listSchema = z.object({
  category: z.string().max(40).default(""),
  rarity: z.string().max(60).default(""),
  price: z.string().max(20).default(""),
  availability: z.string().max(20).default(""),
  q: z.string().max(80).default(""),
  sort: z.string().max(20).default("featured"),
  page: z.number().int().min(1).max(500).default(1),
});

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((d) => listSchema.parse(d))
  .handler(async ({ data }) => {
    await ensureCatalogueFresh();
    const db = createPublicClient();
    let query = db.from("products").select(PRODUCT_SUMMARY_COLUMNS, { count: "exact" }).eq("hidden", false);

    if (CATEGORIES.some((c) => c.slug === data.category)) query = query.eq("category", data.category);
    if (data.rarity) query = query.eq("rarity_name", data.rarity);
    if (data.price === "under5") query = query.lt("usd_price", 5);
    else if (data.price === "5to10") query = query.gte("usd_price", 5).lte("usd_price", 10);
    else if (data.price === "over10") query = query.gt("usd_price", 10);
    else if (data.price === "orbs") query = query.is("usd_price", null).eq("price_currency", "Orbs");
    if (data.availability === "available") {
      query = query.eq("sold_out", false).eq("upcoming", false).eq("in_current_shop", true).or("stock.is.null,stock.gt.0");
    } else if (data.availability === "unavailable") {
      query = query.or("sold_out.eq.true,upcoming.eq.true,in_current_shop.eq.false,stock.eq.0");
    }
    const q = data.q.replace(/[%_\\]/g, " ").trim();
    if (q) query = query.ilike("name", `%${q}%`);

    switch (data.sort) {
      case "price-asc":
        query = query.order("usd_price", { ascending: true, nullsFirst: false }).order("price_amount", { ascending: true });
        break;
      case "price-desc":
        query = query.order("usd_price", { ascending: false, nullsFirst: false }).order("price_amount", { ascending: false });
        break;
      case "newest":
        query = query.order("first_seen_at", { ascending: false }).order("id", { ascending: false });
        break;
      case "name":
        query = query.order("name", { ascending: true });
        break;
      case "rarity":
        query = query.order("rarity_rank", { ascending: false }).order("position", { ascending: true });
        break;
      default:
        query = query.order("in_current_shop", { ascending: false }).order("position", { ascending: true });
    }
    query = query.order("id", { ascending: true });

    const from = (data.page - 1) * PAGE_SIZE;
    const [{ data: rows, count, error }, rarities, sync] = await Promise.all([
      query.range(from, from + PAGE_SIZE - 1),
      db.rpc("product_rarities"),
      readSyncInfo(db),
    ]);
    if (error) {
      console.error("[catalog] list failed", error.message);
      return { items: [] as ProductSummary[], total: 0, page: data.page, pageSize: PAGE_SIZE, rarities: [], sync, error: true };
    }
    return {
      items: (rows ?? []) as unknown as ProductSummary[],
      total: count ?? 0,
      page: data.page,
      pageSize: PAGE_SIZE,
      rarities: (rarities.data ?? []).map((r) => ({ name: r.rarity_name, color: r.rarity_color })),
      sync,
      error: false,
    };
  });

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  await ensureCatalogueFresh();
  const db = createPublicClient();
  const base = () =>
    db.from("products").select(PRODUCT_SUMMARY_COLUMNS).eq("hidden", false).eq("in_current_shop", true).not("image_card", "is", null);
  const [featured, recent, rare, reviews, sync] = await Promise.all([
    base().order("position", { ascending: true }).limit(8),
    base().order("first_seen_at", { ascending: false }).order("id", { ascending: false }).limit(8),
    base()
      .order("rarity_rank", { ascending: false })
      .order("usd_price", { ascending: false, nullsFirst: false })
      .limit(8),
    db
      .from("reviews")
      .select("id,display_name,rating,body,verified_purchase,created_at")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(6),
    readSyncInfo(db),
  ]);
  return {
    featured: (featured.data ?? []) as unknown as ProductSummary[],
    recent: (recent.data ?? []) as unknown as ProductSummary[],
    rare: (rare.data ?? []) as unknown as ProductSummary[],
    reviews: reviews.data ?? [],
    sync,
  };
});

export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data }) => {
    await ensureCatalogueFresh();
    const db = createPublicClient();
    const { data: product } = await db
      .from("products")
      .select(`${PRODUCT_SUMMARY_COLUMNS},description,contents,price_regular,first_seen_at`)
      .eq("id", data.id)
      .eq("hidden", false)
      .maybeSingle();
    if (!product) return { product: null, related: [] as ProductSummary[], sync: await readSyncInfo(db) };
    const p = product as unknown as ProductSummary & {
      description: string | null;
      contents: unknown;
      price_regular: number | null;
      first_seen_at: string;
    };
    let relatedQuery = db.from("products").select(PRODUCT_SUMMARY_COLUMNS).eq("hidden", false).neq("id", p.id);
    relatedQuery = p.section_title ? relatedQuery.eq("section_title", p.section_title) : relatedQuery.eq("category", p.category);
    const [related, sync] = await Promise.all([relatedQuery.order("position", { ascending: true }).limit(8), readSyncInfo(db)]);
    // Bundle contents arrive as free-form entries; keep just their names for display.
    const contents = (Array.isArray(p.contents) ? p.contents : [])
      .map((c) => (typeof c === "string" ? c : c && typeof c === "object" && "name" in c ? String((c as { name: unknown }).name) : ""))
      .filter(Boolean);
    return { product: { ...p, contents }, related: (related.data ?? []) as unknown as ProductSummary[], sync };
  });

export const getReviews = createServerFn({ method: "GET" }).handler(async () => {
  const db = createPublicClient();
  const { data } = await db
    .from("reviews")
    .select("id,display_name,rating,body,verified_purchase,created_at")
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(100);
  return data ?? [];
});

export const getHistoryDates = createServerFn({ method: "GET" }).handler(async () => {
  const res = await fetchHistoryDates();
  if (!res.ok) return { ok: false as const, reason: res.reason };
  return { ok: true as const, dates: res.data, attributionUrl: res.attributionUrl };
});

const HISTORY_PAGE = 36;
export const getHistoryDay = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        q: z.string().max(80).default(""),
        category: z.string().max(40).default(""),
        page: z.number().int().min(1).max(500).default(1),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const res = await fetchHistoryDay(data.date);
    if (!res.ok) return { ok: false as const, reason: res.reason };
    const q = data.q.trim().toLowerCase();
    const filtered = res.data.items.filter(
      (i) => (!data.category || i.category === data.category) && (!q || i.name.toLowerCase().includes(q)),
    );
    // Which of these are on sale today, so the page can mark the rest as no longer available.
    const pageItems = filtered.slice((data.page - 1) * HISTORY_PAGE, data.page * HISTORY_PAGE);
    const db = createPublicClient();
    const { data: live } = pageItems.length
      ? await db
          .from("products")
          .select("id")
          .in(
            "id",
            pageItems.map((i) => i.id),
          )
          .eq("in_current_shop", true)
          .eq("hidden", false)
      : { data: [] as { id: string }[] };
    const liveIds = new Set((live ?? []).map((r) => r.id));
    return {
      ok: true as const,
      shopDate: res.data.shopDate,
      exact: res.data.exact,
      total: filtered.length,
      pageSize: HISTORY_PAGE,
      items: pageItems.map((i) => ({ ...i, inCurrentShop: liveIds.has(i.id) })),
      attributionUrl: res.attributionUrl,
    };
  });
