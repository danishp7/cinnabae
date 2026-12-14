/** Business details shown around the site. Edit here; nothing else needs to change. */
export const SITE = {
  brand: 'Cinnabae',
  city: 'Lahore',
  /** WhatsApp number, digits only with country code (no + or spaces). Placeholder until you set the real one. */
  whatsapp: '923000000000',
  instagram: 'https://instagram.com/cinnabaepk',
  pickupNote: 'Pickup from [your area], Lahore. We will WhatsApp you the exact spot.',
  riderNote: 'Rider will be paid by you.',
  /** Bank lines on the pay screen. Placeholder text until real details are added (skipped for now, as agreed). */
  payment: [
    { label: 'Bank', value: 'Your Bank Name' },
    { label: 'Account title', value: 'Your Name' },
    { label: 'Account no.', value: '0000 0000 0000 00', copy: true },
    { label: 'IBAN', value: 'PK00 XXXX 0000 0000 0000 0000', copy: true },
    { label: 'Easypaisa / JazzCash', value: '03XX XXXXXXX', copy: true },
  ] as { label: string; value: string; copy?: boolean }[],
};

export const waLink = (text?: string) =>
  `https://wa.me/${SITE.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;
