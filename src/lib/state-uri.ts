/**
 * Workspace state ⇄ URI codec.
 *
 * Source text is UTF-8 encoded with `TextEncoder` and packed into URL-safe
 * base64 (`-`/`_`, no padding) so `?code=` links survive chat clients and
 * markdown. Native browser APIs only.
 */

function bytesToBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
	const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
	const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
	return bytes;
}

/** Same UTF-16 source-character ceiling enforced by the compiler contract. */
export const MAX_WORKSPACE_STATE_CHARACTERS = 131_072;
/**
 * A JavaScript code unit expands to at most three UTF-8 bytes (a surrogate
 * pair is four bytes across two units). Keep the allocation guard in bytes,
 * then enforce the actual compiler contract on decoded string length.
 */
export const MAX_WORKSPACE_STATE_BYTES = MAX_WORKSPACE_STATE_CHARACTERS * 3;
/**
 * Conservative transport budget for links copied into proxies, issue trackers,
 * chat clients, and email. The editor accepts much larger local documents;
 * those must be shared as downloaded source rather than a brittle mega-URL.
 */
export const MAX_WORKSPACE_URL_CHARACTERS = 16_000;

/** Encode workspace source into a safe URI token. */
export function encodeWorkspaceState(source: string): string {
	return bytesToBase64Url(new TextEncoder().encode(source));
}

/** Restore workspace source from a `?code=` token; undefined when invalid. */
export function decodeWorkspaceState(token: string): string | undefined {
	/* Reject before base64 allocation. Four encoded characters represent at
	 * most three bytes; a tiny allowance covers an omitted padding quantum. */
	if (token.length > Math.ceil((MAX_WORKSPACE_STATE_BYTES * 4) / 3) + 4) return undefined;
	try {
		const bytes = base64UrlToBytes(token);
		if (bytes.byteLength > MAX_WORKSPACE_STATE_BYTES) return undefined;
		const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		return source.length <= MAX_WORKSPACE_STATE_CHARACTERS ? source : undefined;
	} catch {
		return undefined;
	}
}

export const WORKSPACE_OUTPUT_MODES = ['default', 'embedded-css', 'full'] as const;
export type WorkspaceOutputMode = (typeof WORKSPACE_OUTPUT_MODES)[number];

export const WORKSPACE_LABEL_MODES = ['both', 'value', 'id', 'none'] as const;
export type WorkspaceLabelMode = (typeof WORKSPACE_LABEL_MODES)[number];

export const WORKSPACE_STANDARDS = ['ieee', 'iec'] as const;
export type WorkspaceStandard = (typeof WORKSPACE_STANDARDS)[number];

export interface WorkspaceQueryState {
	readonly source: string;
	readonly width: number;
	readonly height: number;
	readonly autoBounds?: boolean;
	readonly labels?: WorkspaceLabelMode;
	readonly standard?: WorkspaceStandard;
	readonly title: string;
	readonly mode: WorkspaceOutputMode;
}

export const WORKSPACE_QUERY_KEYS = [
	'code',
	'w',
	'h',
	't',
	'm',
	'l',
	's',
	'tex',
	'json',
	'engine',
	'compare',
	'strict'
] as const;

/** Write the complete reproducible workspace state into an existing URL. */
export function writeWorkspaceQuery(url: URL, state: WorkspaceQueryState): URL {
	for (const key of ['tex', 'json', 'strict']) url.searchParams.delete(key);
	url.searchParams.set('code', encodeWorkspaceState(state.source));
	if (state.autoBounds) {
		url.searchParams.set('w', 'auto');
		url.searchParams.delete('h');
	} else {
		url.searchParams.set('w', String(Math.round(state.width)));
		url.searchParams.set('h', String(Math.round(state.height)));
	}
	url.searchParams.set('t', state.title);
	url.searchParams.set('m', state.mode);
	if (state.labels && state.labels !== 'both') {
		url.searchParams.set('l', state.labels);
	} else {
		url.searchParams.delete('l');
	}
	if (state.standard && state.standard !== 'ieee') {
		url.searchParams.set('s', state.standard);
	} else {
		url.searchParams.delete('s');
	}
	return url;
}

/** Build a relative `/playground/<version>?...` href preserving bounds, auto, title, labels, and standard. */
export function playgroundHref(
	version: string,
	options: {
		readonly source: string;
		readonly bounds?: 'auto' | { readonly width: number; readonly height: number };
		readonly title?: string;
		readonly labels?: WorkspaceLabelMode;
		readonly standard?: WorkspaceStandard;
		readonly mode?: WorkspaceOutputMode;
	}
): string {
	const params = new URLSearchParams();
	params.set('code', encodeWorkspaceState(options.source));
	if (options.bounds === undefined || options.bounds === 'auto') {
		params.set('w', 'auto');
	} else {
		params.set('w', String(Math.round(options.bounds.width)));
		params.set('h', String(Math.round(options.bounds.height)));
	}
	if (options.title && options.title.trim() !== '') {
		params.set('t', options.title.trim());
	}
	if (options.labels && options.labels !== 'both') {
		params.set('l', options.labels);
	}
	if (options.standard && options.standard !== 'ieee') {
		params.set('s', options.standard);
	}
	if (options.mode) {
		params.set('m', options.mode);
	}
	return `/playground/${version}?${params.toString()}`;
}

/** Build a `/playground/<version>?tex=...` href that opens directly in CircuiTikZ Studio mode. */
export function playgroundTexHref(
	version: string,
	options: {
		readonly tex: string;
		readonly title?: string;
		readonly strict?: boolean;
		readonly labels?: WorkspaceLabelMode;
	}
): string {
	return '/playground/' + version + '?' + studioQuery(options);
}

type StudioInput =
	| { json: string | undefined }
	| { tex: string | undefined; title?: string; strict?: boolean; labels?: WorkspaceLabelMode };
function studioQuery(input: StudioInput) {
	const params = new URLSearchParams();
	if ('json' in input) params.set('json', encodeWorkspaceState(input.json ?? ''));
	else {
		params.set('tex', encodeWorkspaceState(input.tex ?? ''));
		if (input.title?.trim()) params.set('t', input.title.trim());
		if (input.strict) params.set('strict', '1');
		if (input.labels && input.labels !== 'both') params.set('l', input.labels);
	}
	return params;
}

export function studioUrl(base: URL, input: StudioInput, mode: WorkspaceOutputMode) {
	const text = 'json' in input ? input.json : input.tex;
	if (text === undefined || text.length > MAX_WORKSPACE_URL_CHARACTERS) return undefined;
	const url = new URL(base);
	url.search = studioQuery(input).toString();
	if (mode !== 'full') url.searchParams.set('m', mode);
	return url.href.length <= MAX_WORKSPACE_URL_CHARACTERS ? url.href : undefined;
}

/**
 * Build a complete workspace URL only when the entire encoded URL is within
 * the practical transport budget. The input URL is never mutated.
 */
export function shareableWorkspaceUrl(url: URL, state: WorkspaceQueryState): URL | undefined {
	const candidate = new URL(url);
	for (const key of WORKSPACE_QUERY_KEYS) candidate.searchParams.delete(key);
	/*
	 * UTF-8 is never shorter than the source's UTF-16 code-unit count, and an
	 * unpadded base64url token needs ceil(4n/3) characters. Reject an
	 * impossible link before allocating a large byte array, binary string, and
	 * encoded URL on every debounced edit in large-file mode.
	 */
	const minimumCodeCharacters = Math.ceil((state.source.length * 4) / 3);
	if (
		candidate.href.length + '?code='.length + minimumCodeCharacters >
		MAX_WORKSPACE_URL_CHARACTERS
	) {
		return undefined;
	}
	writeWorkspaceQuery(candidate, state);
	return candidate.href.length <= MAX_WORKSPACE_URL_CHARACTERS ? candidate : undefined;
}

/** Narrow a query-string mode without trusting arbitrary URL input. */
export function workspaceOutputMode(
	raw: string | null | undefined,
	fallback: WorkspaceOutputMode = 'full'
): WorkspaceOutputMode {
	return WORKSPACE_OUTPUT_MODES.find((mode) => mode === raw) ?? fallback;
}

/** Narrow a query-string label visibility mode without trusting arbitrary URL input. */
export function workspaceLabelMode(
	raw: string | null | undefined,
	fallback: WorkspaceLabelMode = 'both'
): WorkspaceLabelMode {
	return WORKSPACE_LABEL_MODES.find((mode) => mode === raw) ?? fallback;
}

/** Narrow a query-string drafting standard without trusting arbitrary URL input. */
export function workspaceStandard(
	raw: string | null | undefined,
	fallback: WorkspaceStandard = 'ieee'
): WorkspaceStandard {
	return WORKSPACE_STANDARDS.find((standard) => standard === raw) ?? fallback;
}

/** Share the editable input, including invalid drafts, rather than a stale conversion. */
export function playgroundJsonHref(version: string, text: string): string {
	return '/playground/' + version + '?' + studioQuery({ json: text });
}
