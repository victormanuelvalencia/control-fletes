<script setup>
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import CamionModal from '@/components/camiones/CamionModal.vue'
import DeleteCamionModal from '@/components/camiones/DeleteCamionModal.vue'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import { useFeedback } from '@/composables/useFeedback'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const camiones = ref([])
const loading = ref(false)
const loadError = ref('')
const searchQuery = ref('')
const { feedback, setFeedback, clearFeedback } = useFeedback(3000)

const isFormModalOpen = ref(false)
const selectedCamion = ref(null)

const isDeleteModalOpen = ref(false)
const camionToDelete = ref(null)

const filteredCamiones = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return camiones.value

  return camiones.value.filter((camion) => {
    const placa = (camion.placa || '').toLowerCase()
    const marca = (camion.marca || '').toLowerCase()
    return placa.includes(query) || marca.includes(query)
  })
})

async function fetchCamiones() {
  loading.value = true
  loadError.value = ''

  try {
    const { data, error } = await supabase
      .from('camiones')
      .select('*')
      .order('placa', { ascending: true })

    if (error) {
      throw error
    }

    camiones.value = data || []
  } catch (error) {
    console.error('Error al cargar camiones:', error)
    loadError.value = error?.message || 'No se pudo cargar la lista de camiones.'
  } finally {
    loading.value = false
  }
}

function openCreateModal() {
  if (!authStore.isAdmin) return
  selectedCamion.value = null
  isFormModalOpen.value = true
}

function openEditModal(camion) {
  if (!authStore.isAdmin) return
  selectedCamion.value = camion
  isFormModalOpen.value = true
}

function closeFormModal() {
  isFormModalOpen.value = false
  selectedCamion.value = null
}

function openDeleteModal(camion) {
  if (!authStore.isAdmin) return
  camionToDelete.value = camion
  isDeleteModalOpen.value = true
}

function closeDeleteModal() {
  isDeleteModalOpen.value = false
  camionToDelete.value = null
}

async function handleCamionSaved({ mode, camion }) {
  const placa = (camion?.placa || '').toUpperCase()
  setFeedback(
    'success',
    mode === 'edit'
      ? `Camión ${placa} actualizado correctamente.`
      : `Camión ${placa} registrado correctamente.`
  )
  await fetchCamiones()
}

async function handleCamionDeleted(camion) {
  const placa = (camion?.placa || '').toUpperCase()
  setFeedback('success', `Camión ${placa} eliminado correctamente.`)
  await fetchCamiones()
}

onMounted(() => {
  fetchCamiones()
})
</script>

<template>
  <section class="space-y-6">
    <!-- Encabezado -->
    <div class="flex flex-col gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <h2 class="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Gestión de Camiones
        </h2>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Consulta y administración de la flota vehicular.
        </p>
      </div>

      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <!-- Buscador en tiempo real -->
        <div class="relative w-full sm:w-64 lg:w-72">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por placa o marca..."
            aria-label="Buscar camiones por placa o marca"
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
              aria-label="Actualizar lista de camiones"
              @click="fetchCamiones"
            >
              <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" />
            </button>
          </ActionTooltip>

          <ActionTooltip v-if="authStore.isAdmin" text="Nuevo Camión">
            <button
              type="button"
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Nuevo Camión"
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
          v-if="loading && camiones.length === 0"
          class="flex flex-col items-center justify-center gap-3 py-12 text-slate-500 dark:text-slate-400"
        >
          <Loader2 class="h-6 w-6 animate-spin text-brand-light dark:text-brand-dark" />
          <p class="text-sm">Cargando camiones...</p>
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
            @click="fetchCamiones"
          >
            Reintentar
          </button>
        </div>

        <!-- Sin registros -->
        <div
          v-else-if="camiones.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Truck class="h-8 w-8 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">No hay camiones registrados en el sistema.</p>
          <ActionTooltip v-if="authStore.isAdmin" text="Nuevo Camión">
            <button
              type="button"
              class="mt-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              aria-label="Nuevo Camión"
              @click="openCreateModal"
            >
              <Plus class="h-4 w-4" />
            </button>
          </ActionTooltip>
        </div>

        <!-- Sin coincidencias en búsqueda -->
        <div
          v-else-if="filteredCamiones.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500 dark:text-slate-400"
        >
          <Search class="h-7 w-7 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm">
            No se encontraron camiones que coincidan con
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
              Mostrando {{ filteredCamiones.length }} de {{ camiones.length }} camiones
            </span>
            <span v-else>
              {{ camiones.length }} {{ camiones.length === 1 ? 'camión registrado' : 'camiones registrados' }}
            </span>
          </div>

          <!-- Vista de tabla (pantallas medianas y grandes) -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
              <thead>
                <tr class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th scope="col" class="py-3 pl-1 pr-4">Placa</th>
                  <th scope="col" class="px-4 py-3">Marca</th>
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
                  v-for="camion in filteredCamiones"
                  :key="camion.id"
                  class="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                >
                  <td class="whitespace-nowrap py-3.5 pl-1 pr-4 font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {{ camion.placa }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 uppercase text-slate-600 dark:text-slate-300">
                    {{ camion.marca }}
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
                          :aria-label="`Editar camión ${camion.placa}`"
                          @click="openEditModal(camion)"
                        >
                          <Pencil class="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>

                      <ActionTooltip text="Eliminar">
                        <button
                          type="button"
                          class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                          :aria-label="`Eliminar camión ${camion.placa}`"
                          @click="openDeleteModal(camion)"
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
              v-for="camion in filteredCamiones"
              :key="camion.id"
              class="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {{ camion.placa }}
                  </p>
                  <p class="mt-0.5 truncate text-xs uppercase text-slate-600 dark:text-slate-400">
                    {{ camion.marca }}
                  </p>
                </div>

                <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-teal-50 text-brand-light dark:bg-teal-950/60 dark:text-brand-dark">
                  <Truck class="h-4 w-4" />
                </div>
              </div>

              <div
                v-if="authStore.isAdmin"
                class="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <ActionTooltip text="Editar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                    :aria-label="`Editar camión ${camion.placa}`"
                    @click="openEditModal(camion)"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>

                <ActionTooltip text="Eliminar">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                    :aria-label="`Eliminar camión ${camion.placa}`"
                    @click="openDeleteModal(camion)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>

    <CamionModal
      v-if="authStore.isAdmin"
      :open="isFormModalOpen"
      :camion="selectedCamion"
      @close="closeFormModal"
      @saved="handleCamionSaved"
    />

    <DeleteCamionModal
      v-if="authStore.isAdmin"
      :open="isDeleteModalOpen"
      :camion="camionToDelete"
      @close="closeDeleteModal"
      @deleted="handleCamionDeleted"
    />
  </section>
</template>
