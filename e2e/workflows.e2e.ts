import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test('a selected device follows a circuit between tools, Rust and the netlist', async ({
	page
}) => {
	failOnClientErrors(page);
	await page.goto('/packages');
	await page.getByRole('combobox', { name: 'Example', exact: true }).selectOption('divider');
	await page.getByRole('button', { name: 'R2', exact: true }).click();
	const tasks = page.getByRole('navigation', { name: 'Choose a workflow' });
	await tasks.getByText('Export a netlist').click();
	await expect(page.getByLabel('circuit.cir', { exact: true })).toHaveValue(/R2 vout 0 1k/);
	await expect(page.locator('.route .code-line.traced')).toHaveText(/R2 vout/);
	await tasks.getByText('Read JSON').click();
	await expect(page.locator('.route .code-line.traced')).toContainText('R2');
	await expect
		.poll(() => page.locator('.route textarea').evaluate((el) => el.scrollTop))
		.toBeGreaterThan(0);
	await tasks.getByText('Build in Rust').click();
	await page.locator('.route .target a').click();
	await expect(page.getByLabel('diagram.schemd', { exact: true })).toHaveValue(/resistor:R2/);
	await page.locator('.resources').getByText('SPICE netlists').click();
	await expect(page.getByLabel('Output circuit.cir')).toHaveValue(/R2 vout/);
	await page.getByRole('button', { name: 'vout' }).click();
	await expect(page.locator('.code-line.traced')).toHaveCount(2);
	await expect(page.locator('.path')).toContainText('R2.in');
	const saved = page.waitForEvent('download');
	await page.getByRole('button', { name: /Save circuit.cir/ }).click();
	expect((await saved).suggestedFilename()).toBe('circuit.cir');
	await page.getByRole('link', { name: /Import a deck/ }).click();
	await expect(page.getByRole('heading', { name: 'Import a SPICE deck' })).toBeVisible();
	await expect(page.getByLabel('Output circuit.schemd')).toHaveValue(/resistor:R2/);
	await expect(page.getByText('Connections checked against the deck')).toBeVisible();
});

test('SPICE stays read-only on public builds and computes edits only with the local adapter', async ({
	page
}) => {
	failOnClientErrors(page);
	const requests: string[] = [];
	page.on('request', (req) => {
		if (req.url().includes('/compilers/local/')) requests.push(req.url());
	});
	await page.goto('/packages/spice');
	await page.getByRole('button', { name: 'circuit.schemd', exact: true }).click();
	const input = page.getByLabel('Input circuit.schemd');
	expect(requests).toHaveLength(0);
	if (await page.getByText('Recorded example').count()) {
		await expect(input).toHaveAttribute('readonly', '');
		await expect(page.getByLabel('Strict', { exact: true })).toHaveCount(0);
		return;
	}
	const before = await input.inputValue();
	await input.fill('broken');
	await expect(page.locator('.guide [role=alert]')).toBeVisible();
	await input.fill(before.replace('100 nF', '200 nF'));
	await page.getByRole('button', { name: 'circuit.cir', exact: true }).click();
	await expect(page.getByLabel('Output circuit.cir')).toHaveValue(/200n/);
	await expect(page.locator('.scope svg')).toBeVisible();
	await page.getByRole('button', { name: /Import this deck/ }).click();
	const deck = page.getByLabel('Input circuit.cir');
	await expect(deck).toHaveValue(/200n/);
	await deck.fill((await deck.inputValue()).replace('10k', '15k'));
	await page.getByRole('button', { name: 'circuit.schemd', exact: true }).click();
	await expect(page.getByLabel('Output circuit.schemd')).toHaveValue(/15 k/);
	await expect(page.getByText('Connections checked against the deck')).toBeVisible();
	expect(requests).toHaveLength(1);
});
