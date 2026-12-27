/**
 * Live explorer for `@schemd/core/grammar` and `@schemd/core/diagnostics` sub-codes.
 *
 * Strictly server-loaded so the grammar generators and full descriptor stay off
 * the client JavaScript graph.
 */
import type { PageServerLoad } from './$types';
import {
	buildSchemdEbnf,
	buildSchemdGbnf,
	buildSchemdJsonSchema,
	SCHEMATIC_GRAMMAR_VERSION,
	SCHEMATIC_LANGUAGE_DESCRIPTOR,
	SCHEMATIC_MATH_COMMANDS
} from '@schemd/core/grammar';
import { SCHEMATIC_DIAGNOSTIC_SUBCODES } from '@schemd/core/diagnostics';
import { WEBSITE_CORE_VERSION } from '#lib/server/registry.ts';
import { LATEST_DOCUMENTED_VERSION } from '#lib/server/versions.ts';

const ebnf = buildSchemdEbnf();
const gbnf = buildSchemdGbnf();
const jsonSchema = `${JSON.stringify(buildSchemdJsonSchema(), null, 2)}\n`;
const mathCommands = Object.entries(SCHEMATIC_MATH_COMMANDS).map(([command, symbol]) => ({
	command,
	symbol
}));
const componentCount = Object.keys(SCHEMATIC_LANGUAGE_DESCRIPTOR.components).length;

export const load: PageServerLoad = () => ({
	engineVersion: WEBSITE_CORE_VERSION,
	docLine: LATEST_DOCUMENTED_VERSION,
	grammarVersion: SCHEMATIC_GRAMMAR_VERSION,
	componentCount,
	mathCommands,
	mathWrappers: SCHEMATIC_LANGUAGE_DESCRIPTOR.math.wrappers,
	mathEscapes: SCHEMATIC_LANGUAGE_DESCRIPTOR.math.escapes,
	colors: SCHEMATIC_LANGUAGE_DESCRIPTOR.colors.semantic,
	placement: SCHEMATIC_LANGUAGE_DESCRIPTOR.placement,
	connection: {
		curves: SCHEMATIC_LANGUAGE_DESCRIPTOR.connection.curves,
		signalKinds: SCHEMATIC_LANGUAGE_DESCRIPTOR.connection.signalKinds,
		markers: SCHEMATIC_LANGUAGE_DESCRIPTOR.connection.markers,
		flags: SCHEMATIC_LANGUAGE_DESCRIPTOR.connection.flags
	},
	reference: SCHEMATIC_LANGUAGE_DESCRIPTOR.annotation,
	fence: SCHEMATIC_LANGUAGE_DESCRIPTOR.fence,
	subcodes: SCHEMATIC_DIAGNOSTIC_SUBCODES,
	artifacts: {
		ebnf: { text: ebnf, bytes: Buffer.byteLength(ebnf) },
		gbnf: { text: gbnf, bytes: Buffer.byteLength(gbnf) },
		'json-schema': { text: jsonSchema, bytes: Buffer.byteLength(jsonSchema) }
	}
});
