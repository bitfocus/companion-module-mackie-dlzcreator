import { generateEslintConfig } from '@companion-module/tools/eslint/config.mjs'

export default [
	...(await generateEslintConfig({
		enableTypescript: true,
		ignores: ['reference/**'],
		typescriptRules: {
			'@typescript-eslint/no-unsafe-enum-comparison': 'off',
		},
	})),
	{
		files: ['test/**/*.test.mjs'],
		rules: { 'n/no-unpublished-import': 'off' },
	},
]
