/**
 * Datos legales del sitio. TERMS_VERSION tiene que coincidir con la de la API
 * (api/src/common/legal/terms.ts): se guarda en cada cuenta al registrarse.
 */
export const legal = {
    termsVersion: '2026-12-06',
    /** Fecha visible de la última actualización de términos y privacidad. */
    updatedAt: '6 de diciembre de 2026',
    /**
     * Responsable de los datos personales (Ley 25.326): nombre y apellido o
     * razón social, CUIT/DNI y domicilio. Mientras esté vacío, la política de
     * privacidad muestra solo el correo de contacto.
     */
    responsible: {
        name: '',
        taxId: '',
        address: '',
    },
    /** Plazo para arrepentirse de una compra (Ley 24.240, art. 34). */
    withdrawalDays: 10,
};
