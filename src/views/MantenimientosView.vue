<script setup>
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import DeleteMantenimientoModal from '@/components/mantenimientos/DeleteMantenimientoModal.vue'
import MantenimientoModal from '@/components/mantenimientos/MantenimientoModal.vue'
import { useFeedback } from '@/composables/useFeedback'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { formatDate, getCamionPlaca } from '@/utils/formatters'

const authStore = useAuthStore()

const FETCH_BATCH_SIZE = 1000
const ITEMS_PER_PAGE = 25

const mantenimientos = ref([])
const camiones = ref([])
const loading = ref(false)
const loadError = ref('')
const searchQuery = ref('')
const { feedback, setFeedback, clearFeedback } = useFeedback(3000)
const currentPage = ref(1)
let mantenimientosRequestId = 0

const isFormModalOpen = ref(false)
const selectedMantenimiento = ref(null)

const isDeleteModalOpen = ref(false)
const mantenimientoToDelete = ref(null)

function compareCreatedAtAsc(rawA, rawB) {
  const strA = String(rawA || '').trim()
  const strB = String(rawB || '').trim()
  if (!strA && !strB) return 0
  if (!strA) return 1
  if (!strB) return -1

  const timeA = Date.parse(strA)
  const timeB = Date.parse(strB)
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeA - timeB
  }

  if (strA === strB) return 0
  return strA < strB ? -1 : 1
}

const sortedMantenimientos = computed(() =>
  [...mantenimientos.value].sort((a, b) => {
    const fechaA = String(a?.fecha_programada || '').trim().slice(0, 10)
    const fechaB = String(b?.fecha_programada || '').trim().slice(0, 10)

    if (fechaA !== fechaB) {
      if (!fechaA) return 1
      if (!fechaB) return -1
      return fechaA < fechaB ? -1 : 1
    }

    return compareCreatedAtAsc(a?.created_at, b?.created_at)
  })
)

const filteredMantenimientos = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return sortedMantenimientos.value

  return sortedMantenimientos.value.filter((mantenimiento) => {
    const placa = getCamionPlaca(mantenimiento).toLowerCase()
    const descripcion = String(mantenimiento.descripcion || '').toLowerCase()
    return placa.includes(query) || descripcion.includes(query)
  })
})

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredMantenimientos.value.length / ITEMS_PER_PAGE))
)

const paginatedMantenimientos = computed(() => {
  const start = (currentPage.value - 1) * ITEMS_PER_PAGE
  return filteredMantenimientos.value.slice(start, start + ITEMS_PER_PAGE)
})

const pageRangeStart = computed(() =>
  filteredMantenimientos.value.length === 0 ? 0 : (currentPage.value - 1) * ITEMS_PER_PAGE + 1
)

const pageRangeEnd = computed(() =>
  Math.min(currentPage.value * ITEMS_PER_PAGE, filteredMantenimientos.value.length)
)

function goToPage(page) {
  currentPage.value = Math.min(Math.max(1, page), totalPages.value)
}

async function fetchMantenimientos() {
  const requestId = ++mantenimientosRequestId
  loading.value = true
  loadError.value = ''

  try {
    const allRows = []
    let from = 0

    while (true) {
      const { data, error } = await supabase
        .from('mantenimientos')
        .select('id, fecha_programada, camion_id, descripcion, created_at, camiones(placa)')
        .order('fecha_programada', { ascending: true })
        .order('created_at', { ascending: true })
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

    if (requestId !== mantenimientosRequestId) return
    mantenimientos.value = allRows
  } catch (error) {
    if (requestId !== mantenimientosRequestId) return
    console.error('Error al cargar mantenimientos:', error)
    loadError.value = error?.message || 'No se pudo cargar la lista de mantenimientos.'
  } finally {
    if (requestId === mantenimientosRequestId) {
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
  await fetchMantenimientos()
  if (authStore.isAdmin) {
    await fetchCamiones()
  }
}

async function openCreateModal() {
  if (!authStore.isAdmin) return
  if (camiones.value.length === 0) {
    await fetchCamiones()
  }
  selectedMantenimiento.value = null
  isFormModalOpen.value = true
}

async function openEditModal(mantenimiento) {
  if (!authStore.isAdmin) return
  if (camiones.value.length === 0) {
    await fetchCamiones()
  }
  selectedMantenimiento.value = mantenimiento
  isFormModalOpen.value = true
}

function closeFormModal() {
  isFormModalOpen.value = false
  selectedMantenimiento.value = null
}

function openDeleteModal(mantenimiento) {
  if (!authStore.isAdmin) return
  mantenimientoToDelete.value = mantenimiento
  isDeleteModalOpen.value = true
}

function closeDeleteModal() {
  isDeleteModalOpen.value = false
  mantenimientoToDelete.value = null
}

async function handleMantenimientoSaved({ mode, mantenimiento }) {
  const placa = getCamionPlaca(mantenimiento).toUpperCase()
  const fecha = formatDate(mantenimiento?.fecha_programada)
  setFeedback(
    'success',
    mode === 'edit'
      ? `Mantenimiento del camión ${placa} (${fecha}) actualizado correctamente.`
      : `Mantenimiento del camión ${placa} (${fecha}) programado correctamente.`
  )
  await fetchMantenimientos()
}

async function handleMantenimientoDeleted(mantenimiento) {
  const placa = getCamionPlaca(mantenimiento).toUpperCase()
  const fecha = formatDate(mantenimiento?.fecha_programada)
  setFeedback('success', `Mantenimiento del camión ${placa} (${fecha}) eliminado correctamente.`)
  await fetchMantenimientos()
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
  fetchMantenimientos()
  if (authStore.isAdmin) {
    fetchCamiones()
  }
})
</script>

<template>
  <section class="space-y-6">
    <!-- Encabezado -->
    <div class="flex flex-col gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <h2 class="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Mantenimientos Programados
        </h2>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Seguimiento preventivo, correctivo y programación de servicios de la flota.
        </p>
      </div>

      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <!-- Buscador por placa o descripción -->
        <div class="relative w-full sm:w-64 lg:w-72">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por placa o descripción..."
            aria-label="Buscar mantenimientos por placa o descripción"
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
          <ActionTooltip text="Actualizar">
            <button
              type="button"
              :disabled="loading"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              aria-label="Actualizar lista de mantenimientos"
              @click="handleRefresh"
            >
              <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" />
            </button>
          </ActionTooltip>

          <ActionTooltip v-if="authStore.isAdmin" text="Programar Mantenimiento">
            <button
              type="button"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Programar Mantenimiento"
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
          v-if="loading && mantenimientos.length === 0"
          class="flex flex-col items-center justify-center gap-3 py-12 text-slate-500 dark:text-slate-400"
        >
          <Loader2 class="h-6 w-6 animate-spin text-brand-light dark:text-brand-dark" />
          <p class="text-sm">Cargando mantenimientos...</p>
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
            @click="fetchMantenimientos"
          >
            Reintentar
          </button>
        </div>

        <!-- Sin registros -->
        <div
          v-else-if="mantenimientos.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Wrench class="h-8 w-8 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">No hay mantenimientos programados en el sistema.</p>
          <ActionTooltip v-if="authStore.isAdmin" text="Programar Mantenimiento">
            <button
              type="button"
              class="mt-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Programar Mantenimiento"
              @click="openCreateModal"
            >
              <Plus class="h-4 w-4" />
            </button>
          </ActionTooltip>
        </div>

        <!-- Sin coincidencias en búsqueda -->
        <div
          v-else-if="filteredMantenimientos.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Search class="h-7 w-7 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">
            No se encontraron mantenimientos que coincidan con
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
              Mostrando {{ filteredMantenimientos.length }} de {{ mantenimientos.length }}
              {{ mantenimientos.length === 1 ? 'mantenimiento' : 'mantenimientos' }}
            </span>
            <span v-else>
              {{ mantenimientos.length }}
              {{ mantenimientos.length === 1 ? 'mantenimiento programado' : 'mantenimientos programados' }}
            </span>
          </div>

          <!-- Vista de tabla (pantallas medianas y grandes) -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
              <thead>
                <tr class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th scope="col" class="py-3 pl-1 pr-4">Fecha Programada</th>
                  <th scope="col" class="px-4 py-3">Placa</th>
                  <th scope="col" class="px-4 py-3">Descripción</th>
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
                  v-for="mantenimiento in paginatedMantenimientos"
                  :key="mantenimiento.id"
                  class="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                >
                  <td class="whitespace-nowrap py-3.5 pl-1 pr-4 align-top text-slate-600 dark:text-slate-300">
                    {{ formatDate(mantenimiento.fecha_programada) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 align-top font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {{ getCamionPlaca(mantenimiento) }}
                  </td>

                  <td class="px-4 py-3.5 align-top text-zinc-700 dark:text-zinc-200">
                    <p class="whitespace-pre-line break-words">
                      {{ mantenimiento.descripcion }}
                    </p>
                  </td>

                  <td
                    v-if="authStore.isAdmin"
                    class="whitespace-nowrap py-3.5 pl-4 pr-1 text-right align-top"
                  >
                    <div class="inline-flex items-center justify-end gap-2">
                      <ActionTooltip text="Editar">
                        <button
                          type="button"
                          class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                          :aria-label="`Editar mantenimiento del camión ${getCamionPlaca(mantenimiento)}`"
                          @click="openEditModal(mantenimiento)"
                        >
                          <Pencil class="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>

                      <ActionTooltip text="Eliminar">
                        <button
                          type="button"
                          class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                          :aria-label="`Eliminar mantenimiento del camión ${getCamionPlaca(mantenimiento)}`"
                          @click="openDeleteModal(mantenimiento)"
                        >
                          <Trash2 class="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Vista de tarjetas (móvil) -->
          <div class="space-y-3 md:hidden">
            <div
              v-for="mantenimiento in paginatedMantenimientos"
              :key="mantenimiento.id"
              class="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Calendar class="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span>{{ formatDate(mantenimiento.fecha_programada) }}</span>
                </div>

                <span class="shrink-0 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20">
                  {{ getCamionPlaca(mantenimiento) }}
                </span>
              </div>

              <p class="mt-3 whitespace-pre-line break-words border-t border-zinc-200 pt-3 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-200">
                {{ mantenimiento.descripcion }}
              </p>

              <div
                v-if="authStore.isAdmin"
                class="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <ActionTooltip text="Editar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                    :aria-label="`Editar mantenimiento del camión ${getCamionPlaca(mantenimiento)}`"
                    @click="openEditModal(mantenimiento)"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>

                <ActionTooltip text="Eliminar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                    :aria-label="`Eliminar mantenimiento del camión ${getCamionPlaca(mantenimiento)}`"
                    @click="openDeleteModal(mantenimiento)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              </div>
            </div>
          </div>

          <!-- Paginación -->
          <nav
            v-if="totalPages > 1"
            aria-label="Paginación de mantenimientos"
            class="flex flex-col items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-xs text-slate-500 dark:border-zinc-800 dark:text-slate-400 sm:flex-row"
          >
            <span>
              Mostrando {{ pageRangeStart }}–{{ pageRangeEnd }} de {{ filteredMantenimientos.length }} mantenimientos
            </span>

            <div class="flex items-center gap-2">
              <ActionTooltip text="Página anterior">
                <button
                  type="button"
                  :disabled="currentPage <= 1"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  aria-label="Página anterior de mantenimientos"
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
                  aria-label="Página siguiente de mantenimientos"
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

    <MantenimientoModal
      v-if="authStore.isAdmin"
      :open="isFormModalOpen"
      :mantenimiento="selectedMantenimiento"
      :camiones="camiones"
      @close="closeFormModal"
      @saved="handleMantenimientoSaved"
    />

    <DeleteMantenimientoModal
      v-if="authStore.isAdmin"
      :open="isDeleteModalOpen"
      :mantenimiento="mantenimientoToDelete"
      @close="closeDeleteModal"
      @deleted="handleMantenimientoDeleted"
    />
  </section>
</template>
