import { Injectable } from '@angular/core';

export interface GeoFix { lat: number; lng: number; accuracy: number; }
export type GeoFailure = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

/** Browser geolocation as a promise. A failure is a value the UI words kindly, never a thrown surprise. */
@Injectable({ providedIn: 'root' })
export class GeoService {
  locate(timeoutMs = 10000): Promise<GeoFix | GeoFailure> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve('unsupported');
    return new Promise(resolve => {
      try {
        navigator.geolocation.getCurrentPosition(
          p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
          e => resolve(e.code === e.PERMISSION_DENIED ? 'denied' : e.code === e.TIMEOUT ? 'timeout' : 'unavailable'),
          { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
        );
      } catch {
        resolve('unsupported');
      }
    });
  }
}
