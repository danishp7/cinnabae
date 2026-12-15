import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, HeroRoll, QtyStepper, SkeletonRow, StickerCard } from '../../shared/ui';
import { flavorImageUrl } from '../../core/order.types';
import { waLink } from '../../core/site.config';
import { OrderStore } from './order.store';

/** Step 2: how many of each flavor. Stock comes from the server; a hold re-checks it at the end. */
@Component({
  selector: 'cb-rolls-step',
  imports: [CbButton, HeroRoll, QtyStepper, SkeletonRow, StickerCard],
  template: `
    <div class="step-title">Pick your rolls</div>
    @if (store.flavors(); as flavors) {
      @for (f of flavors; track f.flavor_id) {
        <cb-card class="flv" [class.sold]="f.remaining <= 0">
          <div class="flv-media" [class.on]="(store.qty()[f.flavor_id] ?? 0) > 0">
            @if (pic(f.image_path); as src) {
              <img class="flv-pic" [src]="src" alt="" width="48" height="48" loading="lazy" decoding="async">
            } @else {
              <cb-hero-roll class="flv-pic flv-pic--default" [shadow]="false" label="" aria-hidden="true" />
            }
            @if ((store.qty()[f.flavor_id] ?? 0) > 0) { <span class="flv-badge" aria-hidden="true">{{ store.qty()[f.flavor_id] }}</span> }
          </div>
          <div class="flv-text">
            <b>{{ f.name }}</b>
            <span>{{ f.description }}</span>
          </div>
          @if (f.remaining <= 0) {
            <em class="flv-price">Rs {{ f.price.toLocaleString('en-PK') }} <span class="soldout">Sold out</span></em>
            <button type="button" class="flv-try" (click)="otherDay()">Try another day →</button>
          } @else {
            <em class="flv-price">Rs {{ f.price.toLocaleString('en-PK') }}{{ f.remaining <= 5 ? ' · Only ' + f.remaining + ' left' : '' }}</em>
            <cb-qty-stepper [value]="store.qty()[f.flavor_id] ?? 0" (valueChange)="store.setQty(f.flavor_id, $event)"
                            [max]="maxFor(f.remaining)" [label]="f.name" />
          }
        </cb-card>
      }
    } @else {
      <cb-skeleton /><cb-skeleton /><cb-skeleton />
    }
    @if (error()) { <p class="err">{{ error() }}</p> }
    <div class="total"><span>Total <span class="total-note">[{{ store.count() }} {{ store.count() <= 1 ? 'roll' : 'rolls' }}]</span></span><strong>Rs {{ store.total().toLocaleString('en-PK') }}</strong></div>
    @if (over()) {
      <div class="note over-note"><b>PLEASE NOTE:</b> Online orders go up to {{ limit() }} rolls. For bigger orders, message us on WhatsApp and we will sort it out.</div>
      <a cbBtn variant="wa" class="wa-more" [href]="moreLink()" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2zm0 1.8a8.1 8.1 0 0 1 0 16.2c-1.3 0-2.56-.32-3.68-.92l-.26-.14-3.1.82.83-3.02-.17-.28A8.1 8.1 0 0 1 12.04 3.8zM8.6 7.5c-.2 0-.52.07-.8.37-.27.3-1.03 1-1.03 2.45 0 1.45 1.06 2.85 1.2 3.05.15.2 2.05 3.28 5.06 4.47 2.5.98 3 .79 3.54.74.55-.05 1.76-.72 2-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.2-.24-.58-.49-.5-.67-.51h-.57z" /></svg>
        <span>Order on WhatsApp</span>
      </a>
    } @else {
      <button cbBtn type="button" [disabled]="store.count() === 0" (click)="next()">Continue</button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RollsStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  protected readonly error = signal('');
  protected readonly limit = computed(() => this.store.settings().max_per_order);
  /** More rolls than one online order may hold: the customer is sent to WhatsApp instead of Continue. */
  protected readonly over = computed(() => this.store.count() > this.limit());
  protected readonly moreLink = computed(() => {
    const day = this.store.day();
    const when = day ? new Date(day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    const lines = this.store.lines().map(l => `${l.qty} x ${l.name}`).join(', ');
    return waLink(`Hi! I would like to order more than ${this.limit()} rolls${when ? ' for ' + when : ''}: ${lines}.`);
  });

  constructor() {
    this.store.loadFlavors().catch(() => this.error.set('We could not load the flavors. Please refresh and try again.'));
  }

  protected pic(path: string | null | undefined) { return flavorImageUrl(path); }
  protected maxFor(remaining: number) { return remaining; }
  protected otherDay() { void this.router.navigateByUrl('/order'); }
  protected next() { if (this.store.count() > 0 && !this.over()) void this.router.navigateByUrl('/order/details'); }
}
