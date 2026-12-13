import { describe, expect, it } from 'vitest';
import { POST } from './+server';

async function postFormat(body: unknown, client = 'format-test'): Promise<Response> {
	return (await POST({
		request: new Request('https://schemd.test/api/format', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		}),
		getClientAddress: () => client
	} as never)) as Response;
}

const DRAFT_SOURCE = `port:A "in" #blue
resistor:R1 "10 k\\Omega" right-of A by 160 #amber
A.out -> R1.in #blue [ortho]`;

describe('POST /api/format', () => {
	it('formats canonical DSL and audits the result', async () => {
		const response = await postFormat({
			source: DRAFT_SOURCE,
			action: 'canonical'
		});
		expect(response.status).toBe(200);
		const payload = await response.json();
		expect(payload.ok).toBe(true);
		expect(payload.action).toBe('canonical');
		expect(payload.source).toContain('resistor:R1');
		expect(payload.source).toContain('at (');
		expect(Array.isArray(payload.labelOverlaps)).toBe(true);
	});

	it('materializes drafted placements and optionally relative ones', async () => {
		const draftOnly = await postFormat({
			source: DRAFT_SOURCE,
			action: 'materialize',
			includeRelative: false
		});
		expect(draftOnly.status).toBe(200);
		const draftPayload = await draftOnly.json();
		expect(draftPayload.source).toContain('port:A "in" at (');
		expect(draftPayload.source).toContain('right-of A by 160');

		const withRel = await postFormat({
			source: DRAFT_SOURCE,
			action: 'materialize',
			includeRelative: true
		});
		expect(withRel.status).toBe(200);
		const relPayload = await withRel.json();
		expect(relPayload.source).not.toContain('right-of');
		expect(relPayload.source).toContain('resistor:R1 "10 k\\Omega" at (');
	});

	it('applies typed semantic patches and rejects invalid patch requests', async () => {
		const patched = await postFormat({
			source: 'resistor:R1 "10 k\\Omega" at (200, 120) #amber',
			action: 'patch',
			edits: [{ op: 'set-option', id: 'R1', key: 'label-pos', value: 'bottom' }]
		});
		expect(patched.status).toBe(200);
		const payload = await patched.json();
		expect(payload.ok).toBe(true);
		expect(payload.changed).toBe(true);
		expect(payload.source).toContain('label-pos=bottom');

		const malformed = await postFormat({
			source: 'resistor:R1 "10 k\\Omega" at (200, 120) #amber',
			action: 'patch',
			edits: []
		});
		expect(malformed.status).toBe(400);
	});

	it('forwards standard=iec and preserves explicit per-component IEEE overrides', async () => {
		const response = await postFormat({
			source: 'resistor:R1 "10 k\\Omega" at (200, 120) #amber [standard=ieee]',
			action: 'canonical',
			standard: 'iec'
		});
		expect(response.status).toBe(200);
		const payload = await response.json();
		expect(payload.ok).toBe(true);
		expect(payload.source).toContain('standard=ieee');

		const invalid = await postFormat({
			source: 'resistor:R1 "10 k\\Omega" at (200, 120) #amber',
			action: 'canonical',
			standard: 'din'
		});
		expect(invalid.status).toBe(400);
	});
});
