import { countries, DEFAULT_COUNTRY, findCountry, fold, type Country } from './countries';

/**
 * Desplegable de países con bandera y buscador (un <select> no puede mostrar
 * imágenes). Accesible como combobox: flechas, Enter, Escape y escribir para
 * buscar. El valor queda en un <input type="hidden"> para los formularios.
 *
 * Markup esperado (CountrySelect.astro / PhoneInput.astro):
 *   [data-country-picker] > button[data-trigger] + div[data-popup] >
 *     input[data-search] + ul[data-list]   y   input[type=hidden]
 */
export class CountryPicker {
    private readonly trigger: HTMLButtonElement;
    private readonly popup: HTMLElement;
    private readonly search: HTMLInputElement;
    private readonly list: HTMLUListElement;
    private readonly hidden: HTMLInputElement;
    private readonly showDial: boolean;
    private filtered: Country[] = [];
    private active = 0;
    private listeners: Array<(country: Country) => void> = [];

    constructor(private readonly root: HTMLElement) {
        this.trigger = root.querySelector('[data-trigger]')!;
        this.popup = root.querySelector('[data-popup]')!;
        this.search = root.querySelector('[data-search]')!;
        this.list = root.querySelector('[data-list]')!;
        this.hidden = root.querySelector('input[type="hidden"]')!;
        this.showDial = root.dataset.showDial === 'true';

        this.trigger.addEventListener('click', () => (this.isOpen() ? this.close() : this.open()));
        this.trigger.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                this.open();
            }
        });
        this.search.addEventListener('input', () => this.render());
        this.search.addEventListener('keydown', (event) => this.onKey(event));
        this.list.addEventListener('mousedown', (event) => event.preventDefault());
        this.list.addEventListener('click', (event) => {
            const item = (event.target as HTMLElement).closest<HTMLElement>('[data-code]');
            if (item) this.choose(item.dataset.code!);
        });
        document.addEventListener('click', (event) => {
            if (this.isOpen() && !root.contains(event.target as Node)) this.close();
        });

        this.setValue(this.hidden.value || DEFAULT_COUNTRY, false);
    }

    get value(): string {
        return this.hidden.value;
    }

    onChange(listener: (country: Country) => void) {
        this.listeners.push(listener);
    }

    setValue(code: string, notify = true) {
        const country = findCountry(code) ?? findCountry(DEFAULT_COUNTRY)!;
        this.hidden.value = country.code;
        const flag = this.trigger.querySelector<HTMLImageElement>('[data-flag]');
        if (flag) {
            flag.src = country.flag;
            flag.alt = '';
        }
        const label = this.trigger.querySelector<HTMLElement>('[data-label]');
        if (label) label.textContent = this.showDial ? dialPrefix(country) : country.name;
        this.trigger.setAttribute(
            'aria-label',
            `${this.root.dataset.label ?? 'País'}: ${country.name}${this.showDial ? ` (${dialPrefix(country)})` : ''}`,
        );
        if (notify) this.listeners.forEach((listener) => listener(country));
    }

    private isOpen() {
        return !this.popup.hidden;
    }

    private open() {
        this.popup.hidden = false;
        this.trigger.setAttribute('aria-expanded', 'true');
        this.search.value = '';
        this.render();
        this.search.focus();
    }

    private close(focusTrigger = false) {
        this.popup.hidden = true;
        this.trigger.setAttribute('aria-expanded', 'false');
        if (focusTrigger) this.trigger.focus();
    }

    private choose(code: string) {
        this.setValue(code);
        this.close(true);
    }

    private render() {
        const query = fold(this.search.value.trim().replace(/^\+/, ''));
        this.filtered = countries().filter(
            (c) =>
                !query ||
                fold(c.name).includes(query) ||
                c.code.toLowerCase() === query ||
                c.dial.slice(1).startsWith(query),
        );
        const selected = this.hidden.value;
        this.active = Math.max(
            0,
            this.filtered.findIndex((c) => c.code === selected),
        );
        this.list.replaceChildren(
            ...this.filtered.map((country, index) => {
                const li = document.createElement('li');
                li.id = `${this.root.id}-opt-${country.code}`;
                li.role = 'option';
                li.dataset.code = country.code;
                li.setAttribute('aria-selected', String(country.code === selected));
                const img = document.createElement('img');
                img.src = country.flag;
                img.alt = '';
                img.loading = 'lazy';
                img.width = 20;
                img.height = 15;
                const name = document.createElement('span');
                name.textContent = country.name;
                const dial = document.createElement('small');
                dial.textContent = country.dial;
                li.append(img, name, dial);
                if (index === this.active) li.classList.add('active');
                return li;
            }),
        );
        if (!this.filtered.length) {
            const empty = document.createElement('li');
            empty.className = 'empty';
            empty.textContent = 'No encontramos ese país';
            this.list.append(empty);
        }
        this.highlight();
    }

    private highlight() {
        const items = this.list.querySelectorAll<HTMLElement>('[data-code]');
        items.forEach((item, index) => item.classList.toggle('active', index === this.active));
        const current = items[this.active];
        if (current) {
            this.search.setAttribute('aria-activedescendant', current.id);
            current.scrollIntoView({ block: 'nearest' });
        }
    }

    private onKey(event: KeyboardEvent) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            this.active = Math.min(Math.max(this.active + step, 0), this.filtered.length - 1);
            this.highlight();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const country = this.filtered[this.active];
            if (country) this.choose(country.code);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.close(true);
        } else if (event.key === 'Tab') {
            this.close();
        }
    }
}

/**
 * Prefijo que se muestra en el campo de celular. En Argentina los celulares
 * llevan un 9 después del +54: queda fijo y el jugador no lo tiene que poner.
 */
export function dialPrefix(country: Country): string {
    return country.code === 'AR' ? '+54 9' : country.dial;
}

const pickers = new WeakMap<HTMLElement, CountryPicker>();

/** Crea (una sola vez) el picker de cada [data-country-picker] de la página. */
export function countryPicker(root: HTMLElement): CountryPicker {
    let picker = pickers.get(root);
    if (!picker) {
        picker = new CountryPicker(root);
        pickers.set(root, picker);
    }
    return picker;
}
