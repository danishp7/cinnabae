import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CbHl } from '../../shared/ui/cb-hl/cb-hl';
import { HeroRoll } from '../../shared/ui/hero-roll/hero-roll';

/** The artifact's hero block, shown above the first order step. */
@Component({
  selector: 'cb-home',
  imports: [CbHl, HeroRoll],
  template: `
    <div class="hero">
      <svg class="spark a" aria-hidden="true" viewBox="0 0 24 24"><path [attr.d]="spark" /></svg>
      <svg class="spark b" aria-hidden="true" viewBox="0 0 24 24"><path [attr.d]="spark" /></svg>
      <svg class="spark c" aria-hidden="true" viewBox="0 0 24 24"><path [attr.d]="spark" /></svg>
      <div class="hero-txt">
        <span class="tag">warm. gooey. delivered.</span>
        <h1>Fresh-baked <cb-hl>cinnamon</cb-hl> rolls</h1>
      </div>
      <cb-hero-roll class="roll" />
    </div>
    <p class="sub">Soft, gooey and baked fresh on order day. Ordering takes about two minutes.</p>
  `,
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly spark = 'M12 0 l2.6 8.4 L23 11 l-8.4 2.6 L12 22 l-2.6 -8.4 L1 11 l8.4 -2.6 z';
}
