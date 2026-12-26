/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	plugins: ['prettier-plugin-svelte'],
	overrides: [
		{ files: '*.svelte', options: { parser: 'svelte' } },
		// Code blocks in the guides are compared with what the packages print.
		{
			files: 'src/lib/content/packages/**/*.md',
			options: { embeddedLanguageFormatting: 'off' }
		}
	]
};

export default config;
