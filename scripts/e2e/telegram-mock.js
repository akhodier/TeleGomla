/* eslint-disable @typescript-eslint/no-require-imports */
// Minimal Telegram Bot API mock: getFile, file download, sendMessage, getMe, set/getWebhookInfo
const http = require("http");
// 1x1 red JPEG
const jpg = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
const sent = [];
const fs = require("fs");
const path = require("path");
const BASE = "http://127.0.0.1:4010";
const preview = fs.readFileSync(path.join(__dirname, "fixtures/channel-preview.html"), "utf8").replaceAll("BASE", BASE);
const older = `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message" data-post="sayed_wholesale/90"><a class="tgme_widget_message_photo_wrap" style="background-image:url('${BASE}/cdn/old.jpg')"></a><div class="tgme_widget_message_text js-message_text">طرحة شيفون<br/>جملة 60</div></div></div>`;
let webhook = { url: "", pending_update_count: 0 };
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url.includes("/getFile")) {
      const { file_id } = JSON.parse(body);
      return res.end(JSON.stringify({ ok: true, result: { file_path: `photos/${file_id}.jpg` } }));
    }
    if (req.url.includes("/sendMessage")) { sent.push(JSON.parse(body)); return res.end(JSON.stringify({ ok: true, result: {} })); }
    if (req.url.includes("/getMe")) return res.end(JSON.stringify({ ok: true, result: { username: "mock_bot" } }));
    if (req.url.includes("/setWebhook")) { webhook = { ...webhook, url: JSON.parse(body).url }; return res.end(JSON.stringify({ ok: true, result: true })); }
    if (req.url.includes("/getWebhookInfo")) return res.end(JSON.stringify({ ok: true, result: webhook }));
    if (req.url.startsWith("/file/")) { res.setHeader("content-type", "image/jpeg"); return res.end(jpg); }
    // Public channel web preview (t.me/s/<name>) and its photo CDN
    if (req.url.startsWith("/s/private_chan")) { res.writeHead(302, { location: "/private_chan" }); return res.end(); }
    if (req.url.startsWith("/s/sayed_wholesale")) {
      res.setHeader("content-type", "text/html; charset=utf-8");
      return res.end(req.url.includes("before=") ? `<html><body>${older}</body></html>` : preview);
    }
    if (req.url.startsWith("/cdn/")) { res.setHeader("content-type", "image/jpeg"); res.setHeader("access-control-allow-origin", "*"); return res.end(jpg); }
    if (req.url === "/_sent") return res.end(JSON.stringify(sent));
    res.end(JSON.stringify({ ok: false, description: "unknown" }));
  });
}).listen(4010, () => console.log("tg mock on 4010"));
