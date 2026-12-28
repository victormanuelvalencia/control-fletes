import { computed, ref } from 'vue'

const STORAGE_KEY = 'control-fletes-theme'
const theme = ref('light')
let initialized = false

function applyTheme(value) {
  const root = document.documentElement
  if (value === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

export function initTheme() {
  if (initialized) return
  initialized = true

  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') {
    theme.value = saved
  } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    theme.value = 'dark'
  } else {
    theme.value = 'light'
  }

  applyTheme(theme.value)
}

export function useTheme() {
  if (!initialized && typeof window !== 'undefined') {
    initTheme()
  }

  const isDark = computed(() => theme.value === 'dark')

  function setTheme(value) {
    const next = value === 'dark' ? 'dark' : 'light'
    theme.value = next
    localStorage.setItem(STORAGE_KEY, next)
    applyTheme(next)
  }

  function toggleTheme() {
    setTheme(isDark.value ? 'light' : 'dark')
  }

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
  }
}
