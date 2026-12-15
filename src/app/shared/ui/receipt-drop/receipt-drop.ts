import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { checkImageFile, compressImage } from '../../../core/image-compress';

/**
 * Screenshot picker. Before a file is chosen it is a small "Attach screenshot" badge; after, a box with the thumbnail,
 * "Screenshot added" and "Tap to change". Emits the COMPRESSED file; uploading happens in the pay step (M5).
 *   <cb-receipt-drop (fileChange)="receipt.set($event)" (problem)="error.set($event)" />
 */
@Component({
  selector: 'cb-receipt-drop',
  template: `
    <label class="drop" [class.busy]="busy()" [class.has]="has()">
      @if (has()) {
        <img class="th" [src]="preview()" alt="Receipt preview" />
        <span class="t">
          <span class="added">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="m7.8 12.4 3 3 5.4-6" /></svg>
            Screenshot added
          </span>
          <span class="link">Tap to change</span>
        </span>
      } @else {
        @if (!busy()) {
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
        }
        {{ busy() ? 'Preparing…' : 'Attach screenshot' }}
      }
      <input type="file" accept="image/*" [disabled]="disabled() || busy()" (change)="pick($event)" />
    </label>
  `,
  styles: `
    :host { display: block; flex: none; }
    /* Chosen: the box fills the space beside the amount (or its own row when that is too narrow). */
    :host(.has) { flex: 1 1 280px; max-width: 360px; }
    /* Before a file is chosen: a small yellow button with a paperclip. */
    .drop {
      display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; cursor: pointer; white-space: nowrap;
      border: var(--border) solid var(--edge); border-radius: 12px; background: var(--gold);
      color: var(--ink); font-size: 13px; font-weight: 700; line-height: 1; box-shadow: 2px 2px 0 var(--sh);
    }
    .drop:active:not(.has) { transform: translate(2px, 2px); box-shadow: none; }
    .drop.busy { opacity: .7; cursor: progress; }
    .drop:focus-within { outline: 3px solid var(--edge); outline-offset: 3px; }
    input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    .drop.has {
      box-shadow: none; display: flex; align-items: center; gap: 14px; padding: 12px; white-space: normal;
      border-radius: var(--radius-lg); background: var(--card); font-size: inherit; font-weight: inherit;
    }
    .t { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; min-width: 0; }
    .added {
      display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px;
      font-size: 13px; font-weight: 700; color: var(--ink);
      background: var(--gold-pale); border: var(--border) solid var(--edge); border-radius: 12px;
    }
    .th { flex: none; width: 64px; height: 84px; object-fit: cover; object-position: top; background: #fff; border: var(--border) solid var(--edge); border-radius: 12px; }
    .link { color: var(--pink); font-size: 14px; font-weight: 700; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
  `,
  host: { '[class.has]': 'has()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptDrop {
  readonly disabled = input(false);
  readonly fileChange = output<File>();
  /** A message for the customer when the picked file can't be used ('' clears it). Shown by the parent. */
  readonly problem = output<string>();

  protected readonly preview = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly has = computed(() => !!this.preview() && !this.busy());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  protected async pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    this.problem.emit('');
    this.busy.set(true);
    const bad = await checkImageFile(f);
    if (bad) { this.busy.set(false); input.value = ''; this.problem.emit(bad); return; }
    const small = await compressImage(f);
    this.busy.set(false);
    if (small.size > 2 * 1024 * 1024) { this.problem.emit('That image is too large. Please send a screenshot instead.'); return; }
    this.revoke();
    this.preview.set(URL.createObjectURL(small));
    this.fileChange.emit(small);
  }

  private revoke() {
    const p = this.preview();
    if (p) URL.revokeObjectURL(p);
  }
}
