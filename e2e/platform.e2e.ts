import { readSitemaps } from './sitemap';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DEFAULT_LOCALE, LANGUAGES } from '../src/lib/i18n/locales.ts';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { failOnClientErrors, withoutTelemetry } from './support';

/*
 * Derived, never written down. These assertions used to name `0.4` directly,
 * which quietly became wrong the moment a newer documented line landed — the
 * suite was asserting "the 0.4 line" where it meant "the current line".
 *
 * Both are read off disk rather than imported from `#lib/server`: those modules
 * reach for `$app` and `import.meta.glob`, neither of which resolves in the
 * plain Node context Playwright runs these in. The corpus directory and the
 * installed package are the same facts those modules derive from anyway.
 */
const CURRENT_LINE = readdirSync('src/lib/content/schemd', { withFileTypes: true })
	.filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name))
	.map((entry) => entry.name)
	.sort((left, right) =>
		right.localeCompare(left, undefined, { numeric: true, sensitivity: 'base' })
	)[0]!;
const CURRENT_ENGINE = (
	JSON.parse(readFileSync('node_modules/@schemd/core/package.json', 'utf8')) as {
		version: string;
	}
).version;

test.beforeEach(async ({ page }) => {
	await withoutTelemetry(page);
	failOnClientErrors(page);
});

test('landing page is SSR-valid, stable, and proves rotated native geometry', async ({ page }) => {
	await page.addInitScript(() => {
		const shifts: number[] = [];
		Object.defineProperty(window, '__schemdLayoutShifts', { value: shifts });
		new PerformanceObserver((entries) => {
			for (const entry of entries.getEntries()) {
				const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
				if (!shift.hadRecentInput) shifts.push(shift.value);
			}
		}).observe({ type: 'layout-shift', buffered: true });
	});

	const response = await page.goto('/');
	expect(response?.status()).toBe(200);
	await expect(
		page.getByRole('heading', {
			name: 'Write a circuit once. Follow it into every file.'
		})
	).toBeVisible();
	await expect(page.locator('[data-node-id="V1"]').first()).toHaveAttribute(
		'data-orientation',
		'up'
	);

	/* Two blocks now: the site-wide `WebSite` graph and the page's own
	 * `ItemList`. Both must parse — a malformed one is silently
	 * dropped by every consumer, which is the worst way for it to fail. */
	const graphs = await page.locator('script[type="application/ld+json"]').allTextContents();
	expect(graphs.length).toBeGreaterThanOrEqual(2);
	const types = graphs.map((graph) => {
		expect(() => JSON.parse(graph)).not.toThrow();
		return (JSON.parse(graph) as { '@type': string })['@type'];
	});
	expect(types).toContain('WebSite');
	expect(types).toContain('ItemList');
	await page.waitForTimeout(700);
	const cumulativeShift = await page.evaluate(() =>
		((window as Window & { __schemdLayoutShifts?: number[] }).__schemdLayoutShifts ?? []).reduce(
			(sum, value) => sum + value,
			0
		)
	);
	expect(cumulativeShift).toBeLessThanOrEqual(0.1);
});

test('the home circuit follows an edit into every format and says when it cannot', async ({
	page
}) => {
	await page.goto('/');
	const source = page.getByLabel('Source of the voltage divider');
	const show = page.getByRole('group', { name: 'Show', exact: true });
	const before = await source.inputValue();
	await source.fill(before.replace('2 k', '4.7 k'));
	for (const [option, name, text] of [
		['SPICE', 'SPICE', /R1 in out 4\.7k/],
		['KiCad', 'KiCad', /4\.7/],
		['JSON', 'JSON', /4\.7 k/],
		['Description', 'Description', /R1/]
	] as const) {
		await show.getByRole('button', { name: option, exact: true }).click();
		await expect(page.getByRole('textbox', { name, exact: true })).toHaveValue(text);
	}
	await source.fill(before + '\nresistr:R9 "1 k" at (80, 60)');
	await expect(page.locator('.intro').getByRole('status').first()).toContainText('Line');
	await expect(page.locator('.intro [data-node-id="R1"]')).toBeVisible();
	const href = await page
		.getByRole('link', { name: 'Open this in the playground' })
		.getAttribute('href');
	const code = new URL(href!, page.url()).searchParams.get('code')!;
	expect(Buffer.from(code, 'base64url').toString()).toContain('resistr:R9');
});

test('version selector preserves the slug and snaps future releases to the documented line', async ({
	page,
	request
}) => {
	await page.goto('/docs/0.4.0/component-reference');
	await expect(page).toHaveURL(/\/docs\/0\.4\/component-reference$/);
	await expect(page.locator('main h1')).toHaveText('Use every 0.4 primitive deliberately');

	/* Docs are versioned by documented line, so the switcher offers lines — the
	 * only values a docs URL can hold — and keeps showing the one in the URL. */
	const switcher = page.getByRole('combobox', { name: 'Documentation version' });
	await expect(switcher).toHaveValue('0.4');
	await switcher.selectOption('0.2');
	await expect(page).toHaveURL(/\/docs\/0\.2\/component-reference$/);
	await expect(page.locator('main h1')).toHaveText('Find a component and its ports');
	await expect(switcher).toHaveValue('0.2');

	/* A page the older line never published falls back to its overview rather
	 * than navigating the reader into a 404. */
	await page.goto('/docs/0.4/netlist');
	await page.getByRole('combobox', { name: 'Documentation version' }).selectOption('0.2');
	await expect(page).toHaveURL(/\/docs\/0\.2\/overview$/);

	/* A release newer than anything documented snaps to the newest line there is,
	   whichever that currently happens to be. */
	const futureVersion = await request.get('/docs/9.9.9/overview');
	expect(futureVersion.status()).toBe(200);
	expect(futureVersion.url()).toMatch(
		new RegExp(`/docs/${CURRENT_LINE.replace('.', '\\.')}/overview$`)
	);
	const missingSlug = await request.get('/docs/0.4.0/not-a-document');
	expect(missingSlug.status()).toBe(404);
});

test('command palette traps focus and keyboard-navigates the versioned search index', async ({
	page
}) => {
	await page.goto('/docs/0.4.0/overview');
	await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
	await page.keyboard.press('Control+K');
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	const search = dialog.getByRole('combobox');
	const close = dialog.getByRole('button', { name: 'Close command palette' });
	await expect(search).toBeFocused();

	await close.focus();
	await page.keyboard.press('Tab');
	await expect(search).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(close).toBeFocused();
	for (const [title, hint] of [
		['Parts', 'Page'],
		['Starter templates', 'Tool'],
		['Examples', 'Page'],
		['Changelog', 'Tool'],
		['schemd-kicad', 'Read or write KiCad files']
	] as const) {
		await search.fill(title);
		await expect(dialog.getByRole('option').filter({ hasText: title + ' ' + hint })).toHaveCount(1);
	}
	await search.fill('Component API');
	await search.press('Enter');
	await expect(page).toHaveURL(/\/docs\/0\.4\/component-reference$/);
});

test('playground opens valid, maps source to vector, keeps the sheet across a reload and a release, and shows the SVG source', async ({
	page
}) => {
	await page.goto('/playground/0.4.0');
	const preview = page.getByRole('region', { name: 'Compiled schematic preview' });
	await expect(preview.locator('[data-schematic] svg')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	const capacitor = preview.locator('[data-node-id="C2"]');
	await expect(capacitor).toHaveAttribute('data-orientation', 'down');

	await capacitor.locator('[data-port-id="in"]').hover();
	await expect(page.locator('.gutter-line.mapped').first()).toBeVisible();
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	await page.getByLabel('First output').selectOption({ label: 'SVG source' });
	const svgSource = page.getByRole('textbox', { name: 'SVG source' });
	await expect(svgSource).toHaveValue(/<svg/);
	await expect(svgSource).toHaveValue(/data-orientation="down"/);
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	const written = await editor.inputValue();

	const sheet = page.locator('#sheet-toggle');
	await sheet.click();
	await page.getByRole('switch', { name: 'Auto sheet' }).click();
	await page.getByRole('spinbutton', { name: 'width' }).fill('820');
	await page.getByRole('spinbutton', { name: 'height' }).fill('500');
	await page.getByRole('textbox', { name: 'title' }).fill('Shared laboratory');
	await page.getByRole('radio', { name: 'embedded-css' }).click();
	await expect(page.locator('.draft-status')).toContainText('Saved in this browser');
	expect(new URL(page.url()).search).toBe('');
	await page.reload();
	await sheet.click();
	await expect(page.getByRole('spinbutton', { name: 'width' })).toHaveValue('820');
	await expect(page.getByRole('spinbutton', { name: 'height' })).toHaveValue('500');
	await expect(page.getByRole('textbox', { name: 'title' })).toHaveValue('Shared laboratory');
	await expect(page.getByRole('radio', { name: 'embedded-css' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(preview.locator('svg')).toBeVisible();

	await page.getByRole('combobox', { name: 'Documentation version' }).selectOption('0.2.1');
	await expect(page).toHaveURL(/\/playground\/0\.2\.1$/);
	await expect(editor).toHaveValue(written);
	await expect(page.getByRole('spinbutton', { name: 'width' })).toHaveValue('820');
	await expect(page.getByRole('spinbutton', { name: 'height' })).toHaveValue('500');
	await expect(page.getByRole('textbox', { name: 'title' })).toHaveValue('Shared laboratory');
	await expect(page.getByRole('radio', { name: 'embedded-css' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
});

test('RC laboratory uses native primitives and updates derived physics without regenerating SVG', async ({
	page
}) => {
	await page.goto('/simulations/0.4.0/rc');
	const schematic = page.locator('.sim-stage [data-schematic] svg');
	await expect(schematic).toBeVisible();
	await expect(schematic.locator('[data-node-id="VIN"]')).toBeVisible();
	await expect(schematic.locator('[data-node-id="VOUT"]')).toBeVisible();
	await expect(schematic.locator('[data-node-id="OUT"]')).toBeVisible();
	await expect(schematic.locator('[data-node-id="C1"]')).toHaveAttribute(
		'data-orientation',
		'down'
	);
	const svgHandle = await schematic.elementHandle();
	expect(svgHandle).not.toBeNull();

	/*
	 * The frequency-response plot is derived physics, not compiler output: moving
	 * the stimulus must move its operating point along the response curve while
	 * the schematic SVG stays the same element. (This used to read a stroke width
	 * off `.cutoff-overlay .bode-curve`, which the lab no longer renders.)
	 */
	const operatingPoint = page.locator('.response-plot .operating-point');
	await expect(page.locator('.response-plot .response-curve')).toHaveAttribute('d', /^M/);
	const before = await operatingPoint.getAttribute('cx');
	await page.getByRole('slider', { name: /Stimulus frequency/ }).fill('5');
	await expect(page.locator('[data-math-id="rc.readout.h"]')).not.toHaveAttribute(
		'aria-label',
		/magnitude 0\.847/
	);
	await expect(operatingPoint).not.toHaveAttribute('cx', before ?? '');
	expect(await svgHandle?.evaluate((element) => element.isConnected)).toBe(true);
});

test('release timeline and sitemap expose current and historical platform contexts', async ({
	page,
	request
}) => {
	await page.goto('/changelog');
	/* The changelog leads with whatever engine this deployment actually installs,
	   so both assertions read that rather than naming a release. */
	await expect(
		page.getByRole('heading', { name: CURRENT_ENGINE, exact: true, level: 2 })
	).toBeVisible();
	await expect(page.locator('.milestone').first()).toContainText('the latest');
	/*
	 * The offline seed is generated from npm's own packument now, so it carries
	 * the tarball size npm reported rather than a hand-typed one. `pending` is
	 * still the honest answer for a release the snapshot has never seen — that
	 * rule is pinned as a unit test on `_seedReleases`.
	 */
	await expect(page.locator('.milestone').first()).toContainText(
		/\d[\d.,]* (?:KiB|MiB)[\s\S]*\d+ files/
	);
	/* Seeded releases carry the compiler's own changelog prose, so the offline
	 * timeline is a readable history rather than a list of version numbers. */
	const noted = await page
		.locator('.milestone')
		.evaluateAll((rows) => rows.filter((row) => (row.textContent ?? '').length > 400).length);
	expect(noted).toBeGreaterThanOrEqual(10);

	const { xml } = await readSitemaps(request);
	expect(xml).toContain(`/docs/${CURRENT_LINE}/component-reference`);
	expect(xml).not.toContain('/docs/0.4/component-reference');
	expect(xml).not.toContain('/docs/0.2/component-reference');
	expect(xml).toContain(`/simulations/${CURRENT_ENGINE}/rc`);
});

test('installed app icons resolve relative to the served manifest', async ({ request }) => {
	const manifest = await request.get('/site.webmanifest');
	expect(manifest.ok()).toBe(true);
	const { icons } = await manifest.json();
	expect(icons.length).toBeGreaterThan(0);
	for (const icon of icons) {
		const url = new URL(icon.src, manifest.url());
		expect(url.origin).toBe(new URL(manifest.url()).origin);
		const response = await request.get(url.href);
		expect(response.ok(), url.pathname).toBe(true);
		expect(response.headers()['content-type']).toContain(icon.type);
	}
});

test('every indexable page states a canonical, and duplicates consolidate onto it', async ({
	page,
	request
}) => {
	/* A shared document identifies itself without propagating its code to social previews. */
	await page.goto(`/playground/${CURRENT_ENGINE}?code=YWJj`);
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', page.url());
	await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
		'content',
		new URL(page.url()).origin + '/playground/' + CURRENT_ENGINE
	);
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);

	/* The laboratories render the same content for every published release, so
	 * the historical URLs point at the newest rather than competing with it. */
	await page.goto('/simulations/0.3.2/rc');
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		new RegExp(`/simulations/${CURRENT_ENGINE.replaceAll('.', '\\.')}/rc$`)
	);
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index, follow/);
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		/\/brand\/social-card\.jpg$/
	);

	/* Historical documentation lines stay reachable with a self-canonical, but stay out
	 * of the search index so they do not compete with the current line. */
	for (const line of ['0.2', '0.3', '0.4']) {
		await page.goto(`/docs/${line}/overview`);
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
			'href',
			new RegExp(`/docs/${line.replace('.', '\\.')}/overview$`)
		);
		await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^noindex, follow$/);
	}
	await page.goto(`/docs/${CURRENT_LINE}/overview`);
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		new RegExp(`/docs/${CURRENT_LINE.replace('.', '\\.')}/overview$`)
	);
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index, follow/);

	const { xml, origin } = await readSitemaps(request);
	const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
	expect(new Set(locations).size).toBe(locations.length);
	/* Only the latest release is submitted for the per-release surfaces. */
	expect(
		locations
			.filter((url) => url.includes('/simulations/'))
			.every((url) => url.includes(`/${CURRENT_ENGINE}/`) || url.endsWith(`/${CURRENT_ENGINE}`))
	).toBe(true);

	const expectedPlaygrounds = LANGUAGES.map(({ code }) => {
		const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
		return `${origin}${prefix}/playground/${CURRENT_ENGINE}`;
	});
	expect(locations.filter((url) => url.includes('/playground/')).sort()).toEqual(
		expectedPlaygrounds.sort()
	);
	expect(xml).toContain('<lastmod>');
	expect(
		locations
			.filter((url) => /\/docs\/\d+\.\d+\//.test(url))
			.every((url) => url.includes(`/docs/${CURRENT_LINE}/`))
	).toBe(true);
	expect(xml).toContain(`/docs/${CURRENT_LINE}/component-reference`);
	expect(xml).not.toContain('/docs/0.2/component-reference');
	expect(xml).not.toContain('/docs/0.4/component-reference');

	const robots = await request.get('/robots.txt');
	expect(await robots.text()).toContain(
		'Sitemap: https://schemd.johnowolabiidogun.dev/sitemap.xml'
	);

	const card = await request.get('/brand/social-card.jpg');
	expect(card.status()).toBe(200);
	expect(card.headers()['content-type']).toContain('image/jpeg');
});

test('mobile docs open their contents and keep the source of the drawing within reach', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/docs/0.4.0/overview');
	const contents = page.locator('.contents details.menu');
	await contents.locator('summary').first().click();
	await expect(contents.getByRole('link', { name: 'Quickstart' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	/* With no room beside the article, each drawing carries its own source, folded. */
	await contents.locator('summary').first().click();
	const source = page.locator('.prose .doc-source').first();
	await source.locator('summary').click();
	await expect(source.locator('pre')).toBeVisible();
	const open = page.locator('.prose .doc-example').first().getByRole('link', {
		name: 'Open in the playground'
	});
	await expect(open).toBeVisible();
	await expect(open).toHaveAttribute('href', /^\/playground\/\d+\.\d+\.\d+\?code=/);
});

test('every public page shell fits the mobile viewport without horizontal scroll', async ({
	page
}) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 390, height: 844 });
	const currentDocs = [
		'overview',
		'grammar',
		'framework-adapters',
		'component-reference',
		'markdown-adapters',
		'math-labels',
		'responsive-svg',
		'integrations',
		'netlist',
		'output-modes',
		'limits',
		'performance',
		'roadmap'
	] as const;
	const laboratories = [
		'adder',
		'rc',
		'bell',
		'timer',
		'teleport',
		'buck',
		'statechart',
		'qec',
		'wien',
		'lfsr',
		'grover',
		'tdr',
		'pll',
		'classd',
		'pid',
		'sigmadelta',
		'uart',
		'kickback'
	] as const;
	const routes = [
		'/',
		...currentDocs.map((slug) => `/docs/0.4.0/${slug}`),
		'/playground/0.4.0',
		'/diff/0.4.0',
		'/conformance',
		'/simulations/0.4.0',
		...laboratories.map((id) => `/simulations/0.4.0/${id}`),
		'/examples',
		'/templates',
		'/coverage',
		'/changelog',
		'/showcase',
		'/tools',
		'/grammar',
		'/downloads',
		'/components',
		'/components/resistor',
		'/packages',
		...PACKAGES.map(({ slug }) => '/packages/' + slug),
		'/packages/pipeline',
		'/packages/compatibility',
		'/packages/releases',
		'/docs/rust/latest/getting-started',
		'/inspector/latest'
	];

	for (const route of routes) {
		await page.goto(route);
		await expect(page.locator('#main')).toBeVisible();
		/*
		 * Measured element by element, not from documentElement.scrollWidth.
		 *
		 * The shell sets `overflow-x: clip` on html and body, so the document
		 * can never report a scrolling area wider than the viewport — a
		 * scrollWidth assertion passes even with a 600px element on the page,
		 * which is how this guard silently stopped guarding. Clipping also made
		 * the old equality fail from the other side: headless Linux reported a
		 * 380px area inside a 390px viewport, and a shell that leaves ten pixels
		 * unused is not a layout bug.
		 *
		 * What matters on a phone is that nothing is cut off, so ask each
		 * element whether it stayed inside the viewport.
		 */
		const escapes = await page.evaluate(() => {
			const viewport = document.documentElement.clientWidth;
			const scrollsSideways = (element: Element) => {
				const overflowX = getComputedStyle(element).overflowX;
				return overflowX === 'auto' || overflowX === 'scroll';
			};
			const escaped: string[] = [];
			for (const element of document.querySelectorAll('body *')) {
				const box = element.getBoundingClientRect();
				if (box.width === 0 || box.height === 0) continue;
				if (box.left >= -1 && box.right <= viewport + 1) continue;
				/*
				 * KaTeX ships a screen-reader-only MathML twin of every formula
				 * that lays out at its unwrapped width, and an SVG clips to its
				 * own viewBox. Neither is visible overflow.
				 */
				if (element.closest('.katex-mathml') || element.parentElement?.closest('svg')) continue;
				/*
				 * Decorative paint whose scrolling belongs to a sibling. The
				 * editor's syntax layer mirrors a `<textarea>` that is itself the
				 * scroll container, translating in lock-step with it, so the walk
				 * below cannot find the scroller from here. Anything both hidden
				 * from assistive technology and untouchable is not content a
				 * phone reader can lose.
				 */
				const decorative = element.closest('[aria-hidden="true"]');
				if (decorative && getComputedStyle(decorative).pointerEvents === 'none') continue;
				/* Wide content is fine once something above it can scroll. */
				let ancestor = element.parentElement;
				let scrollable = false;
				while (ancestor && ancestor !== document.body) {
					if (scrollsSideways(ancestor)) {
						scrollable = true;
						break;
					}
					ancestor = ancestor.parentElement;
				}
				if (scrollable) continue;
				const classes = element.getAttribute('class')?.trim().split(/\s+/)[0];
				escaped.push(
					`${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''} spans ${Math.round(box.left)}–${Math.round(box.right)}px`
				);
			}
			return { viewport, escaped };
		});
		expect(
			escapes.escaped,
			`${route} must keep every element within the ${escapes.viewport}px viewport or inside a horizontal scroll container`
		).toEqual([]);
	}
});

for (const [width, height, theme] of [
	[1440, 960, 'paper'],
	[390, 850, 'negative'],
	[320, 900, 'paper']
] as const) {
	test(`the home circuit, its nets and its output fit at ${width}px in ${theme} mode`, async ({
		page
	}, info) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width, height });
		await page.addInitScript((mode) => localStorage.setItem('schemd:blueprint', mode), theme);
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-blueprint', theme);
		await page.evaluate(() => document.fonts.ready);
		for (const part of [
			page.locator('.intro figure svg').first(),
			page.getByRole('group', { name: 'Nets', exact: true }),
			page.getByRole('textbox', { name: 'SPICE', exact: true })
		]) {
			const box = await part.boundingBox();
			expect(box!.x).toBeGreaterThanOrEqual(0);
			expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
		}
		await info.attach('home-' + theme + '-' + width + '.png', {
			body: await page.screenshot(),
			contentType: 'image/png'
		});
	});
}
