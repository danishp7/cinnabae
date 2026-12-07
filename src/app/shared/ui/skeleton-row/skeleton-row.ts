import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Shimmering placeholder row while data loads. */
@Component({
  selector: 'cb-skeleton',
  template: '',
  styles: `
    :host {
      display: block;
      margin-bottom: 10px;
      border: var(--border) solid var(--edge);
      border-radius: var(--radius-lg);
      background: linear-gradient(90deg, var(--sk1), var(--sk2), var(--sk1));
      background-size: 200% 100%;
      animation: sh 1.2s infinite;
    }
    @keyframes sh { to { background-position: -200% 0; } }
    @media (prefers-reduced-motion: reduce) { :host { animation: none; } }
  `,
  host: { 'aria-hidden': 'true', '[style.height.px]': 'height()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonRow {
  readonly height = input(68);
}
