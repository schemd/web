/** Where things stand on a compiled drawing: straight pieces of wire, frames and value tags. */
import type { Box, OpenLab } from '../open.ts';

export interface Piece {
	readonly x: number;
	readonly y: number;
	readonly length: number;
	readonly flat: boolean;
}

/** The straight pieces of a routed path. Bridges are curves, so they only move the pen. */
export function pieces(d: string): Piece[] {
	const found: Piece[] = [];
	let [x, y] = [0, 0];
	for (const [, letter, rest] of d.matchAll(/([MLHVCQA])([^MLHVCQA]*)/g)) {
		const numbers = (rest!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
		const [a, b] =
			letter === 'H'
				? [numbers.at(-1)!, y]
				: letter === 'V'
					? [x, numbers.at(-1)!]
					: numbers.slice(-2);
		if (a === undefined || b === undefined) continue;
		if (letter !== 'M' && letter !== 'C' && letter !== 'Q' && letter !== 'A')
			found.push({
				x: (x + a) / 2,
				y: (y + b) / 2,
				length: Math.abs(a - x) + Math.abs(b - y),
				flat: Math.abs(b - y) < 0.5
			});
		[x, y] = [a, b];
	}
	return found;
}

export const grow = (box: Box, by: number): Box => ({
	x: box.x - by,
	y: box.y - by,
	width: box.width + 2 * by,
	height: box.height + 2 * by
});
export const around = (boxes: readonly Box[]): Box | undefined => {
	if (!boxes.length) return undefined;
	const x = Math.min(...boxes.map((box) => box.x));
	const y = Math.min(...boxes.map((box) => box.y));
	return {
		x,
		y,
		width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
		height: Math.max(...boxes.map((box) => box.y + box.height)) - y
	};
};
export const meet = (a: Box, b: Box) =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The frame of each section, from the parts declared under its heading. */
export const frames = (lab: OpenLab) =>
	lab.sections.flatMap((section) => {
		const parts = lab.parts.filter((part) => section.parts.includes(part.id));
		const box = around(parts.map((part) => part.around));
		/* Junctions and ports alone are a wire, and a frame around a wire would hold half the sheet. */
		const drawn = parts.some((part) => part.kind !== 'junction' && part.kind !== 'port');
		return box ? [{ name: section.name, box: grow(box, 10), drawn }] : [];
	});

export interface Tag {
	readonly key: string;
	readonly text: string;
	readonly box: Box;
}
/**
 * Give each net a place for its value beside its longest free piece of wire. A net with no free
 * place gets no tag: its value is still in the strip and beside the source.
 */
export function placeTags(
	nets: readonly {
		readonly key: string;
		readonly text: string;
		readonly paths: readonly string[];
	}[],
	busy: readonly Box[],
	view: Box,
	size: number
): Tag[] {
	const taken = [...busy];
	return nets.flatMap(({ key, text, paths }) => {
		if (!text) return [];
		const width = (text.length * 0.6 + 0.8) * size;
		const height = size * 1.35;
		const spots = paths
			.flatMap(pieces)
			.filter((piece) => piece.length > size)
			.sort((a, b) => Number(b.flat) - Number(a.flat) || b.length - a.length);
		for (const { x, y, flat } of spots) {
			const box = flat
				? { x: x - width / 2, y: y - height - size * 0.3, width, height }
				: { x: x + size * 0.4, y: y - height / 2, width, height };
			if (
				box.x < view.x ||
				box.y < view.y ||
				box.x + width > view.x + view.width ||
				box.y + height > view.y + view.height ||
				taken.some((other) => meet(other, box))
			)
				continue;
			taken.push(box);
			return [{ key, text, box }];
		}
		return [];
	});
}
