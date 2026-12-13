import { describe, expect, it } from 'vitest';
import { POST } from './+server';

async function postVerify(body: unknown, client = 'verify-test'): Promise<Response> {
	return (await POST({
		request: new Request('https://schemd.test/api/verify', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		}),
		getClientAddress: () => client
	} as never)) as Response;
}

describe('POST /api/verify', () => {
	it('returns rules, netlist, sheet, and labelOverlaps for a valid schematic', async () => {
		const response = await postVerify({
			source: `source:V1 "5 V" at (80, 120) #blue [type=voltage-dc]
resistor:R1 "1 k\\Omega" at (280, 120) #amber
ground:G1 at (280, 280) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> G1.in #amber [ortho]
V1.negative -> G1.in #slate [ortho]`,
			bounds: 'auto',
			labels: 'value',
			title: 'Simple loop'
		});
		expect(response.status).toBe(200);
		const payload = await response.json();
		expect(payload.ok).toBe(true);
		expect(payload.netlist).toEqual({ components: 3, nets: 2, connections: 3 });
		expect(Array.isArray(payload.labelOverlaps)).toBe(true);
		expect(payload.sheet.width).toBeGreaterThan(0);
	});

	it('returns structuredDiagnostics with subcode and hint on compile failure', async () => {
		const response = await postVerify({
			source: `resistor:R1 "1 k\\Omega" at (100, 100) #amber
resistor:R2 "2 k\\Omega" at (300, 100) #amber
R1.bogus -> R2.in #amber [ortho]`
		});
		expect(response.status).toBe(422);
		const payload = await response.json();
		expect(payload.ok).toBe(false);
		expect(payload.error).toBe('compile');
		expect(payload.subcode).toBe('invalid-port');
		expect(payload.structuredDiagnostics).toHaveLength(1);
		expect(payload.structuredDiagnostics[0]).toMatchObject({
			code: 'reference',
			subcode: 'invalid-port',
			line: 3
		});
		expect(payload.structuredDiagnostics[0].data.validPorts).toEqual(['in', 'out']);
	});

	it('rejects malformed bounds and label modes with 400', async () => {
		const badBounds = await postVerify({
			source: 'port:A "A" at (80, 80) #blue',
			bounds: 'invalid'
		});
		expect(badBounds.status).toBe(400);

		const badLabels = await postVerify({
			source: 'port:A "A" at (80, 80) #blue',
			labels: 'bogus'
		});
		expect(badLabels.status).toBe(400);

		const badStandard = await postVerify({
			source: 'port:A "A" at (80, 80) #blue',
			standard: 'din'
		});
		expect(badStandard.status).toBe(400);
	});

	it('forwards standard=iec during audit and verification', async () => {
		const response = await postVerify({
			source: `resistor:R1 "4.7 k\\Omega" at (160, 120) #amber
switch:SW1 "Stop" at (340, 120) #rose [type=pushbutton-nc]
R1.out -> SW1.in #amber [ortho]`,
			bounds: 'auto',
			standard: 'iec',
			title: 'IEC verification'
		});
		expect(response.status).toBe(200);
		const payload = await response.json();
		expect(payload.ok).toBe(true);
		expect(payload.netlist.components).toBe(2);
	});
});
