<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- itemshop.gg data is copied into the `products` table by `src/lib/itemshop.server.ts` (claimed refresh window + ETag); pages read the table, never the API per visitor. Why: rate limits and stale-data fallback.
- Order totals are priced on the server from `products` (`priceOrder`); order/payment/review writes go through server functions, not browser inserts. Why: prices and verified labels can't be forged.
- Payments go through the `PaymentProvider` seam in `src/lib/payments.server.ts`; only the simulated provider exists. Why: real gateway swaps in later without touching pages.
- Admin server functions call `assertAdmin` (has_role) themselves. Why: route guards protect pages only.
- Signed-in pages live under `src/routes/_authenticated/` (browser-only gate, redirects to `/auth`); `/admin` picks its tab from the `tab` search param and its panels live in `src/components/admin/`. Why: one gate, public pages stay server-rendered.
