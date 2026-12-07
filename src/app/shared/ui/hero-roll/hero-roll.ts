import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The pink-iced cinnamon roll illustration from the artifact. `shadow=false` for the small rolling version in the baking tray. */
@Component({
  selector: 'cb-hero-roll',
  template: `
    <svg role="img" [attr.aria-label]="label()" viewBox="0 0 200 200">
      @if (shadow()) { <circle class="r-sh" cx="108" cy="108" r="84" /> }
      <circle class="r-body" cx="100" cy="100" r="84" />
      <path class="r-line" d="M100 100 a8 8 0 0 1 16 0 a16 16 0 0 1 -32 0 a24 24 0 0 1 48 0 a32 32 0 0 1 -64 0 a40 40 0 0 1 80 0 a48 48 0 0 1 -96 0 a56 56 0 0 1 112 0" />
      <path class="r-ice" d="M34 78 q16 -22 34 -6 q14 14 30 -4 q18 -20 36 0 q14 14 30 -2 l6 20 q-14 14 -30 -2 q-18 -18 -36 4 q-16 16 -32 -2 q-18 -14 -34 6 z" />
      <path class="r-ice" d="M50 90 q2 18 10 18 q8 0 8 -18" />
      <path class="r-ice" d="M120 92 q2 24 11 24 q9 0 9 -24" />
      <circle class="r-dot" cx="84" cy="66" r="4" />
      <circle class="r-dot" cx="132" cy="62" r="3.5" />
    </svg>
  `,
  styles: `
    :host { display: block; }
    svg { display: block; width: 100%; height: auto; }
    .r-sh { fill: var(--roll-edge); }
    .r-body { fill: var(--gold); stroke: var(--roll-edge); stroke-width: 8; }
    .r-line { fill: none; stroke: var(--roll-edge); stroke-width: 9; stroke-linecap: round; }
    .r-ice { fill: var(--pink); stroke: var(--roll-edge); stroke-width: 6; stroke-linejoin: round; stroke-linecap: round; }
    .r-dot { fill: #FFF1DC; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroRoll {
  readonly shadow = input(true);
  readonly label = input('Cinnamon roll with pink icing');
}
