import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HeroRoll } from '../hero-roll/hero-roll';

/** Order steps used by the customer flow; tracking passes its own labels. */
export const ORDER_STEP_LABELS = ['Gathering ingredients', 'Assembling rolls', 'Baking rolls', 'Packed and ready to deliver'] as const;

/**
 * The rolling-roll progress bar. The roll rolls along the pan to stop `step` (1–4) and the label rides above it.
 *   <cb-baking-tray [step]="2" label="Assembling rolls" />
 */
@Component({
  selector: 'cb-baking-tray',
  imports: [HeroRoll],
  template: `
    @if (showLabel()) { @for (l of [label()]; track l) { <span class="say">{{ l }}</span> } }
    <div class="runner"><cb-hero-roll class="runner-roll" [shadow]="false" label="" aria-hidden="true" /></div>
    <div class="pan"></div>
    <div class="stops" aria-hidden="true">
      @for (i of [1, 2, 3, 4]; track i) { <i [class.on]="i <= step()"></i> }
    </div>
  `,
  styleUrl: './baking-tray.scss',
  host: {
    role: 'progressbar',
    'aria-valuemin': '1',
    'aria-valuemax': '4',
    '[attr.aria-valuenow]': 'step()',
    '[attr.aria-valuetext]': 'label()',
    '[attr.aria-label]': 'ariaLabel()',
    '[style.--p]': 'progress()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BakingTray {
  readonly step = input(1, { transform: (v: number) => Math.min(4, Math.max(1, Math.round(v))) });
  readonly label = input<string>(ORDER_STEP_LABELS[0]);
  /** Show the step text bubble above the roll (it stays available to screen readers either way). */
  readonly showLabel = input(true);
  readonly ariaLabel = input('Order progress');
  protected readonly progress = computed(() => (this.step() - 1) / 3);
}
