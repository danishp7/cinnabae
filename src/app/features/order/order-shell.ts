import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { BakingTray, ConfirmModal, ORDER_STEP_LABELS } from '../../shared/ui';
import { SITE, waLink } from '../../core/site.config';
import { OrderStore } from './order.store';

const STEP_BY_PATH: Record<string, 1 | 2 | 3 | 4> = {
  '/order': 1, '/order/rolls': 2, '/order/details': 3, '/order/pay': 4,
};

/** The rolling-tray progress bar, the Back button and the "leave" modal around every step. */
@Component({
  selector: 'cb-order-shell',
  imports: [RouterOutlet, BakingTray, ConfirmModal],
  template: `
    <div class="wrap">
      <main>
      <h1 class="sr-only">Cinnabae order: {{ label() }}</h1>
      <img class="brand" src="/logo/cinnabae-480.webp" srcset="/logo/cinnabae-480.webp 480w, /logo/cinnabae-960.webp 960w" sizes="(min-width: 282px) 250px, calc(100vw - 32px)" width="480" height="213" alt="Cinnabae" />
      <div class="progress">
        <cb-baking-tray [step]="step()" [label]="label()" [showLabel]="false" />
      </div>
      <div class="stage">
        @if (step() > 1) {
          <button class="back" type="button" aria-label="Back" (click)="redo()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg>
          </button>
        }
        <router-outlet />
      </div>
      <cb-confirm-modal [(open)]="askLeave" heading="Go back and change your order?"
                        confirmLabel="Yes, go back" cancelLabel="Stay here" (confirmed)="leave()">
        Your rolls go back on sale and you will need to start again.
      </cb-confirm-modal>
      </main>
      <footer class="foot">{{ brand }} · <a [href]="ig" target="_blank" rel="noopener">Instagram</a> · <a [href]="wa" target="_blank" rel="noopener">WhatsApp</a></footer>
    </div>
  `,
  styles: `
    :host { display: block; padding-top: 0; }
    .progress { display: flex; flex-direction: column; align-items: stretch; gap: 4px; margin: 0 0 22px; }
    .brand { display: block; width: min(100%, 250px); height: auto; margin: 40px auto 22px; }
    /* Same short-screen sizing as the home page logo. */
    @media (max-height: 800px) { .brand { width: min(100%, 190px); margin: 20px auto 12px; } }
    /* Round Back arrow on the same line as the step title (right-hand side). */
    .stage { position: relative; display: flow-root; }
    .back {
      position: absolute; top: 10px; right: 0; z-index: 1; width: 42px; height: 42px; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
      border: var(--border) solid var(--edge); border-radius: 12px; background: var(--card); color: var(--ink);
      cursor: pointer; box-shadow: 2px 2px 0 var(--sh);
    }
    .back:active { transform: translate(2px, 2px); box-shadow: none; }
    cb-baking-tray { margin-top: -20px; }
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
    { initialValue: '/order' },
  );
  protected readonly step = computed(() => STEP_BY_PATH[this.path()] ?? 1);
  protected readonly label = computed(() => ORDER_STEP_LABELS[this.step() - 1]);

  constructor() { void this.store.loadSettings(); }

  /** Before the hold exists Back just steps back. At the pay step it asks first, because the rolls go back on sale. */
  protected redo() {
    const s = this.step();
    if (s === 4) this.askLeave.set(true);
    else if (s === 3) void this.router.navigateByUrl('/order/rolls');
    else if (s === 2) void this.router.navigateByUrl('/order');
  }

  protected async leave() {
    await this.store.releaseHold();
    this.store.resetCart();
    await this.router.navigateByUrl('/order');
  }
}
