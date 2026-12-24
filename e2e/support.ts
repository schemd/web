import type { Page } from '@playwright/test';

/**
 * Shared Playwright helpers.
 *
 * Every suite wants the same contract — a browser error is a test failure, not
 * a line in a log nobody reads — and each suite had its own copy of it.
 */

/**
 * Take the privacy opt-out a visitor can take. A suite that opens many pages would
 * otherwise spend the telemetry quota of the shared test server.
 */
export async function withoutTelemetry(page: Page): Promise<void> {
	await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
}

/** Turn any page error or console error into a test failure. */
export function failOnClientErrors(page: Page): void {
	page.on('pageerror', (failure) => {
		throw failure;
	});
	page.on('console', (message) => {
		if (message.type() === 'error') throw new Error(`Browser console: ${message.text()}`);
	});
}
