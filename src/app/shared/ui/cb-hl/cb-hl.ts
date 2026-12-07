import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Highlighted heading word: pink with a hard ink shadow, slightly tilted.  Usage: How <cb-hl>many?</cb-hl> */
@Component({
  selector: 'cb-hl',
  template: '<ng-content />',
  styles: `
    :host {
      display: inline-block;
      color: var(--pink);
      text-shadow: 3px 3px 0 var(--ink);
      transform: rotate(-3deg);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CbHl {}
