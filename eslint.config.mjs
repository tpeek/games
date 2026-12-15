import js from '@eslint/js'
import globals from 'globals'
export default [
  { ignores: ['reports/**'] },
  js.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        ...Object.fromEntries(
          'removePixels state render count gain renderPanel'
            .split(' ')
            .map((name) => [name, 'readonly']),
        ),
      },
    },
  },
]
