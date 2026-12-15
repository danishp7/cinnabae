import { OrderMode, OrderStatus } from '../../core/order.types';

export interface AdminOrder {
  id: string; ref: string; day: string; status: OrderStatus; mode: OrderMode;
  first_name: string; last_name: string; phone: string; alt_phone: string; email: string;
  address: string; city: string; lat: number | null; lng: number | null; accuracy_m: number | null;
  receipt_path: string | null; total: number; fare_low: number | null; fare_high: number | null; fare_km: number | null; created_at: string; expires_at: string | null;
  order_items: { flavor_id: string; qty: number; unit_price: number }[];
}

export interface Flavor { id: string; name: string; description: string; price: number; active: boolean; sort: number; image_path?: string | null; }
export interface Settings {
  hold_minutes: number; max_per_flavor: number;
  kitchen_lat: number; kitchen_lng: number;
  fare_low_rate: number; fare_high_rate: number; fare_detour: number; fare_round: number; fare_max_km: number;
}

export const FILTERS: { key: OrderStatus | 'all'; label: string }[] = [
  { key: 'pending', label: 'To confirm' }, { key: 'confirmed', label: 'Baking' }, { key: 'packed', label: 'Packed' },
  { key: 'out', label: 'On the way' }, { key: 'delivered', label: 'Delivered' }, { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

export const STATUS_LABEL: Partial<Record<OrderStatus, string>> = {
  pending: 'pending', confirmed: 'baking', packed: 'packed', out: 'on the way', delivered: 'delivered', rejected: 'rejected',
};

export interface OrderAction { to: OrderStatus; label: string; tone: 'ok' | 'bad' | 'blue' | 'ghost'; }

/** The buttons an order shows, by status (same flow as the artifact). */
export function actionsFor(o: Pick<AdminOrder, 'status' | 'mode'>): OrderAction[] {
  switch (o.status) {
    case 'pending': return [{ to: 'confirmed', label: 'Confirm', tone: 'ok' }, { to: 'rejected', label: 'Reject', tone: 'bad' }];
    case 'confirmed': return [{ to: 'packed', label: 'Mark packed', tone: 'blue' }, { to: 'rejected', label: 'Reject', tone: 'ghost' }];
    case 'packed': return [{ to: 'out', label: o.mode === 'pickup' ? 'Ready for pickup' : 'Off for delivery', tone: 'blue' }, { to: 'rejected', label: 'Reject', tone: 'ghost' }];
    case 'out': return [{ to: 'delivered', label: 'Mark delivered', tone: 'blue' }];
    default: return [{ to: 'pending', label: 'Move back to "To confirm"', tone: 'ghost' }];
  }
}

/** Pakistani numbers are stored as typed digits (0300…); WhatsApp wants 92300… */
export function waNumber(p: string): string {
  let d = (p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '92' + d.slice(1);
  return d;
}

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Dates of the chosen weekdays (0=Sun) over the next `weeks` weeks, starting tomorrow. */
export function repeatingDays(dows: number[], weeks: number, from = new Date()): string[] {
  const out: string[] = [];
  const base = new Date(from); base.setHours(12, 0, 0, 0);
  for (let i = 1; i <= weeks * 7; i++) {
    const x = new Date(base); x.setDate(base.getDate() + i);
    if (dows.includes(x.getDay())) out.push(ymd(x));
  }
  return out;
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
}
