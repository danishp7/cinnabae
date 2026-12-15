import { Injectable, computed, inject, signal } from '@angular/core';
import { pkE164 } from '../../core/contact-format';
import { GeoService } from '../../core/geo.service';
import { LoaderService } from '../../core/loader.service';
import { OrderApi } from '../../core/order.api';
import {
  AppSettings, CartItem, FareEstimate, FlavorAvailability, Hold, OpenDay, OrderMode,
} from '../../core/order.types';

export type LocState = 'idle' | 'loading' | 'ok' | 'denied' | 'failed';

/** What survives a refresh: the hold itself plus enough of the cart to show on the pay step. */
export interface StoredHold {
  hold: Hold;
  day: string;
  mode: OrderMode;
  lines: { name: string; qty: number; price: number }[];
}

const KEY = 'cb.hold.v1';
const ORDERS_KEY = 'cb.orders.v1';   // ref -> token of orders placed on this device, so /o/REF works after a refresh
/** An expired hold stays restorable for a while: a late receipt is still accepted if the rolls are free (M5). */
const KEEP_AFTER_EXPIRY_MS = 2 * 60 * 60 * 1000;

/** All state of one order in progress. Components read signals and call the methods; only this class talks to OrderApi. */
@Injectable({ providedIn: 'root' })
export class OrderStore {
  private readonly api = inject(OrderApi);
  private readonly geo = inject(GeoService);
  private readonly loader = inject(LoaderService);

  readonly settings = signal<AppSettings>({ hold_minutes: 10, max_per_flavor: 12 });

  // Step 1
  readonly days = signal<OpenDay[] | null>(null);
  readonly day = signal<string | null>(null);

  // Step 2
  readonly flavors = signal<FlavorAvailability[] | null>(null);
  readonly qty = signal<Record<string, number>>({});

  // Step 3
  readonly mode = signal<OrderMode>('delivery');
  readonly first = signal('');
  readonly last = signal('');
  readonly phone = signal('');
  readonly alt = signal('');
  readonly email = signal('');
  readonly address = signal('');
  readonly city = signal('Lahore');
  readonly loc = signal<{ state: LocState; lat?: number; lng?: number; accuracy?: number }>({ state: 'idle' });

  /** Rider fare quoted for the shared location. 'error' means the estimate could not be fetched; the order can still go through. */
  readonly fare = signal<{ state: 'idle' | 'ok' | 'error'; est?: FareEstimate }>({ state: 'idle' });

  // Step 4
  readonly stored = signal<StoredHold | null>(null);

  readonly lines = computed(() => {
    const q = this.qty();
    return (this.flavors() ?? []).filter(f => (q[f.flavor_id] ?? 0) > 0)
      .map(f => ({ flavor_id: f.flavor_id, name: f.name, price: f.price, qty: q[f.flavor_id] }));
  });
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.qty, 0));
  readonly total = computed(() => this.lines().reduce((n, l) => n + l.qty * l.price, 0));

  constructor() {
    this.stored.set(this.read());
  }

  // ---- loading ----
  async loadSettings(): Promise<void> {
    try { this.settings.set(await this.api.appSettings()); } catch { /* defaults are fine */ }
  }

  /** The customer page shows at most the next 6 configured days (all of them when fewer are configured). */
  static readonly MAX_DAYS = 6;

  async loadDays(silent = false): Promise<void> {
    if (!silent) this.days.set(null);
    try {
      const days = (await (silent ? this.api.openDays() : this.loader.run(() => this.api.openDays()))).slice(0, OrderStore.MAX_DAYS);
      this.days.set(days);
      const d = this.day();
      if (d && !days.some(x => x.day === d && x.remaining > 0)) this.day.set(null);
    } catch (e) {
      this.days.set([]);
      throw e;
    }
  }

  async loadFlavors(): Promise<void> {
    const day = this.day();
    if (!day) return;
    this.flavors.set(null);
    const list = await this.loader.run(() => this.api.availability(day));
    const max = this.settings().max_per_flavor;
    this.qty.update(q => {
      const next: Record<string, number> = {};
      for (const f of list) next[f.flavor_id] = Math.min(q[f.flavor_id] ?? 0, f.remaining, max);
      return next;
    });
    this.flavors.set(list);
  }

  // ---- cart ----
  chooseDay(day: string) {
    if (this.day() !== day) { this.qty.set({}); this.flavors.set(null); }
    this.day.set(day);
  }
  setQty(id: string, n: number) { this.qty.update(q => ({ ...q, [id]: n })); }

  // ---- location ----
  async useMyLocation(): Promise<void> {
    this.loc.set({ state: 'loading' });
    this.fare.set({ state: 'idle' });
    // One loader covers the location lookup and the fare request that follows it.
    await this.loader.run(async () => {
      const r = await this.geo.locate();
      if (typeof r === 'string') { this.loc.set({ state: r === 'denied' ? 'denied' : 'failed' }); return; }
      this.loc.set({ state: 'ok', ...r });
      await this.loadFare(r.lat, r.lng);
    });
  }

  /** Ask the server for the fare range. Never throws: a failure just hides the number. */
  async loadFare(lat: number, lng: number): Promise<void> {
    try { this.fare.set({ state: 'ok', est: await this.api.estimateFare(lat, lng) }); }
    catch { this.fare.set({ state: 'error' }); }
  }

  // ---- hold ----
  /** Throws OrderError. On success the hold is stored (and survives a refresh). */
  async createHold(): Promise<StoredHold> {
    const day = this.day();
    if (!day) throw new Error('no day');
    const items: CartItem[] = this.lines().map(l => ({ flavor_id: l.flavor_id, qty: l.qty }));
    const delivery = this.mode() === 'delivery';
    const l = this.loc();
    const hold = await this.api.createHold({
      day, mode: this.mode(), items,
      first: this.first().trim(), last: this.last().trim(),
      phone: pkE164(this.phone()), alt: pkE164(this.alt()), email: this.email().trim().toLowerCase(),
      address: delivery ? this.address().trim() : undefined,
      city: delivery ? this.city().trim() : undefined,
      lat: delivery && l.state === 'ok' ? l.lat : undefined,
      lng: delivery && l.state === 'ok' ? l.lng : undefined,
      accuracy: delivery && l.state === 'ok' ? l.accuracy : undefined,
    });
    const s: StoredHold = {
      hold, day, mode: this.mode(),
      lines: this.lines().map(x => ({ name: x.name, qty: x.qty, price: x.price })),
    };
    this.stored.set(s);
    this.write(s);
    return s;
  }

  /** Give the rolls back and forget the hold. Local state is cleared even if the network call fails: the hold times out anyway. */
  async releaseHold(): Promise<void> {
    const s = this.stored();
    this.forgetHold();
    if (s) { try { await this.api.releaseHold(s.hold); } catch { /* expires on its own */ } }
  }

  /** Upload the receipt and turn the hold into an order. Returns the ref; throws OrderError (HOLD_EXPIRED when the rolls were taken). */
  async submitReceipt(file: File): Promise<string> {
    const s = this.stored();
    if (!s) throw new Error('no hold');
    const res = await this.api.submitOrder(s.hold, file);
    this.rememberOrder(res.ref, s.hold.token);
    this.forgetHold();
    this.resetCart();
    return res.ref;
  }

  /** Same as the stored map, but kept in memory too: if the browser refuses to save (private mode, blocked storage), this visit still finds the order it just placed. */
  private readonly memory = new Map<string, string>();

  rememberOrder(ref: string, token: string) {
    this.memory.set(ref.toUpperCase(), token);
    try {
      const m = this.orders();
      m[ref.toUpperCase()] = token;
      const keep = Object.fromEntries(Object.entries(m).slice(-10));
      localStorage.setItem(ORDERS_KEY, JSON.stringify(keep));
    } catch { /* private mode */ }
  }
  tokenFor(ref: string): string | null { const r = ref.toUpperCase(); return this.memory.get(r) ?? this.orders()[r] ?? null; }
  private orders(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(ORDERS_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
  }

  forgetHold() { this.stored.set(null); this.write(null); }

  /** Back to a blank order (keeps who you are, so a second order is quick). */
  resetCart() { this.day.set(null); this.qty.set({}); this.flavors.set(null); this.loc.set({ state: 'idle' }); this.fare.set({ state: 'idle' }); }

  isHoldLive(now = Date.now()): boolean {
    const s = this.stored();
    return !!s && new Date(s.hold.expires_at).getTime() > now;
  }

  // ---- persistence ----
  private read(): StoredHold | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as StoredHold;
      const exp = new Date(s.hold.expires_at).getTime();
      if (!Number.isFinite(exp) || exp + KEEP_AFTER_EXPIRY_MS < Date.now()) { localStorage.removeItem(KEY); return null; }
      return s;
    } catch { return null; }
  }
  private write(s: StoredHold | null) {
    try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* private mode */ }
  }
}
