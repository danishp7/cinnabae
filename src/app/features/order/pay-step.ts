import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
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
      <dialog #expDlg class="expmodal" aria-labelledby="exp-title" (cancel)="$event.preventDefault()">
        <span class="expbadge">Hold expired</span>
        <h2 id="exp-title" tabindex="-1" autofocus>Your wait time has expired</h2>
        <p class="expsub">Your rolls went back on sale. Please reorder.</p>
        <button cbBtn type="button" (click)="reorder()">Reorder</button>
        <a cbBtn variant="wa" class="wa-more" [href]="wa(h.hold.ref)" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2zm0 1.8a8.1 8.1 0 0 1 0 16.2c-1.3 0-2.56-.32-3.68-.92l-.26-.14-3.1.82.83-3.02-.17-.28A8.1 8.1 0 0 1 12.04 3.8zM8.6 7.5c-.2 0-.52.07-.8.37-.27.3-1.03 1-1.03 2.45 0 1.45 1.06 2.85 1.2 3.05.15.2 2.05 3.28 5.06 4.47 2.5.98 3 .79 3.54.74.55-.05 1.76-.72 2-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.2-.24-.58-.49-.5-.67-.51h-.57z" /></svg>
          <span>Already paid? WhatsApp us</span>
        </a>
      </dialog>
    } @else {
      <p class="sub">There is no order on hold.</p>
      <button cbBtn type="button" (click)="startOver()">Start a new order</button>
    }
  `,
  styles: `
    .dot { margin: 0 10px; }
    /* Hold ran out: a popup that cannot be closed, only answered (same look as the other popups). */
    .expmodal { width: min(380px, calc(100% - 40px)); margin: auto; padding: 22px; color: var(--ink); background: var(--card); border: var(--border) solid var(--edge); border-radius: var(--radius-lg); box-shadow: 6px 6px 0 var(--sh); }
    .expmodal::backdrop { background: rgba(42, 19, 12, .65); }
    .expbadge { display: inline-block; margin-bottom: 12px; padding: 4px 12px; border: 2px solid var(--edge); border-radius: 12px; background: var(--pill-rejected); font-size: 13px; font-weight: 700; }
    .expmodal h2 { margin: 0 0 12px; font: 700 20px/1.3 var(--text); text-transform: uppercase; letter-spacing: .08em; -webkit-text-stroke: .6px currentColor; color: var(--ink); }
    .expmodal h2:focus { outline: none; }
    .expsub { margin: 0 0 8px; color: var(--muted); }
    .expmodal [cbBtn] { margin-top: 12px; }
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
  private readonly expDlg = viewChild<ElementRef<HTMLDialogElement>>('expDlg');

  constructor() {
    // The hold ran out (or was already over when the page opened): show the popup, nothing else is usable until they answer.
    effect(() => {
      const d = this.expDlg()?.nativeElement;
      if (d && this.expired() && !d.open) d.showModal();
    });
  }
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

  /** Forget the old hold and reload the page, so stock and days are fresh. */
  protected reorder() {
    this.store.forgetHold();
    this.store.resetCart();
    window.location.assign('/order');
  }

  protected async startOver() {
    this.store.forgetHold();
    this.store.resetCart();
    await this.router.navigateByUrl('/order');
  }
}
