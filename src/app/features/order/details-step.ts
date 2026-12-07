import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, CbHl, PillToggle, PillOption } from '../../shared/ui';
import { OrderMode } from '../../core/order.types';
import { SITE } from '../../core/site.config';
import { orderErrorText } from './order.errors';
import { OrderStore } from './order.store';


/** Step 3: who and where. Submitting creates the timed hold. */
@Component({
  selector: 'cb-details-step',
  imports: [CbButton, CbHl, PillToggle],
  template: `
    <h2>Where are they <cb-hl>going?</cb-hl></h2>
    <cb-pill-toggle [options]="modes" [(value)]="mode" ariaLabel="Delivery or pickup" />

    <form (submit)="submit($event)" novalidate autocomplete="on">
      <div class="row">
        <div class="field"><label for="fFirst">First name</label>
          <input id="fFirst" type="text" autocomplete="given-name" maxlength="60" [value]="store.first()" (input)="store.first.set(val($event))"></div>
        <div class="field"><label for="fLast">Last name</label>
          <input id="fLast" type="text" autocomplete="family-name" maxlength="60" [value]="store.last()" (input)="store.last.set(val($event))"></div>
      </div>
      <div class="field"><label for="fPhone">Cellphone</label>
        <input id="fPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX" maxlength="20" [value]="store.phone()" (input)="store.phone.set(val($event))"></div>
      <div class="field"><label for="fAlt">Alternative cellphone <i>optional</i></label>
        <input id="fAlt" type="tel" inputmode="tel" maxlength="20" [value]="store.alt()" (input)="store.alt.set(val($event))"></div>
      <div class="field"><label for="fEmail">Email <i>optional</i></label>
        <input id="fEmail" type="email" autocomplete="email" maxlength="120" [value]="store.email()" (input)="store.email.set(val($event))"></div>

      @if (mode() === 'delivery') {
        <div class="field"><label for="fAddr">Address</label>
          <textarea id="fAddr" autocomplete="street-address" maxlength="300" placeholder="House no., street, area"
                    [value]="store.address()" (input)="store.address.set(val($event))"></textarea></div>
        <div class="field"><label for="fCity">City</label>
          <input id="fCity" type="text" maxlength="60" [value]="store.city()" (input)="store.city.set(val($event))"></div>
        <button class="linkbtn" type="button" [disabled]="store.loc().state === 'loading'" (click)="store.useMyLocation()">{{ locLabel() }}</button>
        <p class="small">{{ locHelp() }}</p>
        <p class="small">{{ riderNote }}</p>
      } @else {
        <div class="note">{{ pickupNote }}</div>
      }

      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      <button cbBtn type="submit" [disabled]="busy()">{{ busy() ? 'Holding your rolls…' : 'Hold my rolls and continue to bank payment' }}</button>
      <p class="small" style="text-align:center;margin-top:10px">We hold your rolls for {{ store.settings().hold_minutes }} minutes while you pay.</p>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailsStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);

  protected readonly riderNote = SITE.riderNote;
  protected readonly pickupNote = SITE.pickupNote;
  protected readonly modes: PillOption<OrderMode>[] = [{ value: 'delivery', label: 'Delivery' }, { value: 'pickup', label: 'Pick up' }];
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly mode = this.store.mode;
  protected readonly locLabel = computed(() => {
    switch (this.store.loc().state) {
      case 'loading': return 'Getting location…';
      case 'ok': return 'Location added ✓ (tap to refresh)';
      case 'denied': return 'Location is blocked. Tap to retry';
      case 'failed': return 'Could not get location. Tap to retry';
      default: return 'Use my current location';
    }
  });
  protected readonly locHelp = computed(() =>
    this.store.loc().state === 'denied'
      ? 'No problem: your written address is enough. You can allow location in your browser settings if you want to pin it.'
      : 'A pin helps the rider find you. Your written address is still needed.');

  protected val(e: Event) { return (e.target as HTMLInputElement).value; }

  protected async submit(e: Event) {
    e.preventDefault();
    this.error.set('');
    const s = this.store;
    if (!s.first().trim()) return this.error.set('Please enter your first name.');
    if (s.phone().replace(/\D/g, '').length < 10) return this.error.set('Please enter a valid cellphone number.');
    if (s.mode() === 'delivery' && !s.address().trim()) return this.error.set('Please add your delivery address.');
    if (s.count() === 0) return this.error.set('Your cart is empty.');
    this.busy.set(true);
    try {
      await s.createHold();
      await this.router.navigateByUrl('/order/pay');
    } catch (err) {
      this.error.set(orderErrorText(err, s.flavors() ?? []));
      // Stock moved while they typed: the rolls step shows fresh numbers.
      if (err && (err as { code?: string }).code === 'SOLD_OUT') void s.loadFlavors().catch(() => undefined);
    } finally {
      this.busy.set(false);
    }
  }
}
