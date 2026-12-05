/* eslint-disable @typescript-eslint/no-require-imports */
// Customer cart and dealer grouping: a reseller with products from two Telegram channels sets
// shipping fees; a customer orders two products in one cart, another orders one; the reseller
// confirms (one fee per cart), sees the pieces grouped per channel with post dates, copies one
// order per dealer, marks it ordered and ships the cart.
// Needs: local Supabase and the app (no Telegram mock needed).
const { chromium, devices } = require("playwright");
const { execSync } = require("child_process");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.argv[2] ?? ".";
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const stamp = Date.now();
const assert = (ok, msg) => { if (!ok) { console.error("FAIL:", msg); process.exit(1); } console.log("ok:", msg); };
/** Polls the database until the query returns the expected value (server actions finish after the click) */
const until = async (q, want, ms = 8000) => {
  const end = Date.now() + ms;
  let got;
  while (Date.now() < end) { got = sql(q); if (got === want) return got; await new Promise((r) => setTimeout(r, 250)); }
  return got;
};
const img = (n) => `https://picsum.photos/seed/tg${n}/400/500`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`${BASE}/signup`);
  await page.fill('input[name="full_name"]', "Mona Shop");
  await page.fill('input[name="phone"]', "01012345678");
  await page.fill('input[name="email"]', `mona${stamp}@test.local`);
  await page.fill('input[name="password"]', "password123");
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await page.waitForURL(/\/reseller/);
  sql(`update settings set value='10' where key='free_orders'`); // other e2e scripts lower it
  const me = sql(`select id from auth.users where email='mona${stamp}@test.local'`);
  const slug = `mona-${stamp % 100000}`;
  sql(`update profiles set store_slug='${slug}', store_name='منى ستور' where id='${me}'`);

  // Three imported products: two from one channel, one from another; one post is 20 days old
  const seed = (n, title, chan, chanTitle, msg, daysAgo, wholesale, sell, sizes) => {
    const pid = sql(`insert into products (reseller_id, title, wholesale_price, sizes, images, status, source_chat_title, source_chat_username, source_message_id, source_posted_at)
      values ('${me}', '${title}', ${wholesale}, '{${sizes}}', '{${img(n)}}', 'active', '${chanTitle}', '${chan}', ${msg}, now() - interval '${daysAgo} days') returning id`).split("\n")[0];
    sql(`insert into listings (reseller_id, product_id, selling_price, slug) values ('${me}', '${pid}', ${sell}, 'l${n}${stamp % 100000}')`);
    return `l${n}${stamp % 100000}`;
  };
  const dress = seed(1, "فستان كتان", "sayed_wholesale", "سيد للجملة", 101, 3, 250, 370, "S,M,L");
  const blouse = seed(2, "بلوزة شيفون", "sayed_wholesale", "سيد للجملة", 102, 20, 180, 300, "");
  const bag = seed(3, "شنطة جلد", "bags_ataba", "شنط العتبة", 55, 1, 200, 320, "");
  // A caption that names the dealer's channel: the customer must never see it
  sql(`update products set description = E'كتان طبيعي مريح\\nمتاح عند سيد للجملة بس\\nتابعونا على تليجرام t.me/sayed_wholesale\\n#سيد_للجملة #فساتين' where reseller_id='${me}' and source_message_id=101`);

  // Shipping fees
  await page.goto(`${BASE}/reseller/store`);
  await page.fill('input[name="ship_fee_local"]', "50");
  await page.fill('input[name="ship_fee_other"]', "80");
  await page.fill('input[name="free_ship_over"]', "2000");
  await page.getByRole("button", { name: "حفظ الشحن" }).click();
  await page.getByText("اتحفظ").first().waitFor();
  assert(sql(`select ship_fee_local || '|' || ship_fee_other || '|' || free_ship_over from profiles where id='${me}'`) === "50.00|80.00|2000.00", "shipping fees saved");

  // Catalog and product pages show where the product came from and when it was posted
  await page.goto(`${BASE}/reseller`);
  assert(await page.getByText("نزل").first().isVisible(), "catalog shows the post date");

  // Customer 1: two products in one cart, from the store
  const phone = await browser.newContext({ ...devices["iPhone 13"] });
  const c1 = await phone.newPage();
  c1.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await c1.goto(`${BASE}/p/${dress}`);
  const html = await c1.content();
  assert(html.includes("كتان طبيعي مريح"), "product description shown");
  for (const leak of ["sayed_wholesale", "سيد للجملة", "سيد_للجملة", "t.me", "تليجرام", "source_chat"]) assert(!html.includes(leak), `customer page doesn't reveal "${leak}"`);
  assert(await c1.getByText("باقي المحافظات").isVisible(), "product page shows shipping fees");
  await c1.getByRole("button", { name: "ضيف للسلة" }).click();
  await c1.getByText("اختار المقاس").waitFor();
  await c1.selectOption('select[name="size"]', "M");
  await c1.fill('input[name="quantity"]', "2");
  await c1.getByRole("button", { name: "ضيف للسلة" }).click();
  await c1.getByText("اتضاف للسلة").waitFor();
  await c1.goto(`${BASE}/p/${bag}`);
  await c1.getByRole("link", { name: /السلة/ }).waitFor();
  assert((await c1.getByRole("link", { name: /السلة/ }).innerText()).includes("٢"), "cart badge counts 2 pieces");
  await c1.getByRole("button", { name: "اطلب دلوقتي" }).click();
  await c1.waitForURL(/\/cart/);
  await c1.getByText("شنطة جلد").waitFor();
  const cartHtml = await c1.content();
  assert(!/sayed_wholesale|bags_ataba|سيد للجملة|شنط العتبة/.test(cartHtml), "cart page doesn't reveal sources");
  await c1.fill('input[name="customer_name"]', "هالة محمود");
  await c1.fill('input[name="customer_phone"]', "01011112222");
  await c1.selectOption('select[name="governorate"]', "الإسكندرية");
  await c1.fill('textarea[name="address"]', "سموحة شارع النصر عمارة ٤");
  await c1.getByText("٨٠ ج.م").waitFor();
  assert(true, "cart shows the other-governorates fee");
  await c1.screenshot({ path: `${SHOTS}/cart-1-checkout.png`, fullPage: true });
  await c1.getByRole("button", { name: "تأكيد الطلب" }).click();
  await c1.getByText("طلبك وصل").waitFor();
  await c1.screenshot({ path: `${SHOTS}/cart-2-done.png`, fullPage: true });
  const ck = sql(`select count(distinct checkout_id) || '|' || count(*) || '|' || sum(shipping_fee) || '|' || sum(selling_price*quantity) from orders where reseller_id='${me}'`);
  assert(ck === "1|2|80.00|1060.00", `one checkout with 2 lines, shipping once (${ck})`);
  assert(await c1.evaluate(() => !localStorage.getItem("telegomla-cart")), "cart emptied after ordering");

  // Customer 2: the blouse, in Cairo
  const c2 = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  await c2.goto(`${BASE}/p/${blouse}`);
  await c2.getByRole("button", { name: "اطلب دلوقتي" }).click();
  await c2.waitForURL(/\/cart/);
  await c2.fill('input[name="customer_name"]', "نهى سامي");
  await c2.fill('input[name="customer_phone"]', "01233334444");
  await c2.selectOption('select[name="governorate"]', "القاهرة");
  await c2.fill('textarea[name="address"]', "المعادي شارع ٩ عمارة ١٢");
  await c2.getByRole("button", { name: "تأكيد الطلب" }).click();
  await c2.getByText("طلبك وصل").waitFor();
  assert(sql(`select shipping_fee from orders where reseller_id='${me}' and customer_phone='01233334444'`) === "50.00", "Cairo shipping fee");

  // Reseller confirms both carts: one fee entry per cart
  await page.goto(`${BASE}/reseller/orders`);
  await page.getByText("هالة محمود").waitFor();
  await page.screenshot({ path: `${SHOTS}/cart-3-customer-orders.png`, fullPage: true });
  await page.getByRole("button", { name: /كلمت العميل وأكد \(كل المنتجات\)/ }).click();
  await until(`select count(*) from orders where reseller_id='${me}' and status='confirmed'`, "2");
  await page.reload();
  await page.getByRole("button", { name: "كلمت العميل وأكد" }).first().click();

  assert(await until(`select count(*) from orders where reseller_id='${me}' and status='confirmed'`, "3") === "3", "all 3 lines confirmed");
  assert(sql(`select count(*) from ledger_entries where profile_id='${me}' and kind='platform_fee'`) === "2", "fee charged once per cart (2 carts)");

  // Dealers tab: grouped by channel, with quantities and post dates
  await page.goto(`${BASE}/reseller/orders?tab=dealers`);
  const sayed = page.locator("section", { hasText: "سيد للجملة" });
  await sayed.waitFor();
  assert((await sayed.innerText()).includes("٣ قطعة من ٢ عميل"), "Sayed group: 3 pieces from 2 customers");
  assert(await sayed.getByText("أكتر من أسبوعين").isVisible(), "old post flagged");
  const bags = page.locator("section", { hasText: "شنط العتبة" });
  assert((await bags.innerText()).includes("١ قطعة"), "bag channel grouped separately");
  await page.screenshot({ path: `${SHOTS}/cart-4-dealers.png`, fullPage: true });
  await sayed.getByRole("button", { name: "انسخ الطلب" }).first().click();
  const bulk = await page.evaluate(() => navigator.clipboard.readText());
  assert(bulk.includes("فستان كتان (مقاس M) × ٢") && bulk.includes("بلوزة شيفون × ١") && bulk.includes("t.me/sayed_wholesale/101"), `bulk text aggregates items:\n${bulk}`);
  await sayed.getByRole("button", { name: "انسخ الطلب" }).nth(1).click();
  const drop = await page.evaluate(() => navigator.clipboard.readText());
  assert(drop.includes("هالة محمود") && drop.includes("نهى سامي") && drop.includes("سموحة"), "drop-ship text has customer addresses");
  assert(drop.includes("ابعت الشحنة باسم «منى ستور»"), "drop-ship text asks the dealer to ship under the store's name");
  assert(drop.includes("تاجر تاني"), "drop-ship text warns the cart has products from another dealer");
  await sayed.getByRole("button", { name: "اتطلب من التاجر" }).click();
  await page.getByText("كله اتطلب من التاجر").waitFor();
  assert(sql(`select count(*) from orders where reseller_id='${me}' and sourced_at is not null`) === "2", "Sayed lines marked as ordered");

  // Sayed's goods arrive
  await sayed.getByRole("button", { name: "وصلت البضاعة" }).click();
  await page.getByText("كله اتطلب ووصل").waitFor();
  assert(sql(`select count(*) from orders where reseller_id='${me}' and received_at is not null`) === "2", "Sayed lines marked as received");

  // Customer 1's cart is from two channels: the bag dealer ships its part, then the rest ships
  await page.goto(`${BASE}/reseller/orders`);
  const card = page.locator(".card", { hasText: "هالة محمود" });
  assert(await card.getByText("الطلب ده من ٢ تجار").isVisible(), "mixed cart explained");
  assert(await card.getByText("البضاعة وصلت").isVisible(), "received part shown");
  const forms = card.locator("form", { has: page.getByRole("button", { name: "اتشحن الجزء ده" }) });
  assert((await forms.count()) === 2, "one ship form per dealer");
  await page.screenshot({ path: `${SHOTS}/cart-5-mixed.png`, fullPage: true });
  const bagForm = card.locator("div.space-y-1", { hasText: "شنط العتبة" }).locator("form", { has: page.getByRole("button", { name: "اتشحن الجزء ده" }) });
  await bagForm.locator('input[name="tracking"]').fill("BAG-1");
  await bagForm.getByRole("button", { name: "اتشحن الجزء ده" }).click();
  await page.waitForTimeout(1000);
  const st = sql(`select string_agg(p.title || ':' || o.status || ':' || coalesce(o.tracking_number,'-'), ',' order by p.title) from orders o join products p on p.id=o.product_id where o.reseller_id='${me}' and o.customer_phone='01011112222'`);
  assert(st === "شنطة جلد:shipped:BAG-1,فستان كتان:confirmed:-", `only the bag part shipped (${st})`);
  await page.reload();
  await page.locator(".card", { hasText: "هالة محمود" }).locator('input[name="tracking"]').last().fill("BOS-77");
  await page.locator(".card", { hasText: "هالة محمود" }).getByRole("button", { name: /اتشحن/ }).last().click();
  await page.waitForTimeout(1000);
  const st2 = sql(`select string_agg(p.title || ':' || o.status || ':' || o.tracking_number, ',' order by p.title) from orders o join products p on p.id=o.product_id where o.reseller_id='${me}' and o.customer_phone='01011112222'`);
  assert(st2 === "شنطة جلد:shipped:BAG-1,فستان كتان:shipped:BOS-77", `each part has its own tracking number (${st2})`);
  await page.reload();
  await page.screenshot({ path: `${SHOTS}/cart-6-shipped.png`, fullPage: true });

  console.log("ALL PASSED");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
