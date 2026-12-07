import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { AdminApi } from '../../core/admin.api';
import { OrderStatus } from '../../core/order.types';
import { FILTERS, STATUS_LABEL, AdminOrder, Flavor, actionsFor, waNumber } from './admin.model';

/** Orders list: filter, confirm/reject/pack/dispatch, WhatsApp, receipt. Updates live and every 30s as a fallback. */
@Component({
  selector: 'cb-orders-tab',
  template: `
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
        <div class="items">@for (i of o.order_items; track i.flavor_id) { {{ i.qty }} × {{ name(i.flavor_id) }}<br> }</div>
        <div class="acts">
          @for (a of actions(o); track a.to) { <button type="button" [class]="a.tone" [disabled]="busyId() === o.id" (click)="move(o, a.to)">{{ a.label }}</button> }
          <a class="abtn" [href]="wa(o)" target="_blank" rel="noopener">WhatsApp</a>
          @if (o.receipt_path) { <button type="button" class="ghost" (click)="toggleReceipt(o)">{{ receipts()[o.id] ? 'Hide receipt' : 'View receipt' }}</button> }
        </div>
        @if (receipts()[o.id]; as src) { <img class="rcpt" [src]="src" [alt]="'Receipt for ' + o.ref"> }
      </div>
    } @empty { <p class="muted">No orders here yet.</p> }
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

  protected readonly shown = computed(() => this.all().filter(o =>
    o.status !== 'held' && o.status !== 'cancelled' && (this.filter() === 'all' || o.status === this.filter())));
  protected readonly holds = computed(() => this.all().filter(o => o.status === 'held' && o.expires_at && new Date(o.expires_at).getTime() > Date.now()).length);

  constructor() {
    const stop = this.api.watchOrders(() => void this.load());
    const poll = setInterval(() => void this.load(), 30000);
    inject(DestroyRef).onDestroy(() => { stop(); clearInterval(poll); });
    void this.api.flavors().then(f => this.flavors.set(f)).catch(() => undefined);
    void this.load();
  }

  protected async load() {
    try {
      const list = await this.api.orders();
      this.all.set(list);
      this.pending.emit(list.filter(o => o.status === 'pending').length);
      this.error.set('');
    } catch { this.error.set('Could not load orders. Check your connection; this page retries on its own.'); }
  }

  protected actions = actionsFor;
  protected label(s: OrderStatus) { return STATUS_LABEL[s] ?? s; }
  protected name(id: string) { return this.flavors().find(f => f.id === id)?.name ?? id; }
  protected dayLabel(d: string) { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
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

  protected async toggleReceipt(o: AdminOrder) {
    const cur = { ...this.receipts() };
    if (cur[o.id]) { delete cur[o.id]; this.receipts.set(cur); return; }
    try { cur[o.id] = await this.api.receiptUrl(o.receipt_path!); this.receipts.set(cur); }
    catch { this.error.set('Could not open that receipt.'); }
  }
}
