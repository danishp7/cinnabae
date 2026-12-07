import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Logo mark + Cinnabae wordmark + city pill (the artifact's .hdr). */
@Component({
  selector: 'cb-brand-header',
  imports: [RouterLink],
  template: `
    <header class="hdr">
      <a class="brand" routerLink="/" aria-label="Cinnabae home">
        <span class="mark" aria-hidden="true"></span>
        <span class="wm"><b>Cinna</b><i>bae</i></span>
      </a>
      @if (city()) { <span class="city">{{ city() }}</span> }
    </header>
  `,
  styles: `
    @use 'mixins' as *;
    .hdr { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 0 8px; }
    .brand { display: flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none; font-size: 28px; line-height: 1; }
    .wm { @include display-type; }
    .wm b { font-weight: 400; color: var(--ink); text-shadow: 2px 2px 0 var(--soft); }
    .wm i { font-style: normal; color: var(--pink); text-shadow: 2px 2px 0 var(--ink); }
    .mark {
      width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%;
      border: var(--border) solid var(--edge); transform: rotate(-8deg);
      background: radial-gradient(circle, var(--ink) 0 14%, var(--gold) 15% 34%, var(--ink) 35% 44%, var(--gold) 45% 62%, var(--pink) 63%);
    }
    .city {
      padding: 3px 12px; border: 2px solid var(--edge); border-radius: 999px; background: var(--soft);
      color: var(--ink); font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandHeader {
  readonly city = input('Lahore');
}
