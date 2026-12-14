/**
 * Google Plus Code (Open Location Code) for a latitude/longitude, e.g. "8J3PC7C8+V7W".
 * Pure maths, no network call. Default length 11 is about 3 m x 3 m.
 */
const ALPHABET = '23456789CFGHJMPQRVWX';
const PAIRS = 5;              // 10 digits as 5 lat/lng pairs
const GRID_LAT = 5, GRID_LNG = 4;
const LAT_PRECISION = 8000 * GRID_LAT ** 5;   // cells per degree at the finest level (25,000,000)
const LNG_PRECISION = 8000 * GRID_LNG ** 5;   // (8,192,000)

export function encodePlusCode(lat: number, lng: number, length = 11): string {
  length = Math.min(15, Math.max(10, Math.floor(length)));
  const clippedLat = Math.min(90, Math.max(-90, lat));
  let latVal = Math.floor(Math.round((clippedLat + 90) * LAT_PRECISION * 1e6) / 1e6);
  if (latVal >= 180 * LAT_PRECISION) latVal = 180 * LAT_PRECISION - 1;   // the pole belongs to the last cell
  let lngNorm = lng;
  while (lngNorm < -180) lngNorm += 360;
  while (lngNorm >= 180) lngNorm -= 360;
  let lngVal = Math.floor(Math.round((lngNorm + 180) * LNG_PRECISION * 1e6) / 1e6);

  // Work out all 15 digits (5 grid digits, then 5 lat/lng pairs), then keep the first `length`.
  let code = '';
  for (let i = 0; i < 5; i++) {
    const ndx = (latVal % GRID_LAT) * GRID_LNG + (lngVal % GRID_LNG);
    code = ALPHABET[ndx] + code;
    latVal = Math.floor(latVal / GRID_LAT);
    lngVal = Math.floor(lngVal / GRID_LNG);
  }
  for (let i = 0; i < PAIRS; i++) {
    code = ALPHABET[lngVal % 20] + code;
    code = ALPHABET[latVal % 20] + code;
    latVal = Math.floor(latVal / 20);
    lngVal = Math.floor(lngVal / 20);
  }
  code = code.slice(0, length);
  return code.slice(0, 8) + '+' + code.slice(8);
}
