import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, HeroRoll, QtyStepper, SkeletonRow, StickerCard } from '../../shared/ui';
import { flavorImageUrl } from '../../core/order.types';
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
    <button cbBtn type="button" [disabled]="store.count() === 0" (click)="next()">Continue</button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RollsStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  protected readonly error = signal('');
  private readonly max = computed(() => this.store.settings().max_per_flavor);

  constructor() {
    this.store.loadFlavors().catch(() => this.error.set('We could not load the flavors. Please refresh and try again.'));
  }

  protected pic(path: string | null | undefined) { return flavorImageUrl(path); }
  protected maxFor(remaining: number) { return Math.min(remaining, this.max()); }
  protected otherDay() { void this.router.navigateByUrl('/order'); }
  protected next() { if (this.store.count() > 0) void this.router.navigateByUrl('/order/details'); }
}
