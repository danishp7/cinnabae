import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { OrderShell } from './features/order/order-shell';
import { DayStep } from './features/order/day-step';
import { RollsStep } from './features/order/rolls-step';
import { DetailsStep } from './features/order/details-step';
import { PayStep } from './features/order/pay-step';
import { needsCart, needsDay, needsHold, resumeHold } from './features/order/order.guards';

/** /dev/ui shows locally and on Netlify previews, never on the real domain. Removed at M7. */
const showDevUi = () => isDevMode() || !location.hostname.endsWith('cinnabaepk.com');

export const routes: Routes = [
  {
    path: '',
    component: OrderShell,
    title: 'Cinnabae · Fresh-baked cinnamon rolls in Lahore',
    children: [
      { path: '', component: DayStep, canActivate: [resumeHold] },
      { path: 'order/rolls', component: RollsStep, canActivate: [needsDay] },
      { path: 'order/details', component: DetailsStep, canActivate: [needsCart] },
      { path: 'order/pay', component: PayStep, canActivate: [needsHold] },
    ],
  },
  {
    path: 'o/:ref',
    loadComponent: () => import('./features/track/track-page').then(m => m.TrackPage),
    title: 'Cinnabae · Your order',
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-page').then(m => m.AdminPage),
    title: 'Cinnabae · Admin',
  },
  {
    path: 'dev/ui',
    canMatch: [showDevUi],
    loadComponent: () => import('./features/dev-ui/dev-ui').then(m => m.DevUi),
    title: 'Cinnabae · UI kit',
  },
    { path: '**', redirectTo: '' },
];
