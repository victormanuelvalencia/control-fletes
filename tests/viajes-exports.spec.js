import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'

const mockViajesDb = vi.hoisted(() => ({
  tables: {},
  writtenWorkbooks: [],
  savedPdfs: [],
}))

vi.mock('xlsx', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    writeFile: vi.fn((workbook, fileName) => {
      mockViajesDb.writtenWorkbooks.push({ workbook, fileName })
    }),
  }
})

vi.mock('jspdf', async (importOriginal) => {
  const actual = await importOriginal()
  function TrackedJsPDF(...args) {
    const instance = new actual.jsPDF(...args)
    instance.save = vi.fn((fileName) => {
      mockViajesDb.savedPdfs.push({ doc: instance, fileName })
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
    from: vi.fn((table) => {
      const fn = mockViajesDb.tables[table]
      return typeof fn === 'function' ? fn() : fn
    }),
  },
}))

import ViajeModal from '@/components/viajes/ViajeModal.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCOP } from '@/utils/formatters'
import {
  computeViajesTotals,
  exportViajesToExcel,
  exportViajesToPDF,
} from '@/utils/viajesExport'
import ViajesView from '@/views/ViajesView.vue'
import { createQueryMock } from './helpers/supabaseMock'

describe('4. Módulo de Viajes y Exportaciones', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    mockViajesDb.writtenWorkbooks = []
    mockViajesDb.savedPdfs = []

    const authStore = useAuthStore()
    authStore.user = { id: 'admin-1', email: 'admin@empresa.com' }
    authStore.profile = { id: 'admin-1', nombre: 'Admin', rol: 'administrador' }
    authStore.initialized = true
  })

  it('el desplegable de camión en ViajeModal muestra únicamente la placa (nunca la marca)', async () => {
    const camionesConMarca = [
      { id: 'c-1', placa: 'ABC-123', marca: 'Kenworth' },
      { id: 'c-2', placa: 'XYZ-987', marca: 'Freightliner' },
    ]

    mount(ViajeModal, {
      props: {
        open: true,
        camiones: camionesConMarca,
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const select = document.body.querySelector('#viaje-camion')
    const options = Array.from(select.querySelectorAll('option')).filter((o) => o.value !== '')

    expect(options.map((o) => o.textContent.trim())).toEqual(['ABC-123', 'XYZ-987'])
    expect(select.textContent).not.toContain('Kenworth')
    expect(select.textContent).not.toContain('Freightliner')
  })

  it('calcula utilidad = flete - gastos en tiempo real (positiva, 0 y negativa en rojo)', async () => {
    mount(ViajeModal, {
      props: {
        open: true,
        camiones: [{ id: 'c-1', placa: 'ABC-123' }],
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const fleteInput = document.body.querySelector('#viaje-flete')
    const gastosInput = document.body.querySelector('#viaje-gastos')
    const utilidadInput = document.body.querySelector('#viaje-utilidad')

    // 1. Utilidad positiva
    fleteInput.value = '1500000'
    fleteInput.dispatchEvent(new Event('input'))
    gastosInput.value = '450000'
    gastosInput.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(utilidadInput.value).toBe(formatCOP(1050000))
    expect(utilidadInput.className).toContain('text-brand-light')
    expect(utilidadInput.className).not.toContain('text-red-600')

    // 2. Utilidad exactamente 0
    fleteInput.value = '500000'
    fleteInput.dispatchEvent(new Event('input'))
    gastosInput.value = '500000'
    gastosInput.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(utilidadInput.value).toBe(formatCOP(0))
    expect(utilidadInput.className).toContain('text-brand-light')
    expect(utilidadInput.className).not.toContain('text-red-600')

    // 3. Utilidad negativa -> debe mostrarse en rojo
    fleteInput.value = '300000'
    fleteInput.dispatchEvent(new Event('input'))
    gastosInput.value = '500000'
    gastosInput.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(utilidadInput.value).toBe(formatCOP(-200000))
    expect(utilidadInput.className).toContain('text-red-600')
    expect(utilidadInput.className).toContain('dark:text-red-400')
  })

  it('valida valores negativos en flete o gastos y campos obligatorios vacíos', async () => {
    let insertCalled = false
    mockViajesDb.tables.viajes = () =>
      createQueryMock(() => {
        insertCalled = true
        return { data: {}, error: null }
      })

    mount(ViajeModal, {
      props: {
        open: true,
        camiones: [{ id: 'c-1', placa: 'ABC-123' }],
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const setField = (selector, val) => {
      const el = document.body.querySelector(selector)
      el.value = val
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'))
    }
    const submitForm = async () => {
      document.body
        .querySelector('form')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()
    }

    // Fecha vacía
    setField('#viaje-fecha', '')
    await submitForm()
    expect(document.body.textContent).toContain('La fecha del viaje es obligatoria.')

    // Manifiesto vacío
    setField('#viaje-fecha', '2026-12-28')
    setField('#viaje-manifiesto', '   ')
    await submitForm()
    expect(document.body.textContent).toContain('El número de manifiesto es obligatorio.')

    // Camión sin seleccionar
    setField('#viaje-manifiesto', 'MAN-100')
    await submitForm()
    expect(document.body.textContent).toContain('Debes seleccionar un camión.')

    // Flete vacío / espacios
    setField('#viaje-camion', 'c-1')
    setField('#viaje-flete', '')
    await submitForm()
    expect(document.body.textContent).toContain('El valor del flete es obligatorio.')

    // Flete negativo
    setField('#viaje-flete', '-1000')
    await submitForm()
    expect(document.body.textContent).toContain('Ingresa un valor de flete válido mayor o igual a 0.')

    // Gastos vacíos
    setField('#viaje-flete', '800000')
    setField('#viaje-gastos', '')
    await submitForm()
    expect(document.body.textContent).toContain('El valor de los gastos es obligatorio.')

    // Gastos negativos
    setField('#viaje-gastos', '-250')
    await submitForm()
    expect(document.body.textContent).toContain('Ingresa un valor de gastos válido mayor o igual a 0.')

    expect(insertCalled).toBe(false)
  })

  it('muestra utilidad negativa en rojo en la tabla de ViajesView y exporta Excel y PDF con datos filtrados y con tabla vacía con totales exactos', async () => {
    const sampleViajes = [
      {
        id: 'v1',
        fecha: '2026-12-20',
        numero_manifiesto: 'MAN-001',
        camion_id: 'c1',
        flete: 2000000,
        gastos: 750000,
        utilidad: 1250000,
        camiones: { placa: 'ABC-123' },
      },
      {
        id: 'v2',
        fecha: '2026-12-21',
        numero_manifiesto: 'MAN-002',
        camion_id: 'c1',
        flete: 400000,
        gastos: 650000,
        utilidad: -250000,
        camiones: { placa: 'ABC-123' },
      },
      {
        id: 'v3',
        fecha: '2026-12-22',
        numero_manifiesto: 'MAN-003',
        camion_id: 'c2',
        flete: 1500000,
        gastos: 500000,
        utilidad: 1000000,
        camiones: { placa: 'XYZ-987' },
      },
    ]

    mockViajesDb.tables.viajes = () => createQueryMock({ data: sampleViajes, error: null })
    mockViajesDb.tables.camiones = () =>
      createQueryMock({ data: [{ id: 'c1', placa: 'ABC-123' }], error: null })

    const wrapper = mount(ViajesView, { global: { plugins: [pinia] } })
    await flushPromises()

    // Verificar que la fila con utilidad negativa (-250,000) tenga clase roja en tabla
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    const negativeRowCells = rows[1].findAll('td')
    expect(negativeRowCells[5].classes()).toContain('text-red-600')

    // Filtrar por placa ABC-123 (quedan v1 y v2: flete=2,400,000, gastos=1,400,000, utilidad=1,000,000)
    const searchInput = wrapper.find(
      'input[aria-label="Buscar viajes por número de manifiesto o placa"]'
    )
    await searchInput.setValue('ABC-123')
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.find('tfoot').text()).toContain('Totales (2 viajes)')
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(2400000))
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(1400000))
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(1000000))

    // Exportar datos filtrados desde UI a Excel y PDF
    await wrapper.find('button[aria-label="Exportar viajes filtrados a Excel"]').trigger('click')
    await wrapper.find('button[aria-label="Exportar viajes filtrados a PDF"]').trigger('click')
    await vi.waitFor(() => {
      expect(mockViajesDb.writtenWorkbooks).toHaveLength(1)
      expect(mockViajesDb.savedPdfs).toHaveLength(1)
    })

    // Verificar contenido exacto del Excel filtrado
    const filteredSheet = mockViajesDb.writtenWorkbooks[0].workbook.Sheets.Viajes
    const filteredRows = XLSX.utils.sheet_to_json(filteredSheet, { header: 1 })
    const filteredTotalsRow = filteredRows[filteredRows.length - 1]
    expect(filteredTotalsRow).toEqual(['TOTALES', '2 viajes', '', 2400000, 1400000, 1000000])

    // Filtrar con búsqueda sin coincidencias -> Tabla vacía y exportar sin crashear
    await searchInput.setValue('SIN-COINCIDENCIAS-999')
    await flushPromises()

    const excelBtnEmpty = wrapper.find('button[aria-label="Exportar viajes filtrados a Excel"]')
    const pdfBtnEmpty = wrapper.find('button[aria-label="Exportar viajes filtrados a PDF"]')
    expect(excelBtnEmpty.attributes('disabled')).toBeUndefined()
    expect(pdfBtnEmpty.attributes('disabled')).toBeUndefined()

    await excelBtnEmpty.trigger('click')
    await pdfBtnEmpty.trigger('click')
    await vi.waitFor(() => {
      expect(mockViajesDb.writtenWorkbooks).toHaveLength(2)
      expect(mockViajesDb.savedPdfs).toHaveLength(2)
    })

    const emptySheet = mockViajesDb.writtenWorkbooks[1].workbook.Sheets.Viajes
    const emptyRows = XLSX.utils.sheet_to_json(emptySheet, { header: 1 })
    const emptyTotalsRow = emptyRows[emptyRows.length - 1]
    expect(emptyTotalsRow).toEqual(['TOTALES', '0 viajes', '', 0, 0, 0])

    // Probar también llamada directa con null/undefined por seguridad
    const resExcelNull = await exportViajesToExcel(null, { searchQuery: null })
    const resPdfNull = await exportViajesToPDF(undefined)
    expect(resExcelNull.totals).toEqual({ flete: 0, gastos: 0, utilidad: 0 })
    expect(resPdfNull.totals).toEqual({ flete: 0, gastos: 0, utilidad: 0 })
    expect(computeViajesTotals([])).toEqual({ flete: 0, gastos: 0, utilidad: 0 })
  })

  it('ordena viajes por fecha descendente con desempate created_at descendente en tabla, Excel y PDF', async () => {
    let viajesQuery = null
    const unorderedViajes = [
      {
        id: 'v-older',
        fecha: '2026-12-18',
        created_at: '2026-12-18T15:00:00Z',
        numero_manifiesto: 'MAN-010',
        camion_id: 'c1',
        flete: 1000000,
        gastos: 300000,
        utilidad: 700000,
        camiones: { placa: 'ABC-123' },
      },
      {
        id: 'v-same-day-older',
        fecha: '2026-12-25',
        created_at: '2026-12-25T08:00:00Z',
        numero_manifiesto: 'MAN-020',
        camion_id: 'c1',
        flete: 1200000,
        gastos: 400000,
        utilidad: 800000,
        camiones: { placa: 'ABC-123' },
      },
      {
        id: 'v-same-day-newer',
        fecha: '2026-12-25',
        created_at: '2026-12-25T19:30:00Z',
        numero_manifiesto: 'MAN-021',
        camion_id: 'c2',
        flete: 1500000,
        gastos: 500000,
        utilidad: 1000000,
        camiones: { placa: 'XYZ-987' },
      },
    ]

    mockViajesDb.tables.viajes = () => {
      viajesQuery = createQueryMock({ data: unorderedViajes, error: null })
      return viajesQuery
    }
    mockViajesDb.tables.camiones = () =>
      createQueryMock({ data: [{ id: 'c1', placa: 'ABC-123' }], error: null })

    const wrapper = mount(ViajesView, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(viajesQuery.calls.order).toEqual([
      ['fecha', { ascending: false }],
      ['created_at', { ascending: false }],
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('MAN-021')
    expect(rows[1].text()).toContain('MAN-020')
    expect(rows[2].text()).toContain('MAN-010')

    // Verificar que exportaciones directas a Excel y PDF respeten el mismo orden incluso si reciben un arreglo desordenado
    await exportViajesToExcel(unorderedViajes)
    await exportViajesToPDF(unorderedViajes)

    const ws = mockViajesDb.writtenWorkbooks[0].workbook.Sheets.Viajes
    const excelRows = XLSX.utils.sheet_to_json(ws, { header: 1 })
    const manifiestosExcel = excelRows
      .filter((r) => typeof r[1] === 'string' && r[1].startsWith('MAN-'))
      .map((r) => r[1])
    expect(manifiestosExcel).toEqual(['MAN-021', 'MAN-020', 'MAN-010'])

    const pdfDoc = mockViajesDb.savedPdfs[0].doc
    const pdfBody = pdfDoc.lastAutoTable.body.map((r) => r.raw[1])
    expect(pdfBody).toEqual(['MAN-021', 'MAN-020', 'MAN-010'])
  })

  it('evita envíos duplicados en ViajeModal si se dispara submit dos veces mientras guarda', async () => {
    let insertCount = 0
    let resolveInsert
    mockViajesDb.tables.viajes = () => {
      const builder = createQueryMock()
      builder.single = vi.fn(
        () =>
          new Promise((resolve) => {
            insertCount += 1
            resolveInsert = resolve
          })
      )
      return builder
    }

    const wrapper = mount(ViajeModal, {
      props: {
        open: true,
        camiones: [{ id: 'c-1', placa: 'ABC-123' }],
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const setField = (selector, val) => {
      const el = document.body.querySelector(selector)
      el.value = val
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'))
    }

    setField('#viaje-fecha', '2026-12-28')
    setField('#viaje-manifiesto', 'MAN-DUP-1')
    setField('#viaje-camion', 'c-1')
    setField('#viaje-flete', '1000000')
    setField('#viaje-gastos', '200000')

    const form = document.body.querySelector('form')
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    expect(insertCount).toBe(1)

    resolveInsert({
      data: {
        id: 'v-dup-1',
        fecha: '2026-12-28',
        numero_manifiesto: 'MAN-DUP-1',
        camion_id: 'c-1',
        flete: 1000000,
        gastos: 200000,
        utilidad: 800000,
        camiones: { placa: 'ABC-123' },
      },
      error: null,
    })
    await flushPromises()

    expect(wrapper.emitted('saved')).toHaveLength(1)
    wrapper.unmount()
  })

  it('pagina el listado de ViajesView de a 25 registros manteniendo totales globales', async () => {
    const thirtyViajes = Array.from({ length: 30 }, (_, idx) => ({
      id: `v-${idx + 1}`,
      fecha: '2026-12-20',
      created_at: `2026-12-20T${String(Math.floor(idx / 60)).padStart(2, '0')}:${String(idx % 60).padStart(2, '0')}:00Z`,
      numero_manifiesto: `MAN-${String(idx + 1).padStart(3, '0')}`,
      camion_id: 'c1',
      flete: 100000,
      gastos: 40000,
      utilidad: 60000,
      camiones: { placa: 'ABC-123' },
    }))

    mockViajesDb.tables.viajes = () => createQueryMock({ data: thirtyViajes, error: null })
    mockViajesDb.tables.camiones = () =>
      createQueryMock({ data: [{ id: 'c1', placa: 'ABC-123' }], error: null })

    const wrapper = mount(ViajesView, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(25)
    expect(wrapper.text()).toContain('Página 1 de 2')
    expect(wrapper.find('tfoot').text()).toContain('Totales (30 viajes)')
    expect(wrapper.find('tfoot').text()).toContain(formatCOP(3000000))

    await wrapper.find('button[aria-label="Página siguiente de viajes"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(5)
    expect(wrapper.text()).toContain('Página 2 de 2')
  })

  it('impide registrar o editar un viaje con número de manifiesto duplicado (validación local y error 23505 de Supabase)', async () => {
    let dbCalls = 0
    mockViajesDb.tables.viajes = () =>
      createQueryMock(() => {
        dbCalls += 1
        return {
          data: null,
          error: {
            code: '23505',
            message: 'duplicate key value violates unique constraint "viajes_numero_manifiesto_unique_idx"',
          },
        }
      })

    const existingViajes = [
      { id: 'v-1', numero_manifiesto: 'MAN-2026-001' },
      { id: 'v-2', numero_manifiesto: 'MAN-2026-002' },
    ]

    const setField = (selector, val) => {
      const el = document.body.querySelector(selector)
      el.value = val
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'))
    }
    const submitForm = async () => {
      document.body
        .querySelector('form')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()
    }

    // 1. Duplicado detectado en cliente (insensible a mayúsculas y espacios)
    const createModal = mount(ViajeModal, {
      props: {
        open: true,
        camiones: [{ id: 'c-1', placa: 'ABC-123' }],
        existingViajes,
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    setField('#viaje-fecha', '2026-12-29')
    setField('#viaje-manifiesto', '  man-2026-001  ')
    setField('#viaje-camion', 'c-1')
    setField('#viaje-flete', '1000000')
    setField('#viaje-gastos', '200000')
    await submitForm()

    expect(document.body.textContent).toContain(
      'Ya existe un viaje registrado con este número de manifiesto.'
    )
    expect(dbCalls).toBe(0)

    // 2. Duplicado rechazado por PostgreSQL (código 23505) cuando no estaba en caché local
    setField('#viaje-manifiesto', 'MAN-2026-999')
    await submitForm()

    expect(dbCalls).toBe(1)
    expect(document.body.textContent).toContain(
      'Ya existe un viaje registrado con este número de manifiesto.'
    )
    createModal.unmount()

    // 3. Al editar un viaje manteniendo su propio manifiesto sí permite guardar
    let updateCalled = false
    mockViajesDb.tables.viajes = () =>
      createQueryMock(() => {
        updateCalled = true
        return {
          data: {
            id: 'v-1',
            fecha: '2026-12-29',
            numero_manifiesto: 'MAN-2026-001',
            camion_id: 'c-1',
            flete: 1200000,
            gastos: 200000,
            utilidad: 1000000,
            camiones: { placa: 'ABC-123' },
          },
          error: null,
        }
      })

    const editModal = mount(ViajeModal, {
      props: {
        open: true,
        viaje: {
          id: 'v-1',
          fecha: '2026-12-29',
          numero_manifiesto: 'MAN-2026-001',
          camion_id: 'c-1',
          flete: 1000000,
          gastos: 200000,
        },
        camiones: [{ id: 'c-1', placa: 'ABC-123' }],
        existingViajes,
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    setField('#viaje-flete', '1200000')
    await submitForm()

    expect(updateCalled).toBe(true)
    expect(editModal.emitted('saved')).toHaveLength(1)
    editModal.unmount()
  })
})
