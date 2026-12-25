import parsePhoneNumber, {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from 'libphonenumber-js/min';

export interface Country {
  code: CountryCode;
  name: string;
  dial: string;
}

export function listCountries(locale: string): Country[] {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return getCountries()
    .map((code) => ({ code, name: names.of(code) ?? code, dial: getCountryCallingCode(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

const KAZAKH_ZONES = /^Asia\/(Almaty|Aqtau|Aqtobe|Atyrau|Oral|Qostanay|Qyzylorda)$/;

/**
 * Kazakhstan for a clock set there, since many phones there are set to "English (US)".
 * Otherwise the region the browser's language names, and Kazakhstan when it names none.
 */
export function guessCountry(languages: readonly string[], timeZone: string): CountryCode {
  if (KAZAKH_ZONES.test(timeZone)) return 'KZ';
  const known = new Set<string>(getCountries());
  for (const tag of languages) {
    const region = new Intl.Locale(tag).region;
    if (region && known.has(region)) return region as CountryCode;
  }
  return 'KZ';
}

/**
 * The number in international form, or null while too short to be one. The library only
 * formats: whether the number is real is for Telegram to say.
 */
export function fullNumber(typed: string, country: CountryCode): string | null {
  const digits = typed.replace(/\D/g, '');
  if (digits.length < 4) return null;
  if (typed.trim().startsWith('+')) return `+${digits}`;
  // Knows which national prefixes to drop, such as the leading 8 in Kazakhstan.
  return parsePhoneNumber(typed, country)?.number ?? `+${getCountryCallingCode(country)}${digits}`;
}
