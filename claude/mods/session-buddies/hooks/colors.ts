import { makeColors } from './make-colors.js'

// モノクロの濃淡を土台に、アクセントは落ち着いた青、警告はオレンジ。緑と赤は彩度を落とす
export const { theme, problems } = makeColors({
  label: 'Session buddies',
  roles: { accent: '#3a6ea5', danger: '#b4534b', success: '#5b8a5f', warning: '#d9822b', pro: '#6b6f8a' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#eceef0',
        'surface-1': '#f3f4f5',
        'surface-2': '#f9f9fa',
        'text-primary': '#1d1f22',
        'text-secondary': '#45484d',
        'text-muted': '#686c72',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#141516',
        'surface-1': '#1b1c1e',
        'surface-2': '#222326',
        'surface-3': '#28292c',
        'text-primary': '#ececed',
        'text-secondary': '#c2c4c7',
        'text-muted': '#9a9da2',
      },
    },
  },
})
