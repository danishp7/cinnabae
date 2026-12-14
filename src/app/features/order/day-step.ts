import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, SkeletonRow } from '../../shared/ui';
import { OrderStore } from './order.store';

/** Step 1: pick a bake day. */
@Component({
  selector: 'cb-day-step',
  imports: [CbButton, SkeletonRow],
  template: `
    <div class="step-title">Pick your day</div>
    @if (store.days(); as days) {
      @if (days.length === 0) {
        <div class="card"><b>No order days are open right now.</b>
          <p class="small" style="margin-top:4px">Follow us on Instagram or WhatsApp to hear about the next bake day.</p></div>
      } @else {
        <div class="days">
          @for (d of days; track d.day) {
            <button type="button" class="day" [class.low]="d.remaining > 0 && d.remaining < 3"
                    [disabled]="d.remaining <= 0" [attr.aria-pressed]="store.day() === d.day" (click)="store.chooseDay(d.day)">
              <span class="when">
                <svg class="cal" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
                <b>{{ weekday(d.day) }} {{ dateLabel(d.day) }}</b>
              </span>
              <small>
                @if (d.remaining <= 0) {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8.5 8.5 7 7m0-7-7 7"/></svg>
                  Sold out
                } @else if (d.remaining < 3) {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/></svg>
                  Only {{ d.remaining }} left...
                } @else {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8 12.5 3 3 5-6"/></svg>
                  Available
                }
              </small>
            </button>
          }
        </div>
      }
    } @else {
      <cb-skeleton /><cb-skeleton />
    }
    @if (error()) { <p class="err">{{ error() }}</p> }
    @if (store.days()?.length) {
      <div class="note"><b>PLEASE NOTE:</b> Advance payment only · Lahore only</div>
    }
    <button cbBtn class="go" type="button" [disabled]="!store.day()" (click)="next()">Continue</button>
  `,
  styles: `.go { margin-top: 20px; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  protected readonly error = signal('');

  constructor() {
    this.store.loadDays().catch(() => this.error.set('We could not load the available days. Please refresh and try again.'));

    // At 00:00 Lahore time the server drops the day that just passed, so reload to slide the window forward.
    const destroyed = inject(DestroyRef);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const DAY = 864e5, PK = 5 * 36e5; // Pakistan is UTC+5 all year
      const wait = Math.ceil((Date.now() + PK + 1000) / DAY) * DAY - PK - Date.now() + 1000;
      timer = setTimeout(() => { void this.store.loadDays(true).catch(() => {}); schedule(); }, wait);
    };
    schedule();
    destroyed.onDestroy(() => clearTimeout(timer));
  }

  // Day strings are plain dates; parse at noon so a timezone shift can never move them to the neighbouring day.
  private dt(d: string) { return new Date(d + 'T12:00:00'); }
  protected weekday(d: string) { return this.dt(d).toLocaleDateString('en-US', { weekday: 'short' }); }
  protected dateLabel(d: string) { const t = this.dt(d); return `${t.getDate()} ${t.toLocaleDateString('en-US', { month: 'short' })}`; }
  protected next() { if (this.store.day()) void this.router.navigateByUrl('/order/rolls'); }
}
