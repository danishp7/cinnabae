import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrderApi } from '../../core/order.api';
import { TrackedOrder } from '../../core/order.types';
import { SITE, waLink } from '../../core/site.config';
import { BakingTray, CbButton, CbHl, StickerCard } from '../../shared/ui';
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

const POLL_MS = 20000;

/** /o/:ref (token from ?t= or from this device's memory). Polls while the order is still moving. */
@Component({
  selector: 'cb-track-page',
  imports: [BakingTray, CbButton, CbHl, StickerCard],
  template: `
    <div class="wrap">
      <main>
      <h1 class="sr-only">Your Cinnabae order</h1>
      @if (order(); as o) {
        @if (stage(); as st) {
          <div class="tick">✓</div>
          <h2>Order <cb-hl>{{ o.status === 'delivered' ? 'delivered' : 'received' }}</cb-hl></h2>
          <p class="sub">Your reference is <b>{{ o.ref }}</b>.</p>
          <div class="label">Order status</div>
          <cb-baking-tray [step]="st.step" [label]="st.label" ariaLabel="Order status" />
          <p class="small" style="text-align:center;margin-top:14px">{{ st.note }}</p>
        } @else {
          <h2>Order <cb-hl>{{ o.ref }}</cb-hl></h2>
          <p class="sub">This order was {{ o.status === 'rejected' ? 'not accepted' : 'cancelled' }}. Message us on WhatsApp if you have questions.</p>
        }
        <cb-card style="margin-top:22px">
          <div class="label" style="margin-top:0">Your order</div>
          @for (i of o.items; track i.flavor_id) { <div class="li">{{ i.qty }} × {{ i.name }}</div> }
          <div class="li tot"><span>Total</span><b>Rs {{ o.total.toLocaleString('en-PK') }}</b></div>
        </cb-card>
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
      <a cbBtn variant="wa" style="margin-top:22px" [href]="wa()" target="_blank" rel="noopener">Message us on WhatsApp</a>
      <button cbBtn variant="ghost" type="button" style="margin-top:24px" (click)="again()">Place another order</button>
      </main>
    </div>
  `,
  styles: `
    .tick {
      display: grid; place-items: center; width: 72px; height: 72px; margin: 14px 0; border-radius: 50%; font-size: 38px;
      background: var(--pink); color: var(--on-pink); border: var(--border) solid var(--edge); box-shadow: 4px 4px 0 var(--sh);
    }
    .li { padding: 6px 0; font-size: 15px; }
    .tot { display: flex; justify-content: space-between; margin-top: 6px; border-top: 2px dashed var(--edge); padding-top: 10px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackPage {
  private readonly api = inject(OrderApi);
  private readonly store = inject(OrderStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly order = signal<TrackedOrder | null>(null);
  protected readonly state = signal<'loading' | 'ok' | 'missing' | 'offline'>('loading');
  protected readonly stage = computed(() => { const o = this.order(); return o ? stageOf(o) : null; });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly ref = (this.route.snapshot.paramMap.get('ref') ?? '').toUpperCase();

  constructor() {
    const t = this.route.snapshot.queryParamMap.get('t');
    if (t) this.store.rememberOrder(this.ref, t);
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.load();
  }

  protected wa() { return waLink(`Hi! About my Cinnabae order ${this.ref}`); }

  protected async load() {
    clearTimeout(this.timer);
    const token = this.store.tokenFor(this.ref);
    if (!token) { this.state.set('missing'); return; }
    try {
      const o = await this.api.trackOrder(this.ref, token);
      if (!o) { this.state.set('missing'); return; }
      this.order.set(o);
      this.state.set('ok');
      if (!['delivered', 'cancelled', 'rejected'].includes(o.status)) this.timer = setTimeout(() => void this.load(), POLL_MS);
    } catch {
      // Keep showing what we have; a brief network blip should not blank the page.
      if (!this.order()) this.state.set('offline');
      else this.timer = setTimeout(() => void this.load(), POLL_MS);
    }
  }

  protected toPay() { void this.router.navigateByUrl('/order/pay'); }
  protected again() { this.store.resetCart(); void this.router.navigateByUrl('/order'); }
}
