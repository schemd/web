import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

describe('/grammar page loader', () => {
	it('loads live EBNF, GBNF, JSON Schema, 96 math commands, and 36 sub-codes', async () => {
		const data = await load({} as never);
		expect(data).toBeTruthy();
		if (!data) return;
		expect(data.mathCommands).toHaveLength(96);
		expect(data.subcodes).toHaveLength(36);
		expect(data.artifacts.ebnf.bytes).toBeGreaterThan(0);
		expect(data.artifacts.gbnf.text).toContain('root ::=');
		expect(data.artifacts['json-schema'].text).toContain('2020-12');
		expect(data.componentCount).toBeGreaterThan(30);
	});
});
