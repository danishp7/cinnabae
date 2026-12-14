import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface PillOption<T extends string = string> { value: T; label: string; }

/** Segmented yellow selector.   <cb-pill-toggle [options]="[{value:'delivery',label:'Delivery'},{value:'pickup',label:'Pickup'}]" [(value)]="mode" /> */
@Component({
  selector: 'cb-pill-toggle',
  template: `
    @for (o of options(); track o.value) {
      <button type="button" [attr.aria-pressed]="o.value === value()" (click)="value.set(o.value)">{{ o.label }}</button>
    }
  `,
  styles: `
    @use 'mixins' as *;
    :host { @include pill-toggle; margin-bottom: 16px; }
    :host(.sm) button { padding: 9px 10px; font-size: 14px; }
  `,
  host: { role: 'group', '[attr.aria-label]': 'ariaLabel()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PillToggle<T extends string = string> {
  readonly options = input.required<PillOption<T>[]>();
  readonly value = model.required<T>();
  readonly ariaLabel = input<string>();
}
