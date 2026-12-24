/** What this browser remembers of each lab. Nothing here is ever sent. */
import { SvelteMap } from 'svelte/reactivity';

export interface Note {
	readonly source: string;
	/** The lines that differ from the lab's own source. */
	readonly changes: readonly string[];
	readonly values: readonly (number | undefined)[];
}
interface Saved {
	source?: string;
	notes: Note[];
	steps: number[];
	found: number[];
}
const KEY = 'schemd:labs';
/** Circuits from links that are remembered. The oldest gives way to a new one. */
const LINKS = 12;

/** What this browser remembers of every lab. Nothing here is ever sent anywhere. */
export class LabMemory {
	readonly labs = new SvelteMap<string, Saved>();
	constructor() {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			if (typeof stored !== 'object' || !stored) return;
			for (const [id, value] of Object.entries(stored)) {
				const saved = value as Partial<Saved> | null;
				this.labs.set(id, {
					...(typeof saved?.source === 'string' ? { source: saved.source } : {}),
					notes: Array.isArray(saved?.notes) ? saved.notes : [],
					steps: Array.isArray(saved?.steps) ? saved.steps : [],
					found: Array.isArray(saved?.found) ? saved.found : []
				});
			}
		} catch {
			/* Storage is off or holds something else. The lab works without it. */
		}
	}
	of(id: string): Saved {
		return this.labs.get(id) ?? { notes: [], steps: [], found: [] };
	}
	keep(id: string, change: Partial<Saved>): void {
		const next = { ...this.of(id), ...change };
		this.labs.delete(id);
		if (next.source !== undefined || next.notes.length || next.steps.length || next.found.length)
			this.labs.set(id, next);
		const links = [...this.labs.keys()].filter((key) => key.startsWith('link:'));
		for (const old of links.slice(0, -LINKS)) this.labs.delete(old);
		try {
			localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(this.labs)));
		} catch {
			/* A full or closed store loses the memory, not the lab. */
		}
	}
}
