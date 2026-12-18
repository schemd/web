/**
 * Rebuild the bundled comparisons from repository fixtures only.
 * bun scripts/render-circuitikz-references.ts /path/to/circuitikz-1.8.7/tex
 * Requires Tectonic and Poppler's pdftoppm on PATH. Never run on submitted TeX.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
	CIRCUITIKZ_PRESETS,
	referenceImage,
	toggleVoltageRP
} from '../src/lib/circuitikz-presets.ts';

const texDir = resolve(process.argv[2] ?? '');
if (
	!readFileSync(join(texDir, 'circuitikz.sty'), 'utf8').includes(
		String.raw`\def\pgfcircversion{1.8.7}`
	)
)
	throw new Error('Expected CircuiTikZ 1.8.7');
const cwd = mkdtempSync(join(tmpdir(), 'schemd-reference-'));
try {
	const rendered = new Set<string>();
	for (const preset of CIRCUITIKZ_PRESETS) {
		for (const tex of [preset.tex, toggleVoltageRP(preset.tex)]) {
			const path = referenceImage(tex);
			if (rendered.has(path)) continue;
			const target = resolve('static' + path.slice(0, -4));
			const source = String.raw`\documentclass[border=5pt]{standalone}
\usepackage{circuitikz}
\begin{document}
${tex}
\end{document}
`;
			writeFileSync(join(cwd, 'drawing.tex'), source);
			execFileSync('tectonic', ['-Z', 'search-path=' + texDir, 'drawing.tex'], { cwd });
			execFileSync('pdftoppm', ['-scale-to', '960', '-png', '-singlefile', 'drawing.pdf', target], {
				cwd
			});
			rendered.add(path);
		}
	}
} finally {
	rmSync(cwd, { recursive: true, force: true });
}
