import { environment } from '../../environments/environment';
/** Shapes returned by the Supabase RPCs in supabase/migrations/*_init.sql. Keep the two in sync. */

export type OrderStatus = 'held' | 'pending' | 'confirmed' | 'packed' | 'out' | 'delivered' | 'rejected' | 'cancelled';
export type OrderMode = 'delivery' | 'pickup';

export interface AppSettings { hold_minutes: number; max_per_flavor: number; }

export interface OpenDay { day: string; remaining: number; total: number; }   // day = 'YYYY-MM-DD'

export interface FlavorAvailability {
  flavor_id: string; name: string; description: string;
  price: number; capacity: number; taken: number; remaining: number;
  /** Path inside the public `flavor-images` bucket; empty means use the default roll picture. */
  image_path?: string | null;
}

/** What the server quotes for a delivery location. low/high are null when the place is beyond the delivery limit. */
export interface FareEstimate { low: number | null; high: number | null; far: boolean; max_km: number; }

export interface CartItem { flavor_id: string; qty: number; }

export interface HoldRequest {
  day: string;
  mode: OrderMode;
  first: string;
  last?: string;
  phone: string;
  alt?: string;
  email?: string;
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  items: CartItem[];
}

export interface Hold { order_id: string; token: string; ref: string; total: number; expires_at: string; }

export interface SubmitResult { ref: string; status: OrderStatus; }

export interface TrackedOrder {
  ref: string; status: OrderStatus; mode: OrderMode; day: string; total: number; expires_at: string | null;
  items: { flavor_id: string; name: string; qty: number; unit_price: number }[];
}

/** Errors the RPCs raise on purpose. Anything else arrives as 'UNKNOWN'. */
export type OrderErrorCode =
  | 'BAD_LOCATION' | 'TOO_FAR' | 'BAD_DAY' | 'BAD_PHONE' | 'BAD_NAME' | 'BAD_ADDRESS' | 'BAD_ITEMS' | 'TOO_MANY_HOLDS'
  | 'SOLD_OUT' | 'NOT_FOUND' | 'HOLD_EXPIRED' | 'BAD_RECEIPT' | 'NETWORK' | 'UNKNOWN';

export class OrderError extends Error {
  constructor(
    readonly code: OrderErrorCode,
    /** For SOLD_OUT: which flavor and how many are left. */
    readonly flavorId?: string,
    readonly left?: number,
  ) { super(code); }
}

/** Public URL of a flavor picture, or null when the flavor has none. */
export function flavorImageUrl(path: string | null | undefined): string | null {
  return path ? `${environment.supabaseUrl}/storage/v1/object/public/flavor-images/${encodeURIComponent(path)}` : null;
}
