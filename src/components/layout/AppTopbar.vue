<script setup>
import { Menu, Moon, Sun } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useTheme } from '@/composables/useTheme'

const emit = defineEmits(['toggle-sidebar'])

const route = useRoute()
const { isDark, toggleTheme } = useTheme()

const pageTitle = computed(() => route.meta?.title || 'Panel')
</script>

<template>
  <header class="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-900 sm:px-6 lg:px-8">
    <div class="flex items-center gap-3">
      <button
        type="button"
        class="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 lg:hidden"
        aria-label="Abrir menú de navegación"
        @click="emit('toggle-sidebar')"
      >
        <Menu class="h-5 w-5" />
      </button>

      <h1 class="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-lg">
        {{ pageTitle }}
      </h1>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        class="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
        :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        @click="toggleTheme"
      >
        <Sun v-if="isDark" class="h-4 w-4 text-brand-dark" />
        <Moon v-else class="h-4 w-4 text-brand-light" />
        <span class="hidden sm:inline">{{ isDark ? 'Claro' : 'Oscuro' }}</span>
      </button>
    </div>
  </header>
</template>
