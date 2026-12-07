import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { compressImage } from '../../../core/image-compress';

/**
 * "Tap to attach your screenshot" drop zone + preview. Emits the COMPRESSED file; uploading happens in the pay step (M5).
 *   <cb-receipt-drop (fileChange)="receipt.set($event)" />
 */
@Component({
  selector: 'cb-receipt-drop',
  template: `
    <label class="drop" [class.busy]="busy()">
      <b>{{ busy() ? 'Preparing your screenshot…' : preview() ? 'Tap to change screenshot' : 'Tap to attach your screenshot' }}</b>
      <span>{{ hint() }}</span>
      <input type="file" accept="image/*" [disabled]="disabled() || busy()" (change)="pick($event)" />
    </label>
    @if (error()) { <p class="err">{{ error() }}</p> }
    @if (preview(); as src) { <img [src]="src" alt="Receipt preview" /> }
  `,
  styles: `
    :host { display: block; }
    .drop {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      margin-top: 6px; padding: 24px 14px; text-align: center; cursor: pointer;
      border: var(--border) dashed var(--edge); border-radius: var(--radius-lg); background: var(--card);
    }
    .drop.busy { opacity: .7; cursor: progress; }
    .drop:focus-within { outline: 3px solid var(--edge); outline-offset: 3px; }
    b { font-size: 18px; font-weight: 700; }
    span { font-size: 13px; color: var(--muted); }
    input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    img { display: block; max-width: 100%; max-height: 260px; margin-top: 10px; border: var(--border) solid var(--edge); border-radius: var(--radius-md); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptDrop {
  readonly hint = input('From your banking app');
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
