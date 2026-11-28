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
  approved: boolean;
  payout_method: string | null;
  payout_details: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  dealer_id: string;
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
  created_at: string;
}

export interface Order {
  id: string;
  code: string;
  listing_id: string | null;
  product_id: string;
  dealer_id: string;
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
  created_at: string;
}
