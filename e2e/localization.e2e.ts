import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { failOnClientErrors } from './support';
import { LANGUAGES } from '../src/lib/i18n/locales.ts';

test.beforeEach(async ({ page }) => {
	failOnClientErrors(page);
});

test('language changes preserve a template workspace and remember the preference', async ({
	page,
	context,
	baseURL
}) => {
	await page.goto('/templates');
	await page.getByRole('link', { name: 'Open template', exact: true }).first().click();
	await expect(page).toHaveURL(/\/playground\/[^?]+\?code=/);
	await page.goto(page.url() + '#preview');
	const before = new URL(page.url());
	await expect(
		page
			.getByRole('region', {
				name: /Compiled schematic preview|Vista previa del esquema compilado/
			})
			.locator('svg')
	).toBeVisible();
	const language = page.getByRole('combobox', { name: 'Language', exact: true });
	await expect(language).toHaveValue('en');
	await expect(language.locator('option')).toHaveText(LANGUAGES.map((item) => item.name));
	await language.selectOption('es');
	await expect(page).toHaveURL(/\/es\/playground\//);
	expect(new URL(page.url()).searchParams.get('code')).toBe(before.searchParams.get('code'));
	expect(new URL(page.url()).hash).toBe('#preview');
	await expect(page.locator('html')).toHaveAttribute('lang', 'es');
	await expect(
		page
			.getByRole('region', {
				name: /Compiled schematic preview|Vista previa del esquema compilado/
			})
			.locator('svg')
	).toBeVisible();
	expect((await context.cookies()).find((cookie) => cookie.name === 'schemd-language')?.value).toBe(
		'es'
	);
	await page.goto('/');
	await expect(page).toHaveURL(/\/es$/);
	await expect(page.getByRole('combobox', { name: 'Idioma', exact: true })).toHaveValue('es');
	await page.getByRole('combobox', { name: 'Idioma', exact: true }).selectOption('en');
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page).toHaveURL(new URL('/', baseURL).href);
});

test('translated docs have their own metadata, historical notice and language-aware aliases', async ({
	page,
	request
}) => {
	await page.goto('/es/docs/1.3/overview');
	await expect(page.locator('html')).toHaveAttribute('lang', 'es');
	await expect(page.locator('article[lang="es"]')).toBeVisible();
	await expect(page.locator('head link[hreflang="en"]')).toHaveAttribute(
		'href',
		/\/docs\/1\.3\/overview$/
	);
	await expect(page.locator('head link[hreflang="es"]')).toHaveAttribute(
		'href',
		/\/es\/docs\/1\.3\/overview$/
	);
	await page.goto('/es/docs/0.4/overview');
	await expect(page.locator('article[lang="en"]')).toBeVisible();
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		/\/docs\/0\.4\/overview$/
	);
	await expect(
		page.getByText(
			'Esta documentación está disponible en inglés. La documentación en español comienza en la versión 1.2.',
			{ exact: true }
		)
	).toBeVisible();
	for (const { code, fallbackNotice } of [
		{
			code: 'de',
			fallbackNotice:
				'Diese Dokumentation ist auf Englisch verfügbar. Die deutsche Dokumentation beginnt ab Version 1.7.'
		},
		{
			code: 'fr',
			fallbackNotice:
				'Cette documentation est disponible en anglais. La documentation en français commence à la version 1.7.'
		}
	]) {
		await page.goto(`/${code}/docs/1.7/overview`);
		await expect(page.locator('html')).toHaveAttribute('lang', code);
		await expect(page.locator(`article[lang="${code}"]`)).toBeVisible();
		await expect(page.locator('head link[hreflang="en"]')).toHaveAttribute(
			'href',
			/\/docs\/1\.7\/overview$/
		);
		await expect(page.locator(`head link[hreflang="${code}"]`)).toHaveAttribute(
			'href',
			new RegExp(`/${code}/docs/1\\.7/overview$`)
		);
		await page.goto(`/${code}/docs/0.4/overview`);
		await expect(page.locator('article[lang="en"]')).toBeVisible();
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
			'href',
			/\/docs\/0\.4\/overview$/
		);
		await expect(page.getByText(fallbackNotice, { exact: true })).toBeVisible();
	}
	for (const code of ['es', 'de', 'fr']) {
		for (const path of [
			`/${code}/docs/1.7`,
			`/${code}/playground/latest?code=YWJj`,
			`/${code}/inspector/latest`,
			`/${code}/diff/latest`,
			`/${code}/simulations/latest`,
			`/${code}/simulations/latest/rc`,
			`/${code}/simulations/latest/new`
		]) {
			const response = await request.get(path, { maxRedirects: 0 });
			expect([307, 308]).toContain(response.status());
			expect(response.headers().location, path).toMatch(new RegExp(`^/${code}/`));
		}
	}
});

for (const { code, model, limits, domain } of [
	{
		code: 'es',
		model: 'solucionador booleano por eventos',
		limits:
			'operandos de 8 bits · 0–255; suma 0–511 con acarreo de salida; retardo de propagación por puerta',
		domain: 'Señal mixta'
	},
	{
		code: 'de',
		model: 'ereignisgesteuerter boolescher Löser',
		limits: '8-Bit-Operanden · 0–255; Summe 0–511 mit Übertrag; Gatterlaufzeit pro Stufe',
		domain: 'Mischsignaltechnik'
	},
	{
		code: 'fr',
		model: 'solveur booléen événementiel',
		limits:
			'Opérandes 8 bits · 0–255; somme 0–511 avec retenue sortante; temps de propagation par porte',
		domain: 'Signaux mixtes'
	}
]) {
	test(`simulation cards show localized models, limits and domains in ${code}`, async ({
		page
	}) => {
		await page.goto(`/${code}/simulations/latest`);
		const card = (id: string) =>
			page.locator('.lab-row').filter({
				has: page.locator(`a[href$="/${id}"]`)
			});
		const adder = card('adder');
		await expect(adder.locator('.model-line code')).toHaveText(model);
		await expect(adder.locator('.bounds-inline')).toHaveText(limits);
		const sigmaDelta = card('sigmadelta');
		await expect(sigmaDelta.locator('.lab-index')).toContainText(domain);
		if (code === 'fr') {
			await expect(sigmaDelta.locator('.model-line code')).toHaveText(
				'Modulateur ΔΣ du premier ou du deuxième ordre + FFT'
			);
		}
	});
}

test('sitemap includes datasheets, templates and multilingual alternates', async ({ request }) => {
	const response = await request.get('/sitemap.xml');
	const xml = await response.text();
	for (const path of [
		'/components',
		'/components/lifeline',
		'/templates',
		'/es/templates',
		'/de/templates',
		'/fr/templates',
		'/es/docs/1.2/fit',
		'/es/docs/1.3/overview',
		'/de/docs/1.7/overview',
		'/fr/docs/1.7/overview'
	])
		expect(xml).toContain(path + '</loc>');
	for (const code of ['es', 'de', 'fr']) expect(xml).toContain(`hreflang="${code}"`);
	expect(xml).not.toContain('/es/docs/0.4/');
	expect(xml).not.toContain('/de/docs/1.6/');
	expect(xml).not.toContain('/fr/docs/1.6/');
});

test('English, Spanish, German, and French SSR catalogs stay isolated', async ({ request }) => {
	const cases = [
		{ path: '/templates', lang: 'en', heading: 'Starter templates' },
		{ path: '/es/templates', lang: 'es', heading: 'Plantillas iniciales' },
		{ path: '/de/templates', lang: 'de', heading: 'Einstiegsvorlagen' },
		{ path: '/fr/templates', lang: 'fr', heading: 'Modèles de départ' },
		{ path: '/templates', lang: 'en', heading: 'Starter templates' }
	];
	const responses = await Promise.all(cases.map(({ path }) => request.get(path)));
	for (let index = 0; index < responses.length; index += 1) {
		const html = await responses[index]!.text();
		expect(html).toContain(`<html lang="${cases[index]!.lang}"`);
		expect(html).toContain(cases[index]!.heading);
	}
});

test('mobile Negative mode keeps language and sound controls visible and accessible', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.addInitScript(() => localStorage.setItem('schemd:blueprint', 'negative'));
	await page.goto('/es/templates');
	await expect(page.locator('html')).toHaveAttribute('data-blueprint', 'negative');
	const language = page.getByRole('combobox', { name: 'Idioma', exact: true });
	await expect(language).toBeInViewport();
	await expect(language).toHaveValue('es');
	const sound = page.getByRole('switch', { name: 'Sonido', exact: true });
	await expect(sound).toBeInViewport();
	await expect(sound).toHaveText('Sonido desactivado');
	const audit = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
		.analyze();
	expect(audit.violations).toEqual([]);
	const screenshot = 'artifacts/language-selector-negative-mobile.png';
	await page.screenshot({ path: screenshot });
	await test.info().attach('Mobile language selector in Negative mode', {
		path: screenshot,
		contentType: 'image/png'
	});
});

test('language changes reject external return targets', async ({ request, baseURL }) => {
	for (const target of [
		'https://example.com',
		'//example.com',
		'/es//example.com',
		'/\\example.com'
	]) {
		const response = await request.post('/locale', {
			headers: { origin: new URL(baseURL!).origin },
			form: { language: 'en', return: target },
			maxRedirects: 0
		});
		expect(response.status(), target).toBe(400);
	}
	for (const path of ['/components/constructor', '/es/components/toString']) {
		expect((await request.get(path)).status()).toBe(404);
	}
});

test('language selection remains usable without JavaScript', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	try {
		await page.goto(new URL('/templates', baseURL).href);
		const language = page.getByRole('combobox', { name: 'Language', exact: true });
		await language.selectOption('es');
		await page.getByRole('button', { name: 'Apply language', exact: true }).click();
		await expect(page).toHaveURL(/\/es\/templates$/);
		await expect(page.getByRole('combobox', { name: 'Idioma', exact: true })).toHaveValue('es');
		expect(
			(await context.cookies()).find((cookie) => cookie.name === 'schemd-language')?.value
		).toBe('es');
	} finally {
		await context.close();
	}
});
