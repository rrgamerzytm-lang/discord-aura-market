# Discord Aura Market

Build a Complete Premium Discord Cosmetics Marketplace



Build a fully functional, modern, responsive Discord cosmetics marketplace. This should be a real interactive website, not just a static design.



The marketplace specializes in Discord avatar decorations, profile effects, nameplates, rare cosmetics, limited-edition items and bundles.



The website should have a premium dark gaming aesthetic with black backgrounds, deep purple gradients, glowing accents, smooth animations and beautiful product cards.



1. WEBSITE DESIGN



Create a premium storefront with:



- Black and dark purple color scheme.

- Purple glowing gradients.

- Modern glassmorphism UI.

- Smooth page transitions.

- Beautiful hover effects.

- Professional typography.

- Responsive desktop, tablet and mobile layouts.

- Modern loading animations.



Make the website feel like a professional digital collectibles marketplace.



2. HOMEPAGE



Create an attractive landing page containing:



- Navigation bar with logo and menu.

- Hero section with the headline "The Ultimate Discord Cosmetics Marketplace".

- Subtitle: "Discover rare decorations, exclusive collectibles and unique Discord cosmetics."

- Browse Shop button.

- Featured decorations.

- Recently added products.

- Rare and collectible products.

- Customer reviews and vouches.

- Frequently asked questions.

- Footer with support, terms and privacy links.



3. LIVE DISCORD SHOP API INTEGRATION



Integrate the Itemshop.gg Discord Shop API.



API BASE:

https://itemshop.gg/api/v1



TODAY'S SHOP ENDPOINT:

GET https://itemshop.gg/api/v1/shop/discord



This endpoint does not require an API key.



Fetch actual Discord cosmetics from the API and automatically populate the marketplace.



Use these response fields:



- data.game

- data.shopDate

- data.updatedAt

- data.itemCount

- data.sections

- sections.title

- sections.items

- items.id

- items.name

- items.type

- items.rarity.name

- items.rarity.color

- items.price.amount

- items.price.currency

- items.images.card

- items.images.render

- items.availability

- items.soldOut

- items.bundle

- items.contents



IMPORTANT:

Read the actual API response and documentation before implementing. Do not invent endpoints, response fields or product information.



4. PRODUCT CATALOGUE



Automatically organize API products into these categories:



- Avatar Decorations

- Profile Effects

- Nameplates

- Bundles

- Other Cosmetics



Every product card must display:



- Authentic product image.

- Product name.

- Product type.

- Rarity badge.

- Rarity color from API.

- Price.

- Availability.

- View Details button.



Add filters for:



- Product category.

- Rarity.

- Price.

- Availability.



Add a search bar that searches product names.



Add sorting options:



- Lowest price.

- Highest price.

- Newest.

- Alphabetical.

- Rarity.



5. PRODUCT DETAILS PAGE



When a customer clicks a decoration, open a detailed product page.



Include:



- Large product preview.

- Product name.

- Product ID.

- Product category.

- Rarity.

- Price.

- Availability status.

- Description.

- Bundle contents when available.

- Add to Cart button.

- Related products.



Use actual API images and product data.



6. HISTORICAL DISCORD SHOP



Prepare integration with the Itemshop.gg historical API.



Endpoints:



GET /history/discord



GET /history/discord/{date}



Create a historical catalogue page where customers can browse previously recorded shop rotations.



Include:



- Historical shop dates.

- Previously available decorations.

- Product images.

- Product names.

- Original recorded prices.

- Search and filtering.



Historical products must be clearly marked as historical or unavailable when appropriate.



For historical endpoints, use a secure server-side API key.



7. AUTOMATIC API UPDATES



The website should:



- Automatically refresh shop information.

- Avoid excessive API requests.

- Respect API rate limits.

- Use caching.

- Support ETags and conditional requests where supported.

- Display the last updated time.

- Handle API errors gracefully.

- Show the last successfully retrieved data if the API is temporarily unavailable.



Do not repeatedly request the API for every customer.



Display a visible clickable "Data from itemshop.gg" attribution wherever API data is displayed.



8. SHOPPING CART



Create a complete shopping cart interface.



Include:



- Product images.

- Product names.

- Selected quantities where applicable.

- Individual prices.

- Total price.

- Remove product option.

- Continue shopping button.

- Proceed to checkout button.



9. CRYPTOCURRENCY CHECKOUT UI



Create a professional checkout experience.



Supported payment options in the interface:



- USDT.

- Bitcoin.

- Ethereum.

- Other supported cryptocurrencies.



Include:



- Order summary.

- Customer email.

- Payment method selection.

- Payment instructions.

- QR code placeholder.

- Transaction reference field.

- Payment pending screen.

- Payment confirmed screen.

- Payment expired screen.



For the initial version, use simulated payment data.



Prepare the architecture for a future legitimate cryptocurrency payment gateway integration.



Never request or store customers' private wallet keys.



10. AUTOMATED FULFILLMENT SYSTEM - PLANNED FEATURE



Create a beautiful automation dashboard and customer-facing delivery status system.



The intended workflow:



1. Customer selects a cosmetic.

2. Customer completes checkout.

3. Payment is verified.

4. The order enters the fulfillment queue.

5. An authorized supplier or fulfillment integration receives the order.

6. The fulfillment system processes the request.

7. Delivery information is associated with the customer's order.

8. Customer sees the delivery status on their dashboard.



Create these visual order stages:



- Order Received.

- Payment Confirmed.

- Awaiting Fulfillment.

- Processing.

- Completed.

- Failed / Refunded.



IMPORTANT:

For this initial build, implement only the frontend and simulated fulfillment workflow.



Do not implement automated Discord account login, unofficial purchase endpoints, browser automation or unauthorized purchasing.



Keep the architecture ready for future authorized integrations.



11. CUSTOMER ACCOUNT DASHBOARD



Create customer accounts and a dashboard.



Include:



- Profile information.

- Email.

- Order history.

- Purchased products.

- Payment status.

- Fulfillment status.

- Order details.

- Customer support.

- Review submission.



12. ADMIN DASHBOARD



Create a separate protected admin dashboard.



Include:



- Total orders.

- Total revenue.

- Completed orders.

- Pending orders.

- Failed orders.

- Recent transactions.

- Customer management.

- Product management.

- Catalogue management.

- Order management.

- Fulfillment queue.

- API connection status.

- Last API synchronization.

- Sales analytics.



Allow administrators to:



- Add products manually.

- Edit product information.

- Hide products.

- Manage prices.

- Manage inventory.

- Update order statuses.

- Review customer feedback.



API-sourced products should be distinguishable from manually managed products.



13. CUSTOMER REVIEWS AND VOUCHES



Create a customer review system.



Include:



- Star ratings.

- Customer reviews.

- Verified purchase labels.

- Customer profile names.

- Review dates.

- Admin moderation.



Only show verified purchase labels for orders that have actually been verified.



14. SUPPORT SYSTEM



Create:



- Contact support page.

- FAQ section.

- Order-related support requests.

- Customer inquiry form.

- Support status tracking.



15. DATABASE AND BACKEND ARCHITECTURE



Use a suitable database such as Supabase.



Create appropriate tables for:



- Users.

- Products.

- Orders.

- Order items.

- Payments.

- Reviews.

- Support tickets.

- Fulfillment records.

- API synchronization records.



Implement secure authentication and role-based admin access.



Keep all secret API credentials on the server.



Never expose private API keys or payment credentials in frontend code.



16. FINAL REQUIREMENTS



Build a real interactive website, not a screenshot or static mockup.



All navigation links and buttons should work.



Use authentic Itemshop.gg API data whenever available.



Use placeholder information only where necessary.



Make the entire website visually consistent.



Prioritize performance, mobile responsiveness, security and clean code.



Build the storefront and live catalogue integration first. Keep payment processing and automated fulfillment in test mode until separately configured and authorized.



The final result should look and feel like a premium, professional Discord cosmetics marketplace.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b02b8229-9d34-4f91-82ad-87147d1260da).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
