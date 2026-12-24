import type { Fence } from '#lib/packages/run.ts';
import type { WorkspaceQueryState } from '#lib/state-uri.ts';

/** The sheet settings of the playground, as the packages take them. */
export const fenceOf = (state: WorkspaceQueryState): Fence => ({
	title: state.title,
	bounds: state.autoBounds ? 'auto' : { width: state.width, height: state.height },
	labels: state.labels,
	standard: state.standard
});
