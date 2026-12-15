import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AdminApi } from '../../core/admin.api';
import { Flavor, Settings, slugify } from './admin.model';
import { flavorImageUrl } from '../../core/order.types';
import { OrderApi } from '../../core/order.api';

/** Flavor names, descriptions and prices, and the hold length. Changes apply to new orders straight away. */
@Component({
  selector: 'cb-settings-tab',
  template: `
    <div class="card">
      <h2 style="margin-top:0">Hold length</h2>
      <div class="grid">
        <div><label for="hm">Minutes to hold rolls while paying</label>
          <input id="hm" type="number" min="1" max="120" inputmode="numeric" [value]="settings().hold_minutes" (input)="setS('hold_minutes', $event)"></div>
        <div><label for="mp">Most rolls of one flavor per order</label>
          <input id="mp" type="number" min="1" max="100" inputmode="numeric" [value]="settings().max_per_flavor" (input)="setS('max_per_flavor', $event)"></div>
      </div>
      <div class="acts"><button type="button" [disabled]="busy()" (click)="saveSettings()">Save</button></div>
    </div>

    <div class="card">
      <h2 style="margin-top:0">Delivery fare</h2>
      <p class="muted" style="margin-top:0">Customers see a fare range worked out from the straight-line distance to the kitchen, times the detour factor. The kitchen location is never sent to customers.</p>
      <div class="grid">
        <div><label for="klat">Kitchen latitude</label>
          <input id="klat" type="text" inputmode="decimal" [value]="settings().kitchen_lat" (input)="setN('kitchen_lat', $event)"></div>
        <div><label for="klng">Kitchen longitude</label>
          <input id="klng" type="text" inputmode="decimal" [value]="settings().kitchen_lng" (input)="setN('kitchen_lng', $event)"></div>
        <div><label for="flo">Low rate (Rs per km)</label>
          <input id="flo" type="number" min="0" inputmode="numeric" [value]="settings().fare_low_rate" (input)="setS('fare_low_rate', $event)"></div>
        <div><label for="fhi">High rate (Rs per km)</label>
          <input id="fhi" type="number" min="0" inputmode="numeric" [value]="settings().fare_high_rate" (input)="setS('fare_high_rate', $event)"></div>
        <div><label for="fdt">Detour factor</label>
          <input id="fdt" type="text" inputmode="decimal" [value]="settings().fare_detour" (input)="setN('fare_detour', $event)"></div>
        <div><label for="frn">Round fare to (Rs)</label>
          <input id="frn" type="number" min="1" inputmode="numeric" [value]="settings().fare_round" (input)="setS('fare_round', $event)"></div>
        <div><label for="fmx">Delivery limit (km)</label>
          <input id="fmx" type="number" min="1" inputmode="numeric" [value]="settings().fare_max_km" (input)="setS('fare_max_km', $event)"></div>
      </div>
      <div class="acts"><button type="button" [disabled]="busy()" (click)="saveFare()">Save fare settings</button></div>
      <label for="ftest">Try a location (latitude, longitude)</label>
      <div class="picrow">
        <input id="ftest" type="text" inputmode="decimal" placeholder="31.5000, 74.3500" [value]="testIn()" (input)="testIn.set(val($event))">
        <button type="button" [disabled]="busy() || !testIn().trim()" (click)="tryFare()">Calculate</button>
      </div>
      @if (testOut()) { <p class="okmsg">{{ testOut() }}</p> }
      <p class="muted">Uses the saved numbers, so save first.</p>
    </div>

    <h2>Flavors</h2>
    @for (f of flavors(); track f.id) {
      <div class="card">
        <div class="toprow"><b>{{ f.id }}</b>
          <label class="inline"><input type="checkbox" [checked]="f.active" (change)="patch(f.id, 'active', $any($event.target).checked)"> On sale</label></div>
        <label [for]="'n-' + f.id">Name</label>
        <input [id]="'n-' + f.id" type="text" maxlength="60" [value]="f.name" (input)="patch(f.id, 'name', val($event))">
        <label [for]="'d-' + f.id">Description</label>
        <input [id]="'d-' + f.id" type="text" maxlength="200" [value]="f.description" (input)="patch(f.id, 'description', val($event))">
        <label [for]="'i-' + f.id">Picture (optional)</label>
        <div class="picrow">
          @if (url(f.image_path); as src) { <img [src]="src" alt="" width="56" height="56"> }
          @else { <span class="muted">No picture, so the logo roll is shown.</span> }
          <input [id]="'i-' + f.id" type="file" accept="image/jpeg,image/png,image/webp" [disabled]="busy()" (change)="pick(f.id, $event)">
          @if (f.image_path) { <button type="button" [disabled]="busy()" (click)="removePic(f.id)">Remove picture</button> }
        </div>
        <div class="grid">
          <div><label [for]="'p-' + f.id">Price (Rs)</label>
            <input [id]="'p-' + f.id" type="number" min="0" inputmode="numeric" [value]="f.price" (input)="patch(f.id, 'price', +val($event))"></div>
          <div><label [for]="'s-' + f.id">Order on page</label>
            <input [id]="'s-' + f.id" type="number" inputmode="numeric" [value]="f.sort" (input)="patch(f.id, 'sort', +val($event))"></div>
        </div>
        <div class="acts"><button type="button" [disabled]="busy()" (click)="saveFlavor(f)">Save {{ f.name }}</button></div>
      </div>
    }
    <div class="card">
      <h2 style="margin-top:0">Add a flavor</h2>
      <label for="nf">Name</label>
      <input id="nf" type="text" maxlength="60" [value]="newName()" (input)="newName.set(val($event))">
      <label for="nfi">Picture (optional)</label>
      <input id="nfi" type="file" accept="image/jpeg,image/png,image/webp" (change)="newFile = $any($event.target).files?.[0] ?? null">
      <div class="acts"><button type="button" class="blue" [disabled]="busy() || !newName().trim()" (click)="add()">Add flavor</button></div>
    </div>
    @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
    @if (ok()) { <p class="okmsg">{{ ok() }}</p> }
    <p class="muted">Prices on past orders never change. Switching a flavor off hides it for new orders only.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsTab {
  private readonly api = inject(AdminApi);
  private readonly orderApi = inject(OrderApi);
  protected readonly testIn = signal('');
  protected readonly testOut = signal('');
  protected readonly settings = signal<Settings>({ hold_minutes: 10, max_per_flavor: 12, kitchen_lat: 31.435, kitchen_lng: 74.26, fare_low_rate: 10, fare_high_rate: 15, fare_detour: 1.3, fare_round: 10, fare_max_km: 30 });
  protected readonly flavors = signal<Flavor[]>([]);
  protected readonly newName = signal('');
  protected readonly busy = signal(false);
  protected readonly err = signal('');
  protected readonly ok = signal('');

  constructor() {
    void Promise.all([this.api.settings(), this.api.flavors()])
      .then(([s, f]) => { this.settings.set(s); this.flavors.set(f); })
      .catch(() => this.err.set('Could not load settings.'));
  }

  protected newFile: File | null = null;
  protected url(p: string | null | undefined) { return flavorImageUrl(p); }
  protected pick(id: string, e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void this.run(async () => { const path = await this.api.setFlavorImage(id, file); this.patch(id, 'image_path', path); }, 'Picture saved.')
      .finally(() => { input.value = ''; });
  }
  protected removePic(id: string) {
    return this.run(async () => { await this.api.setFlavorImage(id, null); this.patch(id, 'image_path', null); }, 'Picture removed. The logo roll is shown instead.');
  }

  protected val(e: Event) { return (e.target as HTMLInputElement).value; }
  protected setN(k: keyof Settings, e: Event) { const n = parseFloat(this.val(e)); this.settings.update(s => ({ ...s, [k]: Number.isFinite(n) ? n : 0 })); }
  protected saveFare() { return this.run(() => this.api.saveSettings(this.settings()), 'Saved. New orders use these fare settings.'); }
  protected async tryFare() {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(this.testIn());
    if (!m) { this.testOut.set('Enter it like 31.5000, 74.3500.'); return; }
    this.testOut.set('');
    try {
      const e = await this.orderApi.estimateFare(+m[1], +m[2]);
      this.testOut.set(e.far ? `Beyond the ${e.max_km} km limit: customers are asked to message us.` : e.low === e.high ? `Rs ${e.low}` : `Rs ${e.low} to Rs ${e.high}`);
    } catch { this.testOut.set('Could not calculate. Is the fare migration run?'); }
  }
  protected setS(k: keyof Settings, e: Event) { this.settings.update(s => ({ ...s, [k]: parseInt(this.val(e), 10) || 0 })); }
  protected patch<K extends keyof Flavor>(id: string, k: K, v: Flavor[K]) {
    this.flavors.update(list => list.map(f => f.id === id ? { ...f, [k]: v } : f));
  }

  private async run(fn: () => Promise<void>, okText: string) {
    this.err.set(''); this.ok.set(''); this.busy.set(true);
    try { await fn(); this.ok.set(okText); }
    catch (e) { this.err.set(this.explain(e)); }
    finally { this.busy.set(false); }
  }
  private explain(e: unknown) {
    const m = String((e as { message?: string })?.message ?? '');
    if (/mime|size|payload|exceed/i.test(m)) return 'That picture could not be uploaded. Use a JPG, PNG or WebP image.';
    if (/check constraint|violates/i.test(m)) return 'That value is out of range. Hold: 1 to 120 minutes. Max per flavor: 1 to 100. Detour factor: 1 to 3.';
    return 'Could not save. Please try again.';
  }

  protected saveSettings() { return this.run(() => this.api.saveSettings(this.settings()), 'Saved. New holds use this length.'); }
  protected saveFlavor(f: Flavor) { return this.run(() => this.api.saveFlavor(f), `Saved ${f.name}.`); }
  protected async add() {
    const name = this.newName().trim();
    const id = slugify(name);
    if (id.length < 2) { this.err.set('Please use a longer name.'); return; }
    if (this.flavors().some(f => f.id === id)) { this.err.set('A flavor with that name already exists.'); return; }
    const f: Flavor = { id, name, description: '', price: 0, active: false, sort: this.flavors().length + 1 };
    const file = this.newFile;
    await this.run(async () => {
        await this.api.saveFlavor(f);
        if (file) f.image_path = await this.api.setFlavorImage(id, file);
        this.flavors.update(l => [...l, f]); this.newName.set(''); this.newFile = null;
      },
      `Added ${name}. Set its price and switch it on when it is ready.`);
  }
}
