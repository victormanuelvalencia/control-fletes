<script setup>
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'updated'])

const authStore = useAuthStore()

const form = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const visibility = reactive({
  current: false,
  next: false,
  confirm: false,
})

const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

function resetState() {
  form.currentPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
  visibility.current = false
  visibility.next = false
  visibility.confirm = false
  errorMessage.value = ''
  successMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetState()
    }
  }
)

function handleClose() {
  if (submitting.value) return
  emit('close')
}

function handleKeydown(event) {
  if (event.key === 'Escape' && props.open && !submitting.value) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})

function mapUpdateError(error) {
  const raw = error?.message || ''
  const normalized = raw.toLowerCase()

  if (normalized.includes('contraseña actual es incorrecta')) {
    return 'La contraseña actual es incorrecta'
  }
  if (normalized.includes('different from the old password') || normalized.includes('same_password')) {
    return 'La nueva contraseña debe ser diferente a la contraseña actual.'
  }
  if (normalized.includes('at least 6 characters')) {
    return 'La nueva contraseña debe tener al menos 6 caracteres.'
  }
  if (normalized.includes('too many requests')) {
    return 'Demasiados intentos. Espera un momento e inténtalo nuevamente.'
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'No se pudo conectar con el servidor. Inténtalo nuevamente.'
  }

  return raw || 'No se pudo actualizar la contraseña.'
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''
  successMessage.value = ''

  const { currentPassword, newPassword, confirmPassword } = form

  if (!currentPassword) {
    errorMessage.value = 'Ingresa tu contraseña actual.'
    return
  }

  if (!newPassword || newPassword.length < 6) {
    errorMessage.value = 'La nueva contraseña debe tener al menos 6 caracteres.'
    return
  }

  if (newPassword === '123456') {
    errorMessage.value = 'La nueva contraseña debe ser diferente a la contraseña temporal 123456.'
    return
  }

  if (newPassword === currentPassword) {
    errorMessage.value = 'La nueva contraseña debe ser diferente a la contraseña actual.'
    return
  }

  if (newPassword !== confirmPassword) {
    errorMessage.value = 'La confirmación de la nueva contraseña no coincide.'
    return
  }

  submitting.value = true
  try {
    await authStore.changePassword({
      currentPassword,
      newPassword,
    })

    form.currentPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
    successMessage.value = 'Tu contraseña se actualizó correctamente.'
    emit('updated')
  } catch (error) {
    errorMessage.value = mapUpdateError(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-modal-title"
    >
      <div
        class="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px]"
        aria-hidden="true"
        @click="handleClose"
      />

      <div class="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-brand-light dark:bg-teal-950/70 dark:text-brand-dark">
              <KeyRound class="h-4 w-4" />
            </div>
            <h3
              id="change-password-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Cambiar contraseña
            </h3>
          </div>

          <button
            type="button"
            :disabled="submitting"
            class="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar modal"
            @click="handleClose"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="successMessage" class="space-y-5 p-5">
          <div
            role="status"
            class="flex items-start gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3.5 text-sm text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200"
          >
            <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-brand-light dark:text-brand-dark" />
            <div class="space-y-1">
              <p class="font-semibold">Contraseña actualizada</p>
              <p class="text-xs leading-relaxed text-teal-700 dark:text-teal-300">
                {{ successMessage }}
              </p>
            </div>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              class="inline-flex w-full items-center justify-center rounded-lg bg-brand-light px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400 sm:w-auto"
              @click="handleClose"
            >
              Aceptar
            </button>
          </div>
        </div>

        <form v-else class="space-y-4 p-5" novalidate @submit.prevent="handleSubmit">
          <div
            v-if="errorMessage"
            role="alert"
            class="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>{{ errorMessage }}</span>
          </div>

          <div class="space-y-1.5">
            <label
              for="change-password-current"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Contraseña actual
            </label>
            <div class="relative">
              <input
                id="change-password-current"
                v-model="form.currentPassword"
                :type="visibility.current ? 'text' : 'password'"
                autocomplete="current-password"
                required
                :disabled="submitting"
                placeholder="Ingresa tu contraseña actual"
                class="block w-full rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-10 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
              <button
                type="button"
                tabindex="-1"
                class="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-zinc-700 dark:text-slate-500 dark:hover:text-zinc-200"
                :aria-label="visibility.current ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'"
                @click="visibility.current = !visibility.current"
              >
                <EyeOff v-if="visibility.current" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label
              for="change-password-new"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Nueva contraseña
            </label>
            <div class="relative">
              <input
                id="change-password-new"
                v-model="form.newPassword"
                :type="visibility.next ? 'text' : 'password'"
                autocomplete="new-password"
                minlength="6"
                required
                :disabled="submitting"
                placeholder="Mínimo 6 caracteres"
                class="block w-full rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-10 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
              <button
                type="button"
                tabindex="-1"
                class="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-zinc-700 dark:text-slate-500 dark:hover:text-zinc-200"
                :aria-label="visibility.next ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'"
                @click="visibility.next = !visibility.next"
              >
                <EyeOff v-if="visibility.next" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Debe tener al menos 6 caracteres y ser diferente a 123456.
            </p>
          </div>

          <div class="space-y-1.5">
            <label
              for="change-password-confirm"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Confirmar nueva contraseña
            </label>
            <div class="relative">
              <input
                id="change-password-confirm"
                v-model="form.confirmPassword"
                :type="visibility.confirm ? 'text' : 'password'"
                autocomplete="new-password"
                minlength="6"
                required
                :disabled="submitting"
                placeholder="Repite la nueva contraseña"
                class="block w-full rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-10 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
              <button
                type="button"
                tabindex="-1"
                class="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-zinc-700 dark:text-slate-500 dark:hover:text-zinc-200"
                :aria-label="visibility.confirm ? 'Ocultar confirmación' : 'Mostrar confirmación'"
                @click="visibility.confirm = !visibility.confirm"
              >
                <EyeOff v-if="visibility.confirm" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              :disabled="submitting"
              class="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              @click="handleClose"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="submitting"
              class="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
            >
              <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
              <span>{{ submitting ? 'Actualizando...' : 'Actualizar contraseña' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
