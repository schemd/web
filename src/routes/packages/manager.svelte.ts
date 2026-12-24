import type { Manager } from './install.ts';

/** The package manager a reader picked, so the next package page shows the same one. */
export const picked = $state<{ manager: Manager }>({ manager: 'npm' });
