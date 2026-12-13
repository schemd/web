<script module lang="ts">
	export const commands = {
		npm: 'npm install',
		bun: 'bun add',
		pnpm: 'pnpm add',
		yarn: 'yarn add'
	};
</script>

<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let { manager = $bindable('npm') }: { manager?: keyof typeof commands } = $props();
</script>

<div class="seg" role="group" aria-label={t('Package manager')}>
	{#each Object.keys(commands) as key}<button
			type="button"
			aria-pressed={manager === key}
			onclick={() => (manager = key as keyof typeof commands)}
		>
			{key}
		</button>{/each}
</div>
