import { Injectable, signal } from '@angular/core';

/** Wait this long before showing the loader, so quick loads never flash it. */
const SHOW_AFTER_MS = 300;
/** Once shown, keep it at least this long, so it never flickers. */
const MIN_VISIBLE_MS = 400;

/**
 * Page-level loader. Wrap anything the customer is waiting on:
 *   await loader.run(() => api.openDays());
 * Overlapping calls share one loader. Background refreshes (polling) should not use it.
 */
@Injectable({ providedIn: 'root' })
export class LoaderService {
  readonly visible = signal(false);

  private pending = 0;
  private shownAt = 0;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;

  begin(): void {
    this.pending++;
    if (this.pending !== 1) return;
    clearTimeout(this.hideTimer);
    if (this.visible()) return;
    this.showTimer = setTimeout(() => { this.shownAt = Date.now(); this.visible.set(true); }, SHOW_AFTER_MS);
  }

  end(): void {
    if (this.pending === 0) return;
    this.pending--;
    if (this.pending > 0) return;
    clearTimeout(this.showTimer);
    if (!this.visible()) return;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - this.shownAt));
    this.hideTimer = setTimeout(() => this.visible.set(false), wait);
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    this.begin();
    try { return await work(); } finally { this.end(); }
  }
}
