//! schemd-spice and schemd-kicad behind one import-free browser module.
//!
//! Call `input(len)`, write UTF-8 there, then `run(operation, flags)`. The reply is a run of
//! strings, each with a little-endian u32 length before it: the output, its details, then
//! warnings. An error leaves the output empty and puts its message in the details.
use schemd_core::{Compiler, Limits, Options};
use schemd_kicad::LayoutMode;
use schemd_spice::SpiceDialect;
use std::cell::RefCell;

const MAX_INPUT: u32 = 262_144;
const MAX_OUTPUT: usize = 2_000_000;
const MAX_WARNINGS: usize = 32;

const SPICE_EXPORT: u32 = 0;
const SPICE_IMPORT: u32 = 1;
const KICAD_IMPORT: u32 = 2;
const KICAD_EXPORT: u32 = 3;

const STRICT: u32 = 1;
/// SPICE export: leave model cards out.
const BARE: u32 = 2;
/// SPICE export: write for LTspice instead of ngspice.
const LTSPICE: u32 = 4;
/// KiCad import: place parts afresh instead of keeping the positions on the sheet.
const ARRANGE: u32 = 8;

thread_local! {static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };}

#[unsafe(no_mangle)]
pub extern "C" fn input(n: u32) -> *mut u8 {
    if n == 0 || n > MAX_INPUT {
        return std::ptr::null_mut();
    }
    BUFFER.with_borrow_mut(|b| {
        b.resize(n as usize, 0);
        b.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn length() -> usize {
    BUFFER.with_borrow(Vec::len)
}

fn text(e: impl ToString) -> String {
    e.to_string()
}

fn convert(source: &str, operation: u32, flags: u32) -> Result<Vec<String>, String> {
    let strict = flags & STRICT != 0;
    let mut out = Vec::new();
    match operation {
        SPICE_EXPORT => {
            let mut compiler = Compiler::default();
            let doc = compiler
                .compile_with(
                    source,
                    Options {
                        limits: Limits {
                            components: 512,
                            connections: 1024,
                            terminals: 4096,
                            ..Default::default()
                        },
                        ..Default::default()
                    },
                )
                .map_err(text)?;
            let deck = schemd_spice::export_document(
                &doc,
                &schemd_spice::ExportOptions {
                    strict,
                    include_models: flags & BARE == 0,
                    dialect: if flags & LTSPICE != 0 {
                        SpiceDialect::LtSpice
                    } else {
                        SpiceDialect::NgSpice
                    },
                    ..Default::default()
                },
            )
            .map_err(text)?;
            let mut pins = Vec::new();
            for (net, name) in deck.node_map {
                for t in &doc.nets()[net].terminals {
                    let part = &doc.components()[t.component].id;
                    pins.push(format!("{name} {part}.{}", t.port));
                }
            }
            out.extend([deck.netlist, pins.join("\n")]);
            out.extend(deck.warnings.iter().take(MAX_WARNINGS).map(text));
        }
        SPICE_IMPORT => {
            let sheet = schemd_spice::import_spice(
                source,
                &schemd_spice::ImportOptions {
                    strict,
                    ..Default::default()
                },
            )
            .map_err(text)?;
            out.extend([sheet.dsl, sheet.verified.to_string()]);
            out.extend(sheet.warnings.iter().take(MAX_WARNINGS).map(text));
        }
        KICAD_IMPORT => {
            let sheet = schemd_kicad::import_kicad_sch(
                source,
                &schemd_kicad::ImportOptions {
                    strict,
                    layout: if flags & ARRANGE != 0 {
                        LayoutMode::Auto
                    } else {
                        LayoutMode::Preserve
                    },
                    ..Default::default()
                },
            )
            .map_err(text)?;
            out.extend([sheet.dsl, sheet.verified.to_string()]);
            out.extend(sheet.warnings.iter().take(MAX_WARNINGS).map(text));
        }
        KICAD_EXPORT => {
            let net = schemd_kicad::export_kicad_netlist(source).map_err(text)?;
            out.extend([net, String::new()]);
        }
        _ => return Err("Unknown operation".into()),
    }
    Ok(out)
}

#[unsafe(no_mangle)]
pub extern "C" fn run(operation: u32, flags: u32) -> *const u8 {
    BUFFER.with_borrow_mut(|b| {
        let Ok(source) = std::str::from_utf8(b) else {
            return std::ptr::null();
        };
        let fields = convert(source, operation, flags).unwrap_or_else(|e| vec![String::new(), e]);
        b.clear();
        for field in fields {
            if b.len().saturating_add(4).saturating_add(field.len()) > MAX_OUTPUT {
                return std::ptr::null();
            }
            b.extend_from_slice(&(field.len() as u32).to_le_bytes());
            b.extend_from_slice(field.as_bytes());
        }
        b.as_ptr()
    })
}
