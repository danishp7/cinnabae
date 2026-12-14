import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type CbButtonVariant = 'primary' | 'ghost' | 'wa' | 'gold';

/**
 * The artifact's .btn on a real <button> or <a>, so focus, disabled and links behave natively.
 *   <button cbBtn>Continue</button>
 *   <button cbBtn variant="ghost" size="sm">Edit</button>
 *   <a cbBtn variant="wa" [href]="waLink">WhatsApp us</a>
 */
@Component({
  selector: 'button[cbBtn], a[cbBtn]',
  template: '<ng-content />',
  styleUrl: './cb-button.scss',
  host: { '[class]': 'classes()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CbButton {
  readonly variant = input<CbButtonVariant>('primary');
  readonly size = input<'md' | 'sm'>('md');
  protected readonly classes = computed(() => `cb-btn cb-btn--${this.variant()} cb-btn--${this.size()}`);
}
