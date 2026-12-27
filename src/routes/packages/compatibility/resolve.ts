export interface Dependency {
	name: string;
	range: string;
	optional: boolean;
	/** Cargo installs it. It only matters here when a version of it is also chosen. */
	automatic?: boolean;
	accepts: string[];
}
export interface Choice {
	name: string;
	slug: string;
	latest?: string;
	releases: { version: string; peers: Dependency[] }[];
}
export type Pins = Record<string, string>;

export function resolve(packages: Choice[], pins: Pins) {
	const selected = new Map<string, string>();
	const queue = packages.filter((pkg) => pkg.releases.some((r) => r.version === pins[pkg.name]));
	for (const pkg of queue) selected.set(pkg.name, pins[pkg.name]!);
	const checks: (Dependency & { owner: string })[] = [];
	for (const pkg of queue) {
		const version = selected.get(pkg.name);
		const release = pkg.releases.find((r) => r.version === version);
		for (const peer of release?.peers ?? []) {
			const target = packages.find((p) => p.name === peer.name);
			if (!selected.has(peer.name) && target?.latest && !peer.optional) {
				const preferred = peer.accepts.includes(target.latest)
					? target.latest
					: (peer.accepts[0] ?? target.latest);
				selected.set(peer.name, preferred);
				queue.push(target);
			}
			checks.push({ owner: pkg.name, ...peer });
		}
	}
	const conflicts = checks.filter((c) => {
		const version = selected.get(c.name);
		return version ? !c.accepts.includes(version) : !c.optional;
	});
	const repairs = new Map<string, string>();
	for (const conflict of conflicts) {
		const match = conflict.accepts.find((v) =>
			checks.every((c) => c.name !== conflict.name || c.accepts.includes(v))
		);
		if (match) repairs.set(conflict.name, match);
		const ownerPkg = packages.find((p) => p.name === conflict.owner);
		const targetVer = selected.get(conflict.name);
		if (ownerPkg && targetVer && !repairs.has(conflict.owner)) {
			const ownerMatch = ownerPkg.releases.find((r) => {
				if (r.version === selected.get(conflict.owner)) return false;
				return r.peers.every((p) => {
					const v = p.name === conflict.name ? targetVer : selected.get(p.name);
					return v ? p.accepts.includes(v) : p.optional;
				});
			});
			if (ownerMatch) repairs.set(conflict.owner, ownerMatch.version);
		}
	}
	const specs = packages
		.filter((p) => selected.has(p.name))
		.map((p) => p.name + '@' + selected.get(p.name));
	return { selected, checks, conflicts, repairs, specs };
}
