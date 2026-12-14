import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AdminApi } from '../../core/admin.api';
import { Flavor, Settings, slugify } from './admin.model';
import { flavorImageUrl } from '../../core/order.types';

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
  protected readonly settings = signal<Settings>({ hold_minutes: 10, max_per_flavor: 12 });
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
    if (/check constraint|violates/i.test(m)) return 'That value is out of range. Hold: 1 to 120 minutes. Max per flavor: 1 to 100.';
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
