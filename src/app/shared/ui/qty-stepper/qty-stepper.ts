import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** The artifact's .ctl:  ( - )  2  ( + ).   <cb-qty-stepper [(value)]="qty" [max]="left" label="Classic Cinnamon" /> */
@Component({
  selector: 'cb-qty-stepper',
  template: `
    <button type="button" class="dec" [disabled]="disabled() || value() <= min()" (click)="step(-1)"
            [attr.aria-label]="'Fewer ' + label()">−</button>
    <output aria-live="polite" [attr.aria-label]="label() + ' quantity'">{{ value() }}</output>
    <button type="button" class="inc" [disabled]="disabled() || value() >= max()" (click)="step(1)"
            [attr.aria-label]="'More ' + label()">+</button>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
    button {
      width: 42px; height: 42px; border-radius: 50%;
      border: var(--border) solid var(--edge); background: var(--card); color: var(--ink);
      font-size: 22px; line-height: 1; cursor: pointer; box-shadow: 2px 2px 0 var(--sh);
      transition: transform .08s, box-shadow .08s;
    }
    button:active:not(:disabled) { transform: translate(2px, 2px); box-shadow: 0 0 0 var(--sh); }
    .inc { background: var(--pink); color: var(--on-pink); }
    button:disabled { opacity: .3; cursor: not-allowed; box-shadow: none; }
    output { min-width: 22px; text-align: center; font-weight: 700; font-size: 22px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QtyStepper {
  readonly value = model(0);
  readonly min = input(0);
  readonly max = input(12);
  readonly label = input('rolls');
  readonly disabled = input(false);

  protected step(d: number) {
    this.value.update(v => Math.min(this.max(), Math.max(this.min(), v + d)));
  }
}
