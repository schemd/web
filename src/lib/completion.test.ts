import { describe, expect, it } from 'vitest';
import { SCHEMATIC_ANNOTATION_SCHEMA } from '@schemd/core/schema';
import { completionAt, completionInsertion, type CompletionVocabulary } from './completion';

const vocabulary: CompletionVocabulary = {
	kinds: ['resistor', 'capacitor', 'source', 'switch', 'junction', 'ground'],
	colors: ['amber', 'blue', 'cyan', 'emerald', 'purple', 'slate'],
	orientations: ['right', 'down', 'left', 'up']
};

const at = (source: string) => completionAt(source, source.length, vocabulary);

/* The shape the playground builds from `@schemd/core/schema` and the last compile. */
const schema: CompletionVocabulary = {
	...vocabulary,
	options: {
		resistor: [
			{ name: 'type', values: ['fixed', 'variable', 'thermistor'] },
			{ name: 'orientation', values: ['right', 'down', 'left', 'up'] }
		],
		mux: [
			{ name: 'type', values: ['mux', 'demux'] },
			{ name: 'inputs', values: [] }
		]
	},
	ports: { R1: ['in', 'out'], U1: ['in1', 'in2', 'out1', 'select', 'enable'] }
};
const atSchema = (source: string) => completionAt(source, source.length, schema);

describe('completionAt', () => {
	it('completes a component kind at the head of a line', () => {
		expect(at('res')?.items).toEqual(['resistor']);
		expect(at('s')?.items).toEqual(['source', 'switch']);
		expect(at('resistor:R1 "R" at (10,10)\nca')?.items).toEqual(['capacitor']);
	});

	it('replaces only the typed prefix', () => {
		const context = at('resistor:R1 "R" at (10,10)\nca');
		expect(context?.from).toBe('resistor:R1 "R" at (10,10)\n'.length);
		expect(context?.to).toBe('resistor:R1 "R" at (10,10)\nca'.length);
	});

	it('completes semantic colours after #', () => {
		expect(at('resistor:R1 "R" at (10,10) #')?.items).toEqual(vocabulary.colors.slice(0, 6));
		expect(at('resistor:R1 "R" at (10,10) #a')?.items).toEqual(['amber']);
		expect(at('VIN.out -> R1.in #c')?.kind).toBe('color');
	});

	it('completes orientations inside an option block', () => {
		expect(at('capacitor:C1 "C" at (10,10) [orientation=')?.items).toEqual(vocabulary.orientations);
		expect(at('capacitor:C1 "C" at (10,10) [orientation=d')?.items).toEqual(['down']);
	});

	it('stays quiet where nothing can be completed', () => {
		expect(at('resistor:R1 "R" at (10,')).toBeUndefined(); // coordinates
		expect(at('// a comment about res')).toBeUndefined(); // comments
		expect(at('resistor:R1 "a res')).toBeUndefined(); // inside a label
		expect(at('resistor:R1 "R" at (10,10) #zzz')).toBeUndefined(); // no match
		expect(at('')).toBeUndefined(); // empty line offers the whole vocabulary — too noisy
	});

	it('suppresses a list whose only entry is already typed', () => {
		expect(at('resistor')).toBeUndefined();
		expect(at('resistor:R1 "R" at (10,10) #amber')).toBeUndefined();
	});

	it('is case-insensitive but preserves canonical spelling', () => {
		expect(at('RES')?.items).toEqual(['resistor']);
	});

	it('resolves against the caret, not the end of the document', () => {
		const source = 'res\nresistor:R2 "R" at (10,10) #amber';
		expect(completionAt(source, 3, vocabulary)?.items).toEqual(['resistor']);
	});

	it('rejects an out-of-range caret', () => {
		expect(completionAt('res', 99, vocabulary)).toBeUndefined();
		expect(completionAt('res', -1, vocabulary)).toBeUndefined();
	});
});

describe('completionInsertion', () => {
	it('carries the separator a declaration needs', () => {
		expect(completionInsertion('resistor', 'kind')).toBe('resistor:');
		expect(completionInsertion('amber', 'color')).toBe('amber');
		expect(completionInsertion('down', 'orientation')).toBe('down');
	});
});

describe('completion from the component schema', () => {
	it('offers only the options the declared kind accepts', () => {
		expect(atSchema('resistor:R1 "R" at (10,10) [')?.items).toEqual(['type', 'orientation']);
		expect(atSchema('mux:U1 at (10,10) [i')?.items).toEqual(['inputs']);
		expect(atSchema('mux:U1 at (10,10) [i')?.kind).toBe('option');
	});

	it('leaves out an option already written', () => {
		expect(atSchema('resistor:R1 "R" at (10,10) [type=fixed ')?.items).toEqual(['orientation']);
	});

	it('offers an enum option its values', () => {
		expect(atSchema('resistor:R1 "R" at (10,10) [type=')?.items).toEqual([
			'fixed',
			'variable',
			'thermistor'
		]);
		expect(atSchema('resistor:R1 "R" at (10,10) [type=th')?.items).toEqual(['thermistor']);
		expect(atSchema('mux:U1 at (10,10) [type=de')?.kind).toBe('value');
	});

	it('offers the real ports of a declared part', () => {
		expect(atSchema('R1.')?.items).toEqual(['in', 'out']);
		expect(atSchema('R1.out -> U1.s')?.items).toEqual(['select']);
		expect(atSchema('R1.out -> U1.s')?.kind).toBe('port');
		expect(atSchema('ZZ.')).toBeUndefined();
	});

	it('inserts an option with its equals sign', () => {
		expect(completionInsertion('type', 'option')).toBe('type=');
		expect(completionInsertion('select', 'port')).toBe('select');
	});
});

describe('completion of voltage and current references', () => {
	it('starts a reference and continues it with the word it needs', () => {
		expect(atSchema('vol')).toMatchObject({ items: ['voltage'], kind: 'word' });
		expect(atSchema('cur')?.items).toEqual(['current']);
		expect(atSchema('voltage ')?.items).toEqual(['across']);
		expect(atSchema('voltage "V_1" ac')).toMatchObject({ items: ['across'], from: 14, to: 16 });
		expect(atSchema('  current "I" ')?.items).toEqual(['along']);
		expect(atSchema('voltage "a')).toBeUndefined();
		expect(completionInsertion('across', 'word')).toBe('across ');
	});
	it('offers real terminals, colours and the options of each quantity', () => {
		expect(atSchema('voltage "V" across R1.')?.items).toEqual(['in', 'out']);
		expect(atSchema('current along R1.out -> U1.s')?.items).toEqual(['select']);
		expect(atSchema('voltage across R1.in -> R1.out #am')?.items).toEqual(['amber']);
		expect(atSchema('voltage across R1.in -> R1.out [')?.items).toEqual(['side', 'style']);
		expect(atSchema('current along R1.in -> R1.out [side=top ')?.items).toEqual(['pos']);
		expect(atSchema('current along R1.in -> R1.out [pos=')?.items).toEqual([
			'before',
			'mid',
			'after'
		]);
	});
	it('offers exactly what the installed compiler accepts', () => {
		const { sides, styles, positions } = SCHEMATIC_ANNOTATION_SCHEMA;
		const values = (line: string) => atSchema(line)?.items;
		expect(values('voltage across A.a -> A.b [side=')).toEqual(sides);
		expect(values('voltage across A.a -> A.b [style=')).toEqual(styles);
		expect(values('current along A.a -> A.b [pos=')).toEqual(positions);
	});
});

describe('completion regressions', () => {
	it('ignores inherited keys while accepting real IDs', () => {
		expect(atSchema('constructor.')).toBeUndefined();
		expect(atSchema('toString.')).toBeUndefined();
		expect(atSchema('constructor:C1 [')).toBeUndefined();
		expect(atSchema('  R1.')?.items).toEqual(['in', 'out']);
	});
	it('continues after quoted option values, including escaped quotes', () => {
		const vocab = {
			...schema,
			options: {
				ic: [
					{ name: 'left', values: [] },
					{ name: 'right', values: [] }
				]
			}
		};
		const source = 'ic:U1 [left="IN1,IN2" ri';
		expect(completionAt(source, source.length, vocab)?.items).toEqual(['right']);
		const escaped = 'ic:U1 "label \\"quoted\\"" [left="IN1" ri';
		expect(completionAt(escaped, escaped.length, vocab)?.items).toEqual(['right']);
		expect(completionAt('ic:U1 [left="ri', 15, vocab)).toBeUndefined();
	});
});
