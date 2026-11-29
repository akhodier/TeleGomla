/* eslint-disable @typescript-eslint/no-require-imports */
// Password reset against a local Supabase (Mailpit on :54324) and `next dev` on :3000.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const email = `reset${Date.now()}@example.com`, B = 'http://localhost:3000';
  await p.goto(B + '/signup');
  await p.fill('input[name=full_name]', 'Test'); await p.fill('input[name=phone]', '01000000000');
  await p.fill('input[name=email]', email); await p.fill('input[name=password]', 'oldpass123');
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith('/signup')), p.click('text=إنشاء الحساب')]);
  console.log('signed up ->', new URL(p.url()).pathname);
  await p.context().clearCookies();
  await p.goto(B + '/login'); console.log('forgot link:', await p.locator('a[href="/forgot"]').count());
  await p.goto(B + '/forgot'); await p.fill('input[name=email]', email); await p.click('button:has-text("ابعت الرابط")');
  await p.waitForSelector('text=هيوصلك إيميل'); console.log('reset requested');
  let link;
  for (let i = 0; i < 20 && !link; i++) {
    const list = await (await fetch('http://127.0.0.1:54324/api/v1/search?query=' + encodeURIComponent('to:' + email))).json();
    if (list.messages?.length) {
      const m = await (await fetch('http://127.0.0.1:54324/api/v1/message/' + list.messages[0].ID)).json();
      link = (m.HTML || m.Text).match(/https?:\/\/[^"'\s<>]+verify[^"'\s<>]+/)?.[0]?.replace(/&amp;/g, '&');
    }
    if (!link) await new Promise(r => setTimeout(r, 1000));
  }
  console.log('email link found:', !!link);
  await p.goto(link); console.log('landed on', new URL(p.url()).pathname);
  await p.fill('input[name=password]', 'newpass456'); await p.fill('input[name=confirm]', 'newpass456');
  await Promise.all([p.waitForURL(u => u.pathname !== '/account/password'), p.click('button:has-text("حفظ")')]);
  console.log('after save ->', new URL(p.url()).pathname, await p.locator('.text-red-600').allTextContents());
  await p.context().clearCookies();
  for (const [pw, label] of [['oldpass123', 'old'], ['newpass456', 'new']]) {
    await p.context().clearCookies();
    await p.goto(B + '/login'); await p.fill('input[name=email]', email); await p.fill('input[name=password]', pw);
    await p.click('form button.btn'); await p.waitForTimeout(3000);
    console.log(label, 'password ->', new URL(p.url()).pathname, await p.locator('.text-red-600').allTextContents());
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
