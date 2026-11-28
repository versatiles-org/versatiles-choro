import type {
	VPLParam,
	VPLParamFilter,
	VPLParamFilterLayers,
	VPLParamFilterProperties,
	VPLParamFromContainer,
	VPLParamMetaUpdate,
	VPLParamUpdateProperties
} from '#lib/api/schemas/index.js';
import { resolveDataPath } from '#lib/server/filesystem/filesystem.js';
import * as v from 'valibot';

/**
 * Writes a value as a double-quoted VPL string, escaping `\`, `"`, line breaks and tabs.
 */
export function vplString(value: string | number | boolean): string {
	const escaped = String(value)
		.replaceAll('\\', '\\\\')
		.replaceAll('"', '\\"')
		.replaceAll('\n', '\\n')
		.replaceAll('\t', '\\t');
	return `"${escaped}"`;
}

/**
 * The form sends a tab separator as the two characters `\t`.
 */
function separatorChar(separator: string): string {
	return separator === '\\t' ? '\t' : separator;
}

export function buildVPL(vpl: v.InferOutput<typeof VPLParam>): string {
	const commands: (string | null)[] = [];

	commands.push(buildVPLFrom(vpl.from_container));

	if (vpl.update_properties) commands.push(buildVPLUpdateProperties(vpl.update_properties));

	if (vpl.filter_layers) commands.push(buildVPLFilterLayers(vpl.filter_layers));

	if (vpl.filter_properties) commands.push(buildVPLFilterProperties(vpl.filter_properties));

	if (vpl.filter) commands.push(buildVPLFilter(vpl.filter));

	if (vpl.meta_update) commands.push(buildVPLMetaUpdate(vpl.meta_update));

	return commands.filter(Boolean).join('\n   | ');
}

export function buildVPLFrom(p: v.InferOutput<typeof VPLParamFromContainer>): string {
	return `from_container filename=${vplString(resolveDataPath(p.filename))}`;
}

export function buildVPLUpdateProperties(
	p: v.InferOutput<typeof VPLParamUpdateProperties>
): string | null {
	const parts = [
		'vector_update_properties',
		`data_source_path=${vplString(resolveDataPath(p.data_source_path))}`,
		`layer_name=${vplString(p.layer_name)}`,
		`id_field_tiles=${vplString(p.id_field_tiles)}`,
		`id_field_data=${vplString(p.id_field_data)}`,
		p.remove_non_matching ? `remove_non_matching=${vplString(p.remove_non_matching)}` : null,
		'include_id="true"',
		p.field_separator ? `field_separator=${vplString(separatorChar(p.field_separator))}` : null,
		p.decimal_separator ? `decimal_separator=${vplString(p.decimal_separator)}` : null
	].filter(Boolean);
	return parts.join(' ');
}

export function buildVPLFilterLayers(p: v.InferOutput<typeof VPLParamFilterLayers>): string | null {
	const parts = [
		'vector_filter_layers',
		`filter=[${p.layer_names.map((name) => vplString(name.trim())).join(',')}]`,
		p.invert ? `invert=${vplString(p.invert)}` : null
	].filter(Boolean);
	return parts.join(' ');
}

export function buildVPLFilterProperties(
	p: v.InferOutput<typeof VPLParamFilterProperties>
): string | null {
	const parts = [
		'vector_filter_properties',
		`regex=${vplString(p.regex)}`,
		p.invert ? `invert=${vplString(p.invert)}` : null
	].filter(Boolean);
	return parts.join(' ');
}

export function buildVPLFilter(p: v.InferOutput<typeof VPLParamFilter>): string | null {
	const parts = [];
	if (p.minZoom !== undefined) parts.push(`level_min="${p.minZoom}"`);
	if (p.maxZoom !== undefined) parts.push(`level_max="${p.maxZoom}"`);
	if (p.bounds !== undefined) parts.push(`bbox=[${p.bounds.join(',')}]`);
	return ['filter', ...parts].join(' ');
}

export function buildVPLMetaUpdate(p: v.InferOutput<typeof VPLParamMetaUpdate>): string | null {
	const parts = [];
	if (p.attribution !== undefined) parts.push(`attribution=${vplString(p.attribution)}`);
	if (p.name !== undefined) parts.push(`name=${vplString(p.name)}`);
	if (p.description !== undefined) parts.push(`description=${vplString(p.description)}`);
	if (parts.length === 0) return null;
	return ['meta_update', ...parts].join(' ');
}
