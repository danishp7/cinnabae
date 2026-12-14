import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { compressImage } from '../../../core/image-compress';

/**
 * "Tap to attach your screenshot" drop zone + preview. Emits the COMPRESSED file; uploading happens in the pay step (M5).
 *   <cb-receipt-drop (fileChange)="receipt.set($event)" />
 */
@Component({
  selector: 'cb-receipt-drop',
  template: `
    <label class="drop" [class.busy]="busy()" [class.has]="!!preview() && !busy()">
      @if (preview() && !busy()) {
        <img class="th" [src]="preview()" alt="Receipt preview" />
        <span class="t">
          <span class="added">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="m7.8 12.4 3 3 5.4-6" /></svg>
            Screenshot added
          </span>
          <span class="link">Tap to change</span>
        </span>
      } @else {
        <b>{{ busy() ? 'Preparing your screenshot…' : 'Tap to attach your screenshot' }}</b>
      }
      <input type="file" accept="image/*" [disabled]="disabled() || busy()" (change)="pick($event)" />
    </label>
    @if (error()) { <p class="err">{{ error() }}</p> }
  `,
  styles: `
    :host { display: block; }
    .drop {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      margin-top: 6px; padding: 24px 14px; text-align: center; cursor: pointer;
      border: var(--border) solid var(--edge); border-radius: var(--radius-lg); background: var(--card);
    }
    .drop.busy { opacity: .7; cursor: progress; }
    .drop:focus-within { outline: 3px solid var(--edge); outline-offset: 3px; }
    b { font-size: 18px; font-weight: 700; }
    span { font-size: 13px; color: var(--muted); }
    input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    .drop.has { flex-direction: row; justify-content: flex-start; text-align: left; gap: 14px; padding: 12px; }
    .t { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .t { align-items: flex-start; gap: 10px; }
    .added {
      display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px;
      font-size: 13px; font-weight: 700; color: var(--ink);
      background: var(--gold-pale); border: var(--border) solid var(--edge); border-radius: 12px;
    }
    .th { flex: none; width: 64px; height: 84px; object-fit: cover; object-position: top; background: #fff; border: var(--border) solid var(--edge); border-radius: 12px; }
    .link { color: var(--pink); font-size: 14px; font-weight: 700; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptDrop {
  readonly disabled = input(false);
  readonly fileChange = output<File>();

  protected readonly preview = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  protected async pick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    this.error.set('');
    if (!f.type.startsWith('image/')) { this.error.set('Please choose a screenshot or photo.'); return; }
    this.busy.set(true);
    const small = await compressImage(f);
    this.busy.set(false);
    if (small.size > 2 * 1024 * 1024) { this.error.set('That image is too large. Please send a screenshot instead.'); return; }
    this.revoke();
    this.preview.set(URL.createObjectURL(small));
    this.fileChange.emit(small);
  }

  private revoke() {
    const p = this.preview();
    if (p) URL.revokeObjectURL(p);
  }
}
