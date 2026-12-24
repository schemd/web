/** Which net a reader follows, and which one the pointer is on, for one circuit on a page. */
import { firstNet, linesByNet, netMarks, type TracedNet } from './nets.ts';

export class Follow {
	#nets: () => readonly TracedNet[];
	/** Undefined until the reader chooses. An empty string means they chose to follow none. */
	picked = $state<string>();
	hovered = $state('');
	followed = $derived.by(() =>
		this.picked === '' || this.nets.some((net) => net.key === this.picked)
			? this.picked!
			: (firstNet(this.nets)?.key ?? '')
	);
	/* Pointing at the net you follow is one net, not two. */
	active = $derived(
		[this.followed, this.hovered].filter((key, index, keys) => key && keys.indexOf(key) === index)
	);
	net = $derived.by(() => this.nets.find((item) => item.key === this.followed));

	constructor(nets: () => readonly TracedNet[]) {
		this.#nets = nets;
	}
	get nets(): readonly TracedNet[] {
		return this.#nets();
	}
	/** Follow a net, or stop following it when it is already the one. */
	toggle = (key: string): void => {
		if (key) this.picked = key === this.followed ? '' : key;
	};
	onLine(lines: ReadonlyMap<string, readonly number[]>, line: number | undefined): string {
		if (line === undefined) return '';
		return this.nets.find((net) => lines.get(net.key)?.includes(line))?.key ?? '';
	}
	marks(lines: ReadonlyMap<string, readonly number[]>) {
		return netMarks(lines, this.nets, this.active);
	}
}

/** Lines per net for a text, with the names a SPICE deck gives them when it is one. */
export const linesOf = (
	text: string,
	nets: readonly TracedNet[],
	nodes?: readonly (readonly [string, string])[]
	/* Built and read here once, never changed. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
) => linesByNet(text, nets, new Map(nodes));
