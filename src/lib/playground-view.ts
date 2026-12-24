/**
 * What this tab was looking at: the draft in another format, the document it
 * began from, and the net being followed. It is kept beside the recovery draft
 * in this browser and is never put in a link.
 */
import type { CompileRequest } from './compile-contract.ts';
import type { RememberedNet } from './continuity/nets.ts';
import { MAX_WORKSPACE_STATE_CHARACTERS, workspaceLabelMode } from './state-uri.ts';
import type { WorkspaceLabelMode } from './state-uri.ts';

/** Every format a draft can be written in. `schemd` is the source itself. */
export const DRAFT_KINDS = ['circuitikz', 'json', 'spice', 'kicad'] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];
export type EditorMode = 'schemd' | DraftKind;
export interface TexDraft {
	readonly tex?: string;
	readonly title?: string;
	readonly strict: boolean;
	readonly labels: WorkspaceLabelMode;
}
export interface PlaygroundView {
	readonly editor: EditorMode;
	readonly json?: string;
	readonly tex?: TexDraft;
	readonly spice?: string;
	readonly kicad?: string;
	/** What to call a circuit whose file carries no title of its own. */
	readonly titles?: Partial<Record<'spice' | 'kicad', string>>;
	/** The workspace each draft was last reviewed against, serialized. */
	readonly bases: Partial<Record<DraftKind, string>>;
	readonly followed: string;
	readonly nets: readonly RememberedNet[];
}

const KEY = 'schemd.playground.view.v1';
export const playgroundViewKey = (draftKey: string) =>
	draftKey.replace(/^schemd\.playground\.draft\.v2/, KEY);

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, limit: number): value is string =>
	typeof value === 'string' && value.length <= limit;
const isCount = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 1_000;

/** Storage can be edited by anything on this origin, so every field is checked again. */
export function parsePlaygroundView(raw: string | null): PlaygroundView | undefined {
	if (!raw || raw.length > MAX_WORKSPACE_STATE_CHARACTERS * 8) return undefined;
	try {
		const value: unknown = JSON.parse(raw);
		if (!isRecord(value)) return undefined;
		const editor = (['schemd', ...DRAFT_KINDS] as const).find((id) => id === value.editor);
		if (!editor) return undefined;
		const tex = isRecord(value.tex) ? value.tex : undefined;
		const bases = isRecord(value.bases) ? value.bases : {};
		const titles = isRecord(value.titles) ? value.titles : {};
		const limit = MAX_WORKSPACE_STATE_CHARACTERS * 2;
		return {
			editor,
			...Object.fromEntries(
				(['json', 'spice', 'kicad'] as const).flatMap((kind) =>
					isText(value[kind], MAX_WORKSPACE_STATE_CHARACTERS) ? [[kind, value[kind]]] : []
				)
			),
			...(tex
				? {
						tex: {
							...(isText(tex.tex, MAX_WORKSPACE_STATE_CHARACTERS) ? { tex: tex.tex } : {}),
							...(isText(tex.title, 512) ? { title: tex.title } : {}),
							strict: tex.strict === true,
							labels: workspaceLabelMode(typeof tex.labels === 'string' ? tex.labels : null)
						}
					}
				: {}),
			titles: Object.fromEntries(
				(['spice', 'kicad'] as const).flatMap((kind) =>
					isText(titles[kind], 512) ? [[kind, titles[kind]]] : []
				)
			),
			bases: Object.fromEntries(
				DRAFT_KINDS.flatMap((kind) => (isText(bases[kind], limit) ? [[kind, bases[kind]]] : []))
			),
			followed: isText(value.followed, 256) ? value.followed : '',
			nets: (Array.isArray(value.nets) ? value.nets : []).slice(0, 512).flatMap((net: unknown) =>
				isRecord(net) &&
				isText(net.key, 256) &&
				isText(net.name, 256) &&
				isCount(net.colour) &&
				net.colour < 10 &&
				isCount(net.stripe) &&
				Array.isArray(net.pins) &&
				net.pins.every((pin) => isText(pin, 256))
					? [
							{
								key: net.key,
								name: net.name,
								colour: net.colour,
								stripe: net.stripe,
								pins: net.pins as string[]
							}
						]
					: []
			)
		};
	} catch {
		return undefined;
	}
}

export function serializePlaygroundView(view: PlaygroundView): string {
	return JSON.stringify({
		...view,
		nets: view.nets.map(({ key, name, colour, stripe, pins }) => ({
			key,
			name,
			colour,
			stripe,
			pins
		}))
	});
}

/** A draft may replace the source only if the source is still the one it was reviewed against. */
export const draftIsStale = (base: string | undefined, workspace: CompileRequest) =>
	base !== undefined && base !== JSON.stringify(workspace);
