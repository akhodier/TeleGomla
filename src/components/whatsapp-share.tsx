"use client";

import { useEffect, useRef, useState } from "react";
import { markShared } from "@/app/reseller/share-actions";

/**
 * Opens WhatsApp with the product photo, price and order link ready to send. The reseller
 * sends each one themselves, at their own pace. On phones that support sharing files the
 * photo goes with it; elsewhere WhatsApp opens with the text and link.
 */
export function WhatsAppShare({
  text,
  url,
  image,
  listingId,
  label = "شارك على واتساب",
  className = "btn",
}: {
  text: string;
  url: string;
  image?: string | null;
  listingId?: string;
  label?: string;
  className?: string;
}) {
  const [note, setNote] = useState<string | null>(null);
  const full = `${text}\n\nللطلب: ${url}`;
  const ref = useRef<HTMLButtonElement>(null);
  const file = useRef<Promise<File | null> | null>(null);

  // Phones lose the tap's permission to share if we download the photo after the tap, so
  // fetch it once the button scrolls into view.
  useEffect(() => {
    const el = ref.current;
    if (!image || !el || !/android|iphone|ipad|ipod/i.test(navigator.userAgent) || typeof navigator.canShare !== "function") return;
    const load = () =>
      (file.current ??= fetch(image)
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => (b ? new File([b], `product.${b.type.includes("png") ? "png" : "jpg"}`, { type: b.type || "image/jpeg" }) : null))
        .catch(() => null));
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (load(), io.disconnect()));
    io.observe(el);
    return () => io.disconnect();
  }, [image]);

  const openWaMe = () => {
    const href = `https://wa.me/?text=${encodeURIComponent(full)}`;
    const w = window.open(href, "_blank");
    if (w) w.opener = null;
    else window.location.href = href;
  };

  async function share() {
    setNote(null);
    if (listingId) markShared(listingId).catch(() => {});
    const photo = file.current ? await file.current : null;
    if (photo) {
      try {
        if (navigator.canShare({ files: [photo], text: full })) {
          // Some WhatsApp versions drop the text when a photo is attached, so it's on the clipboard too
          await navigator.clipboard?.writeText(full).catch(() => {});
          await navigator.share({ files: [photo], text: full });
          setNote("لو الكلام ماظهرش مع الصورة، الصقه (اتنسخ).");
          return;
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // they closed the share sheet
      }
    }
    openWaMe();
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button ref={ref} type="button" onClick={share} className={className}>
        {label}
      </button>
      {note && <span className="text-xs text-stone-500">{note}</span>}
    </span>
  );
}
