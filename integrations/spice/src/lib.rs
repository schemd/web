//! Local browser adapter. One instance per dedicated worker, no imports.
use schemd_core::{Compiler, Limits, Options};
use schemd_spice::{ExportOptions, ImportOptions, SpiceDialect, export_document, import_spice};
use std::cell::RefCell;
thread_local! {static BUFFER:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};}
#[unsafe(no_mangle)]
pub extern "C" fn input(n: u32) -> *mut u8 {
    if n == 0 || n > 65536 {
        return std::ptr::null_mut();
    }
    BUFFER.with_borrow_mut(|b| {
        b.resize(n as usize, 0);
        b.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn length() -> usize {
    BUFFER.with_borrow(|b| b.len())
}
fn convert(text: &str, flags: u32) -> Result<Vec<String>, schemd_spice::Error> {
    let strict = flags & 2 != 0;
    let mut result = Vec::new();
    if flags & 1 != 0 {
        let out = import_spice(
            text,
            &ImportOptions {
                strict,
                ..Default::default()
            },
        )?;
        result.extend([out.dsl, out.verified.to_string()]);
        result.extend(out.warnings.iter().take(32).map(ToString::to_string));
    } else {
        let mut compiler = Compiler::default();
        let doc = compiler.compile_with(
            text,
            Options {
                limits: Limits {
                    components: 512,
                    connections: 1024,
                    terminals: 4096,
                    ..Default::default()
                },
                ..Default::default()
            },
        )?;
        let out = export_document(
            &doc,
            &ExportOptions {
                strict,
                include_models: flags & 4 == 0,
                dialect: if flags & 8 != 0 {
                    SpiceDialect::LtSpice
                } else {
                    SpiceDialect::NgSpice
                },
                ..Default::default()
            },
        )?;
        let mut pins = Vec::new();
        for (i, name) in out.node_map {
            for t in &doc.nets()[i].terminals {
                pins.push(format!(
                    "{} {}.{}",
                    name,
                    doc.components()[t.component].id,
                    t.port
                ));
            }
        }
        result.extend([out.netlist, pins.join("\n")]);
        result.extend(out.warnings.iter().take(32).map(ToString::to_string));
    }
    Ok(result)
}
#[unsafe(no_mangle)]
pub extern "C" fn run(flags: u32) -> *const u8 {
    BUFFER.with_borrow_mut(|b| {
        let Ok(source) = std::str::from_utf8(b) else {
            return std::ptr::null();
        };
        let frames = match convert(source, flags) {
            Ok(out) => out,
            Err(e) => vec![String::new(), e.to_string()],
        };
        b.clear();
        for field in frames {
            if b.len().saturating_add(4).saturating_add(field.len()) > 2_000_000 {
                return std::ptr::null();
            }
            b.extend_from_slice(&(field.len() as u32).to_le_bytes());
            b.extend_from_slice(field.as_bytes());
        }
        b.as_ptr()
    })
}
