/* eslint-disable @typescript-eslint/no-require-imports */
// Minimal Telegram Bot API mock: getFile, file download, sendMessage
const http = require("http");
// 1x1 red JPEG
const jpg = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
const sent = [];
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url.includes("/getFile")) {
      const { file_id } = JSON.parse(body);
      return res.end(JSON.stringify({ ok: true, result: { file_path: `photos/${file_id}.jpg` } }));
    }
    if (req.url.includes("/sendMessage")) { sent.push(JSON.parse(body)); return res.end(JSON.stringify({ ok: true, result: {} })); }
    if (req.url.startsWith("/file/")) { res.setHeader("content-type", "image/jpeg"); return res.end(jpg); }
    if (req.url === "/_sent") return res.end(JSON.stringify(sent));
    res.end(JSON.stringify({ ok: false, description: "unknown" }));
  });
}).listen(4010, () => console.log("tg mock on 4010"));
