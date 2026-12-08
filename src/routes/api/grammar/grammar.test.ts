import { describe, expect, it } from 'vitest';
import { GET } from './+server';

function getGrammar(query = ''): Response {
	return GET({
		url: new URL(`https://schemd.test/api/grammar${query}`)
	} as never) as Response;
}

describe('GET /api/grammar', () => {
	it('serves ebnf by default and supports download attachment header', async () => {
		const res = getGrammar();
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(res.headers.get('content-disposition')).toBeNull();
		const text = await res.text();
		expect(text).toContain('document');

		const dl = getGrammar('?format=gbnf&download=1');
		expect(dl.status).toBe(200);
		expect(dl.headers.get('content-disposition')).toBe('attachment; filename="schemd.gbnf"');
		expect(await dl.text()).toContain('root ::=');
	});

	it('serves json-schema and descriptor payloads', async () => {
		const schemaRes = getGrammar('?format=json-schema');
		expect(schemaRes.status).toBe(200);
		expect(schemaRes.headers.get('content-type')).toBe('application/schema+json; charset=utf-8');
		const schema = await schemaRes.json();
		expect(schema.$schema).toContain('2020-12');

		const descRes = getGrammar('?format=descriptor');
		expect(descRes.status).toBe(200);
		const descriptor = await descRes.json();
		expect(Object.keys(descriptor.math.symbols)).toHaveLength(96);
	});

	it('rejects unknown format values with 400', () => {
		const res = getGrammar('?format=xml');
		expect(res.status).toBe(400);
	});
});
