import { expect, test } from '@playwright/test';

test('historical example opens on the installed engine with its authored sheet', async ({
	page
}) => {
	await page.goto('/docs/1.0/math-labels');
	const link = page.getByRole('link', { name: /open in playground/i }).first();
	await expect(link).toHaveAttribute('href', /w=900&h=340/);
	await link.click();
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	await expect(page.locator('#compiler-diagnostic')).toHaveCount(0);
	await page.locator('#sheet-toggle').click();
	await expect(page.getByLabel('Width', { exact: true })).toHaveValue('900');
	await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
		'Rotated components with upright math'
	);
	expect(page.url()).not.toContain('/playground/1.0.');
});
test('offers an undoable bounds repair and keeps the labels the link asked for', async ({
	page
}) => {
	const code = Buffer.from('port:O5 "Z" at (800, 150) #emerald').toString('base64url');
	await page.goto('/playground/latest?code=' + code + '&w=760&h=440&l=id');
	await expect(page.locator('#compiler-diagnostic')).toContainText('O5');
	await page.getByRole('button', { name: 'Fit sheet automatically' }).click();
	await expect(page.locator('#compiler-diagnostic')).toHaveCount(0);
	await page.locator('#sheet-toggle').click();
	const panel = page.locator('#parts-panel');
	await expect(panel.getByRole('switch', { name: 'Auto sheet' })).toBeChecked();
	await expect(panel.getByRole('combobox', { name: 'Labels' })).toHaveValue('id');
	await page.getByRole('button', { name: 'Undo workspace edit' }).click();
	await expect(page.locator('#compiler-diagnostic')).toContainText('O5');
});

test('previewing a topology change leaves the source intact until applied and supports undo', async ({
	page
}) => {
	const source = 'port:A "A" at (120, 150) #blue\nport:B "B" at (360, 150) #amber';
	const token = Buffer.from(source).toString('base64url');
	await page.goto('/playground/latest?code=' + token);
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	await page.getByText('Compare and import', { exact: true }).click();
	const next = source + '\nA.out -> B.in #cyan [ortho]';
	await page.getByRole('textbox', { name: 'Proposed source' }).fill(next);
	await page.getByRole('button', { name: 'Preview changes' }).click();
	await expect(page.getByText('Connectivity changed', { exact: true })).toBeVisible();
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	await expect(editor).toHaveValue(source);
	await page.getByRole('button', { name: 'Apply preview' }).click();
	await expect(editor).toHaveValue(next);
	await page.getByRole('button', { name: 'Undo workspace edit' }).click();
	await expect(editor).toHaveValue(source);
});

test('the read-only viewer zooms, probes a net and provides a print view', async ({ page }) => {
	const src =
		'port:A "A" at (120, 150) #blue\nport:B "B" at (360, 150) #amber\nA.out -> B.in #cyan [ortho]';
	await page.goto('/viewer/latest?code=' + Buffer.from(src).toString('base64url'));
	await expect(page.locator('.viewport svg')).toBeVisible();
	await page.getByRole('button', { name: 'Zoom in' }).click();
	await expect(page.getByRole('button', { name: '125%' })).toBeVisible();
	await page.getByRole('combobox', { name: 'Electrical net' }).selectOption({ index: 1 });
	await expect(page.locator('output')).toContainText('A.out');
	await page.emulateMedia({ media: 'print' });
	await expect(page.locator('nav')).toBeHidden();
	await expect(page.locator('footer')).toContainText('schemd');
});

test('dragging between terminals edits the source and resizing one sheet edge preserves the other dimension', async ({
	page
}) => {
	const src = 'resistor:R1 "A" at (150, 150) #amber\nresistor:R2 "B" at (450, 150) #amber';
	await page.goto(
		'/playground/latest?code=' + Buffer.from(src).toString('base64url') + '&w=760&h=440'
	);
	const stage = page.getByRole('region', { name: 'Compiled schematic preview' });
	const tools = page.getByRole('group', { name: 'Drawing controls' });
	await expect(stage.locator('svg')).toBeVisible();
	await tools.getByRole('button', { name: 'Connect pins' }).click();
	const pin = (id: string) =>
		stage.locator('circle').filter({ has: page.locator('title', { hasText: id }) });
	const from = await pin('R1.out').boundingBox(),
		to = await pin('R2.in').boundingBox();
	if (!from || !to) throw new Error('Missing terminal overlays.');
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
	await page.mouse.up();
	await expect(page.getByRole('textbox', { name: 'schemd source editor' })).toHaveValue(
		/R1\.out -> R2\.in #slate \[ortho\]/
	);
	await expect(stage.locator('[data-wire-source]')).toHaveCount(1);
	await tools.getByRole('button', { name: 'Resize sheet' }).click();
	const edge = await stage.locator('svg').evaluate((el) => {
		const matrix = (el as SVGSVGElement).getScreenCTM()!;
		const a = new DOMPoint(758, 220).matrixTransform(matrix),
			b = new DOMPoint(700, 220).matrixTransform(matrix);
		return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
	});
	await page.mouse.move(edge.ax, edge.ay);
	await page.mouse.down();
	await page.mouse.move(edge.bx, edge.by, { steps: 4 });
	await page.mouse.up();
	await page.locator('#sheet-toggle').click();
	await expect
		.poll(async () =>
			Math.abs(Number(await page.getByLabel('Width', { exact: true }).inputValue()) - 700)
		)
		.toBeLessThan(4);
	await expect(page.getByLabel('Height', { exact: true })).toHaveValue('440');
});

test('the installed CircuiTikZ converter maps TeX spans and previews a loop before applying', async ({
	page
}) => {
	await page.goto('/playground/latest');
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	const original = await editor.inputValue();
	const tex = String.raw`\begin{circuitikz}
\draw (0,0) to[battery1=5V] (0,2) to[R=10k] (3,2) to[C=1nF] (3,0) -- (0,0);
\end{circuitikz}`;
	await editor.evaluate((el, text) => {
		const data = new DataTransfer();
		data.setData('text/plain', text);
		el.dispatchEvent(
			new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
		);
	}, tex);
	await expect(page.getByLabel('Proposed source')).toHaveValue(tex);
	await page.getByRole('button', { name: 'Preview changes' }).click();
	await page.getByRole('button', { name: 'TeX L2 → schemd L2' }).click();
	await expect(page.locator('.spans mark').first()).toContainText('to[R=10k]');
	await expect(editor).toHaveValue(original);
	await page.getByRole('button', { name: 'Apply preview' }).click();
	await expect(editor).toHaveValue(/resistor:R1/);
});

test('viewer allows HTTPS embedding while the editor remains same-origin', async ({ request }) => {
	const token = Buffer.from('port:A #blue').toString('base64url');
	for (const path of ['viewer', 'playground']) {
		const response = await request.get('/' + path + '/latest?code=' + token);
		expect(response.ok()).toBeTruthy();
		const policy = response.headers()['content-security-policy'];
		expect(policy?.match(/frame-ancestors [^;]+/)?.[0]).toBe(
			path === 'viewer' ? "frame-ancestors 'self' https:" : "frame-ancestors 'self'"
		);
	}
});

test('installed JSON, layout and circuitikz companions perform real conversions in production', async ({
	request
}) => {
	const catalog = await (await request.get('/api/ecosystem')).json();
	const source = 'resistor:R1 "A" #amber\nresistor:R2 "B" #amber\nR1.out -> R2.in #cyan [ortho]';
	for (const endpoint of ['json', 'layout', 'circuitikz']) {
		const capability = catalog.capabilities[endpoint];
		// A missing production dependency must fail here, even if the catalog
		// and route both agree that the capability is unavailable.
		expect(capability.installed, endpoint).toBe(true);
		const data =
			endpoint === 'json'
				? { source, direction: 'to-json' }
				: endpoint === 'layout'
					? { source, direction: 'down' }
					: { tex: String.raw`\begin{circuitikz}\draw (0,0) to[R=10k] (2,0);\end{circuitikz}` };
		const result = await request.post('/api/' + endpoint, { data });
		expect(result.status()).toBe(capability.installed ? 200 : 501);
		const body = await result.json();
		if (!capability.installed) expect(body.error).toBe('unavailable');
		else if (endpoint === 'json') {
			const back = await request.post('/api/json', {
				data: { direction: 'to-schemd', document: body.document }
			});
			expect((await back.json()).source).toContain('R1.out -> R2.in');
		} else expect(body.source).toContain('resistor:');
	}
});

test('fenced source, colour overrides and zoom stay independent of the downloaded drawing', async ({
	page
}) => {
	const code = 'diode:D1 "D" at (120, 100) #rose';
	await page.goto('/playground/latest');
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	await editor.fill(
		['```schemd bounds="auto" title="Test diode" labels="id"', code, '```'].join('\n')
	);
	await expect(editor).toHaveValue(code);
	await expect(page.locator('.preview-stage svg > title')).toHaveText('Test diode');
	await page.getByRole('button', { name: 'Zoom in' }).click();
	await expect(page.locator('.zoom')).toContainText('125%');
	await page.getByRole('button', { name: 'Export', exact: true }).click();
	await page.getByText('SVG and PNG colours', { exact: true }).click();
	await page.getByLabel('rose', { exact: true }).fill('#bb3366');
	const pending = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download SVG', exact: true }).click();
	const file = await pending;
	const { readFile } = await import('node:fs/promises');
	const svg = await readFile(await file.path(), 'utf8');
	expect(svg).toContain('--schematic-color-rose:#bb3366');
	expect(svg).not.toContain('.preview-stage');
	expect(
		await page.evaluate(
			(svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.tagName,
			svg
		)
	).toBe('svg');
	await expect(editor).toHaveValue(code);
});
