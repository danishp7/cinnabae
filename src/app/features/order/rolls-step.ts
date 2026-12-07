import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, CbHl, QtyStepper, SkeletonRow, StickerCard } from '../../shared/ui';
import { OrderStore } from './order.store';

/** Step 2: how many of each flavor. Stock comes from the server; a hold re-checks it at the end. */
@Component({
  selector: 'cb-rolls-step',
  imports: [CbButton, CbHl, QtyStepper, SkeletonRow, StickerCard],
  template: `
    <h2>How <cb-hl>many?</cb-hl></h2>
    @if (store.flavors(); as flavors) {
      @for (f of flavors; track f.flavor_id) {
        <cb-card class="flv" [muted]="f.remaining <= 0">
          <div class="flv-info">
            <b>{{ f.name }}</b>
            <span>{{ f.description }}</span>
            <em>Rs {{ f.price.toLocaleString('en-PK') }}{{ f.remaining <= 0 ? ' · Sold out' : f.remaining <= 5 ? ' · Only ' + f.remaining + ' left' : '' }}</em>
          </div>
          <cb-qty-stepper [value]="store.qty()[f.flavor_id] ?? 0" (valueChange)="store.setQty(f.flavor_id, $event)"
                          [max]="maxFor(f.remaining)" [label]="f.name" />
        </cb-card>
      }
    } @else {
      <cb-skeleton /><cb-skeleton /><cb-skeleton />
    }
    @if (error()) { <p class="err">{{ error() }}</p> }
    <div class="total"><span>Total</span><strong>Rs {{ store.total().toLocaleString('en-PK') }}</strong></div>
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

  protected maxFor(remaining: number) { return Math.min(remaining, this.max()); }
  protected next() { if (this.store.count() > 0) void this.router.navigateByUrl('/order/details'); }
}
