import { TestBed } from '@angular/core/testing';
import { GeoService } from '../../core/geo.service';
import { OrderApi } from '../../core/order.api';
import { FlavorAvailability, Hold, HoldRequest, OrderError } from '../../core/order.types';
import { OrderStore } from './order.store';

const FLAVORS: FlavorAvailability[] = [
  { flavor_id: 'classic', name: 'Classic', description: '', price: 450, capacity: 12, taken: 0, remaining: 12 },
  { flavor_id: 'biscoff', name: 'Biscoff', description: '', price: 550, capacity: 3, taken: 0, remaining: 3 },
];
const inMinutes = (m: number) => new Date(Date.now() + m * 60000).toISOString();

function setup(opts: { hold?: Partial<Hold>; geo?: unknown; fail?: boolean } = {}) {
  const sent: HoldRequest[] = [];
  const released: string[] = [];
  const api = {
    appSettings: async () => ({ hold_minutes: 7, max_per_flavor: 5 }),
    openDays: async () => [{ day: '2026-12-12', remaining: 15, total: 15 }],
    availability: async () => FLAVORS,
    createHold: async (r: HoldRequest): Promise<Hold> => { sent.push(r); return { order_id: 'o1', token: 't1', ref: 'ABC123', total: 900, expires_at: inMinutes(7), ...opts.hold }; },
    submitOrder: async (h: { order_id: string }) => { if (opts.fail) throw new OrderError('HOLD_EXPIRED'); return { ref: 'ABC123', status: 'pending' }; },
    releaseHold: async (h: { order_id: string }) => { released.push(h.order_id); },
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: OrderApi, useValue: api },
      { provide: GeoService, useValue: { locate: async () => opts.geo ?? { lat: 31.5, lng: 74.3, accuracy: 20 } } },
    ],
  });
  return { store: TestBed.inject(OrderStore), sent, released };
}

describe('OrderStore', () => {
  beforeEach(() => localStorage.clear());

  it('caps quantities at stock and max_per_flavor when flavors load', async () => {
    const { store } = setup();
    await store.loadSettings();
    store.chooseDay('2026-12-12');
    store.qty.set({ classic: 9, biscoff: 9 });
    await store.loadFlavors();
    expect(store.qty()).toEqual({ classic: 5, biscoff: 3 });
    expect(store.total()).toBe(5 * 450 + 3 * 550);
  });

  it('clears the cart when the day changes', () => {
    const { store } = setup();
    store.chooseDay('2026-12-12');
    store.qty.set({ classic: 2 });
    store.chooseDay('2026-12-13');
    expect(store.qty()).toEqual({});
  });

  it('creates a hold with the cart, location and no address for pickup', async () => {
    const { store, sent } = setup();
    store.chooseDay('2026-12-12');
    await store.loadFlavors();
    store.setQty('classic', 2);
    store.first.set(' Sara '); store.phone.set('03001234567');
    store.address.set('House 5'); store.mode.set('pickup');
    await store.useMyLocation();
    await store.createHold();
    expect(sent[0].items).toEqual([{ flavor_id: 'classic', qty: 2 }]);
    expect(sent[0].first).toBe('Sara');
    expect(sent[0].address).toBeUndefined();
    expect(sent[0].lat).toBeUndefined();
  });

  it('sends the GPS pin only for delivery, and skips it cleanly when denied', async () => {
    const a = setup();
    a.store.chooseDay('2026-12-12'); await a.store.loadFlavors(); a.store.setQty('classic', 1);
    a.store.first.set('A'); a.store.phone.set('03001234567'); a.store.address.set('X');
    await a.store.useMyLocation();
    await a.store.createHold();
    expect(a.sent[0]).toMatchObject({ lat: 31.5, lng: 74.3, accuracy: 20, address: 'X' });

    TestBed.resetTestingModule(); localStorage.clear();
    const b = setup({ geo: 'denied' });
    b.store.chooseDay('2026-12-12'); await b.store.loadFlavors(); b.store.setQty('classic', 1);
    b.store.first.set('A'); b.store.phone.set('03001234567'); b.store.address.set('X');
    await b.store.useMyLocation();
    expect(b.store.loc().state).toBe('denied');
    await b.store.createHold();
    expect(b.sent[0].lat).toBeUndefined();
  });

  it('keeps the hold across a refresh and drops it long after expiry', async () => {
    const a = setup();
    a.store.chooseDay('2026-12-12'); await a.store.loadFlavors(); a.store.setQty('classic', 2);
    a.store.first.set('A'); a.store.phone.set('03001234567'); a.store.address.set('X');
    await a.store.createHold();

    TestBed.resetTestingModule();
    const b = setup();
    expect(b.store.stored()?.hold.ref).toBe('ABC123');
    expect(b.store.isHoldLive()).toBe(true);

    localStorage.setItem('cb.hold.v1', JSON.stringify({ ...b.store.stored(), hold: { ...b.store.stored()!.hold, expires_at: inMinutes(-300) } }));
    TestBed.resetTestingModule();
    expect(setup().store.stored()).toBeNull();
  });

  it('releaseHold forgets the hold locally and tells the server', async () => {
    const { store, released } = setup();
    store.chooseDay('2026-12-12'); await store.loadFlavors(); store.setQty('classic', 1);
    store.first.set('A'); store.phone.set('03001234567'); store.address.set('X');
    await store.createHold();
    await store.releaseHold();
    expect(store.stored()).toBeNull();
    expect(localStorage.getItem('cb.hold.v1')).toBeNull();
    expect(released).toEqual(['o1']);
  });

  it('submitReceipt remembers the order token, clears the hold and cart', async () => {
    const { store } = setup();
    store.chooseDay('2026-12-12'); await store.loadFlavors(); store.setQty('classic', 1);
    store.first.set('A'); store.phone.set('03001234567'); store.address.set('X');
    await store.createHold();
    const ref = await store.submitReceipt(new File(['x'], 'r.jpg', { type: 'image/jpeg' }));
    expect(ref).toBe('ABC123');
    expect(store.tokenFor('abc123')).toBe('t1');
    expect(store.stored()).toBeNull();
    expect(store.day()).toBeNull();
  });

  it('keeps the hold when submit fails so the customer can retry or message us', async () => {
    const { store } = setup({ fail: true });
    store.chooseDay('2026-12-12'); await store.loadFlavors(); store.setQty('classic', 1);
    store.first.set('A'); store.phone.set('03001234567'); store.address.set('X');
    await store.createHold();
    await expect(store.submitReceipt(new File(['x'], 'r.jpg'))).rejects.toMatchObject({ code: 'HOLD_EXPIRED' });
    expect(store.stored()).not.toBeNull();
  });
});
