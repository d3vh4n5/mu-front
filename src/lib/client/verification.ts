/**
 * Reenviar el link de verificación del email. La API responde siempre lo
 * mismo (no revela si el correo existe) y limita a 3 pedidos cada 15 minutos.
 */
export async function resendVerification(email: string): Promise<string> {
	try {
		const response = await fetch('/api/resend-verification', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email }),
		});
		const result = await response.json().catch(() => ({}));
		if (response.status === 429) {
			return 'Ya pediste varios correos. Esperá unos minutos antes de volver a intentar.';
		}
		return result.message || (response.ok ? 'Listo, te mandamos un nuevo enlace.' : 'No se pudo reenviar el correo.');
	} catch {
		return 'No se pudo conectar con el servidor.';
	}
}

/**
 * Botón "Reenviar correo" con espera de 60 s entre clics. `output` muestra
 * el resultado.
 */
export function bindResendButton(button: HTMLButtonElement, output: HTMLElement, getEmail: () => string) {
	const label = button.textContent ?? 'Reenviar correo';
	let timer: number | undefined;

	const cooldown = (seconds: number) => {
		button.disabled = true;
		let left = seconds;
		button.textContent = `Reenviar en ${left}s`;
		window.clearInterval(timer);
		timer = window.setInterval(() => {
			left -= 1;
			if (left <= 0) {
				window.clearInterval(timer);
				button.disabled = false;
				button.textContent = label;
			} else {
				button.textContent = `Reenviar en ${left}s`;
			}
		}, 1000);
	};

	button.addEventListener('click', async () => {
		const email = getEmail().trim();
		if (!email) {
			output.textContent = 'Escribí tu correo para reenviar el enlace.';
			return;
		}
		button.disabled = true;
		output.textContent = 'Enviando...';
		output.textContent = await resendVerification(email);
		cooldown(60);
	});

	return { cooldown };
}
