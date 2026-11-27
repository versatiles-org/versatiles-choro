import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { ExportRequest } from '#lib/api/schemas/index.js';
import { withErrorHandling } from '#lib/server/errors/handler.js';
import { ValidationError } from '#lib/server/errors/errors.js';
import { resolveDataPath } from '#lib/server/filesystem/filesystem.js';
import { convertTiles } from '#lib/server/convert/tiles.js';
import { safeDelete } from '#lib/server/convert/utils.js';
import {
	OVERLAY_DATA_FILENAME,
	buildExportVPL,
	writeOverlayData
} from '#lib/server/export/overlay.js';
import { generateConfig } from '#lib/export/generate-config.js';
import { INDEX_HTML_TEMPLATE } from '#lib/export/templates.js';
import { mkdir, writeFile, copyFile, access } from 'fs/promises';
import { join } from 'path';
import {
	ConcatenatedProgress,
	SimpleProgress,
	progressToStream
} from '#lib/server/progress/index.js';

export const POST: RequestHandler = withErrorHandling(async ({ request }) => {
	const params = v.parse(ExportRequest, await request.json());

	// Resolve output path (within data directory)
	const outputDir = resolveDataPath(params.outputPath);
	const update = params.vpl.update_properties;
	if (!update) throw new ValidationError('An export needs a data file joined to the geometry');

	// Create progress that handles all export steps
	const exportProgress = new ConcatenatedProgress(
		[
			// 1. Create output directory
			() =>
				new SimpleProgress(async () => {
					await mkdir(outputDir, { recursive: true });
				}, 'Creating output directory'),

			// 2. Compute each feature's color and tooltip from the data file
			() =>
				new SimpleProgress(
					() => writeOverlayData(update, params.choropleth, outputDir),
					'Computing colors and tooltips'
				),

			// 3. Export overlay.versatiles with only the computed properties (main work)
			() =>
				convertTiles(
					buildExportVPL(params.vpl, params.outputPath),
					join(outputDir, 'overlay.versatiles')
				),

			// 4. Generate and write config.json
			() =>
				new SimpleProgress(async () => {
					const config = generateConfig({
						overlaySourceFile: 'overlay.versatiles',
						layerName: params.layerName,
						tilejson: params.tilejson,
						choropleth: params.choropleth,
						backgroundStyle: params.backgroundStyle
					});
					await writeFile(join(outputDir, 'config.json'), JSON.stringify(config, null, 2));
				}, 'Writing config.json'),

			// 5. Copy choro-lib.js from build output
			() =>
				new SimpleProgress(async () => {
					const choroLibSource = join(process.cwd(), 'build-lib', 'choro-lib.js');
					try {
						await access(choroLibSource);
						await copyFile(choroLibSource, join(outputDir, 'choro-lib.js'));
					} catch {
						throw new Error(
							'choro-lib.js not found. Please run "npm run build-lib" first to build the library.'
						);
					}
				}, 'Copying choro-lib.js'),

			// 6. Write index.html from embedded template
			() =>
				new SimpleProgress(async () => {
					await writeFile(join(outputDir, 'index.html'), INDEX_HTML_TEMPLATE);
				}, 'Writing index.html')
		],
		// Remove the computed data file, also when a step fails
		() => safeDelete(join(outputDir, OVERLAY_DATA_FILENAME))
	);

	return progressToStream(exportProgress, request.signal);
});
