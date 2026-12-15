import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, CountdownPill, ReceiptDrop, StickerCard } from '../../shared/ui';
import { LoaderService } from '../../core/loader.service';
import { OrderError } from '../../core/order.types';
import { SITE, waLink } from '../../core/site.config';
import { orderErrorText } from './order.errors';
import { OrderStore } from './order.store';

/** Step 4: transfer details, receipt screenshot, submit. A late receipt is still accepted if the rolls are free. */
@Component({
  selector: 'cb-pay-step',
  imports: [CountdownPill, StickerCard, CbButton, ReceiptDrop],
  template: `
    @if (held(); as h) {
      <div class="step-title">Order Payment<span class="dot" aria-hidden="true">·</span><cb-countdown-pill [expiresAt]="h.hold.expires_at" (expired)="expired.set(true)" /></div>
      <div class="refbox">
        <div class="label" style="margin:0">Order No.</div>
        <div class="ref">{{ h.hold.ref }}</div>
      </div>
      <cb-card>
        <div class="top" [class.attached]="!!file()">
          <div class="due">
            <div class="label">Transfer exactly</div>
            <div class="amount">Rs {{ h.hold.total.toLocaleString('en-PK') }}</div>
          </div>
          <cb-receipt-drop [disabled]="busy() || !!failed()" (fileChange)="file.set($event)" (problem)="error.set($event)" />
        </div>
        <div style="margin-top:12px">
          @for (p of lines; track p.label; let i = $index) {
            <div class="pay"><span>{{ p.label }}</span>
              <b>{{ p.value }}
                @if (p.copy) { <button cbBtn variant="ghost" size="sm" type="button" class="cp" [class.on]="copied() === i" (click)="copy(i)" [attr.aria-label]="copied() === i ? 'Copied' : 'Copy ' + p.label" [title]="copied() === i ? 'Copied' : 'Copy'">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
                  </svg>
                </button> }
              </b></div>
          }
        </div>
      </cb-card>
      <div class="note"><b>PLEASE NOTE:</b> Send the exact amount. Anything else and we cannot find your payment.</div>
      @if (expired() && !failed()) {
        <p class="err">Your {{ minutes() }}-minute hold has run out. If you have already paid, upload your receipt anyway and we will try to keep your order.</p>
      }

      <div class="note"><b>PLEASE NOTE:</b> We check every payment against our bank before confirming.</div>

      @if (error()) { <p class="err" role="alert">{{ error() }}
        @if (failed() === 'HOLD_EXPIRED') {
          <a [href]="wa(h.hold.ref)" target="_blank" rel="noopener">Message us on WhatsApp</a> with your receipt and we will sort it out.
        } </p> }
      @if (failed() === 'HOLD_EXPIRED') {
        <button cbBtn type="button" (click)="startOver()">Start a new order</button>
      } @else {
        <button cbBtn type="button" [disabled]="!file() || busy()" (click)="submit()">{{ busy() ? 'Submitting…' : 'Submit payment' }}</button>
      }
    } @else {
      <p class="sub">There is no order on hold.</p>
      <button cbBtn type="button" (click)="startOver()">Start a new order</button>
    }
  `,
  styles: `
    .dot { margin: 0 10px; }
    /* "Transfer exactly" + amount, with the screenshot badge level with the label (or the chosen-screenshot box beside both). */
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 8px; }
    .top.attached { align-items: flex-start; }
    /* The button is taller than the label: its top lines up with the label's top, and it overhangs downwards so the label-to-amount gap stays tight. */
    .top:not(.attached) cb-receipt-drop { align-self: flex-start; margin: 0 0 -17px; }
    .top .label { margin: 0; }
    .top:not(.attached) .due { display: contents; }
    .top:not(.attached) .label { flex: 1 1 auto; }
    .top:not(.attached) .amount { order: 3; flex: 0 0 100%; }
    /* Phones under 400px wide: label, then the amount, then the attach button below the amount. */
    @media (max-width: 399.98px) {
      .top:not(.attached) .label { flex: 0 0 100%; }
      .top:not(.attached) .amount { order: 0; }
      .top:not(.attached) cb-receipt-drop { align-self: flex-start; margin: 10px 0 0; }
    }
    .pay { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 9px 0; border-top: 2px dashed var(--edge); font-size: 15px; }
    .pay span { color: var(--muted); }
    .pay b { text-align: right; word-break: break-word; min-width: 0; }
    .pay button { margin-left: 8px; }
    .pay .cp { padding: 6px 10px; line-height: 0; }
    .pay .cp svg { display: block; }
    /* Just copied: same yellow outline as a selected day, back to brown after a moment. */
    .pay .cp.on { border-color: var(--gold); box-shadow: 2px 2px 0 var(--gold); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayStep {
  private readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  private readonly loader = inject(LoaderService);

  protected readonly lines = SITE.payment;
  protected readonly held = computed(() => this.store.stored());
  protected readonly minutes = computed(() => this.store.settings().hold_minutes);
  protected readonly expired = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly failed = signal<string | null>(null);
  protected readonly copied = signal<number | null>(null);

  protected wa(ref: string) { return waLink(`Hi! My hold expired but I already paid. Ref: ${ref}`); }

  protected copy(i: number) {
    const v = this.lines[i].value.replace(/\s/g, '');
    navigator.clipboard?.writeText(v).then(() => {
      this.copied.set(i);
      setTimeout(() => this.copied.set(null), 1000);
    }, () => undefined);
  }

  protected async submit() {
    const f = this.file();
    if (!f || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const ref = await this.loader.run(() => this.store.submitReceipt(f));
      await this.router.navigate(['/o', ref], { replaceUrl: true });
    } catch (e) {
      this.error.set(orderErrorText(e));
      if (e instanceof OrderError && e.code === 'HOLD_EXPIRED') this.failed.set('HOLD_EXPIRED');
    } finally {
      this.busy.set(false);
    }
  }

  protected async startOver() {
    this.store.forgetHold();
    this.store.resetCart();
    await this.router.navigateByUrl('/order');
  }
}
