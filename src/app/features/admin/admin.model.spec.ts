import { actionsFor, repeatingDays, slugify, waNumber } from './admin.model';

describe('admin model', () => {
  it('offers the next step for each status', () => {
    expect(actionsFor({ status: 'pending', mode: 'delivery' }).map(a => a.to)).toEqual(['confirmed', 'rejected']);
    expect(actionsFor({ status: 'packed', mode: 'pickup' })[0].label).toBe('Ready for pickup');
    expect(actionsFor({ status: 'packed', mode: 'delivery' })[0].label).toBe('Off for delivery');
    expect(actionsFor({ status: 'out', mode: 'delivery' }).map(a => a.to)).toEqual(['delivered']);
    expect(actionsFor({ status: 'rejected', mode: 'delivery' }).map(a => a.to)).toEqual(['pending']);
  });

  it('turns Pakistani numbers into WhatsApp numbers', () => {
    expect(waNumber('03001234567')).toBe('923001234567');
    expect(waNumber('0092 300 1234567')).toBe('923001234567');
    expect(waNumber('+92 300 1234567')).toBe('923001234567');
  });

  it('lists the chosen weekdays starting tomorrow', () => {
    const mon = new Date('2026-12-07T10:00:00');            // a Monday
    const days = repeatingDays([4, 5], 1, mon);               // Thu, Fri
    expect(days).toEqual(['2026-12-10', '2026-12-11']);
    expect(repeatingDays([1], 1, mon)).toEqual(['2026-12-14']); // today (Mon) is not included
    expect(repeatingDays([], 4, mon)).toEqual([]);
  });

  it('makes flavor ids the database accepts', () => {
    expect(slugify('Pistachio Dream!')).toBe('pistachio-dream');
    expect(slugify('  Choc & Nut  ')).toBe('choc-nut');
    expect(slugify('x'.repeat(50)).length).toBe(30);
  });
});
