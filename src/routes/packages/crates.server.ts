/**
 * Public functions and types of the Rust crates, as released on crates.io.
 *
 * `scripts/check-guides.ts` compiles and runs every example here. It also fails unless the entries
 * declare exactly the functions, types, constants and own methods that a crate makes public. It does
 * not compare fields, variants or parameters. Code is in `String.raw`, which keeps it out of the
 * translations.
 */
import type { ApiDocEntry } from './guides.server';

const code = String.raw;
const rust = (
	importFrom: string,
	id: string,
	kind: 'function' | 'type',
	signature: string,
	summary: string,
	rest: Pick<ApiDocEntry, 'fields' | 'example'> = {}
): ApiDocEntry => ({
	id,
	name: id,
	kind,
	language: 'rust',
	importFrom,
	signature,
	summary,
	...rest
});
const core = rust.bind(undefined, 'schemd_core');
const spice = rust.bind(undefined, 'schemd_spice');
const kicad = rust.bind(undefined, 'schemd_kicad');

export const CRATE_DOCS: Readonly<Record<string, readonly ApiDocEntry[]>> = {
	'core-rs': [
		core(
			'compile',
			'function',
			code`pub fn compile(source: &str) -> Result<Document<'_>>;
pub fn compile_with<'a>(source: &'a str, options: Options<'a>) -> Result<Document<'a>>;`,
			'Compiles a drawing without subcircuits. The document borrows the source. For a drawing with subcircuits, use a Compiler.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(r#"resistor:R1 "10 k" at (100, 100) #amber"#)?;
    println!("{}", document.components()[0].id);
    Ok(())
}`
			}
		),
		core(
			'Compiler',
			'type',
			code`pub struct Compiler { /* private fields */ }
impl Compiler {
    pub fn compile<'a>(&'a mut self, source: &'a str) -> Result<Document<'a>>;
    pub fn compile_with<'a>(
        &'a mut self,
        source: &'a str,
        options: Options<'a>,
    ) -> Result<Document<'a>>;
    pub fn compile_ast<'a>(
        &'a mut self,
        ast: &'a SchematicAst,
        limits: Limits,
    ) -> Result<Document<'a>>;
    pub fn diagnose(&mut self, source: &str, options: Options<'_>) -> Vec<Error>;
}`,
			'Compiles every drawing, with subcircuits or without. It keeps its memory between drawings and holds one document at a time. Create it with Compiler::default().',
			{
				example: code`use schemd_core::{Compiler, Options};

fn main() -> Result<(), schemd_core::Error> {
    let mut compiler = Compiler::default();
    for source in ["resistor:R1 at (100, 100) #amber", "ground:G1 at (100, 100) #slate"] {
        let document = compiler.compile_with(source, Options::default())?;
        println!("{}", document.components()[0].kind);
    }
    Ok(())
}`
			}
		),
		core(
			'Options',
			'type',
			code`pub struct Options<'a> {
    pub title: &'a str,
    pub bounds: Option<(u32, u32)>,
    pub standard: Standard,
    pub labels: Labels,
    pub limits: Limits,
}
pub enum Standard { Ieee, Iec }
impl Standard {
    pub const fn as_str(self) -> &'static str;
}
pub enum Labels { Both, Id, Value, None }
impl Labels {
    pub const fn as_str(self) -> &'static str;
}
pub fn parse_fence(info: &str) -> Result<Options<'_>>;`,
			'Settings for one drawing. parse_fence reads them from the first line of a Markdown fence.',
			{
				fields: [
					{
						name: 'title',
						type: '&str',
						defaultValue: '"Engineering schematic"',
						description: 'Name of the drawing for screen readers.'
					},
					{
						name: 'bounds',
						type: 'Option<(u32, u32)>',
						defaultValue: 'None',
						description: 'Width and height of the sheet. None measures them from the drawing.'
					},
					{
						name: 'standard',
						type: 'Standard',
						defaultValue: 'Standard::Ieee',
						description: 'Shape of the symbols.'
					},
					{
						name: 'labels',
						type: 'Labels',
						defaultValue: 'Labels::Both',
						description: 'Which labels are drawn beside the parts.'
					},
					{
						name: 'limits',
						type: 'Limits',
						description: 'Upper bounds for the work on one drawing.'
					}
				],
				example: code`use schemd_core::{Labels, Standard, parse_fence};

fn main() -> Result<(), schemd_core::Error> {
    let options = parse_fence(r#"schemd title="Filter" standard="iec" labels="value""#)?;
    assert_eq!(options.standard, Standard::Iec);
    assert_eq!(options.labels, Labels::Value);
    Ok(())
}`
			}
		),
		core(
			'Limits',
			'type',
			code`pub struct Limits {
    pub source_characters: usize,
    pub components: usize,
    pub connections: usize,
    pub placement_depth: usize,
    pub svg_output_bytes: usize,
    pub work: usize,
    pub wire_crossings: usize,
    pub terminals: usize,
    pub annotations: usize,
}`,
			'Stops a drawing that would need too much time or memory. Lower the values for text from other people.',
			{
				fields: [
					{
						name: 'source_characters',
						type: 'usize',
						defaultValue: '16_777_216',
						description: 'Length of the source.'
					},
					{
						name: 'components',
						type: 'usize',
						defaultValue: '100_000',
						description: 'Number of parts, after subcircuits are expanded.'
					},
					{
						name: 'connections',
						type: 'usize',
						defaultValue: '200_000',
						description: 'Number of wires, after subcircuits are expanded.'
					},
					{
						name: 'placement_depth',
						type: 'usize',
						defaultValue: '64',
						description: 'How many parts can be placed one after the other by relative positions.'
					},
					{
						name: 'svg_output_bytes',
						type: 'usize',
						defaultValue: '268_435_456',
						description: 'Size of the SVG.'
					},
					{
						name: 'work',
						type: 'usize',
						defaultValue: '10_000_000',
						description: 'Steps for the search of wire routes.'
					},
					{
						name: 'wire_crossings',
						type: 'usize',
						defaultValue: '32_768',
						description: 'Number of places where wires cross.'
					},
					{
						name: 'terminals',
						type: 'usize',
						defaultValue: '1_000_000',
						description: 'Number of ports on all parts together.'
					},
					{
						name: 'annotations',
						type: 'usize',
						defaultValue: '512',
						description: 'Number of voltage and current references.'
					}
				],
				example: code`use schemd_core::{Limits, Options, compile_with};

fn main() {
    let limits = Limits { components: 200, ..Limits::default() };
    let options = Options { limits, ..Options::default() };
    assert!(compile_with("resistor:R1 at (100, 100) #amber", options).is_ok());
}`
			}
		),
		core(
			'Document',
			'type',
			code`pub struct Document<'a> {
    pub placements: Vec<(usize, Place<'a>)>,
    // private fields
}
impl<'a> Document<'a> {
    pub fn components(&self) -> &[Component<'a>];
    pub fn wires(&self) -> &[Wire<'a>];
    pub fn annotations(&self) -> &[Annotation<'a>];
    pub fn nets(&self) -> &[Net<'a>];
    pub fn sheet(&self) -> Sheet;
    pub fn title(&self) -> &'a str;
    pub fn endpoint(&self, terminal: Terminal<'_>) -> String;
    pub fn to_ast(&self) -> SchematicAst;
    pub fn document_json(&self) -> String;
}
pub struct Sheet { pub x: f64, pub y: f64, pub width: f64, pub height: f64 }`,
			'A compiled drawing. Wires and nets refer to parts by their index in components().',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (260, 100) #amber\nR1.out -> R2.in #amber";
    let document = schemd_core::compile(source)?;
    let wire = &document.wires()[0];
    println!("{} to {}", document.endpoint(wire.from), document.endpoint(wire.to));
    println!("{}", document.sheet().width);
    Ok(())
}`
			}
		),
		core(
			'Component',
			'type',
			code`pub struct Component<'a> {
    pub id: &'a str,
    pub kind: &'static str,
    pub family: Family,
    pub label: &'a str,
    pub line: usize,
    pub center: Point,
    pub color: &'a str,
    // private fields
}
impl<'a> Component<'a> {
    pub fn typed_kind(&self) -> ComponentKind;
    pub fn option(&self, key: &str) -> Option<&'a str>;
    pub fn ports(&self) -> impl ExactSizeIterator<Item = Port<'a>> + '_;
    pub fn port<'s>(&self, name: &'s str) -> Option<Port<'s>>;
    pub fn text(&self) -> [Label<'_>; 2];
    pub fn body(&self) -> Rect;
    pub fn rectangle(&self) -> Rect;
    pub fn declaration(&self, standard: Standard) -> String;
}
pub struct Port<'a> { pub name: &'a str, pub point: Point, pub normal: Point }
pub struct Label<'a> { pub text: &'a str, pub x: f64, pub y: f64, pub anchor: &'static str }
pub struct Rect { pub l: f64, pub t: f64, pub r: f64, pub b: f64 }
pub struct Point { pub x: f64, pub y: f64 }
impl Point {
    pub fn rotate(self, t: u8) -> Self;
}
pub enum Family { Electrical, Digital, Quantum, Uml }`,
			'One part on the sheet. body is the symbol alone and rectangle includes its margin. The normal of a port points away from the part.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    let part = &document.components()[0];
    for port in part.ports() {
        println!("{} at {}, {}", port.name, port.point.x, port.point.y);
    }
    Ok(())
}`
			}
		),
		core(
			'Wire',
			'type',
			code`pub struct Wire<'a> {
    pub from: Terminal<'a>,
    pub to: Terminal<'a>,
    pub line: usize,
    pub curve: Curve,
    pub trunk: Option<Branch>,
    pub color: &'a str,
    pub net: Option<usize>,
    pub points: Vec<Point>,
    pub bridges: Vec<(usize, Point)>,
    pub joins: Vec<Point>,
    // private fields
}
impl<'a> Wire<'a> {
    pub fn option(&self, key: &str) -> Option<&'a str>;
    pub fn vertices(&self) -> Cow<'_, [Point]>;
    pub fn label(&self) -> Option<&'a str>;
    pub fn label_point(&self) -> Point;
    pub fn label_rect(&self) -> Option<Rect>;
    pub fn markers(&self) -> (&'a str, &'a str);
    pub fn dashed(&self) -> bool;
    pub fn curve_name(&self) -> &'static str;
    pub fn path_data(&self, visible: bool) -> String;
}
pub enum Curve { Line, Ortho, Bezier }
impl Curve {
    pub const fn as_str(self) -> &'static str;
}
pub enum Branch { Start, End }
pub struct Terminal<'a> { pub component: usize, pub port: &'a str }`,
			'One routed wire. bridges are the places where it passes over another wire, and joins are its connection dots.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (300, 200) #amber\nR1.out -> R2.in #amber [ortho]";
    let document = schemd_core::compile(source)?;
    let wire = &document.wires()[0];
    println!("{}, {} points", wire.curve_name(), wire.vertices().len());
    Ok(())
}`
			}
		),
		core(
			'Net',
			'type',
			code`pub struct Net<'a> {
    pub name: Option<&'a str>,
    pub line: usize,
    pub terminals: Vec<Terminal<'a>>,
    pub width: u16,
    pub signal: &'a str,
}`,
			'Ports that are connected. A net has a name only if a wire in the source gives it one.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (260, 100) #amber\nR1.out -> R2.in #amber [net=OUT]";
    let document = schemd_core::compile(source)?;
    assert_eq!(document.nets()[0].name, Some("OUT"));
    Ok(())
}`
			}
		),
		core(
			'Annotation',
			'type',
			code`pub struct Annotation<'a> {
    pub quantity: Quantity,
    pub label: &'a str,
    pub from: Terminal<'a>,
    pub to: Terminal<'a>,
    pub color: &'a str,
    pub side: AnnotationSide,
    pub line: usize,
    pub wire: Option<usize>,
    pub mark: Mark,
}
#[non_exhaustive]
pub enum Quantity { Voltage(AnnotationStyle), Current(AnnotationPosition) }
impl Quantity {
    pub const fn as_str(self) -> &'static str;
}
pub struct Mark {
    pub side: AnnotationSide,
    pub start: Point,
    pub end: Point,
    pub label: Point,
    pub anchor: &'static str,
    pub rect: Rect,
    // private fields
}
pub enum AnnotationSide { Auto, Top, Bottom, Left, Right }
impl AnnotationSide {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
#[non_exhaustive]
pub enum AnnotationStyle { Arrow, Signs }
impl AnnotationStyle {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum AnnotationPosition { Before, Mid, After }
impl AnnotationPosition {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}`,
			'A voltage or current reference. A voltage is positive at from, and a current points to to. mark is its place on the sheet, and wire is the wire that a current follows.',
			{
				example: code`use schemd_core::Quantity;

fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 at (100, 100) #amber\ncurrent \"I\" along R1.in -> R1.out";
    let document = schemd_core::compile(source)?;
    let current = &document.annotations()[0];
    assert!(matches!(current.quantity, Quantity::Current(_)));
    println!("{} at {}", current.label, document.endpoint(current.from));
    Ok(())
}`
			}
		),
		core(
			'Document::audit',
			'function',
			code`pub fn audit(&self) -> Vec<Finding>;

#[non_exhaustive]
pub enum Finding {
    ShortedSupply { net: usize },
    MultipleDrivers { net: usize },
    DuplicateConnection { first: usize, line: usize },
    UnconnectedComponent { component: usize },
    DisconnectedSubcircuit { groups: usize },
}`,
			'Lists wiring that compiles but is probably wrong. The numbers are indices of nets and parts, or lines in the source.',
			{
				example: code`use schemd_core::Finding;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    assert!(document.audit().contains(&Finding::UnconnectedComponent { component: 0 }));
    Ok(())
}`
			}
		),
		core(
			'Document::describe',
			'function',
			code`pub fn describe(&self) -> Description;

pub struct Description {
    pub headline: String,
    pub inventory: String,
    pub connections: Vec<String>,
    pub text: String,
    pub domains: Vec<String>,
    pub components: usize,
    pub nets: usize,
    pub wires: usize,
}
pub fn join_phrases(items: &[String]) -> String;`,
			'Describes the circuit in English. text contains all sentences. join_phrases joins a list of words in the same way.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(r#"resistor:R1 "10 k" at (100, 100) #amber"#)?;
    println!("{}", document.describe().text);
    Ok(())
}`
			}
		),
		core(
			'Document::snapshot',
			'function',
			code`pub fn snapshot(&self) -> String;
pub fn format(&self) -> String;
pub fn format_with(&self, standard: Standard) -> String;
pub const SNAPSHOT_VERSION: u8 = 1;`,
			'snapshot writes positions and routes as text for tests. format writes the source again in its standard form, without comments.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("// input\nresistor:R1   at (100,100)   #amber")?;
    println!("{}", document.format());
    assert!(document.snapshot().starts_with("schemd-snapshot 1"));
    Ok(())
}`
			}
		),
		core(
			'Document::to_resvg_svg',
			'function',
			code`pub fn to_resvg_svg(&self, palette: Palette<'_>) -> Result<String>;
pub fn to_svg(&self) -> Result<String>;
pub fn render_into(&self, buf: &mut String) -> Result<()>;
pub fn render_resvg_into(&self, palette: Palette<'_>, buf: &mut String) -> Result<()>;

pub enum Palette<'a> {
    Light,
    Dark,
    Custom(&'a [(&'a str, &'a str)]),
}
impl<'a> Palette<'a> {
    pub fn entries(self) -> &'a [(&'a str, &'a str)];
    pub fn get(self, key: &str) -> Option<&'a str>;
    pub fn ink(self) -> &'a str;
    pub fn surface(self) -> Option<&'a str>;
    pub fn resolve<'p>(self, raw: &'p str) -> &'p str
    where
        'a: 'p;
}`,
			'Writes one SVG image with fixed colors. to_svg uses the light palette. The functions that end in _into add to a String you already have.',
			{
				example: code`use schemd_core::Palette;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    let mut svg = String::new();
    document.render_resvg_into(Palette::Dark, &mut svg)?;
    assert!(svg.starts_with("<svg"));
    Ok(())
}`
			}
		),
		core(
			'Document::render',
			'function',
			code`pub fn render(&self, options: RenderOptions<'_>) -> Result<String>;

pub struct RenderOptions<'a> {
    pub mode: Mode,
    pub standalone: bool,
    pub id_prefix: &'a str,
    pub description: Option<&'a str>,
    pub nodes: bool,
    pub ports: bool,
    pub wires: bool,
    pub palette: Option<Palette<'a>>,
}
pub enum Mode { Static, EmbeddedCss, Full }`,
			'Writes the figure for a web page, as the npm package does.',
			{
				fields: [
					{
						name: 'mode',
						type: 'Mode',
						defaultValue: 'Mode::Static',
						description:
							'What is included: the drawing alone, its style sheet, or data for scripts.'
					},
					{
						name: 'standalone',
						type: 'bool',
						defaultValue: 'false',
						description: 'Leaves out the figure element around the SVG.'
					},
					{
						name: 'id_prefix',
						type: '&str',
						description: 'Start of all IDs. When empty, it is made from the content of the drawing.'
					},
					{
						name: 'description',
						type: 'Option<&str>',
						defaultValue: 'None',
						description: 'Text for screen readers. None describes the nets.'
					},
					{
						name: 'nodes, ports, wires',
						type: 'bool',
						defaultValue: 'true',
						description: 'Which data attributes full mode writes.'
					},
					{
						name: 'palette',
						type: 'Option<Palette>',
						defaultValue: 'None',
						description: 'Fixed colors. None takes them from the CSS variables of the page.'
					}
				],
				example: code`use schemd_core::{Mode, RenderOptions};

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    let options = RenderOptions { mode: Mode::EmbeddedCss, standalone: true, ..RenderOptions::default() };
    assert!(document.render(options)?.starts_with("<svg"));
    Ok(())
}`
			}
		),
		core(
			'Error',
			'type',
			code`pub struct Error {
    pub code: Code,
    pub subcode: Subcode,
    pub line: usize,
    pub column: Option<usize>,
    pub end_column: Option<usize>,
    pub message: Cow<'static, str>,
    pub hint: Option<Cow<'static, str>>,
}
impl Error {
    pub fn new(code: Code, line: usize, message: impl Into<Cow<'static, str>>) -> Self;
    pub fn with_subcode(self, subcode: Subcode) -> Self;
    pub fn with_span(self, column: usize, end_column: usize) -> Self;
    pub fn with_hint(self, hint: impl Into<Cow<'static, str>>) -> Self;
    pub fn render_report(&self, source: &str) -> String;
}
#[non_exhaustive]
pub enum Code { Syntax, Option, Limit, Reference, Topology, Placement, Geometry, Routing, Unsupported }
impl Code {
    pub const fn as_str(self) -> &'static str;
}
#[non_exhaustive]
pub enum Subcode {
    Overlap, WireAgainstBody, WireAgainstFreePin, WireNoRoute, WireTooClose,
    WireRouteIntersects, WireMarkerIntersects, WireBridgeCrowded, WireCrossingLimit,
    WireComplexityLimit, WireOutOfBounds, ComponentOutOfBounds, SheetTooLarge,
    UnknownKind, UnknownComponent, InvalidPort, SelfConnection, SelfAnnotation,
    MissingCurrentBranch, AmbiguousCurrentBranch, CompetingAnnotation, AnnotationLimit,
    DuplicateId, DuplicateOption, MalformedOption, InvalidColor, MissingColor, BusWidthRequired,
    BusWidthMismatch, PlacementCycle, PlacementDepthLimit, PlacementUnknownRef,
    PlacementInvalidPort, PlacementSelfRef, PlacementNegativeGap, SubcircuitError,
    EmptyDocument, InvalidSource, InvalidOptions, SvgByteLimit, Other,
}
impl Subcode {
    pub const fn as_str(self) -> &'static str;
}`,
			'What is wrong and where. Subcode names the exact case, and as_str gives the name that the npm package uses.',
			{
				example: code`use schemd_core::Subcode;

fn main() {
    let source = "resistor:R1 at (100, 100) #amber\nR1.out -> R9.in #amber";
    let error = schemd_core::compile(source).unwrap_err();
    assert_eq!(error.subcode, Subcode::UnknownComponent);
    eprint!("{}", error.render_report(source));
}`
			}
		),
		core(
			'diagnose',
			'function',
			code`pub fn diagnose(source: &str, options: Options<'_>) -> Vec<Error>;
pub fn render_diagnostics(source: &str, errors: &[Error]) -> String;`,
			'Finds several errors in one pass. The list is empty when the drawing compiles. render_diagnostics prints them with their lines.',
			{
				example: code`use schemd_core::{Options, diagnose, render_diagnostics};

fn main() {
    let source = "resistr:R1 at (100, 100) #amber\nresistor:R2 at (260, 100)";
    let errors = diagnose(source, Options::default());
    assert_eq!(errors.len(), 2);
    eprint!("{}", render_diagnostics(source, &errors));
}`
			}
		),
		core(
			'Document::check_label_overlaps',
			'function',
			code`pub fn check_label_overlaps(&self) -> Vec<LabelOverlap>;

pub struct LabelOverlap {
    pub component: usize,
    pub label_role: &'static str,
    pub target_kind: &'static str,
    pub target_index: usize,
    pub suggested_label_pos: Option<&'static str>,
}`,
			'Finds labels that lie on a wire, a symbol or another label, and suggests a free side.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    assert!(document.check_label_overlaps().is_empty());
    Ok(())
}`
			}
		),
		core(
			'Document::check_annotation_overlaps',
			'function',
			code`pub fn check_annotation_overlaps(&self) -> Vec<AnnotationOverlap>;

pub struct AnnotationOverlap {
    pub annotation: usize,
    pub target_kind: &'static str,
    pub target_index: usize,
}`,
			'Finds the symbols, labels and wires under a voltage or current reference. annotation is its index in annotations().',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 at (100, 100) #amber\nvoltage \"V\" across R1.in -> R1.out";
    let document = schemd_core::compile(source)?;
    assert!(document.check_annotation_overlaps().is_empty());
    Ok(())
}`
			}
		),
		core(
			'patch_source',
			'function',
			code`pub fn patch_source(source: &str, edits: &[Edit<'_>]) -> Result<String>;

pub enum Edit<'a> {
    AddComponent {
        kind: &'a str,
        id: &'a str,
        label: &'a str,
        at: Option<Point>,
        color: &'a str,
        options: &'a [(&'a str, &'a str)],
    },
    RemoveComponent { id: &'a str, remove_connections: bool },
    Move { id: &'a str, at: Point },
    SetLabel { id: &'a str, label: &'a str },
    SetOption { id: &'a str, key: &'a str, value: Option<&'a str> },
    AddConnection { from: &'a str, to: &'a str, color: &'a str, options: &'a [&'a str] },
    RemoveConnection { from: &'a str, to: &'a str },
}`,
			'Changes the source text and leaves comments and all other lines as they are. Compile the result before you save it.',
			{
				example: code`use schemd_core::{Edit, patch_source};

fn main() -> Result<(), schemd_core::Error> {
    let source = "// bias\nresistor:R1 \"10 k\" at (100, 100) #amber";
    let edited = patch_source(source, &[Edit::SetLabel { id: "R1", label: "22 k" }])?;
    assert_eq!(edited, "// bias\nresistor:R1 \"22 k\" at (100, 100) #amber");
    Ok(())
}`
			}
		),
		core(
			'Document::materialize_placements',
			'function',
			code`pub fn materialize_placements(&self, source: &str, include_relative: bool) -> String;

pub enum Place<'a> { At(Point), Relative(Vec<Relation<'a>>), Draft }
pub struct Relation<'a> {
    pub kind: &'a str,
    pub id: &'a str,
    pub port: Option<&'a str>,
    pub gap: Option<f64>,
    pub at: Option<&'a str>,
}`,
			'Writes the positions that the compiler chose into the source. Relative positions are replaced only if you ask for it.',
			{
				example: code`fn main() -> Result<(), schemd_core::Error> {
    let source = "resistor:R1 #amber";
    let document = schemd_core::compile(source)?;
    assert!(document.materialize_placements(source, false).contains(" at ("));
    Ok(())
}`
			}
		),
		core(
			'parse_schematic_svg',
			'function',
			code`pub fn parse_schematic_svg(svg: &str) -> Result<Recovery>;

pub struct Recovery {
    pub components: Vec<RecoveredNode>,
    pub connections: Vec<RecoveredWire>,
    pub annotations: Vec<RecoveredAnnotation>,
    pub source: String,
    pub lost: Vec<&'static str>,
}
pub struct RecoveredNode {
    pub id: String,
    pub kind: String,
    pub label: String,
    pub center: Point,
    pub line: usize,
    pub orientation: Option<String>,
    pub fit: Option<String>,
    pub color: String,
}
pub struct RecoveredWire {
    pub from: String,
    pub to: String,
    pub line: usize,
    pub curve: Curve,
    pub color: String,
    pub net: Option<String>,
    pub signal: Option<String>,
    pub width: Option<u16>,
    pub trunk: bool,
    pub markers: [String; 2],
}
pub struct RecoveredAnnotation {
    pub quantity: Quantity,
    pub label: String,
    pub from: String,
    pub to: String,
    pub line: usize,
    pub side: AnnotationSide,
    pub color: String,
}`,
			'Reads the source back from an SVG in full mode. lost names what the SVG does not contain.',
			{
				example: code`use schemd_core::{Mode, RenderOptions, parse_schematic_svg};

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile("resistor:R1 at (100, 100) #amber")?;
    let svg = document.render(RenderOptions { mode: Mode::Full, ..RenderOptions::default() })?;
    assert_eq!(parse_schematic_svg(&svg)?.components[0].id, "R1");
    Ok(())
}`
			}
		),
		core(
			'SchematicBuilder',
			'type',
			code`pub struct SchematicBuilder { /* private fields */ }
impl SchematicBuilder {
    pub fn new() -> Self;
    pub fn title(self, title: impl Into<String>) -> Self;
    pub fn bounds(self, width: u32, height: u32) -> Self;
    pub fn auto_bounds(self) -> Self;
    pub fn standard(self, standard: Standard) -> Self;
    pub fn labels(self, labels: Labels) -> Self;
    pub fn limits(self, limits: Limits) -> Self;
    pub fn component(
        self,
        kind: ComponentKind,
        id: impl Into<String>,
        f: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn resistor(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn capacitor(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn inductor(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn transformer(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn source(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn diode(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn transistor(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn switch(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn ground(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn junction(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn port(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn ic(
        self,
        id: impl Into<String>,
        build: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn wire(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        f: impl FnOnce(WireBuilder) -> WireBuilder,
    ) -> Self;
    pub fn voltage(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        build: impl FnOnce(VoltageBuilder) -> VoltageBuilder,
    ) -> Self;
    pub fn current(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        build: impl FnOnce(CurrentBuilder) -> CurrentBuilder,
    ) -> Self;
    pub fn subcircuit(
        self,
        name: impl Into<String>,
        f: impl FnOnce(SubcircuitBuilder) -> SubcircuitBuilder,
    ) -> Self;
    pub fn instance(
        self,
        subcircuit: impl Into<String>,
        id: impl Into<String>,
        f: impl FnOnce(InstanceBuilder) -> InstanceBuilder,
    ) -> Self;
    pub fn ast(&self) -> &SchematicAst;
    pub fn build_ast(self) -> SchematicAst;
    pub fn to_dsl(&self) -> String;
    pub fn compile_into<'a>(&'a self, compiler: &'a mut Compiler) -> Result<Document<'a>>;
    pub fn to_svg(&self) -> Result<String>;
    pub fn render(&self, options: RenderOptions<'_>) -> Result<String>;
    pub fn to_resvg_svg(&self, palette: Palette<'_>) -> Result<String>;
}`,
			'Describes a circuit with Rust values. Each method returns the builder, and nothing is checked against the drawing rules before you compile or render.',
			{
				example: code`use schemd_core::{SchematicBuilder, SemanticColor};

fn main() -> Result<(), schemd_core::Error> {
    let circuit = SchematicBuilder::new()
        .resistor("R1", |c| c.label("10 k").at(100.0, 100.0).color(SemanticColor::Amber))
        .capacitor("C1", |c| c.right_of("R1", Some(80.0)).color(SemanticColor::Cyan))
        .wire(("R1", "out"), ("C1", "in"), |w| w.net("OUT"));
    println!("{}", circuit.to_dsl());
    circuit.to_svg()?;
    Ok(())
}`
			}
		),
		core(
			'ComponentBuilder',
			'type',
			code`pub struct ComponentBuilder { /* private fields */ }
impl ComponentBuilder {
    pub fn new(kind: ComponentKind, id: impl Into<String>) -> Self;
    pub fn label(self, label: impl Into<String>) -> Self;
    pub fn at(self, x: f64, y: f64) -> Self;
    pub fn draft(self) -> Self;
    pub fn right_of(self, target: impl Into<String>, gap: Option<f64>) -> Self;
    pub fn left_of(self, target: impl Into<String>, gap: Option<f64>) -> Self;
    pub fn above(self, target: impl Into<String>, gap: Option<f64>) -> Self;
    pub fn below(self, target: impl Into<String>, gap: Option<f64>) -> Self;
    pub fn aligned_x(
        self,
        target: impl Into<String>,
        port: Option<&str>,
        own_port: Option<&str>,
    ) -> Self;
    pub fn aligned_y(
        self,
        target: impl Into<String>,
        port: Option<&str>,
        own_port: Option<&str>,
    ) -> Self;
    pub fn color(self, color: impl Into<Color>) -> Self;
    pub fn option(self, key: impl Into<String>, value: impl Into<String>) -> Self;
    pub fn orientation(self, value: Orientation) -> Self;
    pub fn standard(self, value: Standard) -> Self;
    pub fn labels(self, value: Labels) -> Self;
    pub fn label_pos(self, value: LabelPosition) -> Self;
    pub fn resistor_type(self, value: ResistorType) -> Self;
    pub fn capacitor_type(self, value: CapacitorType) -> Self;
    pub fn inductor_type(self, value: InductorType) -> Self;
    pub fn core(self, value: TransformerCore) -> Self;
    pub fn dots(self, value: TransformerDots) -> Self;
    pub fn diode_type(self, value: DiodeType) -> Self;
    pub fn transistor_type(self, value: TransistorType) -> Self;
    pub fn enclosure(self, value: TransistorEnclosure) -> Self;
    pub fn source_type(self, value: SourceType) -> Self;
    pub fn switch_type(self, value: SwitchType) -> Self;
    pub fn ground_style(self, value: GroundStyle) -> Self;
    pub fn amplifier_type(self, value: AmplifierType) -> Self;
    pub fn fit_wires(self) -> Self;
    pub fn width(self, width: u16) -> Self;
    pub fn height(self, height: u16) -> Self;
    pub fn inputs(self, inputs: u16) -> Self;
    pub fn outputs(self, outputs: u16) -> Self;
    pub fn ic_pins(self, side: &str, pins: &[&str]) -> Self;
}`,
			'Sets the label, position, color and options of one part. aligned_x and aligned_y place it on a line with another part.',
			{
				example: code`use schemd_core::{ComponentKind, Orientation, SchematicBuilder};

fn main() -> Result<(), schemd_core::Error> {
    SchematicBuilder::new()
        .component(ComponentKind::Resistor, "R1", |c| {
            c.label("10 k").at(100.0, 100.0).orientation(Orientation::Down).option("label-pos", "left")
        })
        .to_svg()?;
    Ok(())
}`
			}
		),
		core(
			'WireBuilder',
			'type',
			code`pub struct WireBuilder { /* private fields */ }
impl WireBuilder {
    pub fn new(from: Endpoint, to: Endpoint) -> Self;
    pub fn color(self, color: impl Into<Color>) -> Self;
    pub fn curve(self, curve: Curve) -> Self;
    pub fn ortho(self) -> Self;
    pub fn line(self) -> Self;
    pub fn bezier(self) -> Self;
    pub fn stroke(self, stroke: Stroke) -> Self;
    pub fn dashed(self) -> Self;
    pub fn solid(self) -> Self;
    pub fn signal(self, signal: SignalKind) -> Self;
    pub fn relation(self, relation: UmlRelation) -> Self;
    pub fn marker_start(self, marker: Marker) -> Self;
    pub fn marker_end(self, marker: Marker) -> Self;
    pub fn net(self, name: impl Into<String>) -> Self;
    pub fn width(self, width: u16) -> Self;
    pub fn trunk(self) -> Self;
    pub fn label(self, label: impl Into<String>) -> Self;
}`,
			'Sets the route, color and net of one wire. width is the number of signals in a bus.',
			{
				example: code`use schemd_core::{Marker, SchematicBuilder};

fn main() -> Result<(), schemd_core::Error> {
    SchematicBuilder::new()
        .resistor("R1", |c| c.at(100.0, 100.0))
        .resistor("R2", |c| c.at(300.0, 200.0))
        .wire(("R1", "out"), ("R2", "in"), |w| w.ortho().dashed().marker_end(Marker::Arrow))
        .to_svg()?;
    Ok(())
}`
			}
		),
		core(
			'VoltageBuilder',
			'type',
			code`pub struct VoltageBuilder { /* private fields */ }
impl VoltageBuilder {
    pub fn new(from: Endpoint, to: Endpoint) -> Self;
    pub fn label(self, label: impl Into<String>) -> Self;
    pub fn color(self, color: impl Into<Color>) -> Self;
    pub fn side(self, side: AnnotationSide) -> Self;
    pub fn style(self, value: AnnotationStyle) -> Self;
}
pub struct CurrentBuilder { /* private fields */ }
impl CurrentBuilder {
    pub fn new(from: Endpoint, to: Endpoint) -> Self;
    pub fn label(self, label: impl Into<String>) -> Self;
    pub fn color(self, color: impl Into<Color>) -> Self;
    pub fn side(self, side: AnnotationSide) -> Self;
    pub fn position(self, value: AnnotationPosition) -> Self;
}`,
			'Sets the label, color and place of one voltage or current reference. A voltage can be drawn as an arrow or as two signs.',
			{
				example: code`use schemd_core::{AnnotationStyle, SchematicBuilder};

fn main() -> Result<(), schemd_core::Error> {
    SchematicBuilder::new()
        .resistor("R1", |c| c.at(100.0, 100.0))
        .voltage(("R1", "in"), ("R1", "out"), |v| v.label("V_R").style(AnnotationStyle::Signs))
        .current(("R1", "in"), ("R1", "out"), |i| i.label("I"))
        .to_svg()?;
    Ok(())
}`
			}
		),
		core(
			'SubcircuitBuilder',
			'type',
			code`pub struct SubcircuitBuilder { /* private fields */ }
impl SubcircuitBuilder {
    pub fn new(name: impl Into<String>) -> Self;
    pub fn param(self, name: impl Into<String>, default: Option<&str>) -> Self;
    pub fn component(
        self,
        kind: ComponentKind,
        id: impl Into<String>,
        f: impl FnOnce(ComponentBuilder) -> ComponentBuilder,
    ) -> Self;
    pub fn wire(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        f: impl FnOnce(WireBuilder) -> WireBuilder,
    ) -> Self;
    pub fn voltage(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        build: impl FnOnce(VoltageBuilder) -> VoltageBuilder,
    ) -> Self;
    pub fn current(
        self,
        from: impl Into<Endpoint>,
        to: impl Into<Endpoint>,
        build: impl FnOnce(CurrentBuilder) -> CurrentBuilder,
    ) -> Self;
    pub fn expose(self, external_port: impl Into<String>, target: impl Into<Endpoint>) -> Self;
}
pub struct InstanceBuilder { /* private fields */ }
impl InstanceBuilder {
    pub fn new(subcircuit: impl Into<String>, id: impl Into<String>) -> Self;
    pub fn at(self, x: f64, y: f64) -> Self;
    pub fn param(self, name: impl Into<String>, value: impl Into<String>) -> Self;
}`,
			'A subcircuit is a block with parameters, and an instance is one copy of it. Only the ports named by expose can be connected from outside.',
			{
				example: code`use schemd_core::{ComponentKind, SchematicBuilder};

fn main() -> Result<(), schemd_core::Error> {
    SchematicBuilder::new()
        .subcircuit("tap", |s| {
            s.param("value", Some("1 k"))
                .component(ComponentKind::Resistor, "R", |c| c.label("{{value}}").at(0.0, 0.0))
                .expose("in", ("R", "in"))
        })
        .instance("tap", "T1", |i| i.at(100.0, 100.0).param("value", "50"))
        .to_svg()?;
    Ok(())
}`
			}
		),
		core(
			'SchematicAst',
			'type',
			code`pub struct SchematicAst {
    pub title: String,
    pub bounds: Option<(u32, u32)>,
    pub standard: Standard,
    pub labels: Labels,
    pub subcircuits: Vec<SubcircuitDecl>,
    pub components: Vec<ComponentDecl>,
    pub instances: Vec<SubcircuitInstance>,
    pub connections: Vec<ConnectionDecl>,
    pub annotations: Vec<AnnotationDecl>,
}
impl SchematicAst {
    pub fn to_dsl(&self) -> String;
    pub fn fence(&self) -> String;
    pub fn options(&self, limits: Limits) -> Options<'_>;
}
pub struct ComponentDecl {
    pub kind: ComponentKind,
    pub id: String,
    pub label: Option<String>,
    pub placement: Placement,
    pub color: Color,
    pub options: Vec<(String, String)>,
}
pub struct ConnectionDecl {
    pub from: Endpoint,
    pub to: Endpoint,
    pub color: Color,
    pub curve: Curve,
    pub stroke: Option<Stroke>,
    pub signal: Option<SignalKind>,
    pub relation: Option<UmlRelation>,
    pub marker_start: Option<Marker>,
    pub marker_end: Option<Marker>,
    pub net: Option<String>,
    pub width: Option<u16>,
    pub trunk: bool,
    pub label: Option<String>,
}
pub struct AnnotationDecl {
    pub quantity: Quantity,
    pub label: Option<String>,
    pub from: Endpoint,
    pub to: Endpoint,
    pub color: Color,
    pub side: AnnotationSide,
}
pub struct SubcircuitDecl {
    pub name: String,
    pub params: Vec<(String, Option<String>)>,
    pub components: Vec<ComponentDecl>,
    pub instances: Vec<SubcircuitInstance>,
    pub connections: Vec<ConnectionDecl>,
    pub annotations: Vec<AnnotationDecl>,
    pub exposes: Vec<(String, Endpoint)>,
}
pub struct SubcircuitInstance {
    pub subcircuit: String,
    pub id: String,
    pub placement: Placement,
    pub params: Vec<(String, String)>,
}
pub struct Endpoint { pub component: String, pub port: String }
impl Endpoint {
    pub fn new(component: impl Into<String>, port: impl Into<String>) -> Self;
}
pub enum Placement { At(Point), Relative(Vec<PlacementRelation>), Draft }
pub struct PlacementRelation {
    pub kind: PlacementKind,
    pub target: String,
    pub port: Option<String>,
    pub gap: Option<f64>,
    pub own_port: Option<String>,
}`,
			'A drawing as a syntax tree that owns its text. The builder produces it, and a program can read it or change it before compiling.',
			{
				example: code`use schemd_core::{Compiler, Limits};

fn main() -> Result<(), schemd_core::Error> {
    let mut ast = schemd_core::compile("resistor:R1 at (100, 100) #amber")?.to_ast();
    ast.components[0].label = Some("47 k".to_owned());
    let mut compiler = Compiler::default();
    let document = compiler.compile_ast(&ast, Limits::default())?;
    assert_eq!(document.components()[0].label, "47 k");
    Ok(())
}`
			}
		),
		core(
			'ComponentKind',
			'type',
			code`pub enum ComponentKind { Resistor, Capacitor, Inductor, Diode, Transistor, /* 115 kinds */ }
impl ComponentKind {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
    pub fn schema(self) -> Schema;
    pub fn family(self) -> Family;
}
pub enum Color { Semantic(SemanticColor), Css(String), Alias(String) }
impl Color {
    pub fn css(value: impl Into<String>) -> Self;
    pub fn alias(name: impl Into<String>) -> Self;
    pub fn parse_dsl(raw: &str) -> Result<Self>;
}
pub enum SemanticColor { Amber, Blue, Cyan, Purple, Slate, Emerald, Rose }
impl SemanticColor {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum AmplifierType { Opamp, Comparator, Instrumentation }
impl AmplifierType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum CapacitorType { Fixed, Variable, Polarized }
impl CapacitorType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum DiodeType { Standard, Schottky, Zener, Led, Photodiode, Varactor, Scr, Triac }
impl DiodeType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum GroundStyle { Signal, Earth, Chassis }
impl GroundStyle {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum InductorType { Fixed, Coupled, Transformer }
impl InductorType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum LabelPosition { Auto, Top, Bottom, Left, Right }
impl LabelPosition {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum Marker { None, Arrow, OpenArrow, Dot, Triangle, Diamond, DiamondFilled }
impl Marker {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum Orientation { Right, Down, Left, Up }
impl Orientation {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum PlacementKind { LeftOf, RightOf, Above, Below, AlignedX, AlignedY }
impl PlacementKind {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum ResistorType { Fixed, Variable, Rheostat, Potentiometer, Thermistor, Ldr }
impl ResistorType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum SignalKind { Electrical, Digital, Quantum, Classical }
impl SignalKind {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum SourceType {
    VoltageDc, VoltageAc, VoltagePulse, CurrentDc, CurrentAc, Battery, Vcvs, Vccs, Ccvs,
    Cccs,
}
impl SourceType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum Stroke { Solid, Dashed }
impl Stroke {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum SwitchType { Spst, SpstClosed, Spdt, Pushbutton, PushbuttonNc, Relay }
impl SwitchType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum TransformerCore { Iron, Air }
impl TransformerCore {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum TransformerDots { None, Same, Opposite }
impl TransformerDots {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum TransistorType { Npn, Pnp, Nmos, Pmos, Njfet, Pjfet, Nigbt, Pigbt }
impl TransistorType {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum TransistorEnclosure { Circle, None }
impl TransistorEnclosure {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}
pub enum UmlRelation {
    Association, Dependency, Generalization, Realization, Aggregation, Composition,
    Message, Synchronous, Asynchronous, Return, ControlFlow, ObjectFlow, Assembly,
    Delegation, Transition, Include, Extend,
}
impl UmlRelation {
    pub const ALL: &'static [Self];
    pub const fn as_str(self) -> &'static str;
}`,
			'Kinds, colors and options as Rust types. ALL lists every value, and as_str is its name in the source.',
			{
				example: code`use schemd_core::{ComponentKind, DiodeType};

fn main() {
    assert_eq!(ComponentKind::ALL.len(), 115);
    for value in DiodeType::ALL {
        println!("{}", value.as_str());
    }
}`
			}
		),
		core(
			'schema',
			'function',
			code`pub fn schema(kind: &str) -> Option<Schema>;

pub struct Schema {
    pub kind: &'static str,
    pub family: Family,
    pub options: &'static [(&'static str, Rule, &'static str)],
    // private fields
}
impl Schema {
    pub fn values_by_type(&self, option: &str) -> &'static [(&'static str, &'static [&'static str])];
}
pub enum Rule {
    Enum(&'static [&'static str]),
    Range(u16, u16, bool),
    Rows(usize, usize),
    Text(usize, usize),
    Pins(usize),
}
pub const KINDS: &[&str];
pub const CORE_VERSION: &str;
pub const CONTRACT_SHA256: &str;`,
			'Lists the options of a kind with their rules and default values. CORE_VERSION is the npm release that the crate follows.',
			{
				example: code`fn main() {
    let schema = schemd_core::schema("resistor").unwrap();
    for (name, _rule, default) in schema.options {
        println!("{name} = {default}");
    }
    println!("{}", schemd_core::CORE_VERSION);
}`
			}
		),
		core(
			'parse_math_label',
			'function',
			code`pub fn parse_math_label(s: &str) -> Vec<Segment>;
pub fn math_label_text(s: &str) -> Cow<'_, str>;
pub fn math_label_glyph_length(s: &str) -> usize;
pub fn render_math_label(s: &str) -> String;
pub fn text_width(s: &str, size: f64, bold: bool) -> f64;
pub fn format_number(n: f64) -> String;
pub fn milli(n: f64) -> f64;
pub fn parse_color(s: &str) -> Result<(&'static str, String)>;

pub struct Segment { pub kind: Script, pub value: String, pub scale: f64, pub shift: f64 }
pub enum Script { Text, Subscript, Superscript }`,
			'Small functions for programs that draw labels of their own. They read the notation for symbols and indices, and measure text as the compiler does.',
			{
				example: code`use schemd_core::{math_label_text, text_width};

fn main() {
    let text = math_label_text(r"4.7 k\Omega");
    assert_eq!(text, "4.7 k\u{03A9}");
    assert!(text_width(&text, 12.0, false) > 0.0);
}`
			}
		)
	],
	spice: [
		spice(
			'export_source',
			'function',
			code`pub fn export_source(source: &str, opts: &ExportOptions) -> Result<ExportOutput, Error>;
pub fn export_document(doc: &Document<'_>, opts: &ExportOptions) -> Result<ExportOutput, Error>;`,
			'Writes a drawing as a SPICE netlist. export_document takes a drawing that you have already compiled with schemd-core.',
			{
				example: code`use schemd_spice::{ExportOptions, export_source};

fn main() -> Result<(), schemd_spice::Error> {
    let source = r#"source:V1 "5 V" at (100, 100) #blue [type=voltage-dc]
resistor:R1 "1 k" at (300, 100) #amber
V1.positive -> R1.in #blue
R1.out -> V1.negative #slate"#;
    let output = export_source(source, &ExportOptions::default());
    println!("{}", output.map_or_else(|error| error.to_string(), |output| output.netlist));
    Ok(())
}`
			}
		),
		spice(
			'ExportOptions',
			'type',
			code`pub struct ExportOptions {
    pub strict: bool,
    pub dialect: SpiceDialect,
    pub title: Option<String>,
    pub include_models: bool,
    pub default_opamp_gain: f64,
}
pub enum SpiceDialect { NgSpice, LtSpice }

pub struct ExportOutput {
    pub netlist: String,
    pub warnings: Vec<Diagnostic>,
    pub node_map: BTreeMap<usize, String>,
}`,
			'Settings and result of an export. node_map gives the SPICE node for each net of the document.',
			{
				fields: [
					{
						name: 'strict',
						type: 'bool',
						defaultValue: 'false',
						description: 'Returns an error where a value or a connection is missing.'
					},
					{
						name: 'dialect',
						type: 'SpiceDialect',
						defaultValue: 'NgSpice',
						description: 'Simulator that will read the netlist.'
					},
					{
						name: 'title',
						type: 'Option<String>',
						defaultValue: 'None',
						description: 'First line of the netlist. None takes the title of the drawing.'
					},
					{
						name: 'include_models',
						type: 'bool',
						defaultValue: 'true',
						description: 'Adds simple models for semiconductors and operational amplifiers.'
					},
					{
						name: 'default_opamp_gain',
						type: 'f64',
						defaultValue: '1e5',
						description: 'Open-loop gain of the amplifier model.'
					}
				],
				example: code`use schemd_spice::{ExportOptions, SpiceDialect};

fn main() {
    let options = ExportOptions { strict: true, dialect: SpiceDialect::LtSpice, ..ExportOptions::default() };
    assert!(options.include_models);
}`
			}
		),
		spice(
			'import_spice',
			'function',
			code`pub fn import_spice(source: &str, opts: &ImportOptions) -> Result<ImportOutput, Error>;

pub struct ImportOptions {
    pub strict: bool,
    pub title: Option<String>,
    pub verify_topology: bool,
}
pub struct ImportOutput {
    pub dsl: String,
    pub ast: SchematicAst,
    pub warnings: Vec<Diagnostic>,
    pub verified: bool,
}`,
			'Reads a SPICE netlist and writes a drawing without positions. The first line of the text is its title.',
			{
				fields: [
					{
						name: 'strict',
						type: 'bool',
						defaultValue: 'false',
						description: 'Returns an error where the drawing would lose information.'
					},
					{
						name: 'title',
						type: 'Option<String>',
						defaultValue: 'None',
						description: 'Title of the drawing. None takes the first line of the netlist.'
					},
					{
						name: 'verify_topology',
						type: 'bool',
						defaultValue: 'true',
						description: 'Compiles the drawing and compares its connections with the file.'
					}
				],
				example: code`use schemd_spice::{ImportOptions, import_spice};

fn main() -> Result<(), schemd_spice::Error> {
    let netlist = "Divider\nV1 in 0 5\nR1 in out 1k\nR2 out 0 1k\n.end\n";
    let output = import_spice(netlist, &ImportOptions::default())?;
    assert!(output.verified);
    println!("{}", output.dsl);
    Ok(())
}`
			}
		),
		spice(
			'Error',
			'type',
			code`pub enum Error {
    Schemd(schemd_core::Error),
    Diagnostics(Vec<Diagnostic>),
}
pub struct Diagnostic {
    pub severity: Severity,
    pub code: &'static str,
    pub line: usize,
    pub message: String,
    pub hint: Option<String>,
}
pub enum Severity { Warning, Error }`,
			'Schemd is an error of the compiler, and Diagnostics lists problems of the conversion. Warnings use the same Diagnostic type.',
			{
				example: code`use schemd_spice::{Error, ExportOptions, export_source};

fn main() {
    let options = ExportOptions { strict: true, ..ExportOptions::default() };
    match export_source("resistor:R1 at (100, 100) #amber", &options) {
        Err(Error::Diagnostics(list)) => println!("{}", list[0].code),
        other => panic!("{other:?}"),
    }
}`
			}
		),
		spice(
			'value',
			'function',
			code`pub fn parse_schemd_value(label: &str) -> Option<EngineeringValue>;
pub fn parse_spice_value(token: &str) -> Option<EngineeringValue>;
pub fn parse_turns_ratio(label: &str) -> Option<(f64, f64)>;
pub fn format_spice_number(si: f64) -> String;
pub fn is_spice_waveform_expr(label: &str) -> bool;

pub struct EngineeringValue { pub si: f64 }
impl EngineeringValue {
    pub fn to_spice(self) -> String;
    pub fn to_schemd_label(self, unit: UnitKind) -> String;
}
pub enum UnitKind { Ohm, Farad, Henry, Volt, Amp, Dimensionless }`,
			'The module schemd_spice::value reads and writes numbers with prefixes. In SPICE, M means milli and Meg means mega.',
			{
				example: code`use schemd_spice::value::{UnitKind, parse_schemd_value, parse_spice_value};

fn main() {
    assert_eq!(parse_schemd_value(r"10 k\Omega").unwrap().to_spice(), "10k");
    let value = parse_spice_value("1Meg").unwrap();
    println!("{}", value.to_schemd_label(UnitKind::Ohm));
}`
			}
		)
	],
	kicad: [
		kicad(
			'import_kicad_sch',
			'function',
			code`pub fn import_kicad_sch(source: &str, opts: &ImportOptions) -> Result<ImportOutput, Error>;

pub struct ImportOutput {
    pub dsl: String,
    pub ast: SchematicAst,
    pub warnings: Vec<Diagnostic>,
    pub verified: bool,
}`,
			'Reads the text of a .kicad_sch file and writes a drawing. verified is true when its connections match those in the file.',
			{
				example: code`use schemd_kicad::{ImportOptions, import_kicad_sch};

fn main() {
    let error = import_kicad_sch("(kicad_pcb)", &ImportOptions::default()).unwrap_err();
    println!("{error}");
}`
			}
		),
		kicad(
			'ImportOptions',
			'type',
			code`pub struct ImportOptions {
    pub strict: bool,
    pub layout: LayoutMode,
    pub scale: f64,
    pub standard: Standard,
    pub title: Option<String>,
    pub verify_topology: bool,
}
pub enum LayoutMode { Preserve, Auto }`,
			'Settings for an import. Standard is the type from schemd-core.',
			{
				fields: [
					{
						name: 'strict',
						type: 'bool',
						defaultValue: 'false',
						description: 'Returns an error for a symbol or a sheet that has no equivalent.'
					},
					{
						name: 'layout',
						type: 'LayoutMode',
						defaultValue: 'Preserve',
						description: 'Preserve keeps the arrangement of KiCad, and Auto places the parts again.'
					},
					{
						name: 'scale',
						type: 'f64',
						defaultValue: '10.0',
						description: 'Drawing units for one millimeter in KiCad.'
					},
					{
						name: 'standard',
						type: 'Standard',
						defaultValue: 'Ieee',
						description: 'Shape of the symbols.'
					},
					{
						name: 'title',
						type: 'Option<String>',
						defaultValue: 'None',
						description: 'Title of the drawing. None takes the title block of the file.'
					},
					{
						name: 'verify_topology',
						type: 'bool',
						defaultValue: 'true',
						description: 'Compiles the drawing and compares its connections with the file.'
					}
				],
				example: code`use schemd_kicad::{ImportOptions, LayoutMode, Standard};

fn main() {
    let options = ImportOptions { layout: LayoutMode::Auto, standard: Standard::Iec, ..ImportOptions::default() };
    assert!(options.verify_topology);
}`
			}
		),
		kicad(
			'export_kicad_netlist',
			'function',
			code`pub fn export_kicad_netlist(source: &str) -> Result<String, Error>;
pub fn export_kicad_netlist_document(doc: &Document<'_>) -> String;`,
			'Writes the parts and nets as a KiCad netlist. It contains no footprints, and it is not a schematic file.',
			{
				example: code`fn main() -> Result<(), schemd_kicad::Error> {
    let netlist = schemd_kicad::export_kicad_netlist(r#"resistor:R1 "10 k" at (100, 100) #amber"#)?;
    assert!(netlist.contains(r#"(ref "R1")"#));
    Ok(())
}`
			}
		),
		kicad(
			'Error',
			'type',
			code`pub enum Error {
    Schemd(schemd_core::Error),
    Diagnostics(Vec<Diagnostic>),
}
pub struct Diagnostic {
    pub severity: Severity,
    pub code: &'static str,
    pub line: usize,
    pub message: String,
    pub hint: Option<String>,
}
pub enum Severity { Warning, Error }`,
			'Schemd is an error of the compiler, and Diagnostics lists problems of the conversion. Warnings use the same Diagnostic type.',
			{
				example: code`use schemd_kicad::{Error, ImportOptions, import_kicad_sch};

fn main() {
    if let Err(Error::Diagnostics(list)) = import_kicad_sch("(", &ImportOptions::default()) {
        println!("{} on line {}", list[0].code, list[0].line);
    }
}`
			}
		),
		kicad(
			'sexp',
			'function',
			code`pub fn parse(input: &str) -> Result<Sexp, Diagnostic>;

pub enum Sexp { Atom(String, usize), List(Vec<Sexp>, usize) }
impl Sexp {
    pub const fn line(&self) -> usize;
    pub fn as_str(&self) -> Option<&str>;
    pub fn as_f64(&self) -> Option<f64>;
    pub fn list(&self) -> Option<&[Sexp]>;
    pub fn tag(&self) -> Option<&str>;
    pub fn str_at(&self, index: usize) -> Option<&str>;
    pub fn f64_at(&self, index: usize) -> Option<f64>;
    pub fn find(&self, tag: &str) -> Option<&Sexp>;
    pub fn find_all<'a>(&'a self, tag: &'a str) -> impl Iterator<Item = &'a Sexp>;
}`,
			'The module schemd_kicad::sexp reads the nested lists of KiCad files. Use it for details that the importer leaves out.',
			{
				example: code`use schemd_kicad::sexp;

fn main() {
    let file = sexp::parse(r#"(kicad_sch (version 20231120) (paper "A4"))"#).unwrap();
    assert_eq!(file.find("paper").and_then(|paper| paper.str_at(1)), Some("A4"));
}`
			}
		)
	]
};
