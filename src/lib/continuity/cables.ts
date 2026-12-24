/** Paths for the overlay that joins a followed net to the lines that mention it. */
export type Point = readonly [x: number, y: number];

/** A polyline with rounded corners. */
export function cablePath(points: readonly Point[], radius = 7): string {
	const [first, ...others] = points;
	if (!first) return '';
	let d = `M${first[0]} ${first[1]}`;
	others.forEach((point, index) => {
		const from = points[index]!;
		const to = others[index + 1];
		if (!to) {
			d += `L${point[0]} ${point[1]}`;
			return;
		}
		const lead = Math.hypot(point[0] - from[0], point[1] - from[1]);
		const tail = Math.hypot(to[0] - point[0], to[1] - point[1]);
		const r = Math.min(radius, lead / 2, tail / 2);
		if (r < 0.5) {
			d += `L${point[0]} ${point[1]}`;
			return;
		}
		const at = (end: Point, length: number): Point => [
			point[0] + ((end[0] - point[0]) * r) / length,
			point[1] + ((end[1] - point[1]) * r) / length
		];
		const [a, b] = [at(from, lead), at(to, tail)];
		d += `L${a[0]} ${a[1]}Q${point[0]} ${point[1]} ${b[0]} ${b[1]}`;
	});
	return d;
}

export type CableMode = 'focus' | 'continuity' | 'clean';
export const CABLE_MODES: readonly CableMode[] = ['focus', 'continuity', 'clean'];
/** Past this many, paths hide more than they show. */
export const CABLE_LIMIT = 12;

/** Which nets get a path: the followed one, all of them, or only the one pointed at. */
export function cabledNets(
	mode: CableMode,
	keys: readonly string[],
	followed: string,
	hovered: string
): string[] {
	const shown = new Set<string>();
	if (mode === 'continuity') keys.slice(0, CABLE_LIMIT).forEach((key) => shown.add(key));
	if (mode !== 'clean' && followed) shown.add(followed);
	if (hovered) shown.add(hovered);
	return keys.filter((key) => shown.has(key));
}

export interface CableEnd {
	readonly x: number;
	readonly y: number;
}

/**
 * One tree from a net's terminal to every line that mentions it: out to its own
 * lane, along the lane, and off to each line.
 */
export function cableTree(start: Point, lane: number, ends: readonly CableEnd[]): string {
	if (!ends.length) return '';
	const [first] = ends;
	const top = ends.reduce((a, b) => (b.y < a.y ? b : a), first!);
	const bottom = ends.reduce((a, b) => (b.y > a.y ? b : a), first!);
	const reach = new Set<CableEnd>();
	let d = '';
	for (const end of [top, bottom]) {
		if (reach.has(end)) continue;
		reach.add(end);
		d += cablePath([start, [lane, start[1]], [lane, end.y], [end.x, end.y]]);
	}
	for (const end of ends) if (!reach.has(end)) d += `M${lane} ${end.y}H${end.x}`;
	return d;
}

/** Order lanes so that neighbouring trees cross each other as little as possible. */
export function laneOrder(starts: readonly number[], ends: readonly (readonly number[])[]) {
	const order = starts.map((_, index) => index).filter((index) => ends[index]!.length > 0);
	const span = starts.map((y, index) => [
		Math.min(y, ...ends[index]!),
		Math.max(y, ...ends[index]!)
	]);
	const crossings = (a: number, b: number) =>
		Number(span[a]![0]! < starts[b]! && starts[b]! < span[a]![1]!) +
		ends[a]!.filter((y) => span[b]![0]! < y && y < span[b]![1]!).length;
	for (let pass = 0; pass < order.length; pass += 1) {
		let moved = false;
		for (let i = 0; i + 1 < order.length; i += 1)
			if (crossings(order[i + 1]!, order[i]!) < crossings(order[i]!, order[i + 1]!)) {
				[order[i], order[i + 1]] = [order[i + 1]!, order[i]!];
				moved = true;
			}
		if (!moved) break;
	}
	return order;
}
