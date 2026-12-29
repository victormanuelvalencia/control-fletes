<script setup>
import { ChevronDown, KeyRound, Loader2, LogOut, Menu, Moon, Sun, User } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const emit = defineEmits(['toggle-sidebar'])

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const uiStore = useUiStore()
const { isDark, toggleTheme } = useTheme()

const loggingOut = ref(false)
const isUserMenuOpen = ref(false)
const userMenuRef = ref(null)

const pageTitle = computed(() => route.meta?.title || 'Panel')

function toggleUserMenu() {
  isUserMenuOpen.value = !isUserMenuOpen.value
}

function closeUserMenu() {
  isUserMenuOpen.value = false
}

function handleOpenEditProfile() {
  closeUserMenu()
  uiStore.openEditProfileModal()
}

function handleOpenChangePassword() {
  closeUserMenu()
  uiStore.openChangePasswordModal()
}

function handleDocumentClick(event) {
  if (!isUserMenuOpen.value) return
  if (userMenuRef.value && !userMenuRef.value.contains(event.target)) {
    closeUserMenu()
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && isUserMenuOpen.value) {
    closeUserMenu()
  }
}

watch(
  () => route.fullPath,
  () => {
    closeUserMenu()
  }
)

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('keydown', handleKeydown)
})

async function handleLogout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    closeUserMenu()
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
      <ActionTooltip :text="isDark ? 'Modo claro' : 'Modo oscuro'">
        <button
          type="button"
          class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
          :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="h-4 w-4 text-brand-dark" />
          <Moon v-else class="h-4 w-4 text-brand-light" />
        </button>
      </ActionTooltip>

      <div
        v-if="authStore.isAuthenticated"
        ref="userMenuRef"
        class="relative min-w-0"
      >
        <button
          type="button"
          class="flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-left transition-colors hover:border-zinc-200 hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-brand-light/20 dark:hover:border-zinc-800 dark:hover:bg-zinc-800/70 dark:focus:ring-brand-dark/20"
          :aria-expanded="isUserMenuOpen"
          aria-haspopup="menu"
          aria-label="Menú de usuario"
          @click="toggleUserMenu"
        >
          <div class="flex min-w-0 flex-col items-end leading-tight">
            <span class="flex max-w-[140px] items-center gap-1.5 sm:max-w-[220px]">
              <span
                v-if="authStore.mustChangePassword"
                class="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                title="Recomendado cambiar contraseña temporal"
              />
              <span class="truncate text-right text-xs font-semibold text-zinc-900 dark:text-zinc-100 sm:text-sm">
                {{ authStore.displayName }}
              </span>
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

          <ChevronDown
            :class="[
              'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 dark:text-slate-500',
              isUserMenuOpen ? 'rotate-180' : '',
            ]"
          />
        </button>

        <div
          v-if="isUserMenuOpen"
          role="menu"
          aria-label="Opciones de cuenta"
          class="absolute right-0 z-40 mt-2 w-60 max-w-[calc(100vw-2rem)] origin-top-right rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div class="border-b border-zinc-100 px-3 py-2.5 dark:border-zinc-800">
            <p class="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {{ authStore.displayName }}
            </p>
            <p
              v-if="authStore.displayEmail"
              class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
            >
              {{ authStore.displayEmail }}
            </p>
          </div>

          <div class="py-1">
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              @click="handleOpenEditProfile"
            >
              <User class="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              <span>Editar perfil</span>
            </button>

            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              @click="handleOpenChangePassword"
            >
              <span class="flex items-center gap-2.5">
                <KeyRound class="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <span>Cambiar contraseña</span>
              </span>
              <span
                v-if="authStore.mustChangePassword"
                class="h-2 w-2 shrink-0 rounded-full bg-amber-500"
              />
            </button>
          </div>

          <div class="border-t border-zinc-100 pt-1 dark:border-zinc-800">
            <button
              type="button"
              role="menuitem"
              :disabled="loggingOut"
              class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
              @click="handleLogout"
            >
              <Loader2 v-if="loggingOut" class="h-4 w-4 shrink-0 animate-spin" />
              <LogOut v-else class="h-4 w-4 shrink-0" />
              <span>{{ loggingOut ? 'Saliendo...' : 'Cerrar sesión' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </header>
</template>
