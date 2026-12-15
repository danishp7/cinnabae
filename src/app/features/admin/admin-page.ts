import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../core/admin.api';
import { LoaderService } from '../../core/loader.service';
import { OrdersTab } from './orders-tab';
import { DaysTab } from './days-tab';
import { SettingsTab } from './settings-tab';

type Tab = 'orders' | 'days' | 'settings';

/** /admin: login, then three tabs. Lazy-loaded, so customers never download any of it. */
@Component({
  selector: 'cb-admin-page',
  imports: [RouterLink, OrdersTab, DaysTab, SettingsTab],
  template: `
    <main class="wrap wrap--wide adm">
      @switch (api.auth()) {
        @case ('unknown') { <p class="muted" style="padding-top:24px">Loading…</p> }
        @case ('out') {
          <header><h1>Orders Admin</h1></header>
          <form class="card" (submit)="login($event)" novalidate>
            <label for="aEmail">Email</label>
            <input id="aEmail" type="email" autocomplete="username" [value]="email()" (input)="email.set(val($event))">
            <label for="aPass">Password</label>
            <input id="aPass" type="password" autocomplete="current-password" [value]="pass()" (input)="pass.set(val($event))">
            @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
            <div class="acts"><button type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button></div>
          </form>
        }
        @case ('in') {
          <header>
            <h1>Orders Admin</h1>
            <span class="muted"><a routerLink="/">View order page</a> · {{ api.email() }} · <button class="linkish" type="button" (click)="api.signOut()">Sign out</button></span>
          </header>
          <div class="tabs">
            <button [class.on]="tab() === 'orders'" type="button" (click)="tab.set('orders')">Orders @if (badge()) { <span>({{ badge() }})</span> }</button>
            <button [class.on]="tab() === 'days'" type="button" (click)="tab.set('days')">Days &amp; capacity</button>
            <button [class.on]="tab() === 'settings'" type="button" (click)="tab.set('settings')">Settings</button>
          </div>
          <cb-orders-tab [hidden]="tab() !== 'orders'" (pending)="badge.set($event)" />
          @if (tab() === 'days') { <cb-days-tab /> }
          @if (tab() === 'settings') { <cb-settings-tab /> }
        }
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPage {
  protected readonly api = inject(AdminApi);
  private readonly loader = inject(LoaderService);
  protected readonly tab = signal<Tab>('orders');
  protected readonly badge = signal(0);
  protected readonly email = signal('');
  protected readonly pass = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  constructor() {
    // Keep the admin page out of search results while it is open.
    const meta = inject(Meta);
    const tag = meta.addTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => { if (tag) meta.removeTagElement(tag); });
  }

  protected val(e: Event) { return (e.target as HTMLInputElement).value; }

  protected async login(e: Event) {
    e.preventDefault();
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    const r = await this.loader.run(() => this.api.signIn(this.email().trim(), this.pass()));
    this.busy.set(false);
    if (r === 'ok') { this.pass.set(''); return; }
    this.error.set(r === 'network' ? 'Could not reach the server. Check your connection.'
      : r === 'not_admin' ? 'That login is not an admin. Add it to the admins table first.'
      : 'Wrong email or password.');
  }
}
