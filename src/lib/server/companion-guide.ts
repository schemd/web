/**
 * The two Rust guides about files from other tools. The project they show runs as it is, and the
 * files beside it were made by the same crates.
 */
import { circuit } from '../circuits.ts';
import { encodeWorkspaceState, playgroundHref } from '../state-uri.ts';
import { rust, type Guide } from './rust-guide.ts';
import { drawing } from '../packages/run.ts';
import { convert, specimen, specimenView } from './packages.ts';
import { WEBSITE_CORE_VERSION } from './registry.ts';
import module from '../convert/module.json';

const versions = module.crates;
const manifest = (crate: 'schemd-kicad' | 'schemd-spice') => `[package]
name = "schemd-example"
version = "0.1.0"
edition = "2024"

[dependencies]
schemd-core = "=${rust.version}"
${crate} = "=${versions[crate]}"
`;

const KICAD_IN = `use schemd_kicad::{ImportOptions, export_kicad_netlist, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("board.kicad_sch")?;
    let board = import_kicad_sch(&sheet, &ImportOptions::default())?;
    for warning in &board.warnings {
        eprintln!("{warning}");
    }
    std::fs::write("diagram.schemd", &board.dsl)?;
    std::fs::write("diagram.net", export_kicad_netlist(&board.dsl)?)?;
    Ok(())
}
`;
const KICAD_OUT = `use schemd_kicad::export_kicad_netlist;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = std::fs::read_to_string("diagram.schemd")?;
    std::fs::write("diagram.net", export_kicad_netlist(&source)?)?;
    Ok(())
}
`;
const SPICE_IN = `use schemd_spice::{ExportOptions, ImportOptions, export_source, import_spice};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let deck = std::fs::read_to_string("input.cir")?;
    let circuit = import_spice(&deck, &ImportOptions::default())?;
    for warning in &circuit.warnings {
        eprintln!("{warning}");
    }
    std::fs::write("diagram.schemd", &circuit.dsl)?;
    let options = ExportOptions { strict: true, ..ExportOptions::default() };
    std::fs::write("diagram.cir", export_source(&circuit.dsl, &options)?.netlist)?;
    Ok(())
}
`;
const SPICE_OUT = `use schemd_spice::{ExportOptions, export_source};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = std::fs::read_to_string("diagram.schemd")?;
    let options = ExportOptions { strict: true, ..ExportOptions::default() };
    std::fs::write("diagram.cir", export_source(&source, &options)?.netlist)?;
    Ok(())
}
`;

const GUIDES = {
	kicad: {
		crate: 'schemd-kicad',
		circuits: ['board', 'divider', 'bridge', 'rc', 'sallen-key'],
		arrives: 'board.kicad_sch',
		leaves: 'diagram.net',
		main: [KICAD_IN, KICAD_OUT]
	},
	spice: {
		crate: 'schemd-spice',
		circuits: ['ladder', 'divider', 'rc', 'rl', 'sallen-key'],
		arrives: 'input.cir',
		leaves: 'diagram.cir',
		main: [SPICE_IN, SPICE_OUT]
	}
} as const;
export type CompanionTopic = keyof typeof GUIDES;
export const isCompanion = (topic: string): topic is CompanionTopic => Object.hasOwn(GUIDES, topic);

export async function companionGuide(
	base: Guide,
	topic: CompanionTopic,
	id: string | null
): Promise<Guide> {
	const { crate, circuits, arrives, leaves, main } = GUIDES[topic];
	const chosen = circuit(circuits.find((item) => item === id) ?? circuits[0])!;
	const { prepared, drawing: placed } = await specimen(chosen);
	const { fence, text, from } = prepared;
	const imported = from === topic;
	/* The site gives an imported netlist positions with @schemd/layout. The crate alone does not,
	   and this page shows what the crate writes. */
	const own = topic === 'spice' && imported;
	const source = own ? (await convert())('from-spice', text).text.trimEnd() : prepared.source;
	const shown = own ? await drawing({ source, fence }, 'guide') : placed;
	const written = await specimenView(chosen, topic);
	const play = imported
		? `/playground/${WEBSITE_CORE_VERSION}?${topic}=${encodeWorkspaceState(text)}`
		: playgroundHref(WEBSITE_CORE_VERSION, { source, ...fence });
	return {
		...base,
		files: {
			...(imported ? { [arrives]: text } : {}),
			'diagram.schemd': source,
			[leaves]: written.text,
			'src/main.rs': main[imported ? 0 : 1],
			'Cargo.toml': manifest(crate)
		},
		example: {
			id: chosen.id,
			title: chosen.title,
			bounds: fence.bounds,
			labels: fence.labels,
			standard: fence.standard,
			svg: shown.svg,
			nets: [...shown.nets],
			wires: [...shown.wires]
		},
		nodes: written.nodes,
		check: written.check,
		snippet: `cargo add schemd-core@=${rust.version} ${crate}@=${versions[crate]}`,
		examples: circuits.map((item) => ({ id: item, title: circuit(item)!.title })),
		play
	};
}
