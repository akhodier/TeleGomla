# سوق الموزعين (Resellers Market) — MVP

A platform that connects wholesale dealers who sell through Telegram channels with freelance resellers.

- **Dealers** add a bot to their Telegram channel. Every post with photos and a price becomes a draft product they publish with one tap. Replying «خلص» to a post marks it out of stock.
- **Resellers** browse the catalog, set their selling price, and get a ready-made post and an order link to share on WhatsApp, Facebook, or Telegram.
- **Customers** order on a mobile page (cash on delivery). The reseller calls to confirm, the dealer prepares it, and the platform books the courier (Bosta).
- **Money**: when an order is delivered, the reseller's margin and the dealer's wholesale price (minus the platform fee) are credited to an internal ledger. Refused orders charge the reseller a refusal fee. Users request payouts (InstaPay, wallet, bank), and the admin marks them paid.

Stack: Next.js 15 (App Router, Arabic RTL), Supabase (Postgres, auth, storage, RLS), Telegram Bot API webhook, Claude for reading Arabic post captions, Bosta API, deployed on Cloudflare Workers through the OpenNext adapter.

## Order flow

| Status | Who moves it | Next |
| --- | --- | --- |
| `new` | Customer submits the order page | Reseller calls and confirms, or cancels |
| `confirmed` | Reseller | Dealer accepts, or cancels |
| `accepted` | Dealer | Admin books Bosta → `shipped` |
| `shipped` | Admin | `delivered` or `refused` |
| `delivered` | Admin | Ledger credited automatically |
| `refused` → `returned` | Admin | Reseller charged the refusal fee |

Dealers never see the customer's phone or address, so orders can't be taken off the platform.

### Products from dealers who aren't on the platform

Many dealers won't add the bot to their channel. A reseller can still sell their products:

1. On «منتجات التجار» the reseller presses «اربط تليجرام», which opens `t.me/<bot>?start=CODE` and links their Telegram account.
2. They forward a product post (album and caption) from any channel to the bot in a private chat. If the channel blocks forwarding, they can send the photos with a caption themselves. The bot imports it as a product only that reseller can see, and replies with its link. If the channel belongs to a dealer already on the platform, the bot points to the catalog product instead.
3. The reseller checks the wholesale price, sets a selling price and shares the link as usual.
4. When an order comes in, the reseller confirms it, buys the item from the dealer, and presses «البضاعة جاهزة للشحن» with the pickup address. The admin books Bosta as usual.
5. On delivery the reseller is credited the full sale price minus the platform fee, because they paid the dealer themselves. Refusals charge the usual refusal fee.

### Importing a whole public channel by link

On «استيراد من قناة» (`/reseller/import`) the reseller pastes a public channel link (`https://t.me/name` or `@name`).

1. The server reads Telegram's public web preview, `https://t.me/s/<name>` (about 20 posts per page), with no bot and no login. Private channels (invite links with `+`) and channels with the preview turned off can't be read this way, so the page points to the forward-to-bot flow instead.
2. All posts with photos are parsed in one Claude call (`parsePosts`) and saved as **draft** products owned by the reseller. Text-only posts and posts Claude says aren't products are skipped. Posts already imported, by link or by forwarding, aren't added twice.
3. The reseller reviews each draft: name, wholesale price, selling price, sizes and colors. A markup rule (+N EGP or +N%) fills the selling prices in bulk. «انشر» copies the photos from Telegram's CDN into our storage, makes the product live and creates the order link. «مش عايزه» archives it.
4. Saved channels have «هات الجديد» (new posts) and «بوستات أقدم» (page back).

Orders for these products follow the reseller-sourced flow above.

### Reseller stores

Each reseller sets a store name, link name, short bio and WhatsApp number on «متجري» (`/reseller/store`). The store lists every published product that isn't hidden; each product opens its normal order page, which links back to the store.

- Without a store domain the store is at `<site>/s/<slug>`.
- With `NEXT_PUBLIC_STORE_DOMAIN=telegomla.com` (a build variable) every store is `https://<slug>.telegomla.com` and product links use the store's subdomain. The middleware rewrites `/` on a store subdomain to that store. On Cloudflare this needs the domain on Cloudflare, a proxied wildcard DNS record (`*` → `AAAA 100::`), and a Worker route `*.telegomla.com/*` for this worker (Workers Custom Domains don't take wildcards).
- `profiles.custom_domain` is reserved for a paid custom-domain upgrade. Only the admin can set it; serving it still needs a Cloudflare for SaaS custom hostname and a host lookup in the middleware.

### Sharing on WhatsApp

Every product has «شارك على واتساب» (on its page, in «منتجاتي», and right after publishing). On a phone it opens the share sheet with the photo attached and the caption, price and order link as text (also copied to the clipboard, since some WhatsApp versions drop the text when a photo is attached). On a computer it opens `wa.me` with the text and link. The reseller sends each post themselves; nothing posts to WhatsApp automatically. «منتجاتي» counts shares and filters «لسه ما اتشاركش» so resellers can work through the list.

## Setup

1. **Supabase**: create a project, then apply the schema:
   `npx supabase link --project-ref <ref> && npx supabase db push`
   (or paste `supabase/migrations/*.sql` into the SQL editor).
2. **Telegram**: create a bot with @BotFather. In the bot's settings, keep privacy mode on (channel posts still arrive when the bot is a channel admin).
3. **Cloudflare Workers**: in Workers & Pages, connect the repository (Workers Builds). Keep the default build command (`npm run build`, which runs the OpenNext build) and deploy command (`npx wrangler deploy`).
   - Under **Settings → Build → Variables**, add the `NEXT_PUBLIC_*` variables from `.env.example`. Next.js bakes these into the build, so they must exist at build time.
   - Under **Settings → Variables and secrets**, add the same `NEXT_PUBLIC_*` values, plus these as secrets: `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, and `BOSTA_API_KEY` if you have one.
   - `NEXT_PUBLIC_SITE_URL` can be left empty. Share links then use the site's own domain.
4. **Webhook**: after the first deploy, sign in as admin and press «ربط البوت بالموقع» under Admin → الإعدادات. The card shows the bot's username, whether Telegram points at this site, and Telegram's last delivery error. From a terminal, `TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... ./scripts/set-telegram-webhook.sh https://telegomla.<your-subdomain>.workers.dev` does the same.
5. **Auth links**: in Supabase → Authentication → URL Configuration, set **Site URL** to the live site and add `https://<your-site>/**` under Redirect URLs. Password-reset emails link to `/auth/callback`, then `/account/password`.
6. **First admin**: sign up normally, then in the Supabase SQL editor run
   `update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');`
7. **Fees**: set the platform fee, shipping fee and refusal fee in Admin → الإعدادات.

`ANTHROPIC_API_KEY` is optional: without it a simple parser picks the title and price, and the dealer fixes the rest before publishing. `BOSTA_API_KEY` is optional too: without it, "book courier" records a manual booking and the admin creates the shipment in the Bosta dashboard. Check the Bosta request fields in `src/lib/bosta.ts` against Bosta's current API docs before turning the key on.

## Local development

```bash
npm install
npx supabase start          # needs Docker; applies the migration
cp .env.example .env.local  # fill in the local URL and keys printed by supabase start
npm run dev        # Next.js dev server
npm run preview    # the real Cloudflare worker locally (put env vars in .dev.vars)
```

### End-to-end check

`scripts/e2e/order-loop.js` drives the whole loop in a browser: dealer signup, Telegram channel link and album import (against `scripts/e2e/telegram-mock.js`), publish, admin approval, reseller pricing, a customer order on a phone screen, confirm, accept, courier booking, delivery, balances, payout, and the «خلص» stock reply.

```bash
node scripts/e2e/telegram-mock.js &      # fake Telegram API on :4010
# .env.local: TELEGRAM_API_BASE=http://127.0.0.1:4010, TELEGRAM_WEBHOOK_SECRET=testsecret
npm run build:next && npm start &     # or: npm run build && npx wrangler dev --port 8787
BASE_URL=http://localhost:3000 node scripts/e2e/order-loop.js /tmp/shots
BASE_URL=http://localhost:3000 node scripts/e2e/forward-import.js /tmp/shots   # reseller forwards a post, sells it, gets paid
BASE_URL=http://localhost:3000 node scripts/e2e/channel-store.js /tmp/shots    # channel link import, review, store, WhatsApp share, order
# .env.local for channel-store.js: TELEGRAM_PREVIEW_BASE=http://127.0.0.1:4010 (the mock serves /s/<name>)
```

## Not in the MVP yet

- SMS/OTP confirmation (the reseller confirms by phone instead).
- Bosta webhooks for automatic delivered/refused updates (the admin updates statuses).
- Automatic payouts, multiple couriers, analytics.
- Scheduled Facebook page and Instagram posting (planned next, through Meta's API).
