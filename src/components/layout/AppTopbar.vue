<script setup>
import { Loader2, LogOut, Menu, Moon, Sun } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const emit = defineEmits(['toggle-sidebar'])

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { isDark, toggleTheme } = useTheme()

const loggingOut = ref(false)

const pageTitle = computed(() => route.meta?.title || 'Panel')

async function handleLogout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await authStore.logout()
    await router.replace({ name: 'login' })
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <header class="sticky top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900 sm:px-6 lg:px-8">
    <div class="flex min-w-0 items-center gap-3">
      <button
        type="button"
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 lg:hidden"
        aria-label="Abrir menú de navegación"
        @click="emit('toggle-sidebar')"
      >
        <Menu class="h-5 w-5" />
      </button>

      <h1 class="truncate text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-lg">
        {{ pageTitle }}
      </h1>
    </div>

    <div class="flex min-w-0 items-center gap-2 sm:shrink-0 sm:gap-3">
      <div
        v-if="authStore.isAuthenticated"
        class="flex min-w-0 items-center gap-2.5 border-r border-zinc-200 pr-2 dark:border-zinc-800 sm:pr-3"
      >
        <div class="flex min-w-0 flex-col items-end leading-tight">
          <span
            class="break-words text-right text-xs font-semibold text-zinc-900 dark:text-zinc-100 sm:whitespace-nowrap sm:text-sm"
          >
            {{ authStore.displayName }}
          </span>
          <span
            :class="[
              'mt-0.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium sm:text-[11px]',
              authStore.isAdmin
                ? 'bg-teal-50 text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20'
                : 'bg-zinc-100 text-slate-600 ring-1 ring-inset ring-zinc-300/60 dark:bg-zinc-800 dark:text-slate-300 dark:ring-zinc-700',
            ]"
          >
            {{ authStore.roleLabel }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
        :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        :title="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        @click="toggleTheme"
      >
        <Sun v-if="isDark" class="h-4 w-4 text-brand-dark" />
        <Moon v-else class="h-4 w-4 text-brand-light" />
      </button>

      <button
        v-if="authStore.isAuthenticated"
        type="button"
        :disabled="loggingOut"
        class="inline-flex h-9 shrink-0 items-center gap-2 rounded-md border border-zinc-200 bg-white px-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400 sm:px-3"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        @click="handleLogout"
      >
        <Loader2 v-if="loggingOut" class="h-4 w-4 animate-spin" />
        <LogOut v-else class="h-4 w-4" />
        <span class="hidden sm:inline">{{ loggingOut ? 'Saliendo...' : 'Cerrar sesión' }}</span>
      </button>
    </div>
  </header>
</template>
