<script setup>
import { AlertCircle, AlertTriangle, Loader2, Trash2, X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  usuario: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'deleted'])

const authStore = useAuthStore()

const deleting = ref(false)
const errorMessage = ref('')

watch(
  () => [props.open, props.usuario],
  ([isOpen]) => {
    if (isOpen) {
      errorMessage.value = ''
    }
  }
)

function handleClose() {
  if (deleting.value) return
  emit('close')
}

function handleKeydown(event) {
  if (event.key === 'Escape' && props.open && !deleting.value) {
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

  return error?.message || 'No se pudo eliminar el usuario.'
}

async function handleConfirmDelete() {
  if (deleting.value) return
  errorMessage.value = ''

  if (!authStore.isAdmin) {
    errorMessage.value = 'No tienes permisos para realizar esta acción.'
    return
  }

  if (!props.usuario?.id) return

  if (props.usuario.id === authStore.user?.id) {
    errorMessage.value = 'No puedes eliminar tu propia cuenta.'
    return
  }

  if (props.usuario.rol !== 'lector') {
    errorMessage.value = 'Solo se pueden eliminar usuarios con rol lector.'
    return
  }

  deleting.value = true
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session?.access_token) {
      errorMessage.value = 'Tu sesión expiró. Vuelve a iniciar sesión.'
      return
    }

    const { data, error } = await supabase.functions.invoke('delete-user', {
      body: {
        userId: props.usuario.id,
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

    emit('deleted', props.usuario)
    emit('close')
  } catch (err) {
    errorMessage.value = err?.message || 'Error inesperado al eliminar el usuario.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && usuario"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-user-modal-title"
    >
      <div
        class="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px]"
        aria-hidden="true"
        @click="handleClose"
      />

      <div class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/70 dark:text-red-400">
              <AlertTriangle class="h-4 w-4" />
            </div>
            <h3
              id="delete-user-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Eliminar Usuario
            </h3>
          </div>

          <button
            type="button"
            :disabled="deleting"
            class="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar modal"
            @click="handleClose"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-4 p-5">
          <div
            v-if="errorMessage"
            role="alert"
            class="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>{{ errorMessage }}</span>
          </div>

          <p class="text-sm text-slate-600 dark:text-slate-300">
            ¿Estás seguro de que deseas eliminar al usuario lector
            <span class="font-semibold text-zinc-900 dark:text-zinc-100">{{ usuario.nombre || usuario.email || 'seleccionado' }}</span>
            <span v-if="usuario.nombre && usuario.email" class="text-slate-500 dark:text-slate-400"> ({{ usuario.email }})</span>?
          </p>

          <p class="text-xs text-slate-500 dark:text-slate-400">
            Esta acción eliminará la cuenta permanentemente y no se puede deshacer.
          </p>

          <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              :disabled="deleting"
              class="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              @click="handleClose"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="deleting"
              class="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-600 dark:hover:bg-red-500"
              @click="handleConfirmDelete"
            >
              <Loader2 v-if="deleting" class="h-4 w-4 animate-spin" />
              <Trash2 v-else class="h-4 w-4" />
              <span>{{ deleting ? 'Eliminando...' : 'Eliminar' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
