import { ChangeDetectionStrategy, Component, ElementRef, effect, input, model, output, viewChild } from '@angular/core';
import { CbButton } from '../cb-button/cb-button';

/**
 * The artifact's .overlay/.modal on a native <dialog>: focus trap, Esc to close, and an inert page behind it for free.
 *   <cb-confirm-modal [(open)]="askLeave" heading="Go back and change your order?" confirmLabel="Yes, go back"
 *                     cancelLabel="Stay here" (confirmed)="releaseHold()">Your rolls go back on sale…</cb-confirm-modal>
 */
@Component({
  selector: 'cb-confirm-modal',
  imports: [CbButton],
  template: `
    <dialog #dlg class="modal" aria-labelledby="cb-modal-title" (close)="open.set(false)" (cancel)="cancelled.emit()" (click)="backdrop($event)">
      <h2 id="cb-modal-title">{{ heading() }}</h2>
      <p class="sub"><ng-content /></p>
      <button cbBtn type="button" (click)="cancel()">{{ cancelLabel() }}</button>
      <button cbBtn variant="ghost" type="button" (click)="confirm()">{{ confirmLabel() }}</button>
    </dialog>
  `,
  styles: `
    @use 'mixins' as *;
    .modal {
      width: min(380px, calc(100% - 40px)); margin: auto; padding: 22px; color: var(--ink);
      @include sticker(var(--radius-lg), 6px);
    }
    .modal::backdrop { background: rgba(42, 19, 12, .65); }
    h2 { font-size: 26px; }
    .sub { color: var(--muted); margin-bottom: 8px; }
    button { margin-top: 12px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmModal {
  readonly open = model(false);
  readonly heading = input.required<string>();
  readonly confirmLabel = input('Yes');
  readonly cancelLabel = input('Cancel');
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const d = this.dlg().nativeElement;
      if (this.open() && !d.open) d.showModal();
      if (!this.open() && d.open) d.close();
    });
  }

  protected confirm() { this.open.set(false); this.confirmed.emit(); }
  protected cancel() { this.open.set(false); this.cancelled.emit(); }
  protected backdrop(e: MouseEvent) { if (e.target === this.dlg().nativeElement) this.cancel(); }
}
