import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'

const mockReportes = vi.hoisted(() => ({
  viajesDataset: [],
  queries: [],
  writtenWorkbooks: [],
  savedPdfs: [],
}))

vi.mock('xlsx', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    writeFile: vi.fn((workbook, fileName) => {
      mockReportes.writtenWorkbooks.push({ workbook, fileName })
    }),
  }
})

vi.mock('jspdf', async (importOriginal) => {
  const actual = await importOriginal()
  function TrackedJsPDF(...args) {
    const instance = new actual.jsPDF(...args)
    instance.save = vi.fn((fileName) => {
      mockReportes.savedPdfs.push({ doc: instance, fileName })
    })
    return instance
  }
  return {
    ...actual,
    jsPDF: TrackedJsPDF,
  }
})

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getSession: vi.fn(),
    },
    from: vi.fn(() => {
      let gteDate = ''
      let lteDate = ''
      const builder = {
        select: vi.fn(() => builder),
        gte: vi.fn((col, val) => {
          if (col === 'fecha') gteDate = val
          return builder
        }),
        lte: vi.fn((col, val) => {
          if (col === 'fecha') lteDate = val
          return builder
        }),
        order: vi.fn(() => builder),
        range: vi.fn(async () => {
          mockReportes.queries.push({ gteDate, lteDate })
          const filtered = mockReportes.viajesDataset.filter(
            (v) => v.fecha >= gteDate && v.fecha <= lteDate
          )
          return { data: filtered, error: null }
        }),
      }
      return builder
    }),
  },
}))

import { formatCOP } from '@/utils/formatters'
import {
  exportReporteToExcel,
  exportReporteToPDF,
  groupViajesByCamion,
} from '@/utils/reportesExport'
import ReportesView from '@/views/ReportesView.vue'

describe('6. Módulo de Reportes', () => {
  let pinia

  const dataset = [
    {
      id: 'v1',
      fecha: '2026-12-05',
      camion_id: 'c1',
      flete: 1800000,
      gastos: 600000,
      utilidad: 1200000,
      camiones: { placa: 'ABC-123' },
    },
    {
      id: 'v2',
      fecha: '2026-12-12',
      camion_id: 'c1',
      flete: 1200000,
      gastos: 400000,
      utilidad: 800000,
      camiones: { placa: 'ABC-123' },
    },
    {
      id: 'v3',
      fecha: '2026-12-12',
      camion_id: 'c2',
      flete: 500000,
      gastos: 700000,
      utilidad: -200000,
      camiones: { placa: 'XYZ-987' },
    },
    {
      id: 'v4',
      fecha: '2026-11-20',
      camion_id: 'c2',
      flete: 2500000,
      gastos: 900000,
      utilidad: 1600000,
      camiones: { placa: 'XYZ-987' },
    },
  ]

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    mockReportes.viajesDataset = [...dataset]
    mockReportes.queries = []
    mockReportes.writtenWorkbooks = []
    mockReportes.savedPdfs = []
  })

  it('reporte mensual: muestra totales exactos en meses con viajes y estado vacío en meses sin viajes', async () => {
    const wrapper = mount(ReportesView, { global: { plugins: [pinia] } })
    await flushPromises()

    // Seleccionar Diciembre 2026 (3 viajes: ABC-123 con 2 viajes y XYZ-987 con 1 viaje)
    await wrapper.find('#reporte-mes').setValue('12')
    await wrapper.find('#reporte-anio').setValue('2026')
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)

    // Camión 1: ABC-123 -> 2 viajes, flete 3,000,000, gastos 1,000,000, utilidad 2,000,000
    expect(rows[0].text()).toContain('ABC-123')
    expect(rows[0].text()).toContain('2')
    expect(rows[0].text()).toContain(formatCOP(3000000))
    expect(rows[0].text()).toContain(formatCOP(1000000))
    expect(rows[0].text()).toContain(formatCOP(2000000))

    // Camión 2: XYZ-987 -> 1 viaje, flete 500,000, gastos 700,000, utilidad -200,000 (en rojo)
    expect(rows[1].text()).toContain('XYZ-987')
    expect(rows[1].text()).toContain('1')
    expect(rows[1].text()).toContain(formatCOP(500000))
    expect(rows[1].text()).toContain(formatCOP(700000))
    expect(rows[1].text()).toContain(formatCOP(-200000))
    expect(rows[1].findAll('td')[4].classes()).toContain('text-red-600')

    // Fila de Totales Generales: 3 viajes, flete 3,500,000, gastos 1,700,000, utilidad 1,800,000
    const tfoot = wrapper.find('tfoot')
    expect(tfoot.text()).toContain('Totales Generales')
    expect(tfoot.text()).toContain('3')
    expect(tfoot.text()).toContain(formatCOP(3500000))
    expect(tfoot.text()).toContain(formatCOP(1700000))
    expect(tfoot.text()).toContain(formatCOP(1800000))

    // Cambiar a un mes vacío (Enero 2026)
    await wrapper.find('#reporte-mes').setValue('1')
    await flushPromises()

    expect(wrapper.text()).toContain('No se encontraron viajes registrados en este período')
    expect(wrapper.text()).toContain('No existen viajes para Enero 2026')
  })

  it('reporte por rango de fechas: valida Fecha Inicio > Fecha Fin, soporta mismo día (inicio === fin), rango normal y rango sin viajes', async () => {
    const wrapper = mount(ReportesView, { global: { plugins: [pinia] } })
    await flushPromises()

    // Cambiar a pestaña Rango de Fechas
    await wrapper.find('#tab-rango').trigger('click')
    await flushPromises()

    const queriesBeforeRange = mockReportes.queries.length

    // 1. Validación Fecha Inicio > Fecha Fin
    await wrapper.find('#reporte-fecha-inicio').setValue('2026-12-20')
    await wrapper.find('#reporte-fecha-fin').setValue('2026-12-10')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('La fecha de inicio no puede ser posterior a la fecha de fin.')
    expect(mockReportes.queries.length).toBe(queriesBeforeRange)

    // 2. Mismo día (inicio === fin: 2026-12-12 -> v2 y v3)
    await wrapper.find('#reporte-fecha-inicio').setValue('2026-12-12')
    await wrapper.find('#reporte-fecha-fin').setValue('2026-12-12')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('12/12/2026 al 12/12/2026')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(1700000)) // 1,200,000 + 500,000
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(1100000)) // 400,000 + 700,000
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(600000)) // 800,000 - 200,000

    // 3. Rango normal (2026-11-01 al 2026-12-31 -> los 4 viajes)
    await wrapper.find('#reporte-fecha-inicio').setValue('2026-11-01')
    await wrapper.find('#reporte-fecha-fin').setValue('2026-12-31')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('tfoot').text()).toContain('4')
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(6000000))
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(2600000))
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(3400000))

    // 4. Rango sin viajes (2026-06-01 al 2026-06-15)
    await wrapper.find('#reporte-fecha-inicio').setValue('2026-06-01')
    await wrapper.find('#reporte-fecha-fin').setValue('2026-06-15')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('No se encontraron viajes registrados en este período')
  })

  it('verifica exactitud aritmética entre pantalla, Excel y PDF (incluyendo decimales y reportes vacíos)', async () => {
    const decimalTrips = [
      { camion_id: 'c1', flete: 100000.1, gastos: 40000.05, camiones: { placa: 'abc-123' } },
      { camion_id: 'c1', flete: 200000.2, gastos: 50000.1, camiones: { placa: 'ABC-123' } },
      { camion_id: 'c2', flete: 500000, gastos: 600000, camiones: { placa: 'XYZ-987' } },
    ]

    const grouped = groupViajesByCamion(decimalTrips)
    expect(grouped.rows).toEqual([
      {
        camionId: 'c1',
        placa: 'ABC-123',
        numeroViajes: 2,
        totalFlete: 300000.3,
        totalGastos: 90000.15,
        utilidadNeta: 210000.15,
      },
      {
        camionId: 'c2',
        placa: 'XYZ-987',
        numeroViajes: 1,
        totalFlete: 500000,
        totalGastos: 600000,
        utilidadNeta: -100000,
      },
    ])
    expect(grouped.totals).toEqual({
      numeroViajes: 3,
      totalFlete: 800000.3,
      totalGastos: 690000.15,
      utilidadNeta: 110000.15,
    })

    // Exportar a Excel y verificar celdas exactas
    const excelRes = await exportReporteToExcel({
      rows: grouped.rows,
      totals: grouped.totals,
      title: 'Reporte Mensual por Camión',
      periodLabel: 'Diciembre 2026',
      fileSlug: 'reporte_mensual_2026-12',
    })
    expect(excelRes.totals).toEqual(grouped.totals)

    const ws = mockReportes.writtenWorkbooks[0].workbook.Sheets.Reporte
    const sheetArray = XLSX.utils.sheet_to_json(ws, { header: 1 })
    expect(sheetArray[5]).toEqual(['ABC-123', 2, 300000.3, 90000.15, 210000.15])
    expect(sheetArray[6]).toEqual(['XYZ-987', 1, 500000, 600000, -100000])
    expect(sheetArray[7]).toEqual(['TOTALES GENERALES', 3, 800000.3, 690000.15, 110000.15])

    // Exportar a PDF y verificar totales exactos
    const pdfRes = await exportReporteToPDF({
      rows: grouped.rows,
      totals: grouped.totals,
      title: 'Reporte Mensual por Camión',
      periodLabel: 'Diciembre 2026',
      fileSlug: 'reporte_mensual_2026-12',
    })
    expect(pdfRes.totals).toEqual(grouped.totals)
    expect(mockReportes.savedPdfs).toHaveLength(1)

    // Exportar reporte vacío sin crashear
    const emptyExcel = await exportReporteToExcel({ rows: [], fileSlug: 'vacio' })
    const emptyPdf = await exportReporteToPDF({ rows: [], fileSlug: 'vacio' })
    expect(emptyExcel.totals).toEqual({
      numeroViajes: 0,
      totalFlete: 0,
      totalGastos: 0,
      utilidadNeta: 0,
    })
    expect(emptyPdf.totals).toEqual({
      numeroViajes: 0,
      totalFlete: 0,
      totalGastos: 0,
      utilidadNeta: 0,
    })
  })
})
