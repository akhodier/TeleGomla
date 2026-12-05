import type { Metadata } from "next";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "السلة", description: "الدفع عند الاستلام" };

export default function CartPage() {
  return <CartView />;
}
