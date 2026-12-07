import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { Home } from '../home/home';
import { BakingTray, BrandHeader, ConfirmModal, ORDER_STEP_LABELS } from '../../shared/ui';
import { SITE, waLink } from '../../core/site.config';
import { OrderStore } from './order.store';

const STEP_BY_PATH: Record<string, 1 | 2 | 3 | 4> = {
  '/': 1, '/order/rolls': 2, '/order/details': 3, '/order/pay': 4,
};

/** Header, hero (step 1 only), the rolling-tray progress bar, the Redo button and the "leave" modal around every step. */
@Component({
  selector: 'cb-order-shell',
  imports: [RouterOutlet, BrandHeader, BakingTray, ConfirmModal, Home],
  template: `
    <div class="wrap">
      <cb-brand-header />
      @if (step() === 1) { <cb-home /> }
      <div class="progress">
        <button class="redo" type="button" [disabled]="step() === 1" (click)="redo()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>Redo
        </button>
        <cb-baking-tray [step]="step()" [label]="label()" />
      </div>
      <router-outlet />
      <cb-confirm-modal [(open)]="askLeave" heading="Go back and change your order?"
                        confirmLabel="Yes, go back" cancelLabel="Stay here" (confirmed)="leave()">
        Your rolls go back on sale and you will need to start again.
      </cb-confirm-modal>
      <p class="foot">{{ brand }} · <a [href]="ig" target="_blank" rel="noopener">Instagram</a> · <a [href]="wa" target="_blank" rel="noopener">WhatsApp</a></p>
    </div>
  `,
  styles: `
    :host { display: block; padding-top: 0; }
    .progress { display: flex; flex-direction: column; align-items: stretch; gap: 4px; margin: 8px 0 22px; }
    .redo {
      align-self: flex-end; display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px;
      border: var(--border) solid var(--edge); border-radius: 999px; background: var(--card); color: var(--ink);
      font: 700 14px/1.2 var(--text); cursor: pointer; box-shadow: 2px 2px 0 var(--sh);
    }
    .redo:active { transform: translate(2px, 2px); box-shadow: none; }
    .redo[disabled] { display: none; }
    cb-baking-tray { margin-top: 8px; }
    .foot { margin-top: 38px; text-align: center; font-size: 13px; color: var(--muted); }
    .foot a { color: inherit; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderShell {
  private readonly router = inject(Router);
  private readonly store = inject(OrderStore);

  protected readonly brand = SITE.brand;
  protected readonly ig = SITE.instagram;
  protected readonly wa = waLink();
  protected readonly askLeave = signal(false);
  private readonly path = toSignal(
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url.split(/[?#]/)[0]), startWith(this.router.url.split(/[?#]/)[0])),
    { initialValue: '/' },
  );
  protected readonly step = computed(() => STEP_BY_PATH[this.path()] ?? 1);
  protected readonly label = computed(() => ORDER_STEP_LABELS[this.step() - 1]);

  constructor() { void this.store.loadSettings(); }

  /** Before the hold exists Redo just steps back. At the pay step it asks first, because the rolls go back on sale. */
  protected redo() {
    const s = this.step();
    if (s === 4) this.askLeave.set(true);
    else if (s === 3) void this.router.navigateByUrl('/order/rolls');
    else if (s === 2) void this.router.navigateByUrl('/');
  }

  protected async leave() {
    await this.store.releaseHold();
    this.store.resetCart();
    await this.router.navigateByUrl('/');
  }
}
