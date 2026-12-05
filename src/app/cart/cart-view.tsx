"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { CustomerFields } from "@/components/order-fields";
import { PriceTag } from "@/components/price-tag";
import { egp } from "@/lib/labels";
import { onCartChange, readCart, writeCart, type Cart } from "@/lib/cart";
import { shippingFee } from "@/lib/shipping";
import { cartInfo, placeCart, type CartInfo } from "./actions";

export function CartView() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [info, setInfo] = useState<CartInfo | null>(null);
  const [gov, setGov] = useState("");

  useEffect(() => {
    const sync = () => {
      setCart(readCart());
      setLoaded(true);
    };
    sync();
    return onCartChange(sync);
  }, []);

  const slugKey = cart?.items.map((i) => i.slug).sort().join(",") ?? "";
  useEffect(() => {
    if (!slugKey) return;
    cartInfo(slugKey.split(",")).then(setInfo);
  }, [slugKey]);

  const lines = useMemo(
    () => (cart?.items ?? []).map((i) => ({ ...i, live: info?.items[i.slug] })),
    [cart, info],
  );
  const subtotal = lines.reduce((n, l) => n + (l.live?.price ?? l.price) * l.qty, 0);
  const shipping = info && gov ? shippingFee(info.rates, gov, subtotal, info.fallback) : null;
  const unavailable = lines.some((l) => info && (!l.live || !l.live.available));

  const payload = (cart?.items ?? []).map((i) => ({ slug: i.slug, size: i.size, color: i.color, quantity: i.qty }));
  const [state, action, pending] = useActionState(placeCart.bind(null, payload), null);
  const done = state && "code" in state ? state : null;
  useEffect(() => {
    if (done) writeCart(null);
  }, [done]);

  const storeHref = info?.store?.slug ? `/s/${info.store.slug}` : null;

  if (done) {
    return (
      <div className="max-w-xl mx-auto card bg-money/10 border-money/30 space-y-2">
        <p className="font-bold text-lg">✅ طلبك وصل! رقم الطلب {done.code}</p>
        <p className="text-sm">
          الإجمالي {egp(done.total)} شامل الشحن {egp(done.shipping)}. هنكلمك على الموبايل لتأكيد الطلب قبل الشحن. الدفع عند الاستلام.
        </p>
        {storeHref && <Link href={storeHref} className="btn-outline">رجوع للمتجر</Link>}
      </div>
    );
  }
  if (!loaded) return null;
  if (!cart?.items.length) {
    return (
      <div className="max-w-xl mx-auto card text-center space-y-2">
        <p>السلة فاضية.</p>
        <p className="text-sm text-ink/60">افتح لينك أي منتج واضغط «ضيف للسلة».</p>
      </div>
    );
  }

  const setQty = (idx: number, qty: number) => {
    const items = cart.items.map((it, i) => (i === idx ? { ...it, qty: Math.max(1, Math.min(20, qty)) } : it));
    writeCart({ ...cart, items });
  };
  const remove = (idx: number) => writeCart({ ...cart, items: cart.items.filter((_, i) => i !== idx) });

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-baseline gap-2">
        <h1 className="flex-1">السلة</h1>
        {storeHref && <Link href={storeHref} className="text-sm underline">كمل تسوق في {info?.store?.name ?? "المتجر"}</Link>}
      </div>
      <ul className="space-y-3">
        {lines.map((l, idx) => (
          <li key={`${l.slug}-${l.size}-${l.color}`} className="card flex gap-3 p-2 items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {l.image && <img src={l.image} alt="" className="h-20 w-16 rounded-[10px] object-cover" />}
            <div className="flex-1 min-w-0 space-y-1 text-sm">
              <Link href={`/p/${l.slug}`} className="font-semibold line-clamp-1">{l.live?.title ?? l.title}</Link>
              <div className="text-ink/70 text-xs">
                {[l.size && `مقاس ${l.size}`, l.color].filter(Boolean).join(" · ")}
              </div>
              {info && (!l.live || !l.live.available) && <div className="text-danger text-xs">المنتج ده مش متاح دلوقتي، شيله عشان تكمل</div>}
              <div className="flex items-center gap-2">
                <button type="button" className="btn-outline px-2 py-0" aria-label="قلل" onClick={() => setQty(idx, l.qty - 1)}>−</button>
                <span aria-label="الكمية">{l.qty.toLocaleString("ar-EG")}</span>
                <button type="button" className="btn-outline px-2 py-0" aria-label="زود" onClick={() => setQty(idx, l.qty + 1)}>+</button>
                <button type="button" className="text-xs text-danger underline ms-auto" onClick={() => remove(idx)}>شيل</button>
              </div>
            </div>
            <PriceTag value={(l.live?.price ?? l.price) * l.qty} size="sm" />
          </li>
        ))}
      </ul>

      <form action={action} className="card space-y-3">
        <h2>بيانات التوصيل</h2>
        <CustomerFields onGovernorate={setGov} />
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <dl className="text-sm space-y-1 border-t border-ink/10 pt-3">
          <div className="flex"><dt className="flex-1">المنتجات</dt><dd>{egp(subtotal)}</dd></div>
          <div className="flex">
            <dt className="flex-1">الشحن</dt>
            <dd>{shipping === null ? "اختار المحافظة" : shipping === 0 ? "مجاني" : egp(shipping)}</dd>
          </div>
          <div className="flex font-bold text-base"><dt className="flex-1">الإجمالي عند الاستلام</dt><dd>{egp(subtotal + (shipping ?? 0))}</dd></div>
          {info?.rates.freeOver && subtotal < info.rates.freeOver ? (
            <p className="text-xs text-money">زوّد {egp(info.rates.freeOver - subtotal)} والشحن يبقى مجاني</p>
          ) : null}
        </dl>
        {state && "error" in state && <p className="text-sm text-danger">{state.error}</p>}
        <button className="btn w-full py-3" disabled={pending || unavailable}>
          {pending ? "جاري الإرسال..." : "تأكيد الطلب"}
        </button>
      </form>
    </div>
  );
}
