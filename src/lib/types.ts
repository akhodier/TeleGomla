export type Role = "dealer" | "reseller" | "admin";
export type ProductStatus = "draft" | "active" | "archived";
export type OrderStatus =
  | "new"
  | "confirmed"
  | "accepted"
  | "shipped"
  | "delivered"
  | "refused"
  | "returned"
  | "cancelled";

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  phone: string | null;
  store_name: string | null;
  telegram_chat_id: number | null;
  telegram_link_code: string | null;
  telegram_user_id: number | null;
  approved: boolean;
  payout_method: string | null;
  payout_details: string | null;
  /** reseller store: <store_slug>.<NEXT_PUBLIC_STORE_DOMAIN> or /s/<store_slug> */
  store_slug: string | null;
  store_bio: string | null;
  store_whatsapp: string | null;
  /** paid upgrade, set by the admin */
  custom_domain: string | null;
  /** shipping the customer pays: Cairo & Giza, other governorates, free above this subtotal */
  ship_fee_local: number | null;
  ship_fee_other: number | null;
  free_ship_over: number | null;
  created_at: string;
}

export interface Product {
  id: string;
  /** null for a reseller import (see reseller_id) */
  dealer_id: string | null;
  /** set when a reseller imported the post from a channel whose dealer isn't on the platform */
  reseller_id: string | null;
  source_chat_title: string | null;
  source_chat_username: string | null;
  source_message_id: number | null;
  /** when the post went up on the Telegram channel */
  source_posted_at: string | null;
  title: string;
  description: string;
  category: string;
  wholesale_price: number;
  suggested_price: number | null;
  sizes: string[];
  colors: string[];
  images: string[];
  in_stock: boolean;
  status: ProductStatus;
  created_at: string;
}

export interface Listing {
  id: string;
  reseller_id: string;
  product_id: string;
  selling_price: number;
  slug: string;
  in_store: boolean;
  last_shared_at: string | null;
  share_count: number;
  created_at: string;
}

export interface Order {
  id: string;
  code: string;
  listing_id: string | null;
  product_id: string;
  /** null when the reseller sources the item themselves */
  dealer_id: string | null;
  reseller_id: string;
  customer_name: string;
  customer_phone: string;
  governorate: string;
  city: string;
  address: string;
  size: string | null;
  color: string | null;
  quantity: number;
  notes: string | null;
  wholesale_price: number;
  selling_price: number;
  shipping_fee: number;
  platform_fee: number;
  status: OrderStatus;
  courier: string | null;
  courier_delivery_id: string | null;
  tracking_number: string | null;
  pickup_address: string | null;
  /** rows ordered together in one cart share this id */
  checkout_id: string | null;
  /** when the reseller marked it as ordered from the dealer */
  sourced_at: string | null;
  /** when the goods reached the reseller from the dealer */
  received_at: string | null;
  created_at: string;
}
