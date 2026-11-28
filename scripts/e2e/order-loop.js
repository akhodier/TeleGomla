/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.argv[2];
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const hook = (update) => fetch(`${BASE}/api/telegram/webhook`, {
  method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "testsecret" },
  body: JSON.stringify(update),
}).then((r) => r.status);
const stamp = Date.now();

async function signup(browser, role, name, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`${BASE}/signup`);
  if (role === "dealer") await page.getByRole("button", { name: "أنا تاجر جملة" }).click();
  await page.fill('input[name="full_name"]', name);
  if (role === "dealer") await page.fill('input[name="store_name"]', extra.store);
  await page.fill('input[name="phone"]', "01012345678");
  await page.fill('input[name="email"]', `${role}${stamp}@test.local`);
  await page.fill('input[name="password"]', "password123");
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await page.waitForURL(/\/(dealer|reseller)/);
  return page;
}

(async () => {
  const browser = await chromium.launch();
  // 1. dealer signs up
  const dealer = await signup(browser, "dealer", "حاج سيد", { store: "سيد للملابس - العتبة" });
  const code = (await dealer.locator("code").innerText()).replace("/link", "").trim();
  console.log("link code", code);
  await dealer.screenshot({ path: `${SHOTS}/1-dealer-link.png`, fullPage: true });

  // 2. Telegram: link channel, then an album of two photos with a caption
  const chat = { id: -1001234567890 - (stamp % 1000), type: "channel", title: "Sayed wholesale" };
  console.log("link", await hook({ update_id: 1, channel_post: { message_id: 10, chat, text: `/link ${code}` } }));
  console.log("photo1", await hook({ update_id: 2, channel_post: { message_id: 11, chat, media_group_id: "g1", caption: "فستان صيفي قطن ١٠٠٪\nسعر الجملة ٢٥٠ ج\nمقاسات من S لحد XL\nللطلب كلم 01099999999", photo: [{ file_id: "a-small", file_unique_id: "ua-s", width: 90, height: 90 }, { file_id: "a", file_unique_id: "ua", width: 800, height: 800 }] } }));
  console.log("photo2", await hook({ update_id: 3, channel_post: { message_id: 12, chat, media_group_id: "g1", photo: [{ file_id: "b", file_unique_id: "ub", width: 800, height: 800 }] } }));
  console.log("bad secret", await fetch(`${BASE}/api/telegram/webhook`, { method: "POST", body: "{}" }).then((r) => r.status));
  console.log("products:", sql(`select title || ' | ' || wholesale_price || ' | ' || array_length(images,1) || ' | ' || status from products`));
  console.log("bot replies:", await fetch("http://127.0.0.1:4010/_sent").then((r) => r.text()));

  // 3. dealer reviews draft and publishes
  await dealer.reload();
  await dealer.screenshot({ path: `${SHOTS}/2-dealer-draft.png`, fullPage: true });
  await dealer.getByRole("link", { name: "تعديل" }).first().click();
  await dealer.fill('input[name="sizes"]', "S، M، L، XL");
  await dealer.fill('input[name="colors"]', "أبيض، بيج");
  await dealer.getByRole("button", { name: "حفظ ونشر للموزعين" }).click();
  await dealer.waitForURL(`${BASE}/dealer`);

  // 4. admin approves dealer
  const admin = await signup(browser, "reseller", "Admin");
  sql(`update profiles set role='admin' where full_name='Admin' and id = (select id from auth.users where email='reseller${stamp}@test.local')`);
  await admin.goto(`${BASE}/admin?tab=dealers`);
  await admin.getByRole("button", { name: "موافقة" }).first().click();
  await admin.waitForTimeout(800);

  // 5. reseller signs up (separate email), prices product, gets link
  const ctxR = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const res = await ctxR.newPage();
  await res.goto(`${BASE}/signup`);
  await res.fill('input[name="full_name"]', "منى");
  await res.fill('input[name="phone"]', "01111111111");
  await res.fill('input[name="email"]', `mona${stamp}@test.local`);
  await res.fill('input[name="password"]', "password123");
  await res.getByRole("button", { name: "إنشاء الحساب" }).click();
  await res.waitForURL(/\/reseller/);
  await res.screenshot({ path: `${SHOTS}/3-reseller-catalog.png`, fullPage: true });
  await res.locator('a[href^="/reseller/products/"]').first().click();
  await res.fill('input[name="selling_price"]', "350");
  await res.getByRole("button", { name: /أضف لمنتجاتي/ }).click();
  await res.waitForSelector("#share");
  const link = await res.locator('#share input[readonly]').first().inputValue();
  console.log("share link", link);
  await res.screenshot({ path: `${SHOTS}/4-reseller-share.png`, fullPage: true });

  // 6. customer orders on the public page (phone)
  const cust = await (await browser.newContext({ ...require("playwright").devices["iPhone 13"] })).newPage();
  await cust.goto(link);
  await cust.screenshot({ path: `${SHOTS}/5-customer-page.png`, fullPage: true });
  await cust.fill('input[name="customer_name"]', "أحمد علي");
  await cust.fill('input[name="customer_phone"]', "٠١٢٢٣٣٤٤٥٥٦");
  await cust.selectOption('select[name="governorate"]', "الجيزة");
  await cust.fill('input[name="city"]', "الدقي");
  await cust.fill('textarea[name="address"]', "شارع التحرير عمارة ٥ الدور ٣");
  await cust.selectOption('select[name="size"]', "M");
  await cust.selectOption('select[name="color"]', "بيج");
  await cust.getByRole("button", { name: "تأكيد الطلب" }).click();
  await cust.waitForSelector("text=طلبك وصل");
  await cust.screenshot({ path: `${SHOTS}/6-customer-done.png`, fullPage: true });

  // dealer must NOT see the unconfirmed order
  await dealer.goto(`${BASE}/dealer/orders`);
  console.log("dealer sees new order before confirm:", await dealer.locator("text=#").count());

  // 7. reseller confirms
  await res.goto(`${BASE}/reseller/orders`);
  await res.screenshot({ path: `${SHOTS}/7-reseller-orders.png`, fullPage: true });
  await res.getByRole("button", { name: "كلمت العميل وأكد" }).click();
  await res.waitForTimeout(800);

  // 8. dealer accepts
  await dealer.goto(`${BASE}/dealer/orders`);
  await dealer.screenshot({ path: `${SHOTS}/8-dealer-orders.png`, fullPage: true });
  await dealer.getByRole("button", { name: "قبول وتجهيز" }).click();
  await dealer.waitForTimeout(800);

  // 9. admin books courier and marks delivered
  await admin.goto(`${BASE}/admin`);
  await admin.getByRole("button", { name: "حجز بوسطة وشحن" }).click();
  await admin.waitForTimeout(800);
  await admin.reload();
  await admin.getByRole("button", { name: "اتسلم" }).click();
  await admin.waitForTimeout(800);
  await admin.screenshot({ path: `${SHOTS}/9-admin-orders.png`, fullPage: true });

  // 10. balances + payout
  console.log("balances:", sql(`select p.full_name || '=' || b.balance from balances b join profiles p on p.id=b.profile_id order by 1`));
  await res.goto(`${BASE}/account`);
  await res.fill('input[name="payout_details"]', "01111111111");
  await res.getByRole("button", { name: "حفظ" }).click();
  await res.waitForTimeout(800);
  await res.reload();
  await res.getByRole("button", { name: "اطلب تحويل" }).click();
  await res.waitForSelector("text=طلب التحويل وصل");
  await res.screenshot({ path: `${SHOTS}/10-reseller-account.png`, fullPage: true });
  await admin.goto(`${BASE}/admin?tab=payouts`);
  await admin.fill('input[name="reference"]', "IP-777");
  await admin.getByRole("button", { name: "اتحول" }).click();
  await admin.waitForTimeout(800);
  console.log("after payout:", sql(`select p.full_name || '=' || b.balance from balances b join profiles p on p.id=b.profile_id order by 1`));

  // 11. stock update via Telegram reply
  console.log("soldout", await hook({ update_id: 4, channel_post: { message_id: 13, chat, text: "خلص", reply_to_message: { message_id: 11, chat } } }));
  console.log("in_stock now:", sql(`select in_stock from products limit 1`));
  await browser.close();
})().catch((e) => { console.error("E2E FAILED", e); process.exit(1); });
