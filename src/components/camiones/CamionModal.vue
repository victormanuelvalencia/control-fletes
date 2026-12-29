<script setup>
import { AlertCircle, Loader2, Pencil, Truck, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  camion: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'saved'])

const authStore = useAuthStore()

const placaInputRef = ref(null)
const form = reactive({
  placa: '',
  marca: '',
})

const submitting = ref(false)
const errorMessage = ref('')

const isEditing = computed(() => Boolean(props.camion?.id))

function syncFormFromProps() {
  form.placa = (props.camion?.placa || '').toUpperCase()
  form.marca = props.camion?.marca || ''
  errorMessage.value = ''
}

watch(
  () => [props.open, props.camion],
  async ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps()
      await nextTick()
      placaInputRef.value?.focus()
    }
  },
  { immediate: true }
)

function handlePlacaInput(event) {
  const input = event.target
  const start = input.selectionStart
  const end = input.selectionEnd
  const upperValue = input.value.toUpperCase()

  form.placa = upperValue

  if (input.value !== upperValue) {
    input.value = upperValue
    if (typeof start === 'number' && typeof end === 'number') {
      input.setSelectionRange(start, end)
    }
  }
}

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

function mapSaveError(error) {
  const code = String(error?.code || '')
  const message = String(error?.message || '')
  const details = String(error?.details || '')
  const combined = `${message} ${details}`

  if (
    code === '23505' ||
    error?.status === 409 ||
    /duplicate key|unique constraint|already exists|23505/i.test(combined)
  ) {
    return 'Ya existe un camión registrado con esta placa.'
  }

  if (code === '42501' || /permission denied|row-level security/i.test(combined)) {
    return 'No tienes permisos para guardar cambios en camiones.'
  }

  return (
    message ||
    (isEditing.value
      ? 'No se pudo actualizar el camión.'
      : 'No se pudo registrar el camión.')
  )
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''

  if (!authStore.isAdmin) {
    errorMessage.value = 'No tienes permisos para realizar esta acción.'
    return
  }

  const placa = form.placa.trim().toUpperCase()
  const marca = form.marca.trim()

  form.placa = placa
  form.marca = marca

  if (!placa) {
    errorMessage.value = 'La placa es obligatoria.'
    return
  }

  if (!marca) {
    errorMessage.value = 'La marca es obligatoria.'
    return
  }

  submitting.value = true
  try {
    if (isEditing.value) {
      const { data, error } = await supabase
        .from('camiones')
        .update({ placa, marca })
        .eq('id', props.camion.id)
        .select('*')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'edit', camion: data })
      emit('close')
    } else {
      const { data, error } = await supabase
        .from('camiones')
        .insert({ placa, marca })
        .select('*')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'create', camion: data })
      emit('close')
    }
  } catch (err) {
    errorMessage.value = mapSaveError(err)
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
      aria-labelledby="camion-modal-title"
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
              <Pencil v-if="isEditing" class="h-4 w-4" />
              <Truck v-else class="h-4 w-4" />
            </div>
            <h3
              id="camion-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {{ isEditing ? 'Editar Camión' : 'Nuevo Camión' }}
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
              for="camion-placa"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Placa
            </label>
            <input
              id="camion-placa"
              ref="placaInputRef"
              :value="form.placa"
              type="text"
              autocomplete="off"
              required
              :disabled="submitting"
              placeholder="Ej. ABC-123"
              class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold uppercase tracking-wide text-zinc-900 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              @input="handlePlacaInput"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="camion-marca"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Marca
            </label>
            <input
              id="camion-marca"
              v-model="form.marca"
              type="text"
              autocomplete="off"
              required
              :disabled="submitting"
              placeholder="Ej. Volvo, Kenworth, Freightliner"
              class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
            />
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
              <span>
                {{
                  submitting
                    ? isEditing
                      ? 'Guardando...'
                      : 'Registrando...'
                    : isEditing
                      ? 'Guardar cambios'
                      : 'Registrar camión'
                }}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
