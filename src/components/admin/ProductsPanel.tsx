import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Attribution } from "@/components/Attribution";
import { ProductImage } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminDeleteProduct, adminProducts, adminSaveProduct } from "@/lib/admin.functions";
import { CATEGORIES, formatPrice } from "@/lib/catalog";
import { areaClass, fieldClass, PanelState, Pill } from "./ui";

type Product = Awaited<ReturnType<typeof adminProducts>>["items"][number];
type Draft = {
  id: string | null;
  source: string;
  name: string;
  type: string;
  category: string;
  rarityName: string;
  rarityColor: string;
  priceUsd: string;
  imageUrl: string;
  description: string;
  hidden: boolean;
  stock: string;
};

const EMPTY: Draft = {
  id: null,
  source: "manual",
  name: "",
  type: "Avatar Decoration",
  category: "avatar-decorations",
  rarityName: "",
  rarityColor: "",
  priceUsd: "",
  imageUrl: "",
  description: "",
  hidden: false,
  stock: "",
};

const toDraft = (p: Product): Draft => ({
  id: p.id,
  source: p.source,
  name: p.name,
  type: p.type,
  category: p.category,
  rarityName: p.rarity_name ?? "",
  rarityColor: p.rarity_color ?? "",
  priceUsd: p.override_price_usd != null ? String(p.override_price_usd) : "",
  imageUrl: p.source === "manual" ? (p.image_card ?? "") : "",
  description: p.description ?? "",
  hidden: p.hidden,
  stock: p.stock != null ? String(p.stock) : "",
});

const SOURCES = [
  { value: "", label: "All products" },
  { value: "api", label: "From itemshop.gg" },
  { value: "manual", label: "Added by you" },
  { value: "hidden", label: "Hidden" },
];

export function ProductsPanel() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const load = useServerFn(adminProducts);
  const remove = useServerFn(adminDeleteProduct);
  const products = useQuery({
    queryKey: ["admin", "products", q, source, page],
    queryFn: () => load({ data: { q, source, page } }),
    placeholderData: (prev) => prev,
  });
  const items = products.data?.items ?? [];
  const pages = Math.max(1, Math.ceil((products.data?.total ?? 0) / (products.data?.pageSize ?? 25)));

  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: async (res) => {
      if (res.ok) toast.success("Product deleted.");
      else toast.error("Could not delete the product.");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => toast.error("Could not delete the product."),
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
        <input
          className={fieldClass}
          type="search"
          placeholder="Search by name"
          aria-label="Search products"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={fieldClass}
          aria-label="Filter products"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
        >
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <Button variant="glow" onClick={() => setDraft(EMPTY)}>
          <Plus /> Add product
        </Button>
      </div>
      <Attribution />
      <PanelState loading={products.isPending} error={products.isError} empty={items.length === 0 && "No products match."}>
        <ul className="space-y-2">
          {items.map((p) => (
            <li key={p.id} className="glass grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-3">
              <ProductImage src={p.image_card} alt={p.name} className="size-12 rounded-lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{p.name}</span>
                  {p.source === "manual" && <Pill>Added by you</Pill>}
                  {p.hidden && <Pill tone="warn">Hidden</Pill>}
                  {p.sold_out && <Pill tone="off">Sold out</Pill>}
                  {p.source === "api" && !p.in_current_shop && <Pill>Not in current shop</Pill>}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {p.type} · {formatPrice({ price_amount: p.price_amount, price_label: null, price_currency: p.price_currency, usd_price: p.usd_price })}
                  {p.stock != null && ` · ${p.stock} in stock`}
                </div>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => setDraft(toDraft(p))}>
                  <Pencil />
                </Button>
                {p.source === "manual" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${p.name}`}
                    disabled={del.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete "${p.name}"? This can't be undone.`)) del.mutate(p.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            Page {page} of {pages} · {products.data?.total ?? 0} products
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      </PanelState>
      {draft && <ProductDialog key={draft.id ?? "new"} initial={draft} onClose={() => setDraft(null)} />}
    </div>
  );
}

function ProductDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const queryClient = useQueryClient();
  const saveFn = useServerFn(adminSaveProduct);
  const [d, setD] = useState(initial);
  const manual = d.source === "manual";
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const price = d.priceUsd.trim() === "" ? null : Number(d.priceUsd);
      const stock = d.stock.trim() === "" ? null : Math.floor(Number(d.stock));
      if (price !== null && (!Number.isFinite(price) || price < 0)) throw new Error("Enter a valid price.");
      if (stock !== null && (!Number.isFinite(stock) || stock < 0)) throw new Error("Enter a valid stock number.");
      return saveFn({
        data: {
          id: d.id,
          name: d.name,
          type: d.type,
          category: d.category,
          rarityName: d.rarityName,
          rarityColor: d.rarityColor,
          priceUsd: price,
          imageUrl: d.imageUrl,
          description: d.description,
          hidden: d.hidden,
          stock,
        },
      });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Product saved.");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error && e.message.startsWith("Enter") ? e.message : "Please check the details and try again."),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{d.id ? `Edit ${initial.name}` : "Add product"}</DialogTitle>
          <DialogDescription>
            {manual
              ? "Products you add appear in the shop next to the live catalogue."
              : "The name, picture and Discord price come from itemshop.gg. You can set your price, description, stock and visibility."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {manual && (
            <>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Name</span>
                <input className={fieldClass} required minLength={2} maxLength={120} value={d.name} onChange={(e) => set("name", e.target.value)} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Type</span>
                  <input className={fieldClass} required minLength={2} maxLength={60} value={d.type} onChange={(e) => set("type", e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Category</span>
                  <select className={fieldClass} value={d.category} onChange={(e) => set("category", e.target.value)}>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Rarity (optional)</span>
                  <input className={fieldClass} maxLength={40} placeholder="Legendary" value={d.rarityName} onChange={(e) => set("rarityName", e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Rarity colour (optional)</span>
                  <input className={fieldClass} placeholder="#a855f7" pattern="#[0-9a-fA-F]{6}" value={d.rarityColor} onChange={(e) => set("rarityColor", e.target.value)} />
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Picture link (optional)</span>
                <input className={fieldClass} type="url" maxLength={500} placeholder="https://…" value={d.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} />
              </label>
            </>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">Your price in USD{manual ? "" : " (optional)"}</span>
              <input className={fieldClass} inputMode="decimal" placeholder="4.99" value={d.priceUsd} onChange={(e) => set("priceUsd", e.target.value)} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">Stock (blank = unlimited)</span>
              <input className={fieldClass} inputMode="numeric" value={d.stock} onChange={(e) => set("stock", e.target.value)} />
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Description (optional)</span>
            <textarea className={areaClass} maxLength={2000} value={d.description} onChange={(e) => set("description", e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={d.hidden} onChange={(e) => set("hidden", e.target.checked)} />
            Hide from the shop
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="glow" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
