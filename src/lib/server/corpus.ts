export type CorpusStatus = 'identical' | 'changed' | 'noop' | 'initial' | 'legacy';
/** Releases that altered emitted SVG bytes for existing valid documents. */
const DRAWING_CHANGE_RELEASES = new Set(['1.7.0', '1.3.1', '1.0.0', '0.4.0', '0.3.3', '0.3.0']);

/** Releases recorded as byte-identical across existing documents when new syntax is omitted. */
const BYTE_IDENTICAL_RELEASES = new Set([
	'1.6.1',
	'1.6.0',
	'1.5.1',
	'1.5.0',
	'1.4.0',
	'1.3.0',
	'1.2.0',
	'1.1.0',
	'1.0.2',
	'0.8.0',
	'0.7.0',
	'0.6.0',
	'0.5.0',
	'0.3.8',
	'0.3.7',
	'0.3.6',
	'0.3.5',
	'0.3.4'
]);

export function classifyCorpus(version: string): CorpusStatus {
	if (version === '1.0.1') return 'noop';
	if (version === '0.1.0') return 'initial';
	if (DRAWING_CHANGE_RELEASES.has(version)) return 'changed';
	if (BYTE_IDENTICAL_RELEASES.has(version)) return 'identical';
	return 'legacy';
}
