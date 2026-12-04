import { environment } from './environment';

// Public, build-time contact details. Empty until an authentic channel is supplied.
const email = environment.supportEmail.trim();
function contactUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export const supportContact = {
  email: /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(email) ? email : null,
  url: contactUrl(environment.supportUrl),
};
