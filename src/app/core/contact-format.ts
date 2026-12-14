/** Pakistani mobile numbers and email checks used by the details step. */

/** The 10 digits after +92 (3XX XXXXXXX). Accepts 03XX…, 3XX…, 923XX…, +92 3XX…, 0092 3XX… and ignores everything that is not a digit. */
export function pkNational(raw: string): string {
  let d = (raw ?? '').replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92')) d = d.slice(2);   // a mobile number never starts with 9, so this is always the country code
  else if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** "3211234567" -> "321 1234567" (the +92 is shown separately in the field). */
export function pkFormat(raw: string): string {
  const d = pkNational(raw);
  return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
}

/** Full number as sent to the server: "+923211234567", or '' when nothing was typed. */
export function pkE164(raw: string): string {
  const d = pkNational(raw);
  return d ? `+92${d}` : '';
}

/** A Pakistani mobile: 10 digits after +92, starting with 3. */
export function isPkMobile(raw: string): boolean {
  return /^3\d{9}$/.test(pkNational(raw));
}

const EMAIL = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;

const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmai.com': 'hotmail.com',
  'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com',
};

/** Empty is fine (the field is optional). Otherwise the address needs a real-looking domain, and common typos get a suggestion. */
export function checkEmail(raw: string): { ok: boolean; message: string } {
  const e = (raw ?? '').trim();
  if (!e) return { ok: true, message: '' };
  if (e.includes('..') || !EMAIL.test(e)) return { ok: false, message: 'Please enter a valid email, like name@gmail.com.' };
  const [local, domain] = e.toLowerCase().split('@');
  const fix = TYPOS[domain];
  if (fix) return { ok: false, message: `Did you mean ${local}@${fix}?` };
  return { ok: true, message: '' };
}
