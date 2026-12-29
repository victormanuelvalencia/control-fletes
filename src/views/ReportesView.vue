<script setup>
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CalendarRange,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import { useFeedback } from '@/composables/useFeedback'
import { supabase } from '@/services/supabase'
import { formatCOP, formatDate, getTodayDateInputValue } from '@/utils/formatters'
import {
  exportReporteToExcel,
  exportReporteToPDF,
  groupViajesByCamion,
} from '@/utils/reportesExport'

const MONTHS = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
]

const PAGE_SIZE = 1000

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = now.getMonth() + 1

const yearOptions = computed(() => {
  const minYear = Math.min(2020, currentYear - 5)
  const maxYear = currentYear + 1
  const years = []
  for (let year = maxYear; year >= minYear; year -= 1) {
    years.push(year)
  }
  return years
})

const activeTab = ref('mensual')
const { feedback, setFeedback, clearFeedback } = useFeedback(3000)
const exportingExcel = ref(false)
const exportingPdf = ref(false)

// Estado Pestaña 1: Reporte Mensual
const selectedMonth = ref(currentMonth)
const selectedYear = ref(currentYear)
const monthlyState = reactive({
  loading: false,
  error: '',
  viajes: [],
  loadedOnce: false,
})
let monthlyRequestId = 0

// Estado Pestaña 2: Reporte por Rango de Fechas
const firstDayOfCurrentMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`
const rangeForm = reactive({
  fechaInicio: firstDayOfCurrentMonth,
  fechaFin: getTodayDateInputValue(),
})
const rangeValidationError = ref('')
const rangeState = reactive({
  loading: false,
  error: '',
  viajes: [],
  hasConsulted: false,
  appliedInicio: '',
  appliedFin: '',
})
let rangeRequestId = 0

function getMonthLabel(monthNumber) {
  return MONTHS.find((m) => m.value === Number(monthNumber))?.label || ''
}

function getMonthDateBounds(year, month) {
  const numericYear = Number(year)
  const numericMonth = Number(month)
  const paddedMonth = String(numericMonth).padStart(2, '0')
  const lastDay = new Date(numericYear, numericMonth, 0).getDate()
  return {
    startDate: `${numericYear}-${paddedMonth}-01`,
    endDate: `${numericYear}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  }
}

async function fetchViajesInDateRange(startDate, endDate) {
  const allRows = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('viajes')
      .select('id, fecha, camion_id, flete, gastos, utilidad, camiones(placa)')
      .gte('fecha', startDate)
      .lte('fecha', endDate)
      .order('fecha', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)

    if (error) {
      throw error
    }

    const batch = data || []
    allRows.push(...batch)

    if (batch.length < PAGE_SIZE) {
      break
    }

    from += PAGE_SIZE
  }

  return allRows
}

async function fetchMonthlyReport() {
  const requestId = ++monthlyRequestId
  monthlyState.loading = true
  monthlyState.error = ''

  try {
    const { startDate, endDate } = getMonthDateBounds(selectedYear.value, selectedMonth.value)
    const data = await fetchViajesInDateRange(startDate, endDate)

    if (requestId !== monthlyRequestId) return

    monthlyState.viajes = data
    monthlyState.loadedOnce = true
  } catch (error) {
    if (requestId !== monthlyRequestId) return
    console.error('Error al cargar el reporte mensual:', error)
    monthlyState.error = error?.message || 'No se pudo cargar el reporte mensual.'
  } finally {
    if (requestId === monthlyRequestId) {
      monthlyState.loading = false
    }
  }
}

async function fetchRangeReport() {
  rangeValidationError.value = ''

  const inicio = String(rangeForm.fechaInicio || '').trim()
  const fin = String(rangeForm.fechaFin || '').trim()

  if (!inicio || !fin) {
    rangeValidationError.value = 'Debes seleccionar tanto la fecha de inicio como la fecha de fin.'
    return
  }

  if (inicio > fin) {
    rangeValidationError.value = 'La fecha de inicio no puede ser posterior a la fecha de fin.'
    return
  }

  const requestId = ++rangeRequestId
  rangeState.loading = true
  rangeState.error = ''

  try {
    const data = await fetchViajesInDateRange(inicio, fin)

    if (requestId !== rangeRequestId) return

    rangeState.viajes = data
    rangeState.hasConsulted = true
    rangeState.appliedInicio = inicio
    rangeState.appliedFin = fin
  } catch (error) {
    if (requestId !== rangeRequestId) return
    console.error('Error al cargar el reporte por rango de fechas:', error)
    rangeState.error = error?.message || 'No se pudo consultar el reporte para el rango seleccionado.'
  } finally {
    if (requestId === rangeRequestId) {
      rangeState.loading = false
    }
  }
}

const monthlyReport = computed(() => groupViajesByCamion(monthlyState.viajes))
const rangeReport = computed(() => groupViajesByCamion(rangeState.viajes))

const monthlyPeriodLabel = computed(
  () => `${getMonthLabel(selectedMonth.value)} ${selectedYear.value}`
)

const rangePeriodLabel = computed(() => {
  if (!rangeState.appliedInicio || !rangeState.appliedFin) return ''
  return `${formatDate(rangeState.appliedInicio)} al ${formatDate(rangeState.appliedFin)}`
})

const hasPendingRangeChanges = computed(
  () =>
    rangeState.hasConsulted &&
    (rangeForm.fechaInicio !== rangeState.appliedInicio ||
      rangeForm.fechaFin !== rangeState.appliedFin)
)

const activeState = computed(() => (activeTab.value === 'mensual' ? monthlyState : rangeState))
const activeReport = computed(() => (activeTab.value === 'mensual' ? monthlyReport.value : rangeReport.value))

const activeExportMetadata = computed(() => {
  if (activeTab.value === 'mensual') {
    const paddedMonth = String(selectedMonth.value).padStart(2, '0')
    return {
      title: 'Reporte Mensual por Camión',
      periodLabel: monthlyPeriodLabel.value,
      fileSlug: `reporte_mensual_${selectedYear.value}-${paddedMonth}`,
    }
  }

  return {
    title: 'Reporte por Rango de Fechas',
    periodLabel: rangePeriodLabel.value,
    fileSlug: `reporte_rango_${rangeState.appliedInicio}_a_${rangeState.appliedFin}`,
  }
})

const canExport = computed(() => {
  if (activeState.value.loading || activeState.value.error) return false
  if (activeTab.value === 'rango' && !rangeState.hasConsulted) return false
  return true
})

const canRefresh = computed(() => {
  if (activeState.value.loading) return false
  if (activeTab.value === 'rango') {
    return Boolean(rangeForm.fechaInicio && rangeForm.fechaFin)
  }
  return true
})

async function handleRefresh() {
  if (activeTab.value === 'mensual') {
    await fetchMonthlyReport()
  } else {
    await fetchRangeReport()
  }
}

async function handleExportExcel() {
  if (!canExport.value || exportingExcel.value) return
  clearFeedback()
  exportingExcel.value = true
  try {
    await exportReporteToExcel({
      rows: activeReport.value.rows,
      totals: activeReport.value.totals,
      ...activeExportMetadata.value,
    })
  } catch (error) {
    console.error('Error al exportar reporte a Excel:', error)
    setFeedback('error', 'No se pudo generar el archivo de Excel.')
  } finally {
    exportingExcel.value = false
  }
}

async function handleExportPDF() {
  if (!canExport.value || exportingPdf.value) return
  clearFeedback()
  exportingPdf.value = true
  try {
    await exportReporteToPDF({
      rows: activeReport.value.rows,
      totals: activeReport.value.totals,
      ...activeExportMetadata.value,
    })
  } catch (error) {
    console.error('Error al exportar reporte a PDF:', error)
    setFeedback('error', 'No se pudo generar el archivo PDF.')
  } finally {
    exportingPdf.value = false
  }
}

watch([selectedMonth, selectedYear], () => {
  fetchMonthlyReport()
})

watch(
  () => [rangeForm.fechaInicio, rangeForm.fechaFin],
  () => {
    if (rangeValidationError.value) {
      rangeValidationError.value = ''
    }
  }
)

onMounted(() => {
  fetchMonthlyReport()
})
</script>

<template>
  <section class="space-y-6">
    <!-- Encabezado responsive -->
    <div class="flex flex-col gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <h2 class="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Reportes por Camión
        </h2>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Consolidado de viajes, ingresos por flete, gastos y utilidad neta agrupados por placa.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <ActionTooltip text="Exportar a Excel">
          <button
            type="button"
            :disabled="!canExport || exportingExcel"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
            aria-label="Exportar reporte actual a Excel"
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
            aria-label="Exportar reporte actual a PDF"
            @click="handleExportPDF"
          >
            <Loader2 v-if="exportingPdf" class="h-4 w-4 animate-spin" />
            <FileText v-else class="h-4 w-4 text-red-600 dark:text-red-400" />
          </button>
        </ActionTooltip>

        <ActionTooltip text="Actualizar">
          <button
            type="button"
            :disabled="!canRefresh"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            aria-label="Actualizar reporte actual"
            @click="handleRefresh"
          >
            <RefreshCw :class="['h-4 w-4', activeState.loading ? 'animate-spin' : '']" />
          </button>
        </ActionTooltip>
      </div>
    </div>

    <!-- Tarjeta principal con pestañas -->
    <div class="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <!-- Navegación de pestañas sobria y responsive -->
      <div
        role="tablist"
        aria-label="Tipos de reporte"
        class="grid grid-cols-1 border-b border-zinc-200 dark:border-zinc-800 sm:flex sm:items-center sm:px-6"
      >
        <button
          id="tab-mensual"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'mensual'"
          aria-controls="panel-reporte"
          :class="[
            'inline-flex items-center justify-center gap-2 border-b-2 px-4 py-3.5 text-sm font-medium transition-colors sm:justify-start sm:px-1 sm:mr-6',
            activeTab === 'mensual'
              ? 'border-brand-light text-brand-light dark:border-brand-dark dark:text-brand-dark'
              : 'border-transparent text-slate-600 hover:border-zinc-300 hover:text-zinc-900 dark:text-slate-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100',
          ]"
          @click="activeTab = 'mensual'"
        >
          <Calendar class="h-4 w-4 shrink-0" />
          <span>Reporte Mensual</span>
        </button>

        <button
          id="tab-rango"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'rango'"
          aria-controls="panel-reporte"
          :class="[
            'inline-flex items-center justify-center gap-2 border-b-2 border-t border-t-zinc-100 px-4 py-3.5 text-sm font-medium transition-colors dark:border-t-zinc-800 sm:justify-start sm:border-t-0 sm:px-1',
            activeTab === 'rango'
              ? 'border-b-brand-light text-brand-light dark:border-b-brand-dark dark:text-brand-dark'
              : 'border-b-transparent text-slate-600 hover:border-b-zinc-300 hover:text-zinc-900 dark:text-slate-400 dark:hover:border-b-zinc-700 dark:hover:text-zinc-100',
          ]"
          @click="activeTab = 'rango'"
        >
          <CalendarRange class="h-4 w-4 shrink-0" />
          <span>Reporte por Rango de Fechas</span>
        </button>
      </div>

      <!-- Panel de contenido -->
      <div
        id="panel-reporte"
        role="tabpanel"
        :aria-labelledby="activeTab === 'mensual' ? 'tab-mensual' : 'tab-rango'"
        class="space-y-5 p-4 sm:p-6"
      >
        <!-- Filtros: Reporte Mensual -->
        <div
          v-if="activeTab === 'mensual'"
          class="flex flex-col gap-4 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/40 sm:flex-row sm:items-end sm:justify-between"
        >
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            <div class="space-y-1.5">
              <label
                for="reporte-mes"
                class="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Mes
              </label>
              <select
                id="reporte-mes"
                v-model.number="selectedMonth"
                :disabled="monthlyState.loading"
                class="block h-9 w-full min-w-[160px] rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              >
                <option
                  v-for="month in MONTHS"
                  :key="month.value"
                  :value="month.value"
                >
                  {{ month.label }}
                </option>
              </select>
            </div>

            <div class="space-y-1.5">
              <label
                for="reporte-anio"
                class="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Año
              </label>
              <select
                id="reporte-anio"
                v-model.number="selectedYear"
                :disabled="monthlyState.loading"
                class="block h-9 w-full min-w-[120px] rounded-lg border border-zinc-200 bg-white px-3 text-sm tabular-nums text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              >
                <option
                  v-for="year in yearOptions"
                  :key="year"
                  :value="year"
                >
                  {{ year }}
                </option>
              </select>
            </div>
          </div>

          <div
            v-if="monthlyState.loadedOnce && !monthlyState.loading && !monthlyState.error"
            class="text-xs text-slate-500 dark:text-slate-400 sm:text-right"
          >
            <p class="font-medium text-zinc-700 dark:text-zinc-300">
              Período: {{ monthlyPeriodLabel }}
            </p>
            <p class="mt-0.5">
              {{ monthlyReport.rows.length }}
              {{ monthlyReport.rows.length === 1 ? 'camión' : 'camiones' }} ·
              {{ monthlyReport.totals.numeroViajes }}
              {{ monthlyReport.totals.numeroViajes === 1 ? 'viaje' : 'viajes' }}
            </p>
          </div>
        </div>

        <!-- Filtros: Reporte por Rango de Fechas -->
        <div
          v-else
          class="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/40"
        >
          <form
            class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            novalidate
            @submit.prevent="fetchRangeReport"
          >
            <div class="space-y-1.5 sm:min-w-[175px]">
              <label
                for="reporte-fecha-inicio"
                class="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Fecha Inicio
              </label>
              <input
                id="reporte-fecha-inicio"
                v-model="rangeForm.fechaInicio"
                type="date"
                required
                :disabled="rangeState.loading"
                class="block h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>

            <div class="space-y-1.5 sm:min-w-[175px]">
              <label
                for="reporte-fecha-fin"
                class="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Fecha Fin
              </label>
              <input
                id="reporte-fecha-fin"
                v-model="rangeForm.fechaFin"
                type="date"
                required
                :min="rangeForm.fechaInicio || undefined"
                :disabled="rangeState.loading"
                class="block h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
              />
            </div>

            <ActionTooltip :text="rangeState.loading ? 'Consultando...' : 'Consultar'">
              <button
                type="submit"
                :disabled="rangeState.loading"
                aria-label="Consultar reporte por rango de fechas"
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
              >
                <Loader2 v-if="rangeState.loading" class="h-4 w-4 animate-spin" />
                <Search v-else class="h-4 w-4" />
              </button>
            </ActionTooltip>

            <div
              v-if="rangeState.hasConsulted && !rangeState.loading && !rangeState.error"
              class="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto sm:text-right"
            >
              <p class="font-medium text-zinc-700 dark:text-zinc-300">
                Período consultado: {{ rangePeriodLabel }}
              </p>
              <p class="mt-0.5">
                {{ rangeReport.rows.length }}
                {{ rangeReport.rows.length === 1 ? 'camión' : 'camiones' }} ·
                {{ rangeReport.totals.numeroViajes }}
                {{ rangeReport.totals.numeroViajes === 1 ? 'viaje' : 'viajes' }}
              </p>
            </div>
          </form>

          <div
            v-if="rangeValidationError"
            role="alert"
            class="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle class="h-4 w-4 shrink-0" />
            <span>{{ rangeValidationError }}</span>
          </div>

          <p
            v-else-if="hasPendingRangeChanges"
            class="text-xs text-amber-700 dark:text-amber-400"
          >
            Las fechas seleccionadas cambiaron. Presiona <span class="font-semibold">Consultar</span> para actualizar el reporte.
          </p>
        </div>

        <!-- Feedback de exportación -->
        <div
          v-if="feedback"
          role="alert"
          class="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          <div class="flex items-center gap-2.5">
            <AlertCircle class="h-4 w-4 shrink-0" />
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

        <!-- Estado de carga -->
        <div
          v-if="activeState.loading"
          class="flex flex-col items-center justify-center gap-3 py-14 text-slate-500 dark:text-slate-400"
        >
          <Loader2 class="h-6 w-6 animate-spin text-brand-light dark:text-brand-dark" />
          <p class="text-sm">
            {{
              activeTab === 'mensual'
                ? `Generando reporte de ${monthlyPeriodLabel}...`
                : 'Consultando viajes en el rango seleccionado...'
            }}
          </p>
        </div>

        <!-- Estado de error -->
        <div
          v-else-if="activeState.error"
          class="flex flex-col items-center justify-center gap-3 rounded-lg border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30"
        >
          <AlertCircle class="h-6 w-6 text-red-600 dark:text-red-400" />
          <p class="text-sm text-red-700 dark:text-red-300">{{ activeState.error }}</p>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/50"
            @click="handleRefresh"
          >
            Reintentar
          </button>
        </div>

        <!-- Estado inicial de Rango (antes de consultar) -->
        <div
          v-else-if="activeTab === 'rango' && !rangeState.hasConsulted"
          class="flex flex-col items-center justify-center gap-2 py-14 text-center text-slate-500 dark:text-slate-400"
        >
          <CalendarRange class="h-8 w-8 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Selecciona un rango de fechas para generar el reporte
          </p>
          <p class="max-w-md text-xs text-slate-500 dark:text-slate-400">
            Define la fecha de inicio y la fecha de fin y haz clic en
            <span class="font-medium text-zinc-700 dark:text-zinc-300">Consultar</span>
            para agrupar los viajes por camión.
          </p>
        </div>

        <!-- Estado vacío limpio -->
        <div
          v-else-if="activeReport.rows.length === 0"
          class="flex flex-col items-center justify-center gap-2 py-14 text-center text-slate-500 dark:text-slate-400"
        >
          <BarChart3 class="h-8 w-8 text-slate-300 dark:text-zinc-700" />
          <p class="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No se encontraron viajes registrados en este período
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            <template v-if="activeTab === 'mensual'">
              No existen viajes para {{ monthlyPeriodLabel }}. Prueba seleccionando otro mes o año.
            </template>
            <template v-else>
              No existen viajes del {{ rangePeriodLabel }}. Prueba ajustando el rango de fechas.
            </template>
          </p>
        </div>

        <!-- Resultados agrupados por camión -->
        <template v-else>
          <!-- Tabla desktop/tablet -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
              <thead>
                <tr class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th scope="col" class="py-3 pl-1 pr-4">Placa</th>
                  <th scope="col" class="px-4 py-3 text-right">N° de Viajes</th>
                  <th scope="col" class="px-4 py-3 text-right">Total Flete</th>
                  <th scope="col" class="px-4 py-3 text-right">Total Gastos</th>
                  <th scope="col" class="py-3 pl-4 pr-1 text-right">Utilidad Neta</th>
                </tr>
              </thead>

              <tbody class="divide-y divide-zinc-200 dark:divide-zinc-800">
                <tr
                  v-for="row in activeReport.rows"
                  :key="row.camionId"
                  class="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                >
                  <td class="whitespace-nowrap py-3.5 pl-1 pr-4 font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {{ row.placa }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {{ row.numeroViajes }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(row.totalFlete) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                    {{ formatCOP(row.totalGastos) }}
                  </td>

                  <td
                    :class="[
                      'whitespace-nowrap py-3.5 pl-4 pr-1 text-right font-semibold tabular-nums',
                      row.utilidadNeta < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(row.utilidadNeta) }}
                  </td>
                </tr>
              </tbody>

              <tfoot class="border-t-2 border-zinc-300 bg-zinc-50/90 dark:border-zinc-700 dark:bg-zinc-950/70">
                <tr class="text-sm font-bold">
                  <td class="whitespace-nowrap py-3.5 pl-1 pr-4 text-zinc-900 dark:text-zinc-100">
                    Totales Generales
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ activeReport.totals.numeroViajes }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(activeReport.totals.totalFlete) }}
                  </td>

                  <td class="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(activeReport.totals.totalGastos) }}
                  </td>

                  <td
                    :class="[
                      'whitespace-nowrap py-3.5 pl-4 pr-1 text-right tabular-nums',
                      activeReport.totals.utilidadNeta < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(activeReport.totals.utilidadNeta) }}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Vista de tarjetas responsive (móvil) -->
          <div class="space-y-3 md:hidden">
            <div
              v-for="row in activeReport.rows"
              :key="row.camionId"
              class="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <div class="flex items-center justify-between gap-3">
                <span class="rounded-md bg-teal-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20">
                  {{ row.placa }}
                </span>

                <span class="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
                  {{ row.numeroViajes }} {{ row.numeroViajes === 1 ? 'viaje' : 'viajes' }}
                </span>
              </div>

              <dl class="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 text-xs dark:border-zinc-800">
                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Total Flete</dt>
                  <dd class="mt-0.5 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(row.totalFlete) }}
                  </dd>
                </div>

                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Total Gastos</dt>
                  <dd class="mt-0.5 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                    {{ formatCOP(row.totalGastos) }}
                  </dd>
                </div>

                <div class="text-right">
                  <dt class="text-slate-500 dark:text-slate-400">Utilidad Neta</dt>
                  <dd
                    :class="[
                      'mt-0.5 font-semibold tabular-nums',
                      row.utilidadNeta < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(row.utilidadNeta) }}
                  </dd>
                </div>
              </dl>
            </div>

            <!-- Totales Generales (móvil) -->
            <div class="rounded-lg border border-zinc-300 bg-zinc-100/80 p-4 dark:border-zinc-700 dark:bg-zinc-950">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                  Totales Generales
                </p>
                <span class="text-xs font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {{ activeReport.totals.numeroViajes }}
                  {{ activeReport.totals.numeroViajes === 1 ? 'viaje' : 'viajes' }}
                </span>
              </div>

              <dl class="mt-2.5 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-2.5 text-xs dark:border-zinc-800">
                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Total Flete</dt>
                  <dd class="mt-0.5 font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(activeReport.totals.totalFlete) }}
                  </dd>
                </div>

                <div>
                  <dt class="text-slate-500 dark:text-slate-400">Total Gastos</dt>
                  <dd class="mt-0.5 font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {{ formatCOP(activeReport.totals.totalGastos) }}
                  </dd>
                </div>

                <div class="text-right">
                  <dt class="text-slate-500 dark:text-slate-400">Utilidad Neta</dt>
                  <dd
                    :class="[
                      'mt-0.5 font-bold tabular-nums',
                      activeReport.totals.utilidadNeta < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-brand-light dark:text-brand-dark',
                    ]"
                  >
                    {{ formatCOP(activeReport.totals.utilidadNeta) }}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>
