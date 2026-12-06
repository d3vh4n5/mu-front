import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/max';

/**
 * Países aceptados: los que conoce libphonenumber (para validar el celular)
 * menos los que la API no acepta como ISO 3166 (AC, TA, XK).
 * Nombres en español con Intl; banderas SVG de flag-icons que se cargan solo
 * cuando aparecen en pantalla (<img loading="lazy">).
 */
export type Country = {
    code: CountryCode;
    name: string;
    dial: string;
    flag: string;
};

export const DEFAULT_COUNTRY: CountryCode = 'AR';

const EXCLUDED = new Set(['AC', 'TA', 'XK']);

const flags = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', {
    eager: true,
    query: '?url',
    import: 'default',
});

export function flagUrl(code: string): string {
    return flags[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`] ?? '';
}

let cache: Country[] | null = null;

/** Lista ordenada por nombre, con Argentina primero. */
export function countries(): Country[] {
    if (cache) return cache;
    const names = new Intl.DisplayNames(['es'], { type: 'region' });
    const collator = new Intl.Collator('es');
    cache = getCountries()
        .filter((code) => !EXCLUDED.has(code))
        .map((code) => ({
            code,
            name: names.of(code) ?? code,
            dial: `+${getCountryCallingCode(code)}`,
            flag: flagUrl(code),
        }))
        .sort((a, b) =>
            a.code === DEFAULT_COUNTRY ? -1 : b.code === DEFAULT_COUNTRY ? 1 : collator.compare(a.name, b.name),
        );
    return cache;
}

export function findCountry(code: string | null | undefined): Country | undefined {
    return countries().find((c) => c.code === code?.toUpperCase());
}

/** Para buscar sin tildes ni mayúsculas ("peru" encuentra "Perú"). */
export function fold(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
