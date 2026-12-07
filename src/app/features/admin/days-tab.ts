import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AdminApi } from '../../core/admin.api';
import { OrderApi } from '../../core/order.api';
import { FlavorAvailability, OpenDay } from '../../core/order.types';
import { repeatingDays, ymd } from './admin.model';

const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Open a bake day, set how many of each flavor, close it, or repeat it on chosen weekdays. */
@Component({
  selector: 'cb-days-tab',
  template: `
    <div class="card">
      <h2 style="margin-top:0">Set capacity for a day</h2>
      <label for="capDay">Day</label>
      <input id="capDay" type="date" [min]="min" [value]="day()" (change)="pickDay($event)">
      <div class="grid">
        @for (f of rows(); track f.flavor_id) {
          <div><label [for]="'cap-' + f.flavor_id">{{ f.name }} <span class="muted">(taken {{ f.taken }})</span></label>
            <input [id]="'cap-' + f.flavor_id" type="number" min="0" step="1" inputmode="numeric" [value]="qty()[f.flavor_id] ?? 0" (input)="setQty(f.flavor_id, $event)"></div>
        }
      </div>
      <div class="acts">
        <button type="button" [disabled]="busy()" (click)="save()">Save this day</button>
        <button type="button" class="ghost" [disabled]="busy()" (click)="close()">Close this day</button>
      </div>
      <h2>Apply these quantities to repeating days</h2>
      <div class="chips">
        @for (d of dows; track $index) { <label><input type="checkbox" [checked]="picked().includes($index)" (change)="toggleDow($index)">{{ d }}</label> }
      </div>
      <label for="weeks">For the next</label>
      <select id="weeks" [value]="weeks()" (change)="weeks.set(+val($event))">
        @for (w of [1, 2, 4, 8]; track w) { <option [value]="w" [selected]="w === weeks()">{{ w }} week{{ w > 1 ? 's' : '' }}</option> }
      </select>
      <div class="acts"><button type="button" class="blue" [disabled]="busy()" (click)="repeat()">Apply</button></div>
      @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
      @if (ok()) { <p class="okmsg">{{ ok() }}</p> }
    </div>
    <h2>Open days</h2>
    @for (d of open(); track d.day) {
      <div class="card toprow"><div><b>{{ label(d.day) }}</b> <span class="muted">· {{ d.remaining }} rolls left</span></div>
        <button type="button" class="ghost" (click)="edit(d.day)">Edit</button></div>
    } @empty { <p class="muted">No open days yet.</p> }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DaysTab {
  private readonly admin = inject(AdminApi);
  private readonly orders = inject(OrderApi);

  protected readonly dows = DOWS;
  protected readonly min = ymd(new Date(Date.now() + 86400000));
  protected readonly day = signal(this.min);
  protected readonly rows = signal<FlavorAvailability[]>([]);
  protected readonly qty = signal<Record<string, number>>({});
  protected readonly open = signal<OpenDay[]>([]);
  protected readonly picked = signal<number[]>([4, 5, 6, 0]);
  protected readonly weeks = signal(2);
  protected readonly busy = signal(false);
  protected readonly err = signal('');
  protected readonly ok = signal('');

  constructor() { void this.refresh(); }

  protected val(e: Event) { return (e.target as HTMLInputElement).value; }
  protected label(d: string) { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }

  private async refresh() {
    try {
      const [rows, open] = await Promise.all([this.orders.availability(this.day()), this.orders.openDays()]);
      this.rows.set(rows); this.open.set(open);
      this.qty.set(Object.fromEntries(rows.map(r => [r.flavor_id, r.capacity])));
    } catch { this.err.set('Could not load this day. Please try again.'); }
  }

  protected pickDay(e: Event) { this.day.set(this.val(e)); this.msg(); void this.refresh(); }
  protected edit(d: string) { this.day.set(d); this.msg(); void this.refresh(); window.scrollTo(0, 0); }
  protected setQty(id: string, e: Event) { this.qty.update(q => ({ ...q, [id]: Math.max(0, parseInt(this.val(e), 10) || 0) })); }
  protected toggleDow(i: number) { this.picked.update(p => p.includes(i) ? p.filter(x => x !== i) : [...p, i]); }
  private msg(err = '', ok = '') { this.err.set(err); this.ok.set(ok); }
  private list(zero = false) { return this.rows().map(r => ({ flavor_id: r.flavor_id, qty: zero ? 0 : (this.qty()[r.flavor_id] ?? 0) })); }

  private async write(days: string[], zero: boolean, okText: string) {
    this.msg(); this.busy.set(true);
    try { await this.admin.saveCapacity(days, this.list(zero)); this.msg('', okText); await this.refresh(); }
    catch { this.msg('Could not save. Please try again.'); }
    finally { this.busy.set(false); }
  }

  protected save() { if (!this.day()) return this.msg('Pick a day first.'); return this.write([this.day()], false, `Saved ${this.label(this.day())}.`); }
  protected close() {
    if (!this.day()) return this.msg('Pick a day first.');
    return this.write([this.day()], true, `Closed ${this.label(this.day())}. Existing orders stay, but no new orders can be placed.`);
  }
  protected repeat() {
    if (!this.picked().length) return this.msg('Tick at least one weekday.');
    const days = repeatingDays(this.picked(), this.weeks());
    return this.write(days, false, `Opened ${days.length} day${days.length === 1 ? '' : 's'}.`);
  }
}
