import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { LoaderService } from '../../core/loader.service';
import { OrderApi } from '../../core/order.api';
import { TrackedOrder } from '../../core/order.types';
import { SITE, waLink } from '../../core/site.config';
import { CbButton, CbHl, HeroRoll, StickerCard } from '../../shared/ui';
import { OrderStore } from '../order/order.store';

export interface Stage { step: 1 | 2 | 3 | 4; label: string; note: string; }

/** Where an order sits on the tray. Cancelled and rejected orders have no stage. */
export function stageOf(o: Pick<TrackedOrder, 'status' | 'mode'>): Stage | null {
  const pickup = o.mode === 'pickup';
  switch (o.status) {
    case 'held': return { step: 1, label: 'Waiting for your receipt', note: 'Upload your transfer screenshot to confirm your order.' };
    case 'pending': return { step: 1, label: 'Order received', note: 'We are checking your payment.' };
    case 'confirmed': return { step: 2, label: 'Baking your rolls', note: 'Payment confirmed. Your rolls are being baked fresh.' };
    case 'packed': return { step: 3, label: 'Packed and ready', note: 'Your rolls are packed and ready.' };
    case 'out': return { step: 4, label: pickup ? 'Ready for pickup' : 'Off for delivery',
      note: pickup ? SITE.pickupNote : 'Your order is on its way. Keep your phone nearby.' };
    case 'delivered': return { step: 4, label: 'Delivered', note: 'Enjoy your rolls!' };
    default: return null;
  }
}

const POLL_MS = 15000;
const FINAL = ['delivered', 'cancelled', 'rejected'];

/** /o/:ref (token from ?t= or from this device's memory). Polls while the order is still moving. */
@Component({
  selector: 'cb-track-page',
  imports: [CbButton, CbHl, HeroRoll, StickerCard],
  template: `
    <div class="wrap">
      <main>
      <h1 class="sr-only">Your Cinnabae order</h1>
      @if (order(); as o) {
        @if (!stage()) {
          <h2>Order <cb-hl>{{ o.ref }}</cb-hl></h2>
          <p class="sub">This order was {{ o.status === 'rejected' ? 'not accepted' : 'cancelled' }}. Message us on WhatsApp if you have questions.</p>
        }
        <div class="receipt-wrap" [class.has-logo]="!!stage()">
          @if (stage(); as st) {
            <div class="logo"><cb-hero-roll [shadow]="false" label="" aria-hidden="true" /></div>
          }
          <cb-card class="receipt">
            @if (stage(); as st) {
              <h2 class="status-title">Order {{ o.status === 'delivered' ? 'delivered' : 'received' }}</h2>
              <div class="label" style="margin:14px 0 0;text-align:center">Order No.</div>
              <div class="ref">{{ o.ref }}</div>
              <div class="chiprow"><span class="chip"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" />@if (paid(o.status)) { <path d="M8 12.5l3 3 5-6" /> } @else { <path d="M12 7v5l3 2" /> }</svg>{{ chipText(o.status, st.label) }}</span></div>
            }
            <div class="label" style="margin:16px 0 0">Your order</div>
            @for (i of o.items; track i.flavor_id) {
              <div class="item">
                <div class="flv-media on">
                  <cb-hero-roll class="flv-pic flv-pic--default" [shadow]="false" label="" aria-hidden="true" />
                  <span class="flv-badge" aria-hidden="true">{{ i.qty }}</span>
                </div>
                <div class="flv-text"><b>{{ i.name }}</b><span>{{ i.qty }} × Rs {{ i.unit_price.toLocaleString('en-PK') }}</span></div>
                <em class="flv-price">Rs {{ (i.qty * i.unit_price).toLocaleString('en-PK') }}</em>
              </div>
            }
            <div class="total sum"><span>Total <span class="total-note">[{{ count() }} {{ count() === 1 ? 'roll' : 'rolls' }}]</span></span><strong>Rs {{ o.total.toLocaleString('en-PK') }}</strong></div>
          </cb-card>
        </div>
        @if (o.status === 'held') { <button cbBtn type="button" (click)="toPay()">Upload receipt</button> }
      } @else if (state() === 'loading') {
        <p class="sub" style="margin-top:22px">Finding your order…</p>
      } @else {
        <h2>We can't <cb-hl>find it</cb-hl></h2>
        <p class="sub">{{ state() === 'offline'
          ? 'We could not reach the server. Check your connection and try again.'
          : 'This order is not saved on this device. Open the link from the device you ordered on, or message us with your reference.' }}</p>
        @if (state() === 'offline') { <button cbBtn type="button" (click)="load()">Try again</button> }
      }
      @if (state() !== 'loading') {
        @if (!stage()) { <a cbBtn variant="wa" style="margin-top:22px" [href]="wa()" target="_blank" rel="noopener">Message us on WhatsApp</a> }
        <button cbBtn type="button" style="margin-top:24px" (click)="again()">Place another order</button>
      }
      </main>
    </div>
  `,
  styles: `
    .receipt-wrap { position: relative; margin-top: 22px; }
    /* The roll logo sits where the wordmark sits on the order pages (20px from the top, 40px on taller screens). */
    .receipt-wrap.has-logo { margin-top: 66px; }
    @media (min-height: 801px) { .receipt-wrap.has-logo { margin-top: 86px; } }
    .logo { position: absolute; left: 50%; top: -46px; z-index: 1; width: 88px; transform: translateX(-50%); border-radius: 50%; background: var(--bg); box-shadow: 0 0 0 7px var(--bg); }
    cb-card.receipt { display: block; border-radius: 28px; padding: 18px; }
    .has-logo cb-card.receipt { padding-top: 56px; }
    .status-title { text-align: center; }
    .chiprow { display: flex; justify-content: center; margin-top: 18px; }
    .status-title { margin: 0 0 4px; font: 700 16px/1.2 var(--text); text-transform: uppercase; letter-spacing: .1em; color: var(--ink); }
    .chip { display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px; border: 2px solid var(--edge); border-radius: 12px; background: var(--bg); color: var(--pink-text); font: 700 12px/1.2 var(--text); letter-spacing: .08em; text-transform: uppercase; }
    .chip svg { flex-shrink: 0; }
    .item { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; column-gap: 16px; align-items: center; padding: 12px 0 8px; }
    .item .flv-media, .item .flv-text, .item .flv-price { grid-row: 1; }
    .item .flv-text { grid-column: 2; }
    .item .flv-price { grid-column: 3; }
    .sum { margin: 8px 0 0; padding-top: 14px; border-top: 2px dashed var(--edge); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackPage {
  private readonly api = inject(OrderApi);
  private readonly loader = inject(LoaderService);
  private readonly store = inject(OrderStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly order = signal<TrackedOrder | null>(null);
  protected readonly state = signal<'loading' | 'ok' | 'missing' | 'offline'>('loading');
  protected readonly count = computed(() => (this.order()?.items ?? []).reduce((n, i) => n + i.qty, 0));
  protected readonly stage = computed(() => { const o = this.order(); return o ? stageOf(o) : null; });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private loading = false;
  private readonly ref = (this.route.snapshot.paramMap.get('ref') ?? '').toUpperCase();

  constructor() {
    const t = this.route.snapshot.queryParamMap.get('t');
    if (t) this.store.rememberOrder(this.ref, t);
    // Refresh the moment the customer comes back (tab switch, phone unlocked, page restored from the back/forward cache).
    const wake = () => { if (!document.hidden && !this.finished()) void this.load(); };
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) wake(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', onShow);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', onShow);
    });
    void this.load();
  }

  /** Anything past 'pending' means the payment has been confirmed. */
  protected paid(status: string): boolean { return status !== 'held' && status !== 'pending'; }

  protected chipText(status: string, label: string): string { return status === 'pending' ? 'Payment under review' : status === 'confirmed' ? 'Payment confirmed' : label; }

  protected wa() { return waLink(`Hi! About my Cinnabae order ${this.ref}`); }

  private finished() { const o = this.order(); return !!o && FINAL.includes(o.status); }

  /** Poll while the page is visible; a hidden page waits for the wake-up above instead of polling in the background. */
  private schedule() {
    clearTimeout(this.timer);
    if (this.finished()) return;
    this.timer = setTimeout(() => { if (!document.hidden) void this.load(); }, POLL_MS);
  }

  protected async load() {
    clearTimeout(this.timer);
    if (this.loading) return;
    this.loading = true;
    try { await this.fetchOnce(); } finally { this.loading = false; }
  }

  private async fetchOnce() {
    const token = this.store.tokenFor(this.ref);
    if (!token) { this.state.set('missing'); return; }
    try {
      const first = !this.order();
      if (first) this.loader.begin();
      let o: TrackedOrder | null;
      try { o = await this.api.trackOrder(this.ref, token); } finally { if (first) this.loader.end(); }
      if (!o) { this.state.set('missing'); return; }
      this.order.set(o);
      this.state.set('ok');
      this.schedule();
    } catch {
      // Keep showing what we have; a brief network blip should not blank the page.
      if (!this.order()) this.state.set('offline');
      else this.schedule();
    }
  }

  protected toPay() { void this.router.navigateByUrl('/order/pay'); }
  protected again() { this.store.resetCart(); void this.router.navigateByUrl('/order'); }
}
