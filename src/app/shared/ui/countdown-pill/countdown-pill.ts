import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';

/**
 * "Held for 9:41" pill. Counts down to the SERVER's expires_at, so a wrong phone clock at click time doesn't matter.
 *   <cb-countdown-pill [expiresAt]="hold().expiresAt" (expired)="onExpired()" />
 */
@Component({
  selector: 'cb-countdown-pill',
  template: `{{ text() }}`,
  styles: `
    :host {
      display: inline-block; padding: 4px 12px;
      border: 2px solid var(--edge); border-radius: 999px; background: var(--gold-pale);
      color: var(--ink); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums;
    }
    :host(.over) { background: var(--pill-rejected); }
  `,
  host: { role: 'timer', 'aria-live': 'off', '[class.over]': 'msLeft() <= 0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountdownPill {
  readonly expiresAt = input.required<string | number | Date>();
  readonly expired = output<void>();

  private readonly now = signal(Date.now());
  protected readonly msLeft = computed(() => new Date(this.expiresAt()).getTime() - this.now());
  protected readonly text = computed(() => {
    const ms = this.msLeft();
    if (ms <= 0) return 'Hold expired';
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    return `Held for ${m}:${String(s).padStart(2, '0')}`;
  });

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
    let fired = false;
    effect(() => {
      this.expiresAt();                       // a new hold resets the latch
      if (this.msLeft() > 0) { fired = false; return; }
      if (!fired) { fired = true; this.expired.emit(); }
    });
  }
}
