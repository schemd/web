import { describe, expect, it } from 'vitest';
import { GET as getLlms } from '../../routes/llms.txt/+server.ts';
import { GET as getLlmsFull } from '../../routes/llms-full.txt/+server.ts';
import { GET as getSkill } from '../../routes/SKILL.md/+server.ts';

describe('AI reference endpoints', () => {
	it('serves llms.txt, llms-full.txt, and SKILL.md with text headers', async () => {
		const llms = await getLlms({} as Parameters<typeof getLlms>[0]);
		expect(llms.status).toBe(200);
		expect(llms.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(await llms.text()).toContain('# schemd');

		const full = await getLlmsFull({} as Parameters<typeof getLlmsFull>[0]);
		expect(full.status).toBe(200);
		expect(full.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(await full.text()).toContain('Complete Machine Reference');

		const skill = await getSkill({} as Parameters<typeof getSkill>[0]);
		expect(skill.status).toBe(200);
		expect(skill.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
		expect(await skill.text()).toContain('name: schemd');
	});
});
