const plugin = require('tailwindcss/plugin')

module.exports = {
  mode: 'jit',
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    fontFamily: {
      sans: ['Mona Sans', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Microsoft YaHei', 'system-ui', '-apple-system', 'sans-serif']
    },
    extend: {
      textShadow: {
        sm: '0 1px 2px var(--tw-shadow-color)',
        DEFAULT: '0 2px 4px var(--tw-shadow-color)',
        lg: '0 8px 16px var(--tw-shadow-color)'
      },
      colors: {
        red: {
          50: '#fef6f6',
          100: '#fdecec',
          200: '#facccf',
          300: '#f8acaf',
          400: '#f47f7e',
          500: '#f2504e',
          600: '#d61c1c',
          700: '#b51717',
          800: '#930f0f',
          900: '#770b0b'
        },
        accent: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#14b8a6',
          500: '#0f766e',
          600: '#115e59',
          700: '#134e4a',
          800: '#0d3b38',
          900: '#042f2e'
        },
        light: {
          50: '#ffffff',
          100: '#fafafa',
          200: '#f4f5f7',
          300: '#ecedf0',
          400: '#e2e5ea',
          500: '#cbd0d9',
          600: '#9da5b4',
          700: '#767f90',
          800: '#565e6d',
          900: '#3c424f'
        },
        main: {
          50: '#f8f9fb',
          100: '#f1f3f6',
          200: '#e2e6ec',
          300: '#c7cdd8',
          400: '#6b7280',
          500: '#4b5563',
          600: '#374151',
          700: '#272f3c',
          800: '#1b212c',
          900: '#11151d'
        },
        dark: {
          50: '#f4f4f5',
          100: '#eae9eb',
          200: '#cac8cd',
          300: '#aaa7ae',
          400: '#6a6472',
          500: '#2a2235',
          600: '#261f30',
          700: '#201a28',
          800: '#191420',
          900: '#15111a'
        },
        darkAccent: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#0d9488',
          600: '#0f766e',
          700: '#115e59',
          800: '#134e4a',
          900: '#042f2e'
        },
        darkMain: {
          50: '#4b5263',
          100: '#3f4554',
          200: '#353a47',
          300: '#2e3340',
          400: '#262b36',
          500: '#20242e',
          600: '#1a1d26',
          700: '#151820',
          800: '#111318',
          900: '#0b0d11'
        },
        darkLight: {
          50: '#949ba8',
          100: '#828998',
          200: '#6f7686',
          300: '#5b6271',
          400: '#3e4452',
          500: '#232834',
          600: '#1d212b',
          700: '#181b24',
          800: '#13161d',
          900: '#0e1016'
        }
      }
    }
  },
  plugins: [
    plugin(function ({ addUtilities }) {
      addUtilities({
        '.bg-overlay': {
          background: 'linear-gradient(var(--overlay-angle, 0deg), var(--overlay-colors)), var(--overlay-image)',
          'background-position': 'center',
          'background-size': 'cover',
          'background-repeat': 'no-repeat'
        }
      })
    }),
    plugin(function ({ matchUtilities, theme }) {
      matchUtilities(
        {
          'text-shadow': (value) => ({
            textShadow: value
          })
        },
        { values: theme('textShadow') }
      )
    }),
    require('daisyui'),
    require('tailwind-scrollbar')({ nocompatible: true }),
    require('tailwind-filter-utilities'),
    require('@tailwindcss/typography')
  ],
  daisyui: {
    themes: false,
    darkTheme: 'light'
  }
}
