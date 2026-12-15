import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LoaderService } from '../../../core/loader.service';
import { HeroRoll } from '../hero-roll/hero-roll';

/** Full-page loader: the page behind goes soft and blurred while our roll spins in the middle. Mounted once, in the app root. */
@Component({
  selector: 'cb-loader',
  imports: [HeroRoll],
  template: `
    @if (loader.visible()) {
      <div class="ov" role="status" aria-live="polite">
        <span class="sr-only">Loading…</span>
        <cb-hero-roll class="roll" [shadow]="false" label="" aria-hidden="true" />
      </div>
    }
  `,
  styles: `
    .ov {
      position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center;
      background: rgba(255, 241, 220, .55);
      -webkit-backdrop-filter: blur(7px); backdrop-filter: blur(7px);
      animation: fade .15s ease-out;
    }
    .roll { width: 84px; animation: spin 1.1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes fade { from { opacity: 0; } }
    @keyframes pulse { 50% { transform: scale(.92); opacity: .75; } }
    @media (prefers-reduced-motion: reduce) { .roll { animation: pulse 1.6s ease-in-out infinite; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Loader {
  protected readonly loader = inject(LoaderService);
}
