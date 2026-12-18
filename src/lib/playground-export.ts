export const MAX_RASTER_DIMENSION = 4_096;
export const MAX_RASTER_PIXELS = 16 * 1024 * 1024;

/** Highest safe export scale within both canvas dimension and pixel budgets. */
export function rasterExportScale(width: number, height: number, preferred = 2): number {
	if (
		!Number.isFinite(width) ||
		!Number.isFinite(height) ||
		!Number.isFinite(preferred) ||
		width <= 0 ||
		height <= 0 ||
		preferred <= 0
	) {
		return 0;
	}
	return Math.min(
		preferred,
		MAX_RASTER_DIMENSION / width,
		MAX_RASTER_DIMENSION / height,
		Math.sqrt(MAX_RASTER_PIXELS / (width * height))
	);
}

/** Decode the self-contained SVG only when the user requests a PNG. */
export async function rasterize(
	svg: string,
	width: number,
	height: number,
	preferred = 2
): Promise<Blob> {
	const scale = rasterExportScale(width, height, preferred);
	if (!scale) throw new Error('Invalid raster dimensions.');
	const image = new Image();
	const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
	try {
		image.src = url;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(width * scale);
		canvas.height = Math.round(height * scale);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas unavailable.');
		context.scale(scale, scale);
		context.drawImage(image, 0, 0, width, height);
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed.'))),
				'image/png'
			)
		);
	} finally {
		URL.revokeObjectURL(url);
	}
}
