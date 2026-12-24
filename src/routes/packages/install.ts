import { packageEntry } from '#lib/packages/catalog.ts';

export const MANAGERS = {
	npm: 'npm install',
	bun: 'bun add',
	pnpm: 'pnpm add',
	yarn: 'yarn add'
} as const;
export type Manager = keyof typeof MANAGERS;

/** The command that adds a package, with the compiler it needs beside it. */
export function installCommand(
	slug: string,
	name: string,
	version: string | undefined,
	manager: Manager
) {
	if (packageEntry(slug)?.registry === 'crates.io')
		return 'cargo add ' + name + (version ? '@=' + version : '');
	return MANAGERS[manager] + ' ' + name + (slug === 'core' ? '' : ' @schemd/core');
}
