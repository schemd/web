<script lang="ts">
	import { page } from '$app/state';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	const status = $derived(page.status);
	const words = $derived(
		status === 404
			? {
					title: 'Nothing is connected here',
					note: 'This address leads to no page. It may have moved or been renamed.'
				}
			: status === 403
				? {
						title: 'This page is closed',
						note: 'It exists, but it is not open to visitors.'
					}
				: status >= 500
					? {
							title: 'The site made a mistake',
							note: 'Your request was fine and the server failed. Try again in a moment.'
						}
					: {
							title: 'This address could not be used',
							note: 'Something in it could not be read. Check the link or start again.'
						}
	);
	const links = [
		{ href: '/playground/latest', label: 'Open the playground' },
		{ href: '/docs/latest/overview', label: 'Read the docs' },
		{ href: '/', label: 'Go to the home page' }
	];
</script>

<svelte:head>
	<title>{t(words.title)} · schemd</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="fault" aria-labelledby="fault-title">
	<h1 id="fault-title">{t(words.title)}</h1>
	<p class="lead">{t(words.note)}</p>
	<svg viewBox="0 0 640 90" aria-hidden="true">
		<path d="M0 45h150l10-18 16 36 16-36 16 36 16-36 16 36 8-18h112" />
		<path class="gone" d="M440 45h200" />
		<circle cx="366" cy="45" r="6" />
		<circle cx="434" cy="45" r="6" />
	</svg>
	<p class="note">
		{t('Error {0} at {1}', [status, page.url.pathname])}{#if page.error?.message},
			{t(page.error.message)}{/if}
	</p>
	<nav aria-label={t('Recover')}>
		{#each links as link, index (link.href)}
			<a class="btn" class:primary={index === 0} href={href(link.href)}>{t(link.label)}</a>
		{/each}
	</nav>
</section>

<style>
	.fault {
		max-inline-size: 760px;
		min-block-size: 60dvh;
		padding-block: 6vh;
	}
	svg {
		display: block;
		inline-size: 100%;
		margin-block: 32px 20px;
		fill: none;
		stroke: var(--ink);
		stroke-width: 2.5;
		stroke-linejoin: round;
	}
	.gone {
		opacity: 0.35;
	}
	circle {
		fill: var(--field, var(--bg));
	}
	.note {
		overflow-wrap: anywhere;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block-start: 24px;
	}
</style>
