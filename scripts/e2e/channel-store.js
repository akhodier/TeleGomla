/* eslint-disable @typescript-eslint/no-require-imports */
// Reseller pastes a public channel link, reviews the drafts, publishes with a selling price,
// sets up a store, shares on WhatsApp, and a customer orders from the store.
// Needs: local Supabase, the app, and scripts/e2e/telegram-mock.js on :4010 (also serves t.me/s/<name>),
// with TELEGRAM_PREVIEW_BASE=http://127.0.0.1:4010 in the app's env.
const { chromium, devices } = require("playwright");
const { execSync } = require("child_process");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.argv[2] ?? ".";
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const stamp = Date.now();
const assert = (ok, msg) => { if (!ok) { console.error("FAIL:", msg); process.exit(1); } console.log("ok:", msg); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`${BASE}/signup`);
  await page.fill('input[name="full_name"]', "Sara Store");
  await page.fill('input[name="phone"]', "01012345678");
  await page.fill('input[name="email"]', `sara${stamp}@test.local`);
  await page.fill('input[name="password"]', "password123");
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await page.waitForURL(/\/reseller/);
  const me = sql(`select id from auth.users where email='sara${stamp}@test.local'`);

  // 1) Bad links and private channels get a clear message
  await page.goto(`${BASE}/reseller/import`);
  await page.fill('input[name="link"]', "https://t.me/+AbCdEf123");
  await page.getByRole("button", { name: "استورد" }).click();
  await page.getByText("القناة خاصة").waitFor();
  assert(true, "invite link explains private channels");
  await page.fill('input[name="link"]', "https://t.me/private_chan");
  await page.getByRole("button", { name: "استورد" }).click();
  await page.getByText("مش عامة").waitFor();
  assert(true, "channel without preview explains forwarding instead");

  // 2) Import a public channel
  await page.fill('input[name="link"]', "https://t.me/sayed_wholesale");
  await page.getByRole("button", { name: "استورد" }).click();
  await page.getByText("منتج جديد للمراجعة").waitFor();
  const drafts = sql(`select count(*) from products where reseller_id='${me}' and status='draft'`);
  assert(drafts === "2", `2 product posts became drafts, the text-only post was skipped (${drafts})`);
  const album = sql(`select wholesale_price || '|' || array_length(images,1) || '|' || source_chat_title from products where reseller_id='${me}' and source_message_id=101`);
  assert(album.startsWith("250.00|2|"), `album has 2 photos and wholesale 250 (${album})`);
  await page.reload();
  await page.screenshot({ path: `${SHOTS}/ch-1-review.png`, fullPage: true });

  // Importing again doesn't duplicate
  await page.getByRole("button", { name: "هات الجديد" }).click();
  await page.getByText("موجودين عندك قبل كده").waitFor();
  assert(sql(`select count(*) from products where reseller_id='${me}'`) === "2", "re-import does not duplicate");

  // Older posts
  await page.getByRole("button", { name: "بوستات أقدم" }).click();
  await page.getByText("1 منتج جديد").waitFor();
  assert(sql(`select count(*) from products where reseller_id='${me}' and source_message_id=90`) === "1", "older page imported");
  await page.reload();

  // 3) Bulk markup and publish
  await page.fill('input[type="number"] >> nth=0', "120");
  await page.getByRole("button", { name: "طبّق على المحدد" }).click();
  // Skip the older one
  const skipBtns = page.getByRole("button", { name: "مش عايزه" });
  await skipBtns.last().click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /انشر المحدد/ }).click();
  await page.getByText("اتنشر في متجرك").first().waitFor();
  await page.waitForFunction(() => document.querySelectorAll("a[href*='/p/']").length >= 2, null, { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/ch-2-published.png`, fullPage: true });
  const live = sql(`select string_agg(p.wholesale_price || '>' || l.selling_price, ',' order by p.source_message_id) from listings l join products p on p.id=l.product_id where l.reseller_id='${me}'`);
  assert(live === "250.00>370.00,180.00>300.00", `listings priced at wholesale + 120 rounded to 5 (${live})`);
  const imgs = sql(`select string_agg(array_to_string(images, ' '), ' ') from products where reseller_id='${me}' and status='active'`);
  assert(!imgs.includes("4010/cdn") && imgs.includes("/storage/v1/object/public/product-images/"), "published photos copied to storage");
  assert(sql(`select status from products where reseller_id='${me}' and source_message_id=90`) === "archived", "skipped draft archived");

  // 4) Store setup
  await page.goto(`${BASE}/reseller/store`);
  await page.fill('input[name="store_name"]', "سارة فاشون");
  await page.fill('input[name="store_slug"]', "admin");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await page.getByText("محجوز").waitFor();
  assert(true, "reserved store name refused");
  const slug = `sara-${stamp % 100000}`;
  await page.fill('input[name="store_slug"]', slug);
  await page.fill('textarea[name="store_bio"]', "فساتين وبلوزات صيفي");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await page.getByText("اتحفظ").waitFor();
  await page.reload();
  assert(await page.getByRole("link", { name: new RegExp(`/s/${slug}`) }).isVisible(), "store link shown");

  // Hide one product from the store
  await page.goto(`${BASE}/reseller/listings`);
  await page.getByRole("button", { name: "إخفاء من المتجر" }).last().click();
  await page.getByText("مخفي من المتجر").waitFor();

  // WhatsApp share on desktop opens wa.me with the text and link, and is counted
  await ctx.route("https://wa.me/**", (r) => r.fulfill({ body: "whatsapp" }));
  const [popup] = await Promise.all([ctx.waitForEvent("page"), page.getByRole("button", { name: "واتساب" }).first().click()]);
  const wa = decodeURIComponent(popup.url());
  assert(/wa\.me|whatsapp\.com/.test(wa) && wa.includes("/p/") && wa.includes("٣٧٠"), `WhatsApp opens with price and link (${wa.slice(0, 120)})`);
  await popup.close();
  await page.waitForTimeout(800);
  assert(sql(`select sum(share_count) from listings where reseller_id='${me}'`) === "1", "share counted");
  await page.reload();
  await page.screenshot({ path: `${SHOTS}/ch-3-listings.png`, fullPage: true });

  // 5) Customer opens the store on a phone and orders
  const phone = await browser.newContext({ ...devices["iPhone 13"] });
  const cust = await phone.newPage();
  await cust.goto(`${BASE}/s/${slug}`);
  await cust.screenshot({ path: `${SHOTS}/ch-4-store.png`, fullPage: true });
  assert(await cust.getByRole("heading", { name: "سارة فاشون" }).isVisible(), "store page shows the store name");
  const cards = await cust.locator("a[href^='/p/']").count();
  assert(cards === 1, `hidden product not in the store (${cards} shown)`);
  assert(!(await cust.getByRole("link", { name: "دخول" }).isVisible().catch(() => false)), "no platform navigation on the store");
  await cust.locator("a[href^='/p/']").first().click();
  await cust.waitForURL(/\/p\//);
  assert(await cust.getByRole("link", { name: /سارة فاشون.*كل المنتجات/ }).isVisible(), "product page links back to the store");
  await cust.selectOption('select[name="size"]', "L").catch(() => {});
  await cust.getByRole("button", { name: "اطلب دلوقتي" }).click();
  await cust.waitForURL(/\/cart/);
  await cust.fill('input[name="customer_name"]', "منى علي");
  await cust.fill('input[name="customer_phone"]', "01112345679");
  await cust.selectOption('select[name="governorate"]', "القاهرة");
  await cust.fill('textarea[name="address"]', "مدينة نصر شارع عباس العقاد");
  await cust.getByRole("button", { name: "تأكيد الطلب" }).click();
  await cust.getByText("طلبك وصل").waitFor();
  await cust.screenshot({ path: `${SHOTS}/ch-5-ordered.png`, fullPage: true });
  assert(sql(`select count(*) from orders where reseller_id='${me}' and dealer_id is null`) === "1", "order created for the reseller");

  console.log("ALL PASSED");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
