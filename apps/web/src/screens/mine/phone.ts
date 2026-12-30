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
 * Default to Kazakhstan if the time zone is there, since many phones there use "English (US)".
 * Otherwise use the browser language's region, or Kazakhstan if it has none.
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
 * The number in international format, or null while too short. We only format; Telegram decides if
 * it's real.
 */
export function fullNumber(typed: string, country: CountryCode): string | null {
  const digits = typed.replace(/\D/g, '');
  if (digits.length < 4) return null;
  if (typed.trim().startsWith('+')) return `+${digits}`;
  // Knows which trunk prefixes to drop, like the leading 8 in Kazakhstan.
  return parsePhoneNumber(typed, country)?.number ?? `+${getCountryCallingCode(country)}${digits}`;
}
