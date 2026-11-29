"use client";

import { useState } from "react";
import { WhatsAppShare } from "@/components/whatsapp-share";

export function SharePack({ url, caption, images, listingId }: { url: string; caption: string; images: string[]; listingId?: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const full = `${caption}\n\nللطلب: ${url}`;
  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };
  return (
    <div className="space-y-3">
      <div>
        <label className="label">لينك الطلب بتاعك</label>
        <div className="flex gap-2">
          <input readOnly value={url} className="input" dir="ltr" />
          <button type="button" className="btn-outline" onClick={() => copy(url, "link")}>
            {copied === "link" ? "اتنسخ ✓" : "نسخ"}
          </button>
        </div>
      </div>
      <div>
        <label className="label">البوست جاهز للنشر</label>
        <textarea readOnly value={full} rows={6} className="input" />
        <div className="flex gap-2 mt-2 flex-wrap">
          <button type="button" className="btn" onClick={() => copy(full, "post")}>
            {copied === "post" ? "اتنسخ ✓" : "نسخ البوست"}
          </button>
          <WhatsAppShare text={caption} url={url} image={images[0]} listingId={listingId} className="btn-outline" />
          <a className="btn-outline" target="_blank" rel="noreferrer" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(caption)}`}>
            شارك على تليجرام
          </a>
        </div>
      </div>
      <div>
        <label className="label">الصور (اضغط مطولًا للحفظ)</label>
        <div className="flex gap-2 overflow-x-auto">
          {images.map((src) => (
            <a key={src} href={src} download target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-24 w-24 object-cover rounded-lg" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
