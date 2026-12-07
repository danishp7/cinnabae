import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The artifact's .card: cream panel, cocoa outline, hard offset shadow. `muted` drops the shadow (sold-out rows). */
@Component({
  selector: 'cb-card',
  template: '<ng-content />',
  styles: `
    @use 'mixins' as *;
    :host { display: block; padding: 16px; @include sticker; }
    :host(.muted) { opacity: .5; box-shadow: none; }
  `,
  host: { '[class.muted]': 'muted()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StickerCard {
  readonly muted = input(false);
}
