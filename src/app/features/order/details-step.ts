import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CbButton, PillToggle, PillOption } from '../../shared/ui';
import { LoaderService } from '../../core/loader.service';
import { OrderError, OrderMode } from '../../core/order.types';
import { checkEmail, isPkMobile, pkFormat } from '../../core/contact-format';
import { encodePlusCode } from '../../core/plus-code';
import { SITE, waLink } from '../../core/site.config';
import { orderErrorText } from './order.errors';
import { OrderStore } from './order.store';


/** Step 3: who and where. Submitting creates the timed hold. */
@Component({
  selector: 'cb-details-step',
  imports: [CbButton, PillToggle],
  template: `
    <div class="step-title">{{ mode() === 'delivery' ? 'Where are they going?' : 'Where are they going to be picked?' }}</div>
    @if (mode() === 'delivery') {
      <div class="locrow">
        <button class="locbtn" type="button" [disabled]="store.loc().state === 'loading'" [attr.title]="locCode() ? 'Tap to refresh your location' : null" (click)="store.useMyLocation()">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
          {{ locCode()?.code ?? locLabel() }}
        </button>
        @if (locCode(); as c) { <span class="acc"><span class="sep" aria-hidden="true">·</span> accurate to {{ c.meters }} m.</span> }
      </div>
      @if (locCode()) {
        @if (far(); as km) {
          <p class="fare">Sorry, your location is more than {{ km }} km from us, outside our delivery area. <a [href]="wa" target="_blank" rel="noopener">Message us on WhatsApp</a> and we will see what we can do.</p>
        } @else if (fareText(); as t) {
          <p class="fare">Rider fare is approximately {{ t }}. But actual fare may be varied.</p>
        } @else {
          <p class="fare">Rider fare depends on the distance and is confirmed on WhatsApp. Actual fare may be varied.</p>
        }
      } @else if (store.loc().state === 'denied') {
        <p class="lochelp">{{ locHelp() }}</p>
      }
    } @else {
      <p class="fare">{{ pickupNote }}</p>
    }
    <cb-pill-toggle [options]="modes" [(value)]="mode" ariaLabel="Delivery or pickup" />

    <form (submit)="submit($event)" novalidate autocomplete="on">
      <div class="row">
        <div class="field"><label for="fFirst">First name</label>
          <input id="fFirst" type="text" autocomplete="given-name" maxlength="60" [value]="store.first()" (input)="store.first.set(val($event))"></div>
        <div class="field"><label for="fLast">Last name</label>
          <input id="fLast" type="text" autocomplete="family-name" maxlength="60" [value]="store.last()" (input)="store.last.set(val($event))"></div>
      </div>
      <div class="field"><label for="fPhone">Phone No.</label>
        <div class="pfx"><span aria-hidden="true">+92</span>
          <input id="fPhone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="3XX XXXXXXX" maxlength="14" aria-label="Phone No., after +92"
                 [value]="store.phone()" (input)="onPhone($event, store.phone)"></div></div>
      <div class="field"><label for="fAlt">Alternative phone no. <i>optional</i></label>
        <div class="pfx"><span aria-hidden="true">+92</span>
          <input id="fAlt" type="tel" inputmode="numeric" autocomplete="off" placeholder="3XX XXXXXXX" maxlength="14" aria-label="Alternative phone no., after +92"
                 [value]="store.alt()" (input)="onPhone($event, store.alt)"></div></div>
      <div class="field"><label for="fEmail">Email <i>optional</i></label>
        <input id="fEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="120" placeholder="name@gmail.com"
               [value]="store.email()" (input)="store.email.set(val($event))" (blur)="emailTouched.set(true)" [attr.aria-invalid]="emailTouched() && emailMsg() ? 'true' : null">
        @if (emailTouched() && emailMsg()) { <p class="ferr" role="alert">{{ emailMsg() }}</p> }</div>

      @if (mode() === 'delivery') {
        <div class="field"><label for="fAddr">Address</label>
          <textarea id="fAddr" autocomplete="street-address" maxlength="300" placeholder="House no., street, area"
                    [value]="store.address()" (input)="store.address.set(val($event))"></textarea></div>
        <div class="field"><label for="fCity">City</label>
          <input id="fCity" type="text" maxlength="60" [value]="store.city()" (input)="store.city.set(val($event))" (blur)="fixCity()"></div>
      }

      <div class="note"><b>PLEASE NOTE:</b> We hold your rolls for {{ store.settings().hold_minutes }} minutes while you pay.</div>
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      <button cbBtn type="submit" [disabled]="busy() || missing().length > 0">{{ busy() ? 'Holding your rolls…' : 'Hold my rolls and continue to bank payment' }}</button>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailsStep {
  protected readonly store = inject(OrderStore);
  private readonly router = inject(Router);
  private readonly loader = inject(LoaderService);

  protected readonly pickupNote = SITE.pickupNote;
  protected readonly wa = waLink('Hi! I would like to order cinnamon rolls, but my location is outside the delivery area.');
  protected readonly modes: PillOption<OrderMode>[] = [{ value: 'delivery', label: 'Delivery' }, { value: 'pickup', label: 'Pick up' }];
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly mode = this.store.mode;
  protected readonly emailTouched = signal(false);
  protected readonly emailMsg = computed(() => checkEmail(this.store.email()).message);
  protected readonly locLabel = computed(() => {
    switch (this.store.loc().state) {
      case 'loading': return 'Getting location…';
      case 'ok': return 'Location saved ✓ (tap to refresh)';
      case 'denied': return 'Location is blocked. Tap to retry';
      case 'failed': return 'Could not get location. Tap to retry';
      default: return 'my location';
    }
  });
  /** Plus Code of the saved location, shown once we have a fix (e.g. 8J3PC7C8+V7W). */
  protected readonly locCode = computed(() => {
    const l = this.store.loc();
    return l.state === 'ok' && l.lat !== undefined && l.lng !== undefined
      ? { code: encodePlusCode(l.lat, l.lng), meters: Math.round(l.accuracy ?? 0) } : null;
  });
  /** "Rs 100 to Rs 160" (or "Rs 100" when both ends match); null when there is no quote. */
  protected readonly fareText = computed(() => {
    const f = this.store.fare();
    const e = f.state === 'ok' ? f.est : undefined;
    if (!e || e.far || e.low === null || e.high === null) return null;
    const rs = (n: number) => `Rs ${n.toLocaleString('en-PK')}`;
    return e.low === e.high ? rs(e.low) : `${rs(e.low)} to ${rs(e.high)}`;
  });
  /** The delivery limit in km when the location is beyond it, otherwise null. */
  protected readonly far = computed(() => {
    const f = this.store.fare();
    return f.state === 'ok' && f.est?.far ? f.est.max_km : null;
  });
  /** What is still missing before the rolls can be held. Empty means the button is ready. */
  protected readonly missing = computed(() => {
    const s = this.store;
    const m: string[] = [];
    if (!s.first().trim()) m.push('first name');
    if (!isPkMobile(s.phone())) m.push('phone no.');
    if (s.alt().trim() && !isPkMobile(s.alt())) m.push('a valid alternative phone no.');
    if (!checkEmail(s.email()).ok) m.push('a valid email');
    if (s.mode() === 'delivery') {
      if (!s.address().trim()) m.push('address');
      if (!s.city().trim()) m.push('city');
      if (s.loc().state !== 'ok') m.push('your current location');
      else if (this.far() !== null) m.push('a location inside our delivery area');
    }
    return m;
  });
  protected readonly locHelp = computed(() =>
    this.store.loc().state === 'denied'
      ? 'Location is needed for delivery. Please allow location access for this site in your browser settings, then tap the button again.'
      : 'We need your location to work out the rider fare and help the rider find you. Your written address is still needed.');

  protected val(e: Event) { return (e.target as HTMLInputElement).value; }

  /** We deliver in Lahore, so an empty city goes back to Lahore. */
  protected fixCity() { if (!this.store.city().trim()) this.store.city.set(SITE.city); }

  /** Digits only, shown as "xxx xxxxxxx" after the fixed +92. */
  protected onPhone(e: Event, target: { set(v: string): void }) {
    const input = e.target as HTMLInputElement;
    const v = pkFormat(input.value);
    input.value = v;     // also strips letters the signal would otherwise not re-render
    target.set(v);
  }

  protected async submit(e: Event) {
    e.preventDefault();
    this.error.set('');
    const s = this.store;
    if (!s.first().trim()) return this.error.set('Please enter your first name.');
    if (!isPkMobile(s.phone())) return this.error.set('Please enter a valid phone number, like +92 300 1234567.');
    if (s.alt().trim() && !isPkMobile(s.alt())) return this.error.set('The alternative phone number is not valid. Use +92 3XX XXXXXXX or leave it empty.');
    const em = checkEmail(s.email());
    if (!em.ok) { this.emailTouched.set(true); return this.error.set(em.message); }
    if (s.mode() === 'delivery' && !s.address().trim()) return this.error.set('Please add your delivery address.');
    if (s.mode() === 'delivery' && s.loc().state !== 'ok') return this.error.set(orderErrorText(new OrderError('BAD_LOCATION')));
    if (s.mode() === 'delivery' && this.far() !== null) return this.error.set(orderErrorText(new OrderError('TOO_FAR')));
    if (s.count() === 0) return this.error.set('Your cart is empty.');
    this.busy.set(true);
    try {
      await this.loader.run(() => s.createHold());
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
