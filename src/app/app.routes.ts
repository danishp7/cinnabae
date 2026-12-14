import { Routes } from '@angular/router';
import { Landing } from './features/landing/landing';
import { OrderShell } from './features/order/order-shell';
import { DayStep } from './features/order/day-step';
import { RollsStep } from './features/order/rolls-step';
import { DetailsStep } from './features/order/details-step';
import { PayStep } from './features/order/pay-step';
import { needsCart, needsDay, needsHold, resumeHold } from './features/order/order.guards';

export const routes: Routes = [
  { path: '', component: Landing, pathMatch: 'full', title: 'Cinnabae · Handmade cinnamon rolls in Lahore' },
  {
    path: 'order',
    component: OrderShell,
    title: 'Cinnabae · Place an order',
    children: [
      { path: '', component: DayStep, canActivate: [resumeHold] },
      { path: 'rolls', component: RollsStep, canActivate: [needsDay] },
      { path: 'details', component: DetailsStep, canActivate: [needsCart] },
      { path: 'pay', component: PayStep, canActivate: [needsHold] },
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
  { path: '**', redirectTo: '' },
];
