import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.client';
import {
  AppSettings, FareEstimate, FlavorAvailability, Hold, HoldRequest, OpenDay, OrderError, OrderErrorCode, SubmitResult, TrackedOrder,
} from './order.types';

export const RECEIPT_BUCKET = 'payment-proofs';

/** Typed wrappers around the customer RPCs. Components never call supabase.rpc() directly. */
@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly sb = inject(SupabaseService);

  appSettings(): Promise<AppSettings> { return this.call('app_settings'); }
  openDays(): Promise<OpenDay[]> { return this.call('open_days'); }
  availability(day: string): Promise<FlavorAvailability[]> { return this.call('availability', { p_day: day }); }
  estimateFare(lat: number, lng: number): Promise<FareEstimate> { return this.call('estimate_fare', { p_lat: lat, p_lng: lng }); }
  createHold(req: HoldRequest): Promise<Hold> { return this.call('create_hold', { p: req }); }
  releaseHold(h: Pick<Hold, 'order_id' | 'token'>): Promise<void> {
    return this.call('release_hold', { p_id: h.order_id, p_token: h.token });
  }
  trackOrder(ref: string, token: string): Promise<TrackedOrder | null> {
    return this.call('track_order', { p_ref: ref, p_token: token });
  }

  /** The only path a receipt may live at; the storage policy and submit_order both enforce it. */
  receiptPath(h: Pick<Hold, 'order_id' | 'token'>): string { return `${h.order_id}/${h.token}.jpg`; }

  /** Upload the (already compressed) screenshot, then turn the hold into a pending order. Safe to retry. */
  async submitOrder(h: Pick<Hold, 'order_id' | 'token'>, receipt: File): Promise<SubmitResult> {
    const path = this.receiptPath(h);
    const { error } = await this.sb.client.storage.from(RECEIPT_BUCKET)
      .upload(path, receipt, { contentType: 'image/jpeg', upsert: false });
    // "already exists" = an earlier attempt uploaded it; carry on to submit.
    if (error && !/exists|duplicate/i.test(error.message)) throw new OrderError('UNKNOWN');
    return this.call('submit_order', { p_id: h.order_id, p_token: h.token, p_receipt_path: path });
  }

  private async call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    let res;
    try {
      res = await this.sb.client.rpc(fn, args);
    } catch {
      throw new OrderError('NETWORK');
    }
    if (res.error) throw toOrderError(res.error.message);
    return res.data as T;
  }
}

const KNOWN: OrderErrorCode[] = ['BAD_LOCATION', 'TOO_FAR', 'BAD_DAY', 'BAD_PHONE', 'BAD_NAME', 'BAD_ADDRESS', 'BAD_ITEMS', 'TOO_MANY_HOLDS',
  'NOT_FOUND', 'HOLD_EXPIRED', 'BAD_RECEIPT'];

/** 'SOLD_OUT|classic|1' → OrderError('SOLD_OUT', 'classic', 1); 'HOLD_EXPIRED' → OrderError('HOLD_EXPIRED'). */
export function toOrderError(message: string): OrderError {
  const m = /SOLD_OUT\|([^|]+)\|(\d+)/.exec(message);
  if (m) return new OrderError('SOLD_OUT', m[1], Number(m[2]));
  const code = KNOWN.find(k => message.includes(k));
  if (code) return new OrderError(code);
  if (/fetch|network|Failed to/i.test(message)) return new OrderError('NETWORK');
  return new OrderError('UNKNOWN');
}
