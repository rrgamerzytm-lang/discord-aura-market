import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps, type SearchSchemaInput } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";
import { Attribution } from "@/components/Attribution";
import { ProductCard } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORIES } from "@/lib/catalog";
import { listProducts } from "@/lib/catalog.functions";

type ShopSearch = { category: string; rarity: string; price: string; availability: string; q: string; sort: string; page: number };

const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
const shopQuery = (s: ShopSearch) => queryOptions({ queryKey: ["products", s], queryFn: () => listProducts({ data: s }) });

export const Route = createFileRoute("/shop")({
  // SearchSchemaInput makes every key optional for links into /shop; the output stays fully defaulted.
  validateSearch: (search: Partial<Record<keyof ShopSearch, unknown>> & SearchSchemaInput): ShopSearch => ({
    category: str(search["category"]),
    rarity: str(search["rarity"]),
    price: str(search["price"]),
    availability: str(search["availability"]),
    q: str(search["q"]),
    sort: str(search["sort"]) || "featured",
    page: Math.max(1, Math.min(500, Math.floor(Number(search["page"])) || 1)),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(shopQuery(deps)),
  head: () => ({
    meta: [
      { title: "Shop Discord Cosmetics — Decors" },
      { name: "description", content: "Browse avatar decorations, profile effects, nameplates and bundles from today's Discord shop." },
      { property: "og:title", content: "Shop Discord Cosmetics — Decors" },
      { property: "og:description", content: "Browse avatar decorations, profile effects, nameplates and bundles from today's Discord shop." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="mx-auto max-w-xl px-4 py-24 text-center text-muted-foreground">The shop couldn't be loaded. {error instanceof Error ? error.message : ""}</p>
  ),
  notFoundComponent: () => <p className="px-4 py-24 text-center text-muted-foreground">Nothing here.</p>,
  component: Shop,
});

const selectClass = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground";

function Shop() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(shopQuery(search));
  const [term, setTerm] = useState(search.q);
  const set = (patch: Partial<ShopSearch>) => void navigate({ to: ".", search: (prev) => ({ ...prev, page: 1, ...patch }) });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">Shop</h1>
      <Attribution sync={data.sync} className="mt-3" />

      <form
        className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: term.trim() });
        }}
      >
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search product names" aria-label="Search product names" className="h-10 bg-card" />
        <Button type="submit" variant="glow">
          <Search /> Search
        </Button>
      </form>

      <div className="glass mt-4 grid grid-cols-2 gap-3 rounded-2xl p-4 lg:grid-cols-5">
        <label className="space-y-1 text-xs text-muted-foreground">
          Category
          <select className={selectClass} value={search.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Rarity
          <select className={selectClass} value={search.rarity} onChange={(e) => set({ rarity: e.target.value })}>
            <option value="">All rarities</option>
            {data.rarities.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Price
          <select className={selectClass} value={search.price} onChange={(e) => set({ price: e.target.value })}>
            <option value="">Any price</option>
            <option value="under5">Under $5</option>
            <option value="5to10">$5 – $10</option>
            <option value="over10">Over $10</option>
            <option value="orbs">Orbs only</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Availability
          <select className={selectClass} value={search.availability} onChange={(e) => set({ availability: e.target.value })}>
            <option value="">Any</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </label>
        <label className="col-span-2 space-y-1 text-xs text-muted-foreground lg:col-span-1">
          Sort by
          <select className={selectClass} value={search.sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="featured">Featured</option>
            <option value="price-asc">Lowest price</option>
            <option value="price-desc">Highest price</option>
            <option value="newest">Newest</option>
            <option value="name">Alphabetical</option>
            <option value="rarity">Rarity</option>
          </select>
        </label>
      </div>

      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
        {data.total.toLocaleString("en-US")} product{data.total === 1 ? "" : "s"}
      </p>
      {data.items.length === 0 ? (
        <p className="glass mt-4 rounded-2xl p-10 text-center text-muted-foreground">
          {data.error ? "The catalogue is temporarily unavailable. Please try again shortly." : "No products match these filters."}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {data.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-4" aria-label="Pagination">
          <Button variant="glass" disabled={search.page <= 1} onClick={() => set({ page: search.page - 1 })}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {search.page} of {pages}
          </span>
          <Button variant="glass" disabled={search.page >= pages} onClick={() => set({ page: search.page + 1 })}>
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
