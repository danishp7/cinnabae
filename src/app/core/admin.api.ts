import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.client';
import { AdminOrder, Flavor, Settings } from '../features/admin/admin.model';
import { OrderStatus } from './order.types';
import { compressImage } from './image-compress';

export type AuthState = 'unknown' | 'out' | 'in';

/** Everything the admin pages read and write. Row Level Security (is_admin) does the real gatekeeping. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly sb = inject(SupabaseService);
  readonly auth = signal<AuthState>('unknown');
  readonly email = signal('');

  constructor() {
    const a = this.sb.client.auth;
    void a.getSession().then(({ data }) => void this.apply(data.session?.user?.email ?? null));
    a.onAuthStateChange((_e, s) => { if (!s) this.apply(null); });
  }

  /** In only if signed in AND listed in `admins`. Anyone else is signed straight back out. */
  private async apply(email: string | null) {
    if (!email) { this.auth.set('out'); this.email.set(''); return; }
    const { data } = await this.sb.client.rpc('is_admin');
    if (data === true) { this.auth.set('in'); this.email.set(email); }
    else { await this.sb.client.auth.signOut(); this.auth.set('out'); }
  }

  async signIn(email: string, password: string): Promise<'ok' | 'bad_login' | 'not_admin' | 'network'> {
    let r;
    try { r = await this.sb.client.auth.signInWithPassword({ email, password }); } catch { return 'network'; }
    if (r.error) return /network|fetch/i.test(r.error.message) ? 'network' : 'bad_login';
    await this.apply(r.data.user?.email ?? null);
    return this.auth() === 'in' ? 'ok' : 'not_admin';
  }
  async signOut() { await this.sb.client.auth.signOut(); this.auth.set('out'); }

  // ---- orders ----
  async orders(): Promise<AdminOrder[]> {
    const { data, error } = await this.sb.client.from('orders')
      .select('*, order_items(flavor_id, qty, unit_price)').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    return data as AdminOrder[];
  }
  async setStatus(id: string, status: OrderStatus) {
    const { error } = await this.sb.client.from('orders').update({ status, expires_at: null }).eq('id', id);
    if (error) throw error;
  }
  async receiptUrl(path: string): Promise<string> {
    const { data, error } = await this.sb.client.storage.from('payment-proofs').createSignedUrl(path, 300);
    if (error || !data) throw error ?? new Error('no url');
    return data.signedUrl;
  }
  /** Calls `onChange` whenever any order changes. Returns the unsubscribe function. */
  watchOrders(onChange: () => void): () => void {
    const ch = this.sb.client.channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange).subscribe();
    return () => { void this.sb.client.removeChannel(ch); };
  }

  // ---- capacity ----
  async saveCapacity(days: string[], qty: { flavor_id: string; qty: number }[]) {
    const rows = days.flatMap(day => qty.map(q => ({ day, flavor_id: q.flavor_id, qty: q.qty })));
    const { error } = await this.sb.client.from('capacity').upsert(rows, { onConflict: 'day,flavor_id' });
    if (error) throw error;
  }

  // ---- flavors + settings ----
  async flavors(): Promise<Flavor[]> {
    const { data, error } = await this.sb.client.from('flavors').select('*').order('sort').order('name');
    if (error) throw error;
    return data as Flavor[];
  }
  async saveFlavor(f: Flavor) {
    const { error } = await this.sb.client.from('flavors').upsert(f, { onConflict: 'id' });
    if (error) throw error;
  }
  /** Uploads (or, with null, removes) a flavor's picture and saves its path straight away. Returns the new path. */
  async setFlavorImage(id: string, file: File | null): Promise<string | null> {
    const bucket = this.sb.client.storage.from('flavor-images');
    const { data: cur } = await this.sb.client.from('flavors').select('image_path').eq('id', id).single();
    const old = (cur as { image_path?: string | null } | null)?.image_path ?? null;
    let path: string | null = null;
    if (file) {
      const small = await compressImage(file, 640, 0.82);
      const ext = small.type === 'image/png' ? 'png' : small.type === 'image/webp' ? 'webp' : 'jpg';
      path = `${id}-${Date.now()}.${ext}`;
      const up = await bucket.upload(path, small, { contentType: small.type, cacheControl: '31536000' });
      if (up.error) throw up.error;
    }
    const { error } = await this.sb.client.from('flavors').update({ image_path: path }).eq('id', id);
    if (error) throw error;
    if (old) await bucket.remove([old]);   // best effort; a leftover file is harmless
    return path;
  }
  async settings(): Promise<Settings> {
    const { data, error } = await this.sb.client.from('settings').select('hold_minutes, max_per_flavor, kitchen_lat, kitchen_lng, fare_low_rate, fare_high_rate, fare_detour, fare_round, fare_max_km').eq('id', true).single();
    if (error) throw error;
    return data as Settings;
  }
  async saveSettings(s: Settings) {
    const { error } = await this.sb.client.from('settings').update(s).eq('id', true);
    if (error) throw error;
  }
}
