<script setup>
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, Moon, Sun, Truck } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const { isDark, toggleTheme } = useTheme()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const errorMessage = ref('')
const submitting = ref(false)

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function mapAuthError(error) {
  const raw = error?.message || ''
  const normalized = raw.toLowerCase()

  if (normalized.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.'
  }
  if (normalized.includes('unable to validate email') || normalized.includes('invalid format')) {
    return 'Ingresa un correo electrónico válido.'
  }
  if (normalized.includes('email not confirmed')) {
    return 'Tu correo electrónico aún no ha sido confirmado.'
  }
  if (normalized.includes('too many requests')) {
    return 'Demasiados intentos fallidos. Espera un momento e inténtalo de nuevo.'
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'No se pudo conectar con el servidor de autenticación.'
  }

  return raw || 'No se pudo iniciar sesión. Inténtalo nuevamente.'
}

function getSafeRedirect() {
  const redirect = route.query?.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') && redirect !== '/login') {
    return redirect
  }
  return '/camiones'
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''

  const trimmedEmail = email.value.trim()
  if (!trimmedEmail || !password.value) {
    errorMessage.value = 'Ingresa tu correo electrónico y contraseña.'
    return
  }

  if (!EMAIL_REGEX.test(trimmedEmail)) {
    errorMessage.value = 'Ingresa un correo electrónico válido.'
    return
  }

  submitting.value = true
  try {
    await authStore.login(trimmedEmail, password.value)
    await router.replace(getSafeRedirect())
  } catch (error) {
    errorMessage.value = mapAuthError(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="relative flex min-h-screen flex-col justify-center bg-zinc-50 px-4 py-12 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 sm:px-6 lg:px-8">
    <div class="absolute right-4 top-4 sm:right-6 sm:top-6">
      <ActionTooltip :text="isDark ? 'Modo claro' : 'Modo oscuro'">
        <button
          type="button"
          class="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
          :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="h-4 w-4 text-brand-dark" />
          <Moon v-else class="h-4 w-4 text-brand-light" />
        </button>
      </ActionTooltip>
    </div>

    <div class="mx-auto w-full max-w-sm">
      <div class="mb-8 flex flex-col items-center text-center">
        <div class="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm dark:bg-brand-dark dark:text-zinc-950">
          <Truck class="h-6 w-6" />
        </div>
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Control Fletes
        </h1>
        <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Inicia sesión para acceder a la plataforma
        </p>
      </div>

      <div class="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-7">
        <form class="space-y-5" novalidate @submit.prevent="handleSubmit">
          <div
            v-if="errorMessage"
            role="alert"
            class="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>{{ errorMessage }}</span>
          </div>

          <div class="space-y-1.5">
            <label
              for="login-email"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Correo electrónico
            </label>
            <div class="relative">
              <Mail class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id="login-email"
                v-model="email"
                type="email"
                autocomplete="email"
                required
                :disabled="submitting"
                placeholder="correo@empresa.com"
                class="block w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-10 pr-3 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <label
              for="login-password"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Contraseña
            </label>
            <div class="relative">
              <Lock class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                required
                :disabled="submitting"
                placeholder="••••••••"
                class="block w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-10 pr-10 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
              <button
                type="button"
                tabindex="-1"
                class="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-zinc-700 dark:text-slate-500 dark:hover:text-zinc-200"
                :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <button
            type="submit"
            :disabled="submitting || authStore.loading"
            class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-light px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-brand-light/40 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus:ring-brand-dark/40 dark:focus:ring-offset-zinc-900"
          >
            <Loader2 v-if="submitting || authStore.loading" class="h-4 w-4 animate-spin" />
            <span>{{ submitting || authStore.loading ? 'Ingresando...' : 'Iniciar sesión' }}</span>
          </button>
        </form>
      </div>

      <p class="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Sistema de Gestión Logística
      </p>
    </div>
  </div>
</template>
