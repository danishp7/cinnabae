import { FlavorAvailability, OrderError } from '../../core/order.types';

/** Customer-facing wording for each error the RPCs can raise. Plain text only; the template decides how to show it. */
export function orderErrorText(e: unknown, flavors: FlavorAvailability[] = []): string {
  if (!(e instanceof OrderError)) return 'Something went wrong. Please try again.';
  switch (e.code) {
    case 'SOLD_OUT': {
      const name = flavors.find(f => f.flavor_id === e.flavorId)?.name ?? 'One of your items';
      const l = e.left ?? 0;
      return `${name} just ran low${l > 0 ? ` - only ${l} left.` : ' and is sold out.'} Please adjust your order.`;
    }
    case 'BAD_PHONE': return 'Please enter a valid phone number.';
    case 'BAD_NAME': return 'Please enter your first name.';
    case 'BAD_ADDRESS': return 'Please add your delivery address.';
    case 'BAD_LOCATION': return 'We need your location for delivery. Please allow location access and tap the location button again.';
    case 'TOO_FAR': return 'Your location is outside our delivery area. Please message us on WhatsApp.';
    case 'BAD_DAY': return 'That day is no longer available. Please pick another day.';
    case 'BAD_ITEMS': return 'Please check your order quantities.';
    case 'TOO_MANY_HOLDS': return 'You already have rolls on hold. Please finish that order or try again in a few minutes.';
    case 'HOLD_EXPIRED': return 'Your hold ran out and those rolls were taken.';
    case 'NETWORK': return 'We could not reach the server. Check your connection and try again.';
    default: return 'Something went wrong. Please try again.';
  }
}
