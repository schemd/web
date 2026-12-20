import { stable, isRecord } from './packument';
export interface Port {
	schema: 1;
	language: 'Rust' | 'Go';
	repo: string;
	name: string;
	version: string;
	core: string;
	digest: string;
	browser?: { abi: 1; manifest: 'browser.json' };
}
export function parsePort(repo: string, tag: string, raw: unknown): Port | undefined {
	if (!/^schemd\/[a-z0-9][a-z0-9_-]*$/.test(repo) || !isRecord(raw)) return;
	const { language, name, core, digest, schema } = raw;
	const version = tag.slice(1);
	if (
		schema !== 1 ||
		!tag.startsWith('v') ||
		!stable(version) ||
		typeof name !== 'string' ||
		typeof core !== 'string' ||
		!stable(core) ||
		typeof digest !== 'string' ||
		!/^[0-9a-f]{64}$/.test(digest)
	)
		return;
	if (language === 'Rust') {
		if (!/^[a-z][a-z0-9_-]{0,63}$/.test(name)) return;
	} else if (language === 'Go') {
		const major = Number(version.split('.')[0]);
		if (name !== 'github.com/' + repo + (major > 1 ? '/v' + major : '')) return;
	} else return;
	const port: Port = { schema, repo, language, name, version, core, digest };
	if (raw.browser !== undefined) {
		if (!isRecord(raw.browser) || raw.browser.abi !== 1 || raw.browser.manifest !== 'browser.json')
			return;
		port.browser = { abi: 1, manifest: 'browser.json' };
	}
	return port;
}

export function matchesReference(port: Port, reference: { core: string; digest: string }) {
	return port.core === reference.core && port.digest === reference.digest;
}
