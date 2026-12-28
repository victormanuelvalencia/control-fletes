<script setup>
import { AlertCircle, Eye, EyeOff, Loader2, UserPlus, X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { supabase } from '@/services/supabase'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'created'])

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const form = reactive({
  nombre: '',
  email: '',
  password: '',
  rol: 'lector',
})

const showPassword = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

function resetForm() {
  form.nombre = ''
  form.email = ''
  form.password = ''
  form.rol = 'lector'
  showPassword.value = false
  errorMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm()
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

async function extractInvokeError(error) {
  if (error?.context && typeof error.context.json === 'function') {
    try {
      const payload = await error.context.json()
      if (payload?.error) return payload.error
    } catch {
      // Fallback to generic message
    }
  }

  return error?.message || 'No se pudo crear el usuario.'
}

async function handleSubmit() {
  errorMessage.value = ''

  const nombre = form.nombre.trim()
  const email = form.email.trim().toLowerCase()
  const password = form.password
  const rol = form.rol

  if (!nombre) {
    errorMessage.value = 'El nombre es obligatorio.'
    return
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    errorMessage.value = 'Debes proporcionar un correo electrónico válido.'
    return
  }

  if (!password || password.length < 6) {
    errorMessage.value = 'La contraseña debe tener al menos 6 caracteres.'
    return
  }

  if (rol !== 'administrador' && rol !== 'lector') {
    errorMessage.value = 'Selecciona un rol válido.'
    return
  }

  submitting.value = true
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session?.access_token) {
      errorMessage.value = 'Tu sesión expiró. Vuelve a iniciar sesión.'
      return
    }

    const { data, error } = await supabase.functions.invoke('create-user', {
      body: {
        nombre,
        email,
        password,
        rol,
      },
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    })

    if (error) {
      errorMessage.value = await extractInvokeError(error)
      return
    }

    if (data?.error) {
      errorMessage.value = data.error
      return
    }

    emit('created', data)
    emit('close')
  } catch (err) {
    errorMessage.value = err?.message || 'Error inesperado al crear el usuario.'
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
      aria-labelledby="create-user-modal-title"
    >
      <div
        class="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px]"
        aria-hidden="true"
        @click="handleClose"
      />

      <div class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-brand-light dark:bg-teal-950/70 dark:text-brand-dark">
              <UserPlus class="h-4 w-4" />
            </div>
            <h3
              id="create-user-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Nuevo Usuario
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

        <form class="space-y-4 p-5" novalidate @submit.prevent="handleSubmit">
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
              for="new-user-nombre"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Nombre completo
            </label>
            <input
              id="new-user-nombre"
              v-model="form.nombre"
              type="text"
              required
              :disabled="submitting"
              placeholder="Ej. María González"
              class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="new-user-email"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Correo electrónico
            </label>
            <input
              id="new-user-email"
              v-model="form.email"
              type="email"
              autocomplete="off"
              required
              :disabled="submitting"
              placeholder="usuario@empresa.com"
              class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="new-user-password"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Contraseña
            </label>
            <div class="relative">
              <input
                id="new-user-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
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
                :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label
              for="new-user-rol"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Rol
            </label>
            <select
              id="new-user-rol"
              v-model="form.rol"
              :disabled="submitting"
              class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
            >
              <option value="lector">Lector</option>
              <option value="administrador">Administrador</option>
            </select>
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
              <span>{{ submitting ? 'Creando...' : 'Crear usuario' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
