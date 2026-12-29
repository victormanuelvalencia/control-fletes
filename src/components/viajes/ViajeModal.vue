<script setup>
import { AlertCircle, Loader2, Pencil, Route, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { formatCOP, getTodayDateInputValue } from '@/utils/formatters'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  viaje: {
    type: Object,
    default: null,
  },
  camiones: {
    type: Array,
    default: () => [],
  },
  existingViajes: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['close', 'saved'])

const authStore = useAuthStore()

const fechaInputRef = ref(null)
const form = reactive({
  fecha: getTodayDateInputValue(),
  numero_manifiesto: '',
  camion_id: '',
  flete: '',
  gastos: '0',
})

const submitting = ref(false)
const errorMessage = ref('')

const isEditing = computed(() => Boolean(props.viaje?.id))

const parsedFlete = computed(() => {
  if (form.flete === '' || form.flete === null || form.flete === undefined) return 0
  const num = Number(form.flete)
  return Number.isFinite(num) ? num : 0
})

const parsedGastos = computed(() => {
  if (form.gastos === '' || form.gastos === null || form.gastos === undefined) return 0
  const num = Number(form.gastos)
  return Number.isFinite(num) ? num : 0
})

const computedUtilidad = computed(() => parsedFlete.value - parsedGastos.value)
const formattedUtilidad = computed(() => formatCOP(computedUtilidad.value))
const isNegativeUtilidad = computed(() => computedUtilidad.value < 0)

function syncFormFromProps() {
  if (props.viaje?.id) {
    form.fecha = props.viaje.fecha ? String(props.viaje.fecha).slice(0, 10) : getTodayDateInputValue()
    form.numero_manifiesto = props.viaje.numero_manifiesto || ''
    form.camion_id = props.viaje.camion_id || ''
    form.flete =
      props.viaje.flete !== null && props.viaje.flete !== undefined ? String(props.viaje.flete) : ''
    form.gastos =
      props.viaje.gastos !== null && props.viaje.gastos !== undefined ? String(props.viaje.gastos) : '0'
  } else {
    form.fecha = getTodayDateInputValue()
    form.numero_manifiesto = ''
    form.camion_id = ''
    form.flete = ''
    form.gastos = '0'
  }
  errorMessage.value = ''
}

watch(
  () => [props.open, props.viaje],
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

  if (
    code === '23505' ||
    error?.status === 409 ||
    /duplicate key|unique constraint|already exists|23505/i.test(combined)
  ) {
    return 'Ya existe un viaje registrado con este número de manifiesto.'
  }

  if (code === '23503' || /foreign key|23503/i.test(combined)) {
    return 'El camión seleccionado no es válido o fue eliminado.'
  }

  if (code === '42501' || /permission denied|row-level security/i.test(combined)) {
    return 'No tienes permisos para guardar cambios en viajes.'
  }

  return (
    message ||
    (isEditing.value ? 'No se pudo actualizar el viaje.' : 'No se pudo registrar el viaje.')
  )
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''

  if (!authStore.isAdmin) {
    errorMessage.value = 'No tienes permisos para realizar esta acción.'
    return
  }

  const fecha = String(form.fecha || '').trim()
  const numeroManifiesto = String(form.numero_manifiesto || '').trim()
  const camionId = String(form.camion_id || '').trim()

  form.numero_manifiesto = numeroManifiesto

  if (!fecha) {
    errorMessage.value = 'La fecha del viaje es obligatoria.'
    return
  }

  if (!numeroManifiesto) {
    errorMessage.value = 'El número de manifiesto es obligatorio.'
    return
  }

  const normalizedManifiesto = numeroManifiesto.toLowerCase()
  const isDuplicateLocal = props.existingViajes.some((existing) => {
    if (isEditing.value && existing?.id === props.viaje?.id) return false
    return String(existing?.numero_manifiesto || '').trim().toLowerCase() === normalizedManifiesto
  })

  if (isDuplicateLocal) {
    errorMessage.value = 'Ya existe un viaje registrado con este número de manifiesto.'
    return
  }

  if (!camionId) {
    errorMessage.value = 'Debes seleccionar un camión.'
    return
  }

  if (form.flete === null || form.flete === undefined || String(form.flete).trim() === '') {
    errorMessage.value = 'El valor del flete es obligatorio.'
    return
  }

  const flete = Number(form.flete)
  if (!Number.isFinite(flete) || flete < 0) {
    errorMessage.value = 'Ingresa un valor de flete válido mayor o igual a 0.'
    return
  }

  if (form.gastos === null || form.gastos === undefined || String(form.gastos).trim() === '') {
    errorMessage.value = 'El valor de los gastos es obligatorio.'
    return
  }

  const gastosRaw = Number(form.gastos)
  if (!Number.isFinite(gastosRaw) || gastosRaw < 0) {
    errorMessage.value = 'Ingresa un valor de gastos válido mayor o igual a 0.'
    return
  }

  const payload = {
    fecha,
    numero_manifiesto: numeroManifiesto,
    camion_id: camionId,
    flete,
    gastos: gastosRaw,
  }

  submitting.value = true
  try {
    if (isEditing.value) {
      const { data, error } = await supabase
        .from('viajes')
        .update(payload)
        .eq('id', props.viaje.id)
        .select('id, fecha, numero_manifiesto, camion_id, flete, gastos, utilidad, created_at, camiones(placa)')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'edit', viaje: data })
      emit('close')
    } else {
      const { data, error } = await supabase
        .from('viajes')
        .insert(payload)
        .select('id, fecha, numero_manifiesto, camion_id, flete, gastos, utilidad, created_at, camiones(placa)')
        .single()

      if (error) {
        errorMessage.value = mapSaveError(error)
        return
      }

      emit('saved', { mode: 'create', viaje: data })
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
      aria-labelledby="viaje-modal-title"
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
              <Route v-else class="h-4 w-4" />
            </div>
            <h3
              id="viaje-modal-title"
              class="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {{ isEditing ? 'Editar Viaje' : 'Nuevo Viaje' }}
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
                for="viaje-fecha"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Fecha
              </label>
              <input
                id="viaje-fecha"
                ref="fechaInputRef"
                v-model="form.fecha"
                type="date"
                required
                :disabled="submitting"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="viaje-manifiesto"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Número de Manifiesto
              </label>
              <input
                id="viaje-manifiesto"
                v-model="form.numero_manifiesto"
                type="text"
                autocomplete="off"
                required
                :disabled="submitting"
                placeholder="Ej. MAN-2026-001"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <label
              for="viaje-camion"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Camión
            </label>
            <select
              id="viaje-camion"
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
            <p
              v-if="camiones.length === 0"
              class="text-xs text-amber-600 dark:text-amber-400"
            >
              Primero debes registrar al menos un camión en el módulo de Camiones.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <label
                for="viaje-flete"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Flete (COP)
              </label>
              <input
                id="viaje-flete"
                v-model="form.flete"
                type="number"
                min="0"
                step="any"
                inputmode="decimal"
                required
                :disabled="submitting"
                placeholder="0"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="viaje-gastos"
                class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Gastos (COP)
              </label>
              <input
                id="viaje-gastos"
                v-model="form.gastos"
                type="number"
                min="0"
                step="any"
                inputmode="decimal"
                required
                :disabled="submitting"
                placeholder="0"
                class="block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <label
              for="viaje-utilidad"
              class="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Utilidad (Flete - Gastos)
            </label>
            <input
              id="viaje-utilidad"
              :value="formattedUtilidad"
              type="text"
              readonly
              tabindex="-1"
              aria-readonly="true"
              :class="[
                'block w-full cursor-default rounded-lg border px-3 py-2 text-sm font-semibold focus:outline-none',
                isNegativeUtilidad
                  ? 'border-red-200 bg-red-50/70 text-red-600 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400'
                  : 'border-zinc-200 bg-zinc-50 text-brand-light dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-brand-dark',
              ]"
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
                      : 'Registrando...'
                    : isEditing
                      ? 'Guardar cambios'
                      : 'Registrar viaje'
                }}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
