/**
 * Compare the API reference of a Rust crate with what the crate makes public.
 *
 * Both sides are lists of names: functions, types, constants and traits as `compile`, and the
 * methods and constants that a type has of its own as `Compiler::compile`. The fields, variants and
 * trait implementations of a type, and the parameters of a function, are not compared.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The public names of a crate in the HTML that `cargo doc` wrote, after macros are expanded. */
export function publicNames(folder: string): string[] {
	const index = readFileSync(join(folder, 'all.html'), 'utf8');
	return [...index.matchAll(/<li><a href="([^"]+)">([^<]+)<\/a>/g)].flatMap(([, page, path]) => {
		const name = path!.split('::').at(-1)!;
		if (!/(?:^|\/)(?:struct|enum|union|trait)\./.test(page!)) return [name];
		/* The items of traits come after those that the type has of its own. */
		const own = (
			readFileSync(join(folder, page!), 'utf8').split('id="implementations"')[1] ?? ''
		).split(/id="(?:deref-methods|trait-implementations|synthetic-implementations)/)[0]!;
		return [
			name,
			...[...own.matchAll(/<section id="(?:method|associatedconstant)\.(\w+)"/g)].map(
				([, item]) => `${name}::${item}`
			)
		];
	});
}

/** The names that the signatures declare. A name in a comment or in another type does not count. */
export function describedNames(
	entries: readonly { readonly name: string; readonly signature: string }[]
): string[] {
	return entries.flatMap(({ name: entry, signature }) => {
		const names: string[] = [];
		let owner = '';
		let depth = 0;
		const code = signature.replaceAll(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
		for (const [token, type, kind, item, rest] of code.matchAll(
			/\bimpl(?:<[^>]*>)? (\w+)(?:<[^>]*>)? (?=\{)|\bpub (?:const (?=fn))?(fn|struct|enum|const|trait|type) (\w+)(?:<[^>]*>)?(\([^)]*)?|[{}]/g
		)) {
			if (token === '{') depth += 1;
			else if (token === '}') {
				depth -= 1;
				if (!depth) owner = '';
			} else if (type) owner = type;
			else {
				/* A method that stands alone belongs to the type in the title of its entry. */
				const alone = kind === 'fn' && /\bself\b/.test(rest ?? '') && entry.split('::')[0];
				const of = owner || alone;
				names.push(of ? `${of}::${item}` : item!);
			}
		}
		return names;
	});
}
