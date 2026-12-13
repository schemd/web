/** Canonical path for an ecosystem package (`@schemd/core` is the main site). */
export function packageHref(slug: string): string {
	return slug === 'core' ? '/' : '/packages/' + slug;
}
