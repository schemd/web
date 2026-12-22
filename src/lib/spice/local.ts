// Vite resolves an empty glob in a clean checkout. The public UI then uses
// recorded examples only and never suggests that a live converter is present.
const manifests = import.meta.glob<{ sha256: string }>('./spice-local.json', {
	eager: true,
	import: 'default'
});
export const spiceModule = Object.values(manifests)[0]?.sha256;
