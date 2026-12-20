import { getAllContexts, mount, tick, unmount } from 'svelte';
import CodeEditor from './components/CodeEditor.svelte';

/** Markdown is rendered on the server. Keep that accessible fallback until
 * hydration, then reuse its highlighted nodes without parsing HTML again. */
export function codeExamples(container: HTMLElement, html: string) {
	const context = getAllContexts();
	let mounted: ReturnType<typeof mount>[] = [];
	let revision = 0;
	function dispose() {
		revision++;
		for (const component of mounted) void unmount(component);
		mounted = [];
	}
	async function update(content: string) {
		dispose();
		if (!content) return;
		const current = revision;
		await tick();
		if (current !== revision) return;
		for (const block of container.querySelectorAll<HTMLElement>('pre.codeblock')) {
			const code = block.querySelector('code');
			if (!code) continue;
			const language = block.dataset.lang;
			const target = document.createElement('div');
			target.className = 'code-example';
			target.dataset.lang = language ?? 'text';
			const value = code.textContent ?? '';
			block.replaceWith(target);
			const component = mount(CodeEditor, {
				target,
				context,
				props: {
					readonly: true,
					compact: true,
					fit: true,
					value,
					ariaLabel: block.getAttribute('aria-label') ?? 'Code',
					language:
						language === 'json' ||
						language === 'schemd' ||
						language === 'tex' ||
						language === 'js' ||
						language === 'rust' ||
						language === 'toml' ||
						language === 'ts'
							? language
							: 'plain',
					serverTokens: code.childElementCount ? code : undefined
				}
			});
			mounted.push(component);
		}
	}
	void update(html);
	return { destroy: dispose, update };
}
