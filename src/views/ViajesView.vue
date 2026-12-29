<script setup>
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Route,
  Search,
  Trash2,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import DeleteViajeModal from '@/components/viajes/DeleteViajeModal.vue'
import ViajeModal from '@/components/viajes/ViajeModal.vue'
import { useFeedback } from '@/composables/useFeedback'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import {
  formatCOP,
  formatDate,
  getViajePlaca,
  getViajeUtilidad,
} from '@/utils/formatters'
import {
  computeViajesTotals,
  exportViajesToExcel,
  exportViajesToPDF,
  sortViajesDesc,
} from '@/utils/viajesExport'

const authStore = useAuthStore()

const FETCH_BATCH_SIZE = 1000
const ITEMS_PER_PAGE = 25

const viajes = ref([])
const camiones = ref([])
const loading = ref(false)
const loadError = ref('')
const searchQuery = ref('')
const { feedback, setFeedback, clearFeedback } = useFeedback(3000)
const currentPage = ref(1)
let viajesRequestId = 0

const exportingExcel = ref(false)
const exportingPdf = ref(false)

const isFormModalOpen = ref(false)
const selectedViaje = ref(null)

const isDeleteModalOpen = ref(false)
const viajeToDelete = ref(null)

const sortedViajes = computed(() => sortViajesDesc(viajes.value))

const filteredViajes = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return sortedViajes.value

  return sortedViajes.value.filter((viaje) => {
    const manifiesto = String(viaje.numero_manifiesto || '').toLowerCase()
    const placa = getViajePlaca(viaje).toLowerCase()
    return manifiesto.includes(query) || placa.includes(query)
  })
})

const filteredTotals = computed(() => computeViajesTotals(filteredViajes.value))

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredViajes.value.length / ITEMS_PER_PAGE))
)

const paginatedViajes = computed(() => {
  const start = (currentPage.value - 1) * ITEMS_PER_PAGE
  return filteredViajes.value.slice(start, start + ITEMS_PER_PAGE)
})

const pageRangeStart = computed(() =>
  filteredViajes.value.length === 0 ? 0 : (currentPage.value - 1) * ITEMS_PER_PAGE + 1
)

const pageRangeEnd = computed(() =>
  Math.min(currentPage.value * ITEMS_PER_PAGE, filteredViajes.value.length)
)

const canExport = computed(() => !loading.value && !loadError.value)

function goToPage(page) {
  currentPage.value = Math.min(Math.max(1, page), totalPages.value)
}

async function fetchViajes() {
  const requestId = ++viajesRequestId
  loading.value = true
  loadError.value = ''

  try {
    const allRows = []
    let from = 0

    while (true) {
      const { data, error } = await supabase
        .from('viajes')
        .select(
          'id, fecha, numero_manifiesto, camion_id, flete, gastos, utilidad, created_at, camiones(placa)'
        )
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, from + FETCH_BATCH_SIZE - 1)

      if (error) {
        throw error
      }

      const batch = data || []
      allRows.push(...batch)

      if (batch.length < FETCH_BATCH_SIZE) {
        break
      }

      from += FETCH_BATCH_SIZE
    }

    if (requestId !== viajesRequestId) return
    viajes.value = allRows
  } catch (error) {
    if (requestId !== viajesRequestId) return
    console.error('Error al cargar viajes:', error)
    loadError.value = error?.message || 'No se pudo cargar la lista de viajes.'
  } finally {
    if (requestId === viajesRequestId) {
      loading.value = false
    }
  }
}

async function fetchCamiones() {
  if (!authStore.isAdmin) return

  try {
    const { data, error } = await supabase
      .from('camiones')
      .select('id, placa')
      .order('placa', { ascending: true })

    if (error) {
      throw error
    }

    camiones.value = data || []
  } catch (error) {
    console.error('Error al cargar camiones para el selector:', error)
  }
}

async function handleRefresh() {
  await fetchViajes()
  if (authStore.isAdmin) {
    await fetchCamiones()
  }
}

async function openCreateModal() {
  if (!authStore.isAdmin) return
  if (camiones.value.length === 0) {
    await fetchCamiones()
  }
  selectedViaje.value = null
  isFormModalOpen.value = true
}

async function openEditModal(viaje) {
  if (!authStore.isAdmin) return
  if (camiones.value.length === 0) {
    await fetchCamiones()
  }
  selectedViaje.value = viaje
  isFormModalOpen.value = true
}

function closeFormModal() {
  isFormModalOpen.value = false
  selectedViaje.value = null
}

function openDeleteModal(viaje) {
  if (!authStore.isAdmin) return
  viajeToDelete.value = viaje
  isDeleteModalOpen.value = true
}

function closeDeleteModal() {
  isDeleteModalOpen.value = false
  viajeToDelete.value = null
}

async function handleViajeSaved({ mode, viaje }) {
  const manifiesto = viaje?.numero_manifiesto || ''
  setFeedback(
    'success',
    mode === 'edit'
      ? `Viaje con manifiesto ${manifiesto} actualizado correctamente.`
      : `Viaje con manifiesto ${manifiesto} registrado correctamente.`
  )
  await fetchViajes()
}

async function handleViajeDeleted(viaje) {
  const manifiesto = viaje?.numero_manifiesto || ''
  setFeedback('success', `Viaje con manifiesto ${manifiesto} eliminado correctamente.`)
  await fetchViajes()
}

async function handleExportExcel() {
  if (!canExport.value || exportingExcel.value) return
  exportingExcel.value = true
  try {
    await exportViajesToExcel(filteredViajes.value, { searchQuery: searchQuery.value })
  } catch (error) {
    console.error('Error al exportar viajes a Excel:', error)
    setFeedback('error', 'No se pudo generar el archivo de Excel.')
  } finally {
    exportingExcel.value = false
  }
}

async function handleExportPDF() {
  if (!canExport.value || exportingPdf.value) return
  exportingPdf.value = true
  try {
    await exportViajesToPDF(filteredViajes.value, { searchQuery: searchQuery.value })
  } catch (error) {
    console.error('Error al exportar viajes a PDF:', error)
    setFeedback('error', 'No se pudo generar el archivo PDF.')
  } finally {
    exportingPdf.value = false
  }
}

watch(searchQuery, () => {
  currentPage.value = 1
})

watch(totalPages, (pages) => {
  if (currentPage.value > pages) {
    currentPage.value = pages
  }
})

watch(
  () => authStore.isAdmin,
  (isAdmin) => {
    if (isAdmin && camiones.value.length === 0) {
      fetchCamiones()
    }
  }
)

onMounted(() => {
  fetchViajes()
  if (authStore.isAdmin) {
    fetchCamiones()
  }
})
</script>

<template>
  <section class="space-y-6">
    <!-- Encabezado responsive -->
    <div class="flex flex-col gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800 xl:flex-row xl:items-center xl:justify-between">
      <div>
        <h2 class="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Gestión de Viajes
        </h2>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Registro de manifiestos, control de fletes, gastos y utilidad por camión.
        </p>
      </div>

      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <!-- Buscador por N° manifiesto o placa -->
        <div class="relative w-full sm:flex-1 sm:max-w-xs xl:w-64 xl:flex-none">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por N° manifiesto o placa..."
            aria-label="Buscar viajes por número de manifiesto o placa"
            class="block h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-8 text-sm text-zinc-900 placeholder:text-slate-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-slate-500 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-zinc-700 dark:text-slate-500 dark:hover:text-zinc-200"
            aria-label="Limpiar búsqueda"
            @click="searchQuery = ''"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <ActionTooltip text="Exportar a Excel">
            <button
              type="button"
              :disabled="!canExport || exportingExcel"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
              aria-label="Exportar viajes filtrados a Excel"
              @click="handleExportExcel"
            >
              <Loader2 v-if="exportingExcel" class="h-4 w-4 animate-spin" />
              <FileSpreadsheet v-else class="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </button>
          </ActionTooltip>

          <ActionTooltip text="Exportar a PDF">
            <button
              type="button"
              :disabled="!canExport || exportingPdf"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
              aria-label="Exportar viajes filtrados a PDF"
              @click="handleExportPDF"
            >
              <Loader2 v-if="exportingPdf" class="h-4 w-4 animate-spin" />
              <FileText v-else class="h-4 w-4 text-red-600 dark:text-red-400" />
            </button>
          </ActionTooltip>

          <ActionTooltip text="Actualizar">
            <button
              type="button"
              :disabled="loading"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              aria-label="Actualizar lista de viajes"
              @click="handleRefresh"
            >
              <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" />
            </button>
          </ActionTooltip>

          <ActionTooltip v-if="authStore.isAdmin" text="Nuevo Viaje">
            <button
              type="button"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Nuevo Viaje"
              @click="openCreateModal"
            >
              <Plus class="h-4 w-4" />
            </button>
          </ActionTooltip>
        </div>
      </div>
    </div>

    <!-- Contenido -->
    <div class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div class="space-y-4">
        <!-- Feedback -->
        <div
          v-if="feedback"
          role="status"
          :class="[
            'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm',
            feedback.type === 'success'
              ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300',
          ]"
        >
          <div class="flex items-center gap-2.5">
            <CheckCircle2 v-if="feedback.type === 'success'" class="h-4 w-4 shrink-0" />
            <AlertCircle v-else class="h-4 w-4 shrink-0" />
            <span>{{ feedback.message }}</span>
          </div>
          <button
            type="button"
            class="rounded p-1 opacity-70 hover:opacity-100"
            aria-label="Cerrar aviso"
            @click="clearFeedback"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Estado de carga inicial -->
        <div
          v-if="loading && viajes.length === 0"
          class="flex flex-col items-center justify-center gap-3 py-12 text-slate-500 dark:text-slate-400"
        >
          <Loader2 class="h-6 w-6 animate-spin text-brand-light dark:text-brand-dark" />
          <p class="text-sm">Cargando viajes...</p>
        </div>

        <!-- Error de carga -->
        <div
          v-else-if="loadError"
          class="flex flex-col items-center justify-center gap-3 rounded-lg border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30"
        >
          <AlertCircle class="h-6 w-6 text-red-600 dark:text-red-400" />
          <p class="text-sm text-red-700 dark:text-red-300">{{ loadError }}</p>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/50"
            @click="fetchViajes"
          >
            Reintentar
          </button>
        </div>

        <!-- Sin registros -->
        <div
          v-else-if="viajes.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Route class="h-8 w-8 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">No hay viajes registrados en el sistema.</p>
          <ActionTooltip v-if="authStore.isAdmin" text="Nuevo Viaje">
            <button
              type="button"
              class="mt-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Nuevo Viaje"
              @click="openCreateModal"
            >
              <Plus class="h-4 w-4" />
            </button>
          </ActionTooltip>
        </div>

        <!-- Sin coincidencias en búsqueda -->
        <div
          v-else-if="filteredViajes.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Search class="h-7 w-7 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">
            No se encontraron viajes que coincidan con
            <span class="font-medium text-zinc-900 dark:text-zinc-100">"{{ searchQuery.trim() }}"</span>.
          </p>
          <button
            type="button"
            class="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            @click="searchQuery = ''"
          >
            Limpiar búsqueda
          </button>
        </div>

        <template v-else>
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span v-if="searchQuery.trim()">
              Mostrando {{ filteredViajes.length }} de {{ viajes.length }}
              {{ viajes.length === 1 ? 'viaje' : 'viajes' }}
            </span>
            <span v-else>
              {{ viajes.length }}
              {{ viajes.length === 1 ? 'viaje registrado' : 'viajes registrados' }}
            </span>
          </div>

          <!-- Vista de tabla (pantallas medianas y grandes) -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
              <thead>
                <tr class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th scope="col" class="py-3 pl-1 pr-4">Fecha</th>
                  <th scope="col" class="px-4 py-3">N° Manifiesto</th>
                  <th scope="col" class="px-4 py-3">Placa</th>
                  <th scope="col" class="px-4 py-3 text-right">Flete</th>
                  <th scope="col" class="px-4 py-3 text-right">Gastos</th>
                  <th scope="col" class="px-4 py-3 text-right">Utilidad</th>
                  <th
                    v-if="authStore.isAdmin"
                    scope="col"
                    class="py-3 pl-4 pr-1 text-right"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody class="divide-y divide-zinc-200 dark:divide-zinc-800">
                <tr
                  v-for="viaje in paginatedViajes"
                  :key="viaje.id"
                  class="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                >
                  <td class="whitespace-nowrap py-3.5 pl-1 pr-4 text-slate-600 dark:text-slate-300">
                    {{ formatDate(viaje.fecha) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {{ viaje.numero_manifiesto }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {{ getViajePlaca(viaje) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(viaje.flete) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                    {{ formatCOP(viaje.gastos) }}
                  </td>

                  <td
                    :class="[
                      'whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums',
                      getViajeUtilidad(viaje) < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(getViajeUtilidad(viaje)) }}
                  </td>

                  <td
                    v-if="authStore.isAdmin"
                    class="whitespace-nowrap py-3.5 pl-4 pr-1 text-right"
                  >
                    <div class="inline-flex items-center justify-end gap-2">
                      <ActionTooltip text="Editar">
                        <button
                          type="button"
                          class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                          :aria-label="`Editar viaje ${viaje.numero_manifiesto}`"
                          @click="openEditModal(viaje)"
                        >
                          <Pencil class="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>

                      <ActionTooltip text="Eliminar">
                        <button
                          type="button"
                          class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                          :aria-label="`Eliminar viaje ${viaje.numero_manifiesto}`"
                          @click="openDeleteModal(viaje)"
                        >
                          <Trash2 class="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>
                    </div>
                  </td>
                </tr>
              </tbody>

              <tfoot class="border-t-2 border-zinc-200 bg-zinc-50/80 dark:border-zinc-700 dark:bg-zinc-950/60">
                <tr class="text-sm font-semibold">
                  <td colspan="3" class="py-3 pl-1 pr-4 text-zinc-900 dark:text-zinc-100">
                    Totales ({{ filteredViajes.length }}
                    {{ filteredViajes.length === 1 ? 'viaje' : 'viajes' }})
                  </td>
                  <td class="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(filteredTotals.flete) }}
                  </td>
                  <td class="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {{ formatCOP(filteredTotals.gastos) }}
                  </td>
                  <td
                    :class="[
                      'whitespace-nowrap px-4 py-3 text-right tabular-nums',
                      filteredTotals.utilidad < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(filteredTotals.utilidad) }}
                  </td>
                  <td v-if="authStore.isAdmin" class="py-3 pl-4 pr-1" />
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Vista de tarjetas (móvil) -->
          <div class="space-y-3 md:hidden">
            <div
              v-for="viaje in paginatedViajes"
              :key="viaje.id"
              class="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Manifiesto: {{ viaje.numero_manifiesto }}
                  </p>
                  <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {{ formatDate(viaje.fecha) }}
                  </p>
                </div>

                <span class="shrink-0 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20">
                  {{ getViajePlaca(viaje) }}
                </span>
              </div>

              <dl class="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 text-xs dark:border-zinc-800">
                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Flete</dt>
                  <dd class="mt-0.5 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(viaje.flete) }}
                  </dd>
                </div>

                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Gastos</dt>
                  <dd class="mt-0.5 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                    {{ formatCOP(viaje.gastos) }}
                  </dd>
                </div>

                <div class="text-right">
                  <dt class="text-slate-500 dark:text-slate-400">Utilidad</dt>
                  <dd
                    :class="[
                      'mt-0.5 font-semibold tabular-nums',
                      getViajeUtilidad(viaje) < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(getViajeUtilidad(viaje)) }}
                  </dd>
                </div>
              </dl>

              <div
                v-if="authStore.isAdmin"
                class="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <ActionTooltip text="Editar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                    :aria-label="`Editar viaje ${viaje.numero_manifiesto}`"
                    @click="openEditModal(viaje)"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>

                <ActionTooltip text="Eliminar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                    :aria-label="`Eliminar viaje ${viaje.numero_manifiesto}`"
                    @click="openDeleteModal(viaje)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              </div>
            </div>

            <!-- Totales móvil -->
            <div class="rounded-lg border border-zinc-200 bg-zinc-100/70 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Totales ({{ filteredViajes.length }}
                {{ filteredViajes.length === 1 ? 'viaje' : 'viajes' }})
              </p>
              <dl class="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Flete</dt>
                  <dd class="mt-0.5 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(filteredTotals.flete) }}
                  </dd>
                </div>
                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Gastos</dt>
                  <dd class="mt-0.5 font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    {{ formatCOP(filteredTotals.gastos) }}
                  </dd>
                </div>
                <div class="text-right">
                  <dt class="text-slate-500 dark:text-slate-400">Utilidad</dt>
                  <dd
                    :class="[
                      'mt-0.5 font-bold tabular-nums',
                      filteredTotals.utilidad < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(filteredTotals.utilidad) }}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <!-- Paginación -->
          <nav
            v-if="totalPages > 1"
            aria-label="Paginación de viajes"
            class="flex flex-col items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-xs text-slate-500 dark:border-zinc-800 dark:text-slate-400 sm:flex-row"
          >
            <span>
              Mostrando {{ pageRangeStart }}–{{ pageRangeEnd }} de {{ filteredViajes.length }} viajes
            </span>

            <div class="flex items-center gap-2">
              <ActionTooltip text="Página anterior">
                <button
                  type="button"
                  :disabled="currentPage <= 1"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  aria-label="Página anterior de viajes"
                  @click="goToPage(currentPage - 1)"
                >
                  <ChevronLeft class="h-4 w-4" />
                </button>
              </ActionTooltip>

              <span class="px-2 font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                Página {{ currentPage }} de {{ totalPages }}
              </span>

              <ActionTooltip text="Página siguiente">
                <button
                  type="button"
                  :disabled="currentPage >= totalPages"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  aria-label="Página siguiente de viajes"
                  @click="goToPage(currentPage + 1)"
                >
                  <ChevronRight class="h-4 w-4" />
                </button>
              </ActionTooltip>
            </div>
          </nav>
        </template>
      </div>
    </div>

    <ViajeModal
      v-if="authStore.isAdmin"
      :open="isFormModalOpen"
      :viaje="selectedViaje"
      :camiones="camiones"
      :existing-viajes="viajes"
      @close="closeFormModal"
      @saved="handleViajeSaved"
    />

    <DeleteViajeModal
      v-if="authStore.isAdmin"
      :open="isDeleteModalOpen"
      :viaje="viajeToDelete"
      @close="closeDeleteModal"
      @deleted="handleViajeDeleted"
    />
  </section>
</template>
