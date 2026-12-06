import { describe, expect, test } from 'vitest';
import { renderReleaseNotes, scanDocSections, stripReleaseMarkdown } from './markdown';

describe('documentation metadata scan', () => {
	test('extracts navigation without parsing prose or compiling fences', () => {
		const source = `<!-- schemd-doc: id=sample; title=Sample -->
<!-- schemd-section: id=first; title=First pass -->
\`\`\`schemd bounds="64x64" title="deliberately invalid and never compiled"
not valid schemd
\`\`\`
<!-- /schemd-section -->
<!-- schemd-section: id=second; eyebrow=02 -->
Body.
<!-- /schemd-section -->`;

		expect(scanDocSections(source)).toEqual([
			{ id: 'first', title: 'First pass' },
			{ id: 'second', title: 'second' }
		]);
	});
});

describe('release notes Markdown renderer', () => {
	test('shifts headings beneath h3, renders GFM lists/code/tables, and keeps safe links', () => {
		const md = [
			'## Summary',
			'',
			'Adds `labels="value"` and [`SCHEMATIC_LABEL_MODES`](https://github.com/schemd/core).',
			'',
			'### Added',
			'',
			'- **Configurable labels** via `label-pos`.',
			'  - Nested detail and [local link](/docs/1.5/overview).',
			'',
			'```schemd',
			'resistor:R1 "1 k" at (40, 40)',
			'```',
			'',
			'| Metric | Value |',
			'| --- | ---: |',
			'| gzip | 47.8 KiB |'
		].join('\n');

		const html = renderReleaseNotes(md);
		expect(html).toContain('<h3>Summary</h3>');
		expect(html).toContain('<h4>Added</h4>');
		expect(html).not.toMatch(/<h[12]\b/);
		expect(html).toContain(
			'<a href="https://github.com/schemd/core" rel="noopener noreferrer"><code>SCHEMATIC_LABEL_MODES</code></a>'
		);
		expect(html).toContain('<a href="/docs/1.5/overview">local link</a>');
		expect(html).toContain('<strong>Configurable labels</strong>');
		expect(html).toContain('data-lang="schemd"');
		expect(html).toContain('tok-kind');
		expect(html).toContain('<div class="notes-table-scroll"><table>');
		expect(html).toContain('<th scope="col" style="text-align:right">Value</th>');
	});

	test('escapes raw HTML, strips unsafe URL schemes, and avoids remote image tags', () => {
		const md = [
			'<script>alert(1)</script>',
			'',
			'Inline <img src=x onerror=alert(1)> tag.',
			'',
			'[click](javascript:alert(1)) [data](data:text/html,hi) [proto](//evil.example/x)',
			'',
			'![diagram alt](https://evil.example/track.png)'
		].join('\n');

		const html = renderReleaseNotes(md);
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<img');
		expect(html).not.toContain('javascript:');
		expect(html).not.toContain('data:text/html');
		expect(html).not.toContain('evil.example/x');
		expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
		expect(html).toContain('click data proto');
		expect(html).toContain('diagram alt');
	});

	test('strips Markdown for single-sentence previews without mangling underscores in identifiers', () => {
		const md = [
			'### Added',
			'',
			'- **`SCHEMATIC_COMPONENT_SCHEMAS`** describes every _component_ in [core](https://github.com/schemd/core).'
		].join('\n');

		expect(stripReleaseMarkdown(md)).toBe(
			'SCHEMATIC_COMPONENT_SCHEMAS describes every component in core.'
		);
	});
});
