import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { OrderStore } from './order.store';

/** Each step needs the previous one's data; refresh or a pasted link falls back to the right place. */
export const needsDay: CanActivateFn = () => {
  const s = inject(OrderStore);
  return s.isHoldLive() ? inject(Router).createUrlTree(["/order/pay"]) : s.day() ? true : inject(Router).createUrlTree(['/order']);
};
export const needsCart: CanActivateFn = () => {
  const s = inject(OrderStore);
  if (s.isHoldLive()) return inject(Router).createUrlTree(['/order/pay']);
  return s.day() && s.count() > 0 ? true : inject(Router).createUrlTree([s.day() ? '/order/rolls' : '/order']);
};
export const needsHold: CanActivateFn = () => {
  const s = inject(OrderStore);
  return s.stored() ? true : inject(Router).createUrlTree(['/order']);
};
/** Landing on the first step with a live hold goes straight to its pay screen (refresh keeps the hold). */
export const resumeHold: CanActivateFn = () => {
  const s = inject(OrderStore);
  return s.isHoldLive() ? inject(Router).createUrlTree(['/order/pay']) : true;
};
