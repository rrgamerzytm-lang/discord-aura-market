import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
import { Attribution } from "@/components/Attribution";
import { Faq } from "@/components/Faq";
import { ProductCard, ProductImage } from "@/components/ProductCard";
import { ReviewCard } from "@/components/ReviewCard";
import { Button } from "@/components/ui/button";
import type { ProductSummary } from "@/lib/catalog";
import { getHome } from "@/lib/catalog.functions";

const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => getHome() });

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery),
  head: () => ({
    meta: [
      { title: "Decors — The Ultimate Discord Cosmetics Marketplace" },
      { name: "description", content: "Discover rare decorations, exclusive collectibles and unique Discord cosmetics." },
      { property: "og:title", content: "Decors — The Ultimate Discord Cosmetics Marketplace" },
      { property: "og:description", content: "Discover rare decorations, exclusive collectibles and unique Discord cosmetics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(homeQuery);
  const heroItems = data.featured.slice(0, 3);
  return (
    <div className="page-enter">
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-10 pt-14 sm:px-6 lg:grid-cols-2 lg:pt-24">
        <div className="space-y-6">
          <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-primary-glow">
            <Sparkles className="size-3.5" /> Live from today's Discord shop
          </span>
          <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl">
            The Ultimate <span className="text-gradient">Discord Cosmetics</span> Marketplace
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Discover rare decorations, exclusive collectibles and unique Discord cosmetics.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="glow" size="lg">
              <Link to="/shop">
                Browse Shop <ArrowRight />
              </Link>
            </Button>
            {data.sync.itemCount != null && (
              <span className="text-sm text-muted-foreground">{data.sync.itemCount.toLocaleString("en-US")} cosmetics listed</span>
            )}
          </div>
          <Attribution sync={data.sync} />
        </div>
        <div className="relative grid grid-cols-3 gap-3 sm:gap-4">
          <div className="absolute inset-0 -z-10 rounded-full bg-primary/30 blur-3xl" />
          {heroItems.map((p, i) => (
            <Link
              key={p.id}
              to="/product/$productId"
              params={{ productId: p.id }}
              className="glass float-slow card-hover aspect-square rounded-3xl p-3"
              style={{ animationDelay: `${i * 0.8}s`, marginTop: i === 1 ? "2.5rem" : 0 }}
              aria-label={p.name}
            >
              <ProductImage src={p.image_card} alt={p.name} eager className="size-full" />
            </Link>
          ))}
        </div>
      </section>

      <ProductRow id="featured" title="Featured decorations" items={data.featured} />
      <ProductRow id="recent" title="Recently added" items={data.recent} />
      <ProductRow id="rare" title="Rare & collectible" items={data.rare} />

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="mb-6 text-2xl font-bold sm:text-3xl">Customer reviews & vouches</h2>
        {data.reviews.length === 0 ? (
          <p className="glass rounded-2xl p-6 text-sm text-muted-foreground">No reviews have been published yet.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.reviews.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        )}
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-12 sm:px-6">
        <h2 className="mb-6 text-center text-2xl font-bold sm:text-3xl">Frequently asked questions</h2>
        <Faq />
      </section>
    </div>
  );
}

function ProductRow({ id, title, items }: { id: string; title: string; items: ProductSummary[] }) {
  if (items.length === 0) return null;
  return (
    <section id={id} className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        <Link to="/shop" className="shrink-0 text-sm font-medium text-primary-glow hover:underline">
          View all
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
