<script setup>
import { AlertCircle, Loader2, Pencil, Wrench, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { getTodayDateInputValue } from '@/utils/formatters'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  mantenimiento: {
    type: Object,
    default: null,
  },
  camiones: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['close', 'saved'])

const authStore = useAuthStore()

const fechaInputRef = ref(null)
const form = reactive({
  fecha_programada: getTodayDateInputValue(),
  camion_id: '',
  descripcion: '',
})

const submitting = ref(false)
const errorMessage = ref('')

const isEditing = computed(() => Boolean(props.mantenimiento?.id))

function syncFormFromProps() {
  if (props.mantenimiento?.id) {
    form.fecha_programada = props.mantenimiento.fecha_programada
      ? String(props.mantenimiento.fecha_programada).slice(0, 10)
      : getTodayDateInputValue()
    form.camion_id = props.mantenimiento.camion_id || ''
    form.descripcion = props.mantenimiento.descripcion || ''
  } else {
    form.fecha_programada = getTodayDateInputValue()
    form.camion_id = ''
    form.descripcion = ''
  }
  errorMessage.value = ''
}

watch(
  () => [props.open, props.mantenimiento],
  async ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps()
      await nextTick()
      fechaInputRef.value?.focus()
    }
  },
  { immediate: true }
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

function mapSaveError(error) {
  const code = String(error?.code || '')
  const message = String(error?.message || '')
  const details = String(error?.details || '')
  const combined = `${message} ${details}`

  if (code === '23503' || /foreign key|23503/i.test(combined)) {
    return 'El camión seleccionado no es válido o fue eliminado.'
  }

  if (code === '42501' || /permission denied|row-level security/i.test(combined)) {
    return 'No tienes permisos para guardar cambios en mantenimientos.'
  }

  return (
    message ||
    (isEditing.value
      ? 'No se pudo actualizar el mantenimiento.'
      : 'No se pudo programar el mantenimiento.')
  )
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''

  if (!authStore.isAdmin) {
    errorMessage.value = 'No tienes permisos para realizar esta acción.'
    return
  }

  const fechaProgramada = String(form.fecha_programada || '').trim()
  const camionId = String(form.camion_id || '').trim()
  const descripcion = String(form.descripcion || '').trim()

  form.descripcion = descripcion

  if (!fechaProgramada) {
    errorMessage.value = 'La fecha programada es obligatoria.'
    return
  }

  if (!camionId) {
    errorMessage.value = 'Debes seleccionar una placa.'
    return
  }

  if (!descripcion) {
    errorMessage.value = 'La descripción del mantenimiento es obligatoria.'
    return
  }

  const payload = {
    fecha_programada: fechaProgramada,
    camion_id: camionId,
    descripcion,
  }

  submitting.value = true
  try {
    if (isEditing.value) {
      const { data, error } = await supabase
        .from('mantenimientos')
        .update(payload)
        .eq('id', props.mantenimiento.id)
        .select('id, fecha_programada, camion_id, descripcion, created_at, camiones(placa)')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'edit', mantenimiento: data })
      emit('close')
    } else {
      const { data, error } = await supabase
        .from('mantenimientos')
        .insert(payload)
        .select('id, fecha_programada, camion_id, descripcion, created_at, camiones(placa)')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'create', mantenimiento: data })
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
      aria-labelledby="mantenimiento-modal-title"
    >
      <div
        class="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px]"
        aria-hidden="true"
        @click="handleClose"
      />

      <div class="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-brand-light dark:bg-teal-950/70 dark:text-brand-dark">
              <Pencil v-if="isEditing" class="h-4 w-4" />
              <Wrench v-else class="h-4 w-4" />
            </div>
            <h3
              id="mantenimiento-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {{ isEditing ? 'Editar Mantenimiento' : 'Programar Mantenimiento' }}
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

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <label
                for="mantenimiento-fecha"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Fecha Programada
              </label>
              <input
                id="mantenimiento-fecha"
                ref="fechaInputRef"
                v-model="form.fecha_programada"
                type="date"
                required
                :disabled="submitting"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="mantenimiento-camion"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Placa
              </label>
              <select
                id="mantenimiento-camion"
                v-model="form.camion_id"
                required
                :disabled="submitting || camiones.length === 0"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium uppercase text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              >
                <option value="" disabled class="normal-case">
                  {{ camiones.length === 0 ? 'No hay camiones registrados' : 'Selecciona una placa...' }}
                </option>
                <option
                  v-for="camion in camiones"
                  :key="camion.id"
                  :value="camion.id"
                >
                  {{ camion.placa }}
                </option>
              </select>
            </div>
          </div>

          <p
            v-if="camiones.length === 0"
            class="text-xs text-amber-600 dark:text-amber-400"
          >
            Primero debes registrar al menos un camión en el módulo de Camiones.
          </p>

          <div class="space-y-1.5">
            <label
              for="mantenimiento-descripcion"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Descripción
            </label>
            <textarea
              id="mantenimiento-descripcion"
              v-model="form.descripcion"
              rows="4"
              required
              :disabled="submitting"
              placeholder="Ej. Cambio de aceite, revisión de frenos, alineación..."
              class="block w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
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
              :disabled="submitting || camiones.length === 0"
              class="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
            >
              <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
              <span>
                {{
                  submitting
                    ? isEditing
                      ? 'Guardando...'
                      : 'Programando...'
                    : isEditing
                      ? 'Guardar cambios'
                      : 'Programar mantenimiento'
                }}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
