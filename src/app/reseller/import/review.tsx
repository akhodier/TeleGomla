"use client";

import { useState, useTransition } from "react";
import { egp } from "@/lib/labels";
import type { Product } from "@/lib/types";
import { WhatsAppShare } from "@/components/whatsapp-share";
import { productCaption } from "@/lib/caption";
import { publishImport, skipImport } from "./actions";
import { postedLabel } from "@/lib/source";

type Row = {
  id: string;
  title: string;
  description: string;
  wholesale: string;
  selling: string;
  sizes: string;
  colors: string;
  images: string[];
  source: string;
  posted: string | null;
  sourceTitle: string | null;
  sourceUser: string | null;
  link: string | null;
  selected: boolean;
  state: "idle" | "saving" | "done" | "skipped";
  error?: string;
  slug?: string;
};

const split = (v: string) => v.split(/[،,\-\n]/).map((x) => x.trim()).filter(Boolean);
const round5 = (n: number) => Math.ceil(n / 5) * 5;

export function ReviewList({ products, fee, linkBase }: { products: Product[]; fee: number; linkBase: string }) {
  const [rows, setRows] = useState<Row[]>(() =>
    products.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      wholesale: Number(p.wholesale_price) ? String(Number(p.wholesale_price)) : "",
      // Start from the post's retail price, or wholesale + the default markup below
      selling: p.suggested_price
        ? String(Number(p.suggested_price))
        : Number(p.wholesale_price) > 0
          ? String(round5(Number(p.wholesale_price) + 100))
          : "",
      sizes: p.sizes.join("، "),
      colors: p.colors.join("، "),
      images: p.images,
      source: p.source_chat_title ?? p.source_chat_username ?? "تليجرام",
      posted: postedLabel(p.source_posted_at),
      sourceTitle: p.source_chat_title,
      sourceUser: p.source_chat_username,
      link: p.source_chat_username && p.source_message_id ? `https://t.me/${p.source_chat_username}/${p.source_message_id}` : null,
      selected: true,
      state: "idle",
    })),
  );
  const [markupKind, setMarkupKind] = useState<"amount" | "percent">("amount");
  const [markup, setMarkup] = useState("100");
  const [busy, startBusy] = useTransition();

  const set = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const priceFor = (wholesale: number) => {
    const m = Number(markup) || 0;
    return round5(markupKind === "amount" ? wholesale + m : wholesale * (1 + m / 100));
  };

  function applyMarkup() {
    setRows((rs) =>
      rs.map((r) => (r.state === "idle" && r.selected && Number(r.wholesale) > 0 ? { ...r, selling: String(priceFor(Number(r.wholesale))) } : r)),
    );
  }

  async function publish(r: Row) {
    set(r.id, { state: "saving", error: undefined });
    const res = await publishImport(r.id, {
      title: r.title,
      description: r.description,
      wholesale_price: Number(r.wholesale),
      selling_price: Number(r.selling),
      sizes: split(r.sizes),
      colors: split(r.colors),
    }).catch(() => ({ error: "حصلت مشكلة، حاول تاني" }));
    if ("error" in res) set(r.id, { state: "idle", error: res.error });
    else set(r.id, { state: "done", slug: res.slug });
  }

  function publishSelected() {
    startBusy(async () => {
      // One at a time: each publish copies the photos, and Workers limits requests per call
      for (const r of rows.filter((x) => x.selected && x.state === "idle")) {
        await publish(r);
      }
    });
  }

  const pending = rows.filter((r) => r.state === "idle");
  const selected = pending.filter((r) => r.selected);

  return (
    <div className="space-y-3">
      <div className="card space-y-2 text-sm sticky top-0 z-10">
        <div className="flex items-center gap-2 flex-wrap">
          <span>ربحي في كل قطعة:</span>
          <input value={markup} onChange={(e) => setMarkup(e.target.value)} type="number" min="0" className="input w-24" />
          <select value={markupKind} onChange={(e) => setMarkupKind(e.target.value as "amount" | "percent")} className="input w-auto">
            <option value="amount">جنيه فوق الجملة</option>
            <option value="percent">% فوق الجملة</option>
          </select>
          <button type="button" className="btn-outline" onClick={applyMarkup}>طبّق على المحدد</button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={pending.length > 0 && selected.length === pending.length}
              onChange={(e) => setRows((rs) => rs.map((r) => (r.state === "idle" ? { ...r, selected: e.target.checked } : r)))}
            />
            تحديد الكل
          </label>
          <span className="flex-1 text-ink/60">{selected.length} محدد</span>
          <button type="button" className="btn" disabled={busy || !selected.length} onClick={publishSelected}>
            {busy ? "بننشر..." : `انشر المحدد (${selected.length})`}
          </button>
        </div>
        <p className="text-xs text-ink/60">
          التاجر مش على المنصة، فانت اللي بتجيب البضاعة منه وتشحنها لعميلك، والتحصيل ليك. المنصة بتاخد رسوم {egp(fee)} للطلب من رصيدك لما تأكده.
        </p>
      </div>

      {rows.map((r) => {
        const profit = Number(r.selling) - Number(r.wholesale);
        if (r.state === "skipped") return null;
        if (r.state === "done") {
          const url = `${linkBase}${r.slug}`;
          return (
            <div key={r.id} className="card p-2 flex items-center gap-3 bg-money/10 border-money/30 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.images[0] && <img src={r.images[0]} alt="" className="h-14 w-14 rounded object-cover" />}
              <div className="flex-1">
                <div className="font-semibold">✅ {r.title} اتنشر في متجرك</div>
                <a href={url} target="_blank" rel="noreferrer" className="text-xs underline" dir="ltr">{url}</a>
              </div>
              <WhatsAppShare
                text={productCaption({ title: r.title, description: r.description, sizes: split(r.sizes), colors: split(r.colors), price: egp(r.selling), source_chat_title: r.sourceTitle, source_chat_username: r.sourceUser })}
                url={url}
                image={r.images[0]}
                className="btn text-xs"
              />
            </div>
          );
        }
        return (
          <div key={r.id} className="card p-2 grid md:grid-cols-[auto_1fr] gap-3 text-sm">
            <div className="flex md:flex-col gap-2 items-start">
              <input type="checkbox" checked={r.selected} onChange={(e) => set(r.id, { selected: e.target.checked })} aria-label="تحديد" />
              <div className="flex gap-1 overflow-x-auto max-w-full md:w-40">
                {r.images.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt="" className="h-28 w-28 rounded object-cover shrink-0" referrerPolicy="no-referrer" />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs text-ink/60">
                من {r.source}
                {r.posted && ` · نزل ${r.posted}`}
                {r.link && (
                  <>
                    {" · "}
                    <a href={r.link} target="_blank" rel="noreferrer" className="underline">البوست الأصلي</a>
                  </>
                )}
              </div>
              <input value={r.title} onChange={(e) => set(r.id, { title: e.target.value })} className="input font-semibold" aria-label="الاسم" />
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  سعر الجملة
                  <input value={r.wholesale} onChange={(e) => set(r.id, { wholesale: e.target.value })} type="number" min="1" className="input" />
                </label>
                <label className="block">
                  سعر البيع بتاعك
                  <input value={r.selling} onChange={(e) => set(r.id, { selling: e.target.value })} type="number" min="1" className="input" />
                </label>
              </div>
              {Number(r.wholesale) > 0 && Number(r.selling) > 0 && (
                <p className={profit > 0 ? "text-money" : "text-danger"}>
                  {profit > 0 ? `ربحك في القطعة ${egp(profit - fee)} بعد رسوم المنصة` : "سعر البيع لازم يكون أعلى من الجملة"}
                </p>
              )}
              <details>
                <summary className="cursor-pointer text-ink/70">الوصف والمقاسات والألوان</summary>
                <div className="space-y-2 pt-2">
                  <textarea value={r.description} onChange={(e) => set(r.id, { description: e.target.value })} rows={3} className="input" aria-label="الوصف" />
                  <label className="block">المقاسات (افصل بفاصلة)<input value={r.sizes} onChange={(e) => set(r.id, { sizes: e.target.value })} className="input" /></label>
                  <label className="block">الألوان (افصل بفاصلة)<input value={r.colors} onChange={(e) => set(r.id, { colors: e.target.value })} className="input" /></label>
                </div>
              </details>
              {r.error && <p className="text-danger">{r.error}</p>}
              <div className="flex gap-2">
                <button type="button" className="btn" disabled={r.state === "saving"} onClick={() => publish(r)}>
                  {r.state === "saving" ? "بننشر..." : "انشر"}
                </button>
                <button
                  type="button"
                  className="btn-outline text-danger"
                  disabled={r.state === "saving"}
                  onClick={() => {
                    set(r.id, { state: "skipped" });
                    skipImport(r.id);
                  }}
                >
                  مش عايزه
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
