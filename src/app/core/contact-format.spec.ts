import { describe, expect, it } from 'vitest';
import { checkEmail, isPkMobile, pkE164, pkFormat, pkNational } from './contact-format';

describe('contact-format', () => {
  it('reduces any way of typing a mobile number to the 10 digits after +92', () => {
    for (const s of ['0321 1234567', '3211234567', '+92 321 1234567', '923211234567', '00923211234567', '(0321) 123-4567'])
      expect(pkNational(s)).toBe('3211234567');
  });
  it('formats as xxx xxxxxxx while typing', () => {
    expect(pkFormat('3')).toBe('3');
    expect(pkFormat('3211')).toBe('321 1');
    expect(pkFormat('32112345678999')).toBe('321 1234567');
    expect(pkFormat('abc')).toBe('');
  });
  it('builds the number sent to the server', () => {
    expect(pkE164('321 1234567')).toBe('+923211234567');
    expect(pkE164('')).toBe('');
  });
  it('accepts only 10 digit mobiles starting with 3', () => {
    expect(isPkMobile('321 1234567')).toBe(true);
    expect(isPkMobile('321 12345')).toBe(false);
    expect(isPkMobile('421 1234567')).toBe(false);
  });
  it('validates email addresses', () => {
    expect(checkEmail('').ok).toBe(true);
    expect(checkEmail('ayesha.k+cb@gmail.com').ok).toBe(true);
    expect(checkEmail('a@hotmail.com').ok).toBe(true);
    for (const bad of ['ayesha', 'ayesha@', '@gmail.com', 'a@gmail', 'a@gmail..com', 'a b@gmail.com', 'a@-gmail.com', 'a@gmail.c'])
      expect(checkEmail(bad).ok).toBe(false);
    expect(checkEmail('a@gmial.com').message).toBe('Did you mean a@gmail.com?');
  });
});
