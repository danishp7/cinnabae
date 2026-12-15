import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { AdminApi } from '../../core/admin.api';
import { OrderStatus, flavorImageUrl } from '../../core/order.types';
import { HeroRoll } from '../../shared/ui';
import { FILTERS, STATUS_LABEL, AdminOrder, Flavor, actionsFor, waNumber } from './admin.model';

/** Orders list: filter, confirm/reject/pack/dispatch, WhatsApp, receipt, remove. Loads when opened and again only when the admin taps Refresh (or acts on an order). No polling, no live updates. */
@Component({
  selector: 'cb-orders-tab',
  imports: [HeroRoll],
  template: `
    <div class="refreshrow">
      <button type="button" [disabled]="loading()" (click)="load()">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 4v5h-5" /></svg>
        {{ loading() ? 'Refreshing…' : 'Refresh orders' }}
      </button>
      @if (updated()) { <span class="muted">Updated {{ updated() }}</span> }
      <button type="button" class="bad delall" [disabled]="loading() || !hasOrders()" (click)="ask({ kind: 'all' })">Delete all orders</button>
    </div>
    @if (holds() > 0) { <div class="banner">{{ holds() }} customer{{ holds() === 1 ? ' is' : 's are' }} paying right now (rolls on hold).</div> }
    <div class="tabs">
      @for (f of filters; track f.key) { <button type="button" [class.on]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }}</button> }
    </div>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
    @for (o of shown(); track o.id) {
      <div class="card">
        <div class="toprow"><span class="aref">{{ o.ref }}</span><span class="pill" [class]="'pill ' + o.status">{{ label(o.status) }}</span></div>
        <div><b>{{ dayLabel(o.day) }}</b> · {{ o.mode === 'pickup' ? 'Pickup' : 'Delivery' }} · <b>Rs {{ o.total.toLocaleString('en-PK') }}</b></div>
        <div class="muted">Placed {{ placed(o.created_at) }}</div>
        <div style="margin-top:8px"><b>{{ o.first_name }} {{ o.last_name }}</b> · <a [href]="'tel:' + o.phone">{{ o.phone }}</a>
          @if (o.alt_phone) { · alt {{ o.alt_phone }} }
          @if (o.email) { <br><span class="muted">{{ o.email }}</span> }</div>
        @if (o.mode === 'delivery') {
          <div style="margin-top:4px">{{ o.address }}{{ o.city ? ', ' + o.city : '' }}
            @if (o.lat !== null && o.lng !== null) { · <a [href]="'https://maps.google.com/?q=' + o.lat + ',' + o.lng" target="_blank" rel="noopener">Map pin</a> }</div>
        }
        @if (o.mode === 'delivery' && o.fare_low !== null) {
          <div class="fareline">Rider fare quoted: <b>{{ fare(o) }}</b>@if (o.fare_km) { <span class="muted"> · about {{ o.fare_km }} km by road</span> }</div>
        }
        @for (i of o.order_items; track i.flavor_id) {
          <div class="item">
            <div class="flv-media on">
              @if (pic(i.flavor_id); as src) { <img class="flv-pic" [src]="src" alt="" width="48" height="48" loading="lazy" decoding="async"> }
              @else { <cb-hero-roll class="flv-pic flv-pic--default" [shadow]="false" label="" aria-hidden="true" /> }
              <span class="flv-badge" aria-hidden="true">{{ i.qty }}</span>
            </div>
            <div class="flv-text"><b>{{ name(i.flavor_id) }}</b><span>{{ i.qty }} × Rs {{ i.unit_price.toLocaleString('en-PK') }}</span></div>
            <em class="flv-price">Rs {{ (i.qty * i.unit_price).toLocaleString('en-PK') }}</em>
          </div>
        }
        <div class="total sum"><span>Total <span class="total-note">[{{ rolls(o) }} {{ rolls(o) === 1 ? 'roll' : 'rolls' }}]</span></span><strong>Rs {{ o.total.toLocaleString('en-PK') }}</strong></div>
        <div class="acts">
          @for (a of actions(o); track a.to) { <button type="button" [class]="a.tone" [disabled]="busyId() === o.id" (click)="move(o, a.to)">{{ a.label }}</button> }
          <a class="abtn" [href]="wa(o)" target="_blank" rel="noopener">WhatsApp</a>
          @if (o.receipt_path) { <button type="button" class="ghost" (click)="toggleReceipt(o)">{{ receipts()[o.id] ? 'Hide receipt' : 'View receipt' }}</button> }
          <button type="button" class="bad" (click)="ask({ kind: 'one', o })">Remove</button>
        </div>
        @if (receipts()[o.id]; as src) { <img class="rcpt" [src]="src" [alt]="'Receipt for ' + o.ref"> }
      </div>
    } @empty { <p class="muted">No orders here yet.</p> }
    <dialog #dlg class="pwmodal" aria-labelledby="pw-title" (close)="closed()">
      <form (submit)="$event.preventDefault(); confirm()">
        <span class="pwbadge">Delete for good</span>
        <h2 id="pw-title">{{ title() }}</h2>
        <p>{{ warning() }} This cannot be undone.</p>
        <label for="pw-input">Admin password</label>
        <input id="pw-input" type="password" autocomplete="current-password" [value]="pw()" (input)="pw.set($any($event.target).value)" [disabled]="checking()">
        @if (pwError()) { <p class="err" role="alert">{{ pwError() }}</p> }
        <div class="acts">
          <button type="submit" class="bad" [disabled]="checking()">{{ checking() ? 'Deleting…' : 'Delete' }}</button>
          <button type="button" class="ghost" [disabled]="checking()" (click)="cancel()">Cancel</button>
        </div>
      </form>
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersTab {
  private readonly api = inject(AdminApi);
  readonly pending = output<number>();

  protected readonly filters = FILTERS;
  protected readonly filter = signal<OrderStatus | 'all'>('pending');
  private readonly all = signal<AdminOrder[]>([]);
  private readonly flavors = signal<Flavor[]>([]);
  protected readonly error = signal('');
  protected readonly busyId = signal<string | null>(null);
  protected readonly receipts = signal<Record<string, string>>({});
  protected readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly target = signal<{ kind: 'one'; o: AdminOrder } | { kind: 'all' } | null>(null);
  protected readonly pw = signal('');
  protected readonly pwError = signal('');
  protected readonly checking = signal(false);
  protected readonly hasOrders = computed(() => this.all().length > 0);
  protected readonly title = computed(() => { const t = this.target(); return t?.kind === 'one' ? `Delete order ${t.o.ref}?` : 'Delete ALL orders?'; });
  protected readonly warning = computed(() => {
    const t = this.target();
    if (t?.kind === 'one') return `This removes the order${t.o.receipt_path ? ' and its receipt' : ''} from the database.`;
    const n = this.all().length, h = this.holds();
    return `This removes all ${n} order${n === 1 ? '' : 's'}${h ? ` (including ${h} still being paid for)` : ''} and their receipts from the database.`;
  });

  protected readonly shown = computed(() => this.all().filter(o =>
    o.status !== 'held' && o.status !== 'cancelled' && (this.filter() === 'all' || o.status === this.filter())));
  protected readonly holds = computed(() => this.all().filter(o => o.status === 'held' && o.expires_at && new Date(o.expires_at).getTime() > Date.now()).length);

  constructor() {
    void this.api.flavors().then(f => this.flavors.set(f)).catch(() => undefined);
    void this.load();
  }

  protected readonly loading = signal(false);
  protected readonly updated = signal('');

  /** Fetch the orders now. Runs when the tab opens, when Refresh is tapped, and after the admin changes an order. */
  protected async load() {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const list = await this.api.orders();
      this.all.set(list);
      this.pending.emit(list.filter(o => o.status === 'pending').length);
      this.error.set('');
      this.updated.set(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    } catch { this.error.set('Could not load orders. Check your connection and tap Refresh orders.'); }
    finally { this.loading.set(false); }
  }

  protected actions = actionsFor;
  protected label(s: OrderStatus) { return STATUS_LABEL[s] ?? s; }
  protected name(id: string) { return this.flavors().find(f => f.id === id)?.name ?? id; }
  protected dayLabel(d: string) { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  protected pic(id: string) { return flavorImageUrl(this.flavors().find(f => f.id === id)?.image_path); }
  protected rolls(o: AdminOrder) { return o.order_items.reduce((n, i) => n + i.qty, 0); }
  protected fare(o: AdminOrder) {
    const rs = (n: number) => `Rs ${n.toLocaleString('en-PK')}`;
    return o.fare_high === null || o.fare_high === o.fare_low ? rs(o.fare_low ?? 0) : `${rs(o.fare_low ?? 0)} to ${rs(o.fare_high)}`;
  }
  protected placed(iso: string) { return new Date(iso).toLocaleString('en-GB'); }
  protected wa(o: AdminOrder) {
    const msg = `Hi ${o.first_name}! Your order ${o.ref} is confirmed for ${this.dayLabel(o.day)}. Total Rs ${o.total.toLocaleString('en-PK')}. Thank you!`;
    return `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(msg)}`;
  }

  protected async move(o: AdminOrder, to: OrderStatus) {
    this.busyId.set(o.id);
    try { await this.api.setStatus(o.id, to); await this.load(); }
    catch { this.error.set('Could not update that order. Please try again.'); }
    finally { this.busyId.set(null); }
  }

  protected ask(t: { kind: 'one'; o: AdminOrder } | { kind: 'all' }) {
    this.target.set(t); this.pw.set(''); this.pwError.set('');
    this.dlg().nativeElement.showModal();
    setTimeout(() => document.getElementById('pw-input')?.focus());
  }
  protected cancel() { this.dlg().nativeElement.close(); }
  protected closed() { this.target.set(null); this.pw.set(''); this.pwError.set(''); }

  /** Asks Supabase to check the password again; only a correct one lets the delete go ahead. */
  protected async confirm() {
    const t = this.target();
    if (!t || this.checking()) return;
    if (!this.pw()) { this.pwError.set('Enter your admin password.'); return; }
    this.checking.set(true);
    try {
      if (!(await this.api.verifyPassword(this.pw()))) { this.pwError.set('Wrong password. Nothing was deleted.'); this.pw.set(''); return; }
      if (t.kind === 'one') await this.api.removeOrder(t.o.id, t.o.receipt_path);
      else await this.api.removeAllOrders();
      this.dlg().nativeElement.close();
      await this.load();
    } catch { this.pwError.set('Could not finish. Check your connection and try again. Nothing may have been deleted.'); }
    finally { this.checking.set(false); }
  }

  protected async toggleReceipt(o: AdminOrder) {
    const cur = { ...this.receipts() };
    if (cur[o.id]) { delete cur[o.id]; this.receipts.set(cur); return; }
    try { cur[o.id] = await this.api.receiptUrl(o.receipt_path!); this.receipts.set(cur); }
    catch { this.error.set('Could not open that receipt.'); }
  }
}
