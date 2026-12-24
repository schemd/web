<script lang="ts">
	/**
	 * One place that states what a page is, for crawlers.
	 *
	 * Before this, only the documentation carried a canonical link and only
	 * three routes carried social metadata, so most of the site published a
	 * title and nothing else. Worse, the engine-versioned routes exist once per
	 * release: fifteen `/playground/x.y.z` URLs and two hundred and ten
	 * `/simulations/…` URLs render near-identical content, and without a
	 * canonical a crawler treats each as a separate page competing with its own
	 * siblings.
	 *
	 * So `canonical` here is the *preferred* URL, not necessarily the current
	 * one: a historical release points at the latest, and the query string is
	 * dropped unless a route says otherwise (a playground URL carries an entire
	 * document in `?code=`, which must never become an indexable page).
	 */
	import {
		hasLocalizedDocs,
		LANGUAGES,
		localized,
		OG_LOCALE,
		unlocalized,
		useLanguage
	} from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();
	import { page } from '$app/state';

	interface Props {
		/** Full document title, including the site suffix. */
		title: string;
		/** One sentence. Search results show roughly 155 characters. */
		description: string;
		/**
		 * Preferred path for this page, absolute from the site root. Defaults to
		 * the current pathname with any query string removed.
		 */
		canonicalPath?: string;
		/** `article` for documentation and changelog entries; `website` otherwise. */
		type?: 'website' | 'article';
		/** Absolute-from-root path of the social preview image. */
		image?: string;
		/** Keep this page out of the index — authoring surfaces and errors. */
		noindex?: boolean;
		/**
		 * Query keys that identify a distinct user document on this route. Keep its
		 * self-canonical out of language alternates and social preview metadata.
		 */
		stateKeys?: readonly string[];
		/** Extra JSON-LD, already serialized, appended after the defaults. */
		jsonLd?: string;
	}

	let {
		title,
		description,
		canonicalPath,
		type = 'website',
		image = '/brand/social-card.jpg',
		noindex = false,
		stateKeys,
		jsonLd
	}: Props = $props();

	const origin = $derived(page.url.origin);
	const rawPath = $derived(canonicalPath ?? page.url.pathname);
	const barePath = $derived(unlocalized(rawPath));
	const docLineMatch = $derived(/^\/docs\/(\d+\.\d+)\//.exec(barePath));
	const availableLocales = $derived(
		docLineMatch
			? LANGUAGES.map((lang) => lang.code).filter((code) =>
					hasLocalizedDocs(code, docLineMatch[1]!)
				)
			: LANGUAGES.map((lang) => lang.code)
	);
	const english = $derived(`${origin}${localized(rawPath, 'en')}`);
	const currentTranslated = $derived(availableLocales.includes(locale()));
	const hasState = $derived(stateKeys?.some((key) => page.url.searchParams.has(key)));
	const publicUrl = $derived(
		`${origin}${currentTranslated ? href(rawPath) : localized(rawPath, 'en')}`
	);
	const canonical = $derived(hasState ? origin + page.url.pathname + page.url.search : publicUrl);
	const metaTitle = $derived(t(title));
	const metaDescription = $derived(t(description));
	const imageUrl = $derived(`${origin}${image}`);

	/*
	 * A component cannot contain the literal closing script tag, so it is
	 * assembled from a fragment. `JSON.stringify` escapes nothing that is
	 * HTML-significant — a `<` inside a string value survives verbatim — so
	 * every `<` becomes its `<` JSON escape before the payload is written.
	 * That parses back to the same document and cannot close the block early.
	 */
	function ldBlock(payload: string): string {
		return `<script type="application/ld+json">${payload.replaceAll('<', '\\u003c')}</${'script'}>`;
	}

	const websiteLd = $derived(
		ldBlock(
			JSON.stringify({
				'@context': 'https://schema.org',
				'@type': 'WebSite',
				name: 'schemd',
				alternateName: 'schemd, the vector schematic compiler',
				url: `${origin}${href('/')}`,
				inLanguage: locale(),
				publisher: {
					'@type': 'Person',
					name: 'John Owolabi Idogun',
					url: 'https://www.johnowolabiidogun.dev'
				}
			})
		)
	);
</script>

<svelte:head>
	<title>{metaTitle}</title>
	<meta name="description" content={metaDescription} />
	<link rel="canonical" href={canonical} />
	{#if !hasState && availableLocales.length > 1}
		{#each availableLocales as lang (lang)}
			<link rel="alternate" hreflang={lang} href={`${origin}${localized(rawPath, lang)}`} />
		{/each}
		<link rel="alternate" hreflang="x-default" href={english} />
	{/if}

	{#if noindex || hasState}
		<meta name="robots" content="noindex, follow" />
	{:else}
		<!-- `max-image-preview:large` is what lets a compiled schematic appear as
		     a full-width result image rather than a thumbnail. -->
		<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
	{/if}

	<meta property="og:site_name" content="schemd" />
	<meta property="og:locale" content={OG_LOCALE[locale()]} />
	<meta property="og:type" content={type} />
	<meta property="og:title" content={metaTitle} />
	<meta property="og:description" content={metaDescription} />
	<meta property="og:url" content={publicUrl} />
	<meta property="og:image" content={imageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={t('schemd: schematics compiled from plain text')} />

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={metaTitle} />
	<meta name="twitter:description" content={metaDescription} />
	<meta name="twitter:image" content={imageUrl} />
	<meta name="twitter:creator" content="@Sirneij" />

	{@html websiteLd}
	{#if jsonLd}
		{@html ldBlock(jsonLd)}
	{/if}
</svelte:head>
