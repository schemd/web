import { describe, expect, test } from 'vitest';
import {
	decodeWorkspaceState,
	encodeWorkspaceState,
	MAX_WORKSPACE_STATE_CHARACTERS,
	MAX_WORKSPACE_URL_CHARACTERS,
	playgroundHref,
	playgroundTexHref,
	playgroundJsonHref,
	studioUrl,
	shareableWorkspaceUrl,
	workspaceLabelMode,
	workspaceOutputMode,
	workspaceStandard,
	writeWorkspaceQuery
} from './state-uri';

describe('workspace URI state', () => {
	test('round-trips Unicode, plus signs, rotations, and embedded newlines', () => {
		const source = `amplifier:A "Ω + ψ" at (120,120) #cyan [orientation=down]\nA.v+ -> A.v- #blue`;
		const token = encodeWorkspaceState(source);
		expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(decodeWorkspaceState(token)).toBe(source);
	});

	test('rejects malformed base64 and invalid UTF-8', () => {
		expect(decodeWorkspaceState('%%%')).toBeUndefined();
		expect(decodeWorkspaceState('_w')).toBeUndefined();
		expect(decodeWorkspaceState('A'.repeat(180_000))).toBeUndefined();
	});

	test('enforces the compiler character limit without rejecting valid multibyte source', () => {
		const multibyte = 'ψ'.repeat(70_000);
		expect(decodeWorkspaceState(encodeWorkspaceState(multibyte))).toBe(multibyte);
		expect(
			decodeWorkspaceState(encodeWorkspaceState('x'.repeat(MAX_WORKSPACE_STATE_CHARACTERS + 1)))
		).toBeUndefined();
	});

	test('serializes every state field needed to reproduce a workspace', () => {
		const url = writeWorkspaceQuery(new URL('https://schemd.test/playground/0.3.3'), {
			source: 'port:A "A" at (80,80)',
			width: 560,
			height: 220,
			title: 'Compact CNOT',
			mode: 'embedded-css'
		});
		expect(url.searchParams.get('w')).toBe('560');
		expect(url.searchParams.get('h')).toBe('220');
		expect(url.searchParams.get('t')).toBe('Compact CNOT');
		expect(url.searchParams.get('m')).toBe('embedded-css');
		expect(decodeWorkspaceState(url.searchParams.get('code')!)).toBe('port:A "A" at (80,80)');
	});

	test('rejects unknown output modes from shared URLs', () => {
		expect(workspaceOutputMode('full')).toBe('full');
		expect(workspaceOutputMode('exploit')).toBe('full');
	});

	test('refuses brittle mega-URLs without weakening the local editor limit', () => {
		const base = new URL('https://schemd.test/playground/0.4.0?keep=1');
		const state = {
			source: 'x'.repeat(MAX_WORKSPACE_URL_CHARACTERS),
			width: 760,
			height: 440,
			title: 'Large local model',
			mode: 'full' as const
		};
		expect(shareableWorkspaceUrl(base, state)).toBeUndefined();
		expect(base.searchParams.get('keep')).toBe('1');
		expect(decodeWorkspaceState(encodeWorkspaceState(state.source))).toBe(state.source);
	});

	test('replaces stale workspace fields before applying the URL budget', () => {
		const base = new URL('https://schemd.test/playground/0.4.0?keep=1');
		base.searchParams.set('code', 'x'.repeat(MAX_WORKSPACE_URL_CHARACTERS));
		const shared = shareableWorkspaceUrl(base, {
			source: 'port:A "A" at (80,80)',
			width: 560,
			height: 220,
			title: 'Small replacement',
			mode: 'full'
		});
		expect(shared).toBeDefined();
		expect(shared?.searchParams.get('keep')).toBe('1');
		expect(decodeWorkspaceState(shared!.searchParams.get('code')!)).toBe('port:A "A" at (80,80)');
		expect(base.searchParams.get('code')).toHaveLength(MAX_WORKSPACE_URL_CHARACTERS);
	});

	test('encodes autoBounds and label visibility modes cleanly', () => {
		const url = writeWorkspaceQuery(new URL('https://schemd.test/playground/1.6.1?h=440'), {
			source: 'port:O5 "Z" at (800, 150) #emerald',
			width: 760,
			height: 440,
			autoBounds: true,
			labels: 'value',
			title: 'Auto sheet',
			mode: 'full'
		});
		expect(url.searchParams.get('w')).toBe('auto');
		expect(url.searchParams.get('h')).toBeNull();
		expect(url.searchParams.get('l')).toBe('value');
		expect(workspaceLabelMode('id')).toBe('id');
		expect(workspaceLabelMode('invalid')).toBe('both');

		const fixedHref = playgroundHref('1.6.1', {
			source: 'port:O5 "Z" at (800, 150) #emerald',
			bounds: { width: 900, height: 340 },
			title: 'Rotated math',
			labels: 'none'
		});
		expect(fixedHref).toContain('/playground/1.6.1?');
		const parsed = new URL(fixedHref, 'https://schemd.test');
		expect(parsed.searchParams.get('w')).toBe('900');
		expect(parsed.searchParams.get('h')).toBe('340');
		expect(parsed.searchParams.get('t')).toBe('Rotated math');
		expect(parsed.searchParams.get('l')).toBe('none');

		const autoHref = playgroundHref('1.6.1', {
			source: 'port:O5 "Z" at (800, 150) #emerald',
			bounds: 'auto',
			labels: 'both'
		});
		const parsedAuto = new URL(autoHref, 'https://schemd.test');
		expect(parsedAuto.searchParams.get('w')).toBe('auto');
		expect(parsedAuto.searchParams.get('h')).toBeNull();
		expect(parsedAuto.searchParams.get('l')).toBeNull();
	});

	test('encodes and validates IEEE/IEC drawing standards cleanly', () => {
		expect(workspaceStandard('iec')).toBe('iec');
		expect(workspaceStandard('ieee')).toBe('ieee');
		expect(workspaceStandard('din')).toBe('ieee');
		expect(workspaceStandard(null)).toBe('ieee');

		const iecUrl = writeWorkspaceQuery(new URL('https://schemd.test/playground/1.7.0'), {
			source: 'resistor:R1 "10 k\\Omega" at (140, 100) #amber',
			width: 760,
			height: 440,
			autoBounds: true,
			standard: 'iec',
			title: 'IEC stage',
			mode: 'full'
		});
		expect(iecUrl.searchParams.get('s')).toBe('iec');

		const ieeeReset = writeWorkspaceQuery(iecUrl, {
			source: 'resistor:R1 "10 k\\Omega" at (140, 100) #amber',
			width: 760,
			height: 440,
			autoBounds: true,
			standard: 'ieee',
			title: 'IEEE stage',
			mode: 'full'
		});
		expect(ieeeReset.searchParams.get('s')).toBeNull();

		const href = playgroundHref('1.7.0', {
			source: 'resistor:R1 "10 k\\Omega" at (140, 100) #amber',
			bounds: 'auto',
			standard: 'iec'
		});
		const parsed = new URL(href, 'https://schemd.test');
		expect(parsed.searchParams.get('s')).toBe('iec');
	});

	test('encodes CircuiTikZ Studio deep links via playgroundTexHref', () => {
		const tex = String.raw`\begin{circuitikz}\draw (0,0) to[R=100] (2,0);\end{circuitikz}`;
		const href = playgroundTexHref('1.7.1', {
			tex,
			title: 'Resistor test',
			labels: 'value',
			strict: true
		});
		const parsed = new URL(href, 'https://schemd.test');
		expect(parsed.pathname).toBe('/playground/1.7.1');
		expect(decodeWorkspaceState(parsed.searchParams.get('tex')!)).toBe(tex);
		expect(parsed.searchParams.get('t')).toBe('Resistor test');
		expect(parsed.searchParams.get('l')).toBe('value');
		expect(parsed.searchParams.get('strict')).toBe('1');

		const minimal = new URL(playgroundTexHref('1.7.1', { tex }), 'https://schemd.test');
		expect(minimal.searchParams.get('strict')).toBeNull();
		expect(minimal.searchParams.has('l')).toBe(false);
		expect(minimal.searchParams.get('t')).toBeNull();
	});
});

test('shared inputs preserve Unicode and broken drafts, then shed import options on adoption', () => {
	const json = '{"label":"µΩ",';
	const base = new URL(playgroundJsonHref('1.7.1', json), 'https://schemd.test');
	expect(decodeWorkspaceState(base.searchParams.get('json')!)).toBe(json);
	const tex = new URL(studioUrl(base, { tex: 'Ω', title: 'Gate', strict: true }, 'default')!);
	expect(tex.searchParams.has('json')).toBe(false);
	expect(tex.searchParams.get('strict')).toBe('1');
	expect(tex.searchParams.get('m')).toBe('default');
	const adopted = shareableWorkspaceUrl(tex, {
		source: 'R',
		width: 600,
		height: 220,
		title: 'Adopted',
		mode: 'full'
	})!;
	expect([...adopted.searchParams.keys()]).toEqual(['code', 'w', 'h', 't', 'm']);
	expect(
		studioUrl(base, { json: 'Ω'.repeat(MAX_WORKSPACE_URL_CHARACTERS) }, 'full')
	).toBeUndefined();
});
