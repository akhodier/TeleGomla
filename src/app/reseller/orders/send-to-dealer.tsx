"use client";

import { useState } from "react";

/** Copy / WhatsApp / Telegram buttons for one message to a dealer. */
export function SendToDealer({ label, text, link }: { label: string; text: string; link?: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const tg = `https://t.me/share/url?url=${encodeURIComponent(link ?? "")}&text=${encodeURIComponent(text)}`;
  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold">{label}</div>
      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={copy} className="btn text-xs">{copied ? "اتنسخ ✓" : "انسخ الطلب"}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn-outline text-xs">واتساب</a>
        <a href={tg} target="_blank" rel="noreferrer" className="btn-outline text-xs">تليجرام</a>
      </div>
    </div>
  );
}
