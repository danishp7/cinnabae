import { toOrderError } from './order.api';

describe('toOrderError', () => {
  it('parses SOLD_OUT with flavor and remaining count', () => {
    const e = toOrderError('SOLD_OUT|biscoff|0');
    expect(e.code).toBe('SOLD_OUT');
    expect(e.flavorId).toBe('biscoff');
    expect(e.left).toBe(0);
  });
  it('recognises the other codes the database raises', () => {
    expect(toOrderError('HOLD_EXPIRED').code).toBe('HOLD_EXPIRED');
    expect(toOrderError('TOO_MANY_HOLDS').code).toBe('TOO_MANY_HOLDS');
  });
  it('falls back to UNKNOWN', () => {
    expect(toOrderError('something odd').code).toBe('UNKNOWN');
  });
});
