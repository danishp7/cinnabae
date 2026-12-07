import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Single Supabase client for the app. Created lazily so the shell loads even before the keys are filled in.
 * The no-op lock avoids NavigatorLockAcquireTimeoutError that supabase-js can throw under Angular.
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private _client?: SupabaseClient;

  get client(): SupabaseClient {
    return (this._client ??= createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
      auth: {
        persistSession: true,
        lock: async <R>(_name: string, _timeout: number, fn: () => Promise<R>) => fn(),
      },
    }));
  }
}
