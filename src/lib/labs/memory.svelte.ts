import { SvelteMap } from 'svelte/reactivity';

export interface Note {
	readonly source: string;
	/** The lines that differ from the lab's own source. */
	readonly changes: readonly string[];
	readonly values: readonly (number | undefined)[];
}
interface Saved {
	source?: string;
	/** When it was last stored, in milliseconds. */
	at?: number;
	notes: Note[];
	steps: number[];
	found: number[];
}
/** Each lab has an entry of its own, so two tabs with different labs never write over each other. */
const KEY = 'schemd:lab:';
/** Circuits from links that are remembered. The oldest gives way to a new one. */
const LINKS = 12;

const nothing = (): Saved => ({ notes: [], steps: [], found: [] });
function parse(text: string | null): Saved {
	if (text === null) return nothing();
	try {
		const saved = JSON.parse(text) as Partial<Saved> | null;
		return {
			...(typeof saved?.source === 'string' ? { source: saved.source } : {}),
			...(typeof saved?.at === 'number' ? { at: saved.at } : {}),
			notes: Array.isArray(saved?.notes) ? saved.notes : [],
			steps: Array.isArray(saved?.steps) ? saved.steps : [],
			found: Array.isArray(saved?.found) ? saved.found : []
		};
	} catch {
		return nothing();
	}
}

/** What this browser remembers of every lab. Nothing here is ever sent anywhere. */
export class LabMemory {
	readonly labs = new SvelteMap<string, Saved>();
	/** Labs that could not be stored. Only this page knows them. */
	#loose: readonly string[] = [];
	constructor() {
		try {
			for (const key of Object.keys(localStorage))
				if (key.startsWith(KEY))
					this.labs.set(key.slice(KEY.length), parse(localStorage.getItem(key)));
		} catch {
			/* Storage is off. The lab works without it. */
		}
	}
	of(id: string): Saved {
		return this.labs.get(id) ?? nothing();
	}
	/** Change one lab. The change starts from what is stored now, which another tab may have written. */
	keep(id: string, change: (old: Saved) => Partial<Saved>): void {
		let old = this.of(id);
		try {
			if (!this.#loose.includes(id)) old = parse(localStorage.getItem(KEY + id));
		} catch {
			/* The copy in this page is all there is. */
		}
		const next: Saved = { ...old, ...change(old), at: Date.now() };
		const empty =
			next.source === undefined && !next.notes.length && !next.steps.length && !next.found.length;
		if (empty) this.labs.delete(id);
		else this.labs.set(id, next);
		try {
			if (empty) localStorage.removeItem(KEY + id);
			else localStorage.setItem(KEY + id, JSON.stringify(next));
			this.#loose = this.#loose.filter((own) => own !== id);
			if (id.startsWith('link:')) this.#thin();
		} catch {
			/* A full or closed store loses the memory, not the lab. */
			this.#loose = [...this.#loose, id];
		}
	}
	#thin(): void {
		const links = [...this.labs].filter(([id]) => id.startsWith('link:'));
		links.sort(([, one], [, other]) => (other.at ?? 0) - (one.at ?? 0));
		for (const [id] of links.slice(LINKS)) {
			this.labs.delete(id);
			localStorage.removeItem(KEY + id);
		}
	}
	/** Show what other tabs store while this page is open. Returns how to stop. */
	listen(): () => void {
		const hear = ({ key, newValue }: StorageEvent) => {
			if (key === null) this.labs.clear();
			else if (key.startsWith(KEY)) {
				if (newValue === null) this.labs.delete(key.slice(KEY.length));
				else this.labs.set(key.slice(KEY.length), parse(newValue));
			}
		};
		addEventListener('storage', hear);
		return () => removeEventListener('storage', hear);
	}
}
