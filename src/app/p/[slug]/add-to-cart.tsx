"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart, readCart } from "@/lib/cart";

type Item = { slug: string; title: string; image: string | null; price: number; sizes: string[]; colors: string[] };

export function AddToCart({ store, item }: { store: string; item: Item }) {
  const router = useRouter();
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function add(go: boolean) {
    if (item.sizes.length && !size) return setMsg({ ok: false, text: "اختار المقاس" });
    if (item.colors.length && !color) return setMsg({ ok: false, text: "اختار اللون" });
    const other = readCart();
    const switching = other && other.store !== store && other.items.length > 0;
    const ok = addToCart(store, { slug: item.slug, title: item.title, image: item.image, price: item.price, size: size || null, color: color || null, qty });
    if (!ok) return setMsg({ ok: false, text: "السلة مليانة (١٠ منتجات). كمل الطلب الأول." });
    if (go) return router.push("/cart");
    setMsg({ ok: true, text: switching ? "اتضاف. السلة القديمة كانت من متجر تاني فاتفضت." : "اتضاف للسلة ✓" });
  }

  return (
    <div className="card space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {item.sizes.length > 0 && (
          <label className="block">
            <span className="label">المقاس</span>
            <select name="size" value={size} onChange={(e) => setSize(e.target.value)} className="input">
              <option value="" disabled>اختار</option>
              {item.sizes.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        {item.colors.length > 0 && (
          <label className="block">
            <span className="label">اللون</span>
            <select name="color" value={color} onChange={(e) => setColor(e.target.value)} className="input">
              <option value="" disabled>اختار</option>
              {item.colors.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        <label className="block">
          <span className="label">الكمية</span>
          <input name="quantity" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="input" />
        </label>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-money" : "text-danger"}`}>{msg.text}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn py-3" onClick={() => add(true)}>اطلب دلوقتي</button>
        <button type="button" className="btn-outline py-3" onClick={() => add(false)}>ضيف للسلة</button>
      </div>
      <p className="text-xs text-ink/60">تقدر تضيف كذا منتج وتطلبهم مرة واحدة بمصاريف شحن واحدة. الدفع عند الاستلام.</p>
    </div>
  );
}
