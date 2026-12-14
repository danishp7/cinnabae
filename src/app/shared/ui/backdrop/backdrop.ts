import { ChangeDetectionStrategy, Component } from '@angular/core';

type Shape = { kind: 'star' | 'dot'; tone: 'pink' | 'pale' | 'ink' | 'gold' | 'peach'; size: number; x: number; y: number; rot?: number; o?: number };

/** Scattered brand shapes behind every page: the five hero elements, spread out so none of them cluster. */
@Component({
  selector: 'cb-backdrop',
  template: `
    <div class="bd" aria-hidden="true">
      @for (s of shapes; track $index) {
        @if (s.kind === 'star') {
          <svg class="s" [class]="'s ' + s.tone" viewBox="0 0 24 24" [style.width.px]="s.size" [style.left.%]="s.x" [style.top.%]="s.y" [style.opacity]="s.o" [style.transform]="'rotate(' + (s.rot ?? 0) + 'deg)'"><path [attr.d]="spark" /></svg>
        } @else {
          <i class="d" [class]="'d ' + s.tone" [style.width.px]="s.size" [style.height.px]="s.size" [style.left.%]="s.x" [style.top.%]="s.y" [style.opacity]="s.o"></i>
        }
      }
    </div>
  `,
  styles: `
    .bd { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
    .s, .d { position: absolute; display: block; }
    .d { border-radius: 50%; }
    .s.pink { fill: var(--pink); }
    .d.pink { background: var(--pink); }
    .pink { opacity: .55; }
    .s.pale { fill: var(--pale); }
    .d.pale { background: var(--pale); }
    .pale { opacity: .8; }
    .s.ink { fill: var(--ink); }
    .d.ink { background: var(--ink); }
    .ink { opacity: .35; }
    .s.gold { fill: var(--gold); }
    .d.gold { background: var(--gold); }
    .gold { opacity: .7; }
    .s.peach { fill: var(--peach); }
    .d.peach { background: var(--peach); }
    .peach { opacity: .85; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Backdrop {
  protected readonly spark = 'M12 0 l2.6 8.4 L23 11 l-8.4 2.6 L12 22 l-2.6 -8.4 L1 11 l8.4 -2.6 z';
  protected readonly shapes: Shape[] = [
    { kind: 'star', tone: 'pink',  size: 30,  x: 82,  y: 4,  rot: 10 },
    { kind: 'star', tone: 'gold',  size: 16,  x: 40,  y: 14, rot: -8 },
    { kind: 'star', tone: 'pink',  size: 24,  x: 75,  y: 46, rot: 5 },
    { kind: 'star', tone: 'ink',   size: 22,  x: 6,   y: 36, rot: 15 },
    { kind: 'star', tone: 'pink',  size: 20,  x: 16,  y: 58, rot: -12 },
    { kind: 'star', tone: 'gold',  size: 22,  x: 88,  y: 66, rot: 6 },
    { kind: 'star', tone: 'pink',  size: 26,  x: 32,  y: 94, rot: 8 },
  ];
}
