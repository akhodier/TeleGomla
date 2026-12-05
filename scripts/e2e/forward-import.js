/* eslint-disable @typescript-eslint/no-require-imports */
// Reseller forwards a post from a channel whose dealer isn't on the platform, then sells it.
// Needs: local Supabase, `next dev`, and scripts/e2e/telegram-mock.js on :4010.
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.argv[2] ?? ".";
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const hook = (update) => fetch(`${BASE}/api/telegram/webhook`, {
  method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "testsecret" },
  body: JSON.stringify(update),
}).then((r) => r.status);
const sent = () => fetch("http://127.0.0.1:4010/_sent").then((r) => r.json());
const stamp = Date.now();
const assert = (ok, msg) => { if (!ok) { console.error("FAIL:", msg); process.exit(1); } console.log("ok:", msg); };

async function signup(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`${BASE}/signup`);
  await page.fill('input[name="full_name"]', name);
  await page.fill('input[name="phone"]', "01012345678");
  await page.fill('input[name="email"]', `${name.toLowerCase()}${stamp}@test.local`);
  await page.fill('input[name="password"]', "password123");
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await page.waitForURL(/\/reseller/);
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const reseller = await signup(browser, "Mona");
  const href = await reseller.getByRole("link", { name: "اربط تليجرام" }).getAttribute("href");
  const code = new URL(href).searchParams.get("start");
  assert(code && code.length === 8, `reseller has a start link (${href})`);

  const user = { id: 900000 + (stamp % 1000), first_name: "Mona" };
  const pm = (id, extra) => ({ update_id: id, message: { message_id: id, chat: { id: user.id, type: "private" }, from: user, ...extra } });

  // Not linked yet: the bot explains how to link
  await hook(pm(1, { text: "hi" }));
  assert((await sent()).at(-1).text.includes("اربط حسابك"), "unlinked user gets linking help");

  await hook(pm(2, { text: `/start ${code}` }));
  assert(sql(`select telegram_user_id from profiles where telegram_link_code='${code}'`) === String(user.id), "/start links the Telegram account");

  // Forward an album (2 photos, caption on the first) from an unknown channel
  const channel = { id: -100999000 - (stamp % 1000), type: "channel", title: "Sayed wholesale", username: "sayed_wholesale" };
  const fwd = (msgId) => ({ forward_origin: { type: "channel", chat: channel, message_id: msgId, date: 0 }, forward_from_chat: channel, forward_from_message_id: msgId });
  await hook(pm(3, { ...fwd(50), media_group_id: "alb1", caption: "فستان صيفي قطن\nسعر الجملة ٢٥٠ ج\nللطلب كلم 01099999999", photo: [{ file_id: "f1", file_unique_id: "uf1", width: 800, height: 800 }] }));
  await hook(pm(4, { ...fwd(51), media_group_id: "alb1", photo: [{ file_id: "f2", file_unique_id: "uf2", width: 800, height: 800 }] }));
  const row = sql(`select id || '|' || wholesale_price || '|' || array_length(images,1) || '|' || status || '|' || coalesce(dealer_id::text,'none') || '|' || source_chat_title from products where reseller_id is not null order by created_at desc limit 1`);
  console.log("imported:", row);
  const [productId, price, imgs, status, dealer, src] = row.split("|");
  assert(Number(price) === 250 && imgs === "2" && status === "active" && dealer === "none" && src === "Sayed wholesale", "album imported as one reseller product");
  const replies = (await sent()).filter((m) => m.chat_id === user.id);
  assert(replies.at(-1).text.includes(`/reseller/products/${productId}`), "bot replies with the product link");

  // Forwarding the same post again doesn't duplicate it
  await hook(pm(5, { ...fwd(60), caption: "طقم ولادي\nجملة 180", photo: [{ file_id: "f3", file_unique_id: "uf3", width: 800, height: 800 }] }));
  await hook(pm(6, { ...fwd(60), caption: "طقم ولادي\nجملة 180", photo: [{ file_id: "f3", file_unique_id: "uf3", width: 800, height: 800 }] }));
  assert(sql(`select count(*) from products where source_message_id=60 and reseller_id=(select id from profiles where telegram_user_id=${user.id})`) === "1", "re-forward does not duplicate");
  assert((await sent()).at(-1).text.includes("عندك بالفعل"), "re-forward says it's already there");

  // Another reseller can't see the import
  const other = await signup(browser, "Omar");
  await other.goto(`${BASE}/reseller/products/${productId}`);
  assert((await other.content()).includes("404") || (await other.title()).includes("404") || !(await other.content()).includes("فستان"), "other resellers can't see the import");

  // Reseller sees it, sets a selling price and gets a link
  await reseller.goto(`${BASE}/reseller`);
  await reseller.screenshot({ path: `${SHOTS}/fwd-1-catalog.png`, fullPage: true });
  assert(await reseller.getByRole("heading", { name: "منتجات جبتها من تليجرام" }).isVisible(), "imports section on the catalog");
  await reseller.goto(`${BASE}/reseller/products/${productId}`);
  await reseller.fill('input[name="selling_price"]', "400");
  await reseller.getByRole("button", { name: "أضف لمنتجاتي واعمل لينك" }).click();
  await reseller.waitForSelector("#share");
  await reseller.screenshot({ path: `${SHOTS}/fwd-2-product.png`, fullPage: true });
  const slug = sql(`select slug from listings where product_id='${productId}'`);

  // Customer orders from the public page
  const cust = await (await browser.newContext()).newPage();
  await cust.goto(`${BASE}/p/${slug}`);
  await cust.getByRole("button", { name: "اطلب دلوقتي" }).click();
  await cust.waitForURL(/\/cart/);
  await cust.fill('input[name="customer_name"]', "سارة أحمد");
  await cust.fill('input[name="customer_phone"]', "01112345678");
  await cust.selectOption('select[name="governorate"]', "الجيزة");
  await cust.fill('textarea[name="address"]', "شارع الهرم عمارة 5");
  await cust.getByRole("button", { name: "تأكيد الطلب" }).click();
  await cust.waitForTimeout(1500);
  const orderId = sql(`select id from orders where product_id='${productId}'`);
  assert(orderId && sql(`select coalesce(dealer_id::text,'none') from orders where id='${orderId}'`) === "none", "order created with no dealer");

  // Reseller confirms, then marks it ready with a pickup address
  // Reseller confirms (first order is free), ships it themselves and records the outcome
  await reseller.goto(`${BASE}/reseller/orders`);
  await reseller.getByRole("button", { name: "كلمت العميل وأكد" }).click();
  await reseller.waitForTimeout(800);
  const resellerId = sql(`select reseller_id from orders where id='${orderId}'`);
  assert(sql(`select amount from ledger_entries where order_id='${orderId}' and kind='platform_fee'`) === "0.00", "first order is free");
  await reseller.reload();
  await reseller.selectOption('select[name="courier"]', "بوسطة");
  await reseller.fill('input[name="tracking"]', "BOS-123");
  await reseller.getByRole("button", { name: "اتشحن" }).click();
  await reseller.waitForTimeout(800);
  await reseller.reload();
  await reseller.getByRole("button", { name: "اتسلم" }).click();
  await reseller.waitForTimeout(800);
  await reseller.reload();
  await reseller.screenshot({ path: `${SHOTS}/fwd-3-orders.png`, fullPage: true });
  assert(sql(`select status || '|' || courier || '|' || tracking_number from orders where id='${orderId}'`) === "delivered|بوسطة|BOS-123", "reseller shipped and delivered it");
  assert(sql(`select count(*) from ledger_entries where order_id='${orderId}' and kind in ('reseller_margin','dealer_wholesale')`) === "0", "no cash moves through the platform");

  // Free orders used up: confirming now needs a prepaid balance
  sql(`update settings set value='1' where key='free_orders'`);
  const fee = Number(sql(`select value from settings where key='platform_fee_per_order'`));
  const cust2 = await (await browser.newContext()).newPage();
  await cust2.goto(`${BASE}/p/${slug}`);
  await cust2.getByRole("button", { name: "اطلب دلوقتي" }).click();
  await cust2.waitForURL(/\/cart/);
  await cust2.fill('input[name="customer_name"]', "هبة علي");
  await cust2.fill('input[name="customer_phone"]', "01212345678");
  await cust2.selectOption('select[name="governorate"]', "القاهرة");
  await cust2.fill('textarea[name="address"]', "مدينة نصر شارع عباس العقاد");
  await cust2.getByRole("button", { name: "تأكيد الطلب" }).click();
  await cust2.waitForTimeout(1500);
  const order2 = sql(`select id from orders where product_id='${productId}' and customer_phone='01212345678'`);
  await reseller.goto(`${BASE}/reseller/orders`);
  await reseller.getByRole("button", { name: "كلمت العميل وأكد" }).first().click();
  await reseller.waitForURL(/\/account\?need=topup/);
  assert(sql(`select status from orders where id='${order2}'`) === "new", "can't confirm with no balance");

  // Top up, admin approves, then confirming deducts the fee
  await reseller.fill('input[name="amount"]', "100");
  await reseller.fill('input[name="reference"]', "IP-5566");
  await reseller.getByRole("button", { name: "ابعت طلب الشحن" }).click();
  await reseller.waitForSelector("text=طلب الشحن وصل");
  sql(`update profiles set role='admin' where id=(select id from auth.users where email='omar${stamp}@test.local')`);
  await other.goto(`${BASE}/admin?tab=topups`);
  await other.getByRole("button", { name: "وصل، ضيف الرصيد" }).first().click();
  await other.waitForTimeout(800);
  await other.screenshot({ path: `${SHOTS}/fwd-4-admin-topups.png`, fullPage: true });
  assert(sql(`select balance from balances where profile_id='${resellerId}'`) === "100.00", "top-up approved");
  await reseller.goto(`${BASE}/reseller/orders`);
  await reseller.getByRole("button", { name: "كلمت العميل وأكد" }).first().click();
  await reseller.waitForTimeout(800);
  assert(sql(`select status || '|' || platform_fee from orders where id='${order2}'`) === `confirmed|${fee.toFixed(2)}`, "second order confirmed with the fee");
  assert(Number(sql(`select balance from balances where profile_id='${resellerId}'`)) === 100 - fee, "fee deducted from balance");
  await reseller.goto(`${BASE}/account`);
  await reseller.screenshot({ path: `${SHOTS}/fwd-5-account.png`, fullPage: true });

  console.log("ALL PASSED");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
