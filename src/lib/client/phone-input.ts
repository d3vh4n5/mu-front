import { getExampleNumber, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';
import examples from 'libphonenumber-js/mobile/examples';
import { countryPicker } from './country-picker';

/** Tipos de número aceptados: celulares (igual que la API). */
const MOBILE_TYPES = new Set([undefined, 'MOBILE', 'FIXED_LINE_OR_MOBILE']);

export type PhoneState = {
    /** E.164 listo para mandar a la API, o '' si no es válido. */
    e164: string;
    valid: boolean;
    empty: boolean;
    message: string;
};

export function examplePhone(country: CountryCode): string {
    return getExampleNumber(country, examples)?.formatNational() ?? '';
}

const AR_PLACEHOLDER = '11 2345 6789';
const AR_HINT = 'Código de área sin el 0 y número sin el 15. Ej: 11 2345 6789 (Buenos Aires) o 351 555 1234 (Córdoba).';
const AR_INVALID = 'Revisá el número: código de área sin el 0 y número sin el 15, 10 dígitos en total.';

function placeholderFor(country: CountryCode): string {
    return country === 'AR' ? AR_PLACEHOLDER : examplePhone(country);
}

function hintFor(country: CountryCode): string {
    if (country === 'AR') return AR_HINT;
    const example = examplePhone(country);
    return example ? `Ej: ${example}` : '';
}

/**
 * Argentina: el +54 9 está fijo en el campo, así que se escribe solo código de
 * área y número (10 dígitos). Si igual ponen el 0, el 15, el 54 o el 9, se
 * acomoda solo.
 */
function argentinePhone(text: string) {
    const digits = text.replace(/\D/g, '');
    let rest = digits.replace(/^0+/, '');
    if (rest.startsWith('54')) rest = rest.slice(2);
    if (rest.startsWith('9') && rest.length === 11) rest = rest.slice(1);
    if (rest.length === 10) {
        const phone = parsePhoneNumberFromString(`+549${rest}`);
        if (phone?.isValid()) return phone;
    }
    // Con el 15 en el medio (11 15 2345 6789): lo resuelve la librería
    const national = parsePhoneNumberFromString(`0${rest}`, 'AR');
    return national?.isValid() && national.getType() === 'MOBILE' ? national : undefined;
}

/** Número local para mostrar en el campo (sin el prefijo fijo). */
export function localPart(e164: string): { country: CountryCode; local: string } | null {
    const phone = parsePhoneNumberFromString(e164);
    if (!phone?.country) return null;
    if (phone.country === 'AR') {
        return { country: 'AR', local: phone.formatInternational().replace(/^\+54 9 /, '') };
    }
    return { country: phone.country, local: phone.formatNational() };
}

/** Evalúa lo escrito en el país elegido (o con +código si lo escribió). */
export function evaluatePhone(raw: string, country: CountryCode): PhoneState {
    const text = raw.trim();
    if (!text) return { e164: '', valid: false, empty: true, message: '' };
    if (country === 'AR' && !text.startsWith('+')) {
        const phone = argentinePhone(text);
        return phone
            ? { e164: phone.number, valid: true, empty: false, message: `Se guardará como ${phone.formatInternational()}` }
            : { e164: '', valid: false, empty: false, message: AR_INVALID };
    }
    const phone = parsePhoneNumberFromString(text, country);
    if (!phone || !phone.isValid()) {
        return {
            e164: '',
            valid: false,
            empty: false,
            message: country === 'AR' ? AR_INVALID : 'El número no parece válido para ese país. Revisá el código de área y la cantidad de dígitos.',
        };
    }
    if (!MOBILE_TYPES.has(phone.getType())) {
        return {
            e164: '',
            valid: false,
            empty: false,
            message: 'Ese número es de línea fija. Ingresá un celular.',
        };
    }
    return {
        e164: phone.number,
        valid: true,
        empty: false,
        message: `Se guardará como ${phone.formatInternational()}`,
    };
}

/**
 * Campo de celular: código de país con bandera + número local.
 * El valor E.164 queda en el <input type="hidden" name=...> del componente.
 * Si data-follow apunta a un selector de país, lo sigue hasta que el jugador
 * cambie el código a mano.
 */
export class PhoneInput {
    private readonly input: HTMLInputElement;
    private readonly hidden: HTMLInputElement;
    private readonly hint: HTMLElement;
    private readonly status: HTMLElement;
    private readonly picker;
    private touchedCountry = false;

    constructor(root: HTMLElement) {
        this.input = root.querySelector('[data-phone-number]')!;
        this.hidden = root.querySelector('[data-phone-value]')!;
        this.hint = root.querySelector('[data-phone-hint]')!;
        this.status = root.querySelector('[data-phone-status]')!;
        this.picker = countryPicker(root.querySelector('[data-country-picker]')!);

        if (this.hidden.value) this.setValue(this.hidden.value);

        this.picker.onChange(() => {
            this.touchedCountry = true;
            this.update();
            this.input.focus();
        });
        this.input.addEventListener('input', () => this.update(false));
        this.input.addEventListener('blur', () => this.update(true));

        const followId = root.dataset.follow;
        const follow = followId ? document.getElementById(followId) : null;
        if (follow) {
            const residence = countryPicker(follow);
            residence.onChange((country) => {
                if (!this.touchedCountry && !this.input.value.trim()) {
                    this.picker.setValue(country.code, false);
                    this.update(false);
                }
            });
        }
        this.update(false);
    }

    /** Carga un número en E.164 (Mis datos): separa país y número local. */
    setValue(e164: string | null | undefined) {
        const phone = e164 ? localPart(e164) : null;
        if (phone) {
            this.picker.setValue(phone.country, false);
            this.input.value = phone.local;
            this.touchedCountry = true;
        } else {
            this.input.value = '';
        }
        this.update(false);
    }

    get state(): PhoneState {
        return evaluatePhone(this.input.value, this.picker.value as CountryCode);
    }

    /** showErrors: al salir del campo o al enviar, no mientras escribe. */
    update(showErrors = false): PhoneState {
        const raw = this.input.value.trim();
        // Si escribió el número con +código, el selector se acomoda solo
        if (raw.startsWith('+')) {
            const parsed = parsePhoneNumberFromString(raw);
            if (parsed?.country && parsed.country !== this.picker.value) {
                this.picker.setValue(parsed.country, false);
                this.touchedCountry = true;
            }
        }
        const country = this.picker.value as CountryCode;
        this.input.placeholder = placeholderFor(country);
        this.hint.textContent = hintFor(country);
        const state = this.state;
        this.hidden.value = state.e164;
        this.input.setAttribute('aria-invalid', String(!state.valid && !state.empty && showErrors));
        if (state.valid) {
            this.status.textContent = state.message;
            this.status.className = 'phone-status ok';
        } else if (!state.empty && showErrors) {
            this.status.textContent = state.message;
            this.status.className = 'phone-status error';
        } else {
            this.status.textContent = '';
            this.status.className = 'phone-status';
        }
        return state;
    }
}

const inputs = new WeakMap<HTMLElement, PhoneInput>();

export function phoneInput(root: HTMLElement): PhoneInput {
    let input = inputs.get(root);
    if (!input) {
        input = new PhoneInput(root);
        inputs.set(root, input);
    }
    return input;
}
