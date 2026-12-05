"use client";

/** The customer's cart, kept in the browser. One cart per reseller: adding from another store starts a new cart. */
export type CartItem = { slug: string; title: string; image: string | null; price: number; size: string | null; color: string | null; qty: number };
export type Cart = { store: string; items: CartItem[] };

const KEY = "telegomla-cart";
export const MAX_LINES = 10;
const EVENT = "telegomla-cart";

export function readCart(): Cart | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return c && Array.isArray(c.items) ? c : null;
  } catch {
    return null;
  }
}

export function writeCart(cart: Cart | null) {
  if (!cart || !cart.items.length) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify(cart));
  window.dispatchEvent(new Event(EVENT));
}

/** Returns false when the cart is full */
export function addToCart(store: string, item: CartItem): boolean {
  const cart = readCart();
  const items = cart && cart.store === store ? [...cart.items] : [];
  const same = items.find((i) => i.slug === item.slug && i.size === item.size && i.color === item.color);
  if (same) same.qty = Math.min(20, same.qty + item.qty);
  else {
    if (items.length >= MAX_LINES) return false;
    items.push(item);
  }
  writeCart({ store, items });
  return true;
}

export function onCartChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export const cartCount = (c: Cart | null) => (c ? c.items.reduce((n, i) => n + i.qty, 0) : 0);
