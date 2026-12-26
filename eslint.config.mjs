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
          'removePixels state render count gain renderPanel S me busy save paint wanted next goJail game narrow setTab here gl main scene G finish eyeNow look room panel shot peds where'
            .split(' ')
            .map((name) => [name, 'readonly']),
        ),
      },
    },
  },
]
