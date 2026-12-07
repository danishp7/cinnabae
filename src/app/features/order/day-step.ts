import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, SkeletonRow } from '../../shared/ui';
import { OrderStore } from './order.store';

/** Step 1: pick a bake day. */
@Component({
  selector: 'cb-day-step',
  imports: [CbButton, SkeletonRow],
  template: `
    <div class="label">Pick your day</div>
    @if (store.days(); as days) {
      @if (days.length === 0) {
        <div class="card"><b>No order days are open right now.</b>
          <p class="small" style="margin-top:4px">Follow us on Instagram or WhatsApp to hear about the next bake day.</p></div>
      } @else {
        <div class="days">
          @for (d of days; track d.day) {
            <button type="button" class="day" [class.low]="d.remaining > 0 && d.remaining <= 10"
                    [disabled]="d.remaining <= 0" [attr.aria-pressed]="store.day() === d.day" (click)="store.chooseDay(d.day)">
              <b>{{ weekday(d.day) }}</b>
              <span>{{ dateLabel(d.day) }}</span>
              <small>{{ d.remaining <= 0 ? 'Sold out' : d.remaining <= 10 ? 'Only ' + d.remaining + ' left' : 'Available' }}</small>
            </button>
          }
        </div>
      }
    } @else {
      <cb-skeleton /><cb-skeleton />
    }
    @if (error()) { <p class="err">{{ error() }}</p> }
    <div class="note"><b>PLEASE NOTE:</b> Advance payment only · Lahore only</div>
    <button cbBtn type="button" [disabled]="!store.day()" (click)="next()">Continue</button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  protected readonly error = signal('');

  constructor() {
    this.store.loadDays().catch(() => this.error.set('We could not load the available days. Please refresh and try again.'));
  }

  // Day strings are plain dates; parse at noon so a timezone shift can never move them to the neighbouring day.
  private dt(d: string) { return new Date(d + 'T12:00:00'); }
  protected weekday(d: string) { return this.dt(d).toLocaleDateString('en-GB', { weekday: 'long' }); }
  protected dateLabel(d: string) { return this.dt(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); }
  protected next() { if (this.store.day()) void this.router.navigateByUrl('/order/rolls'); }
}
