import { describe, expect, it } from 'vitest';
import { encodePlusCode } from './plus-code';

describe('encodePlusCode', () => {
  it('matches the published Open Location Code examples', () => {
    expect(encodePlusCode(20.3701125, 2.782234375, 11)).toBe('7FG49QCJ+2VX');
    expect(encodePlusCode(20.3701125, 2.782234375, 10)).toBe('7FG49QCJ+2V');
    expect(encodePlusCode(47.365590, 8.524997, 10)).toBe('8FVC9G8F+6X');
  });
  it('gives a Lahore code with the usual shape', () => {
    expect(encodePlusCode(31.5204, 74.3587)).toMatch(/^8J[0-9A-Z]{6}\+[0-9A-Z]{3}$/);
  });
  it('handles the edges without throwing', () => {
    expect(encodePlusCode(90, 180)).toMatch(/\+/);
    expect(encodePlusCode(-90, -180)).toMatch(/\+/);
  });
});
