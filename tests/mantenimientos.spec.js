import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockMantDb = vi.hoisted(() => ({
  tables: {},
}))

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getSession: vi.fn(),
    },
    from: vi.fn((table) => {
      const fn = mockMantDb.tables[table]
      return typeof fn === 'function' ? fn() : fn
    }),
  },
}))

import DeleteMantenimientoModal from '@/components/mantenimientos/DeleteMantenimientoModal.vue'
import MantenimientoModal from '@/components/mantenimientos/MantenimientoModal.vue'
import { useAuthStore } from '@/stores/auth'
import MantenimientosView from '@/views/MantenimientosView.vue'
import { createQueryMock } from './helpers/supabaseMock'

describe('5. Módulo de Mantenimientos', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()

    const authStore = useAuthStore()
    authStore.user = { id: 'admin-1', email: 'admin@empresa.com' }
    authStore.profile = { id: 'admin-1', nombre: 'Admin', rol: 'administrador' }
    authStore.initialized = true
  })

  it('el selector de placa muestra únicamente la placa (nunca la marca)', async () => {
    mount(MantenimientoModal, {
      props: {
        open: true,
        camiones: [
          { id: 'c1', placa: 'TRK-001', marca: 'Volvo' },
          { id: 'c2', placa: 'TRK-002', marca: 'Mack' },
        ],
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const select = document.body.querySelector('#mantenimiento-camion')
    const options = Array.from(select.querySelectorAll('option')).filter((o) => o.value !== '')
    expect(options.map((o) => o.textContent.trim())).toEqual(['TRK-001', 'TRK-002'])
    expect(select.textContent).not.toContain('Volvo')
    expect(select.textContent).not.toContain('Mack')
  })

  it('ordena ascendentemente por fecha_programada con desempate created_at ascendente y maneja búsqueda con y sin resultados', async () => {
    let mantQuery = null
    // Se envían desordenados y con empate en fecha_programada para verificar .order() y orden en pantalla
    const rawItems = [
      {
        id: 'm-newest',
        fecha_programada: '2026-12-28',
        created_at: '2026-10-01T10:00:00Z',
        camion_id: 'c2',
        descripcion: 'Cambio de aceite sintético',
        camiones: { placa: 'XYZ-987' },
      },
      {
        id: 'm-tie-second',
        fecha_programada: '2026-10-05',
        created_at: '2026-10-01T14:30:00Z',
        camion_id: 'c2',
        descripcion: 'Revisión de luces y sistema eléctrico',
        camiones: { placa: 'XYZ-987' },
      },
      {
        id: 'm-mid',
        fecha_programada: '2026-11-14',
        created_at: '2026-10-01T12:00:00Z',
        camion_id: 'c1',
        descripcion: 'Alineación y balanceo',
        camiones: { placa: 'ABC-123' },
      },
      {
        id: 'm-tie-first',
        fecha_programada: '2026-10-05',
        created_at: '2026-10-01T08:15:00Z',
        camion_id: 'c1',
        descripcion: 'Revisión de frenos traseros',
        camiones: { placa: 'ABC-123' },
      },
    ]

    mockMantDb.tables.mantenimientos = () => {
      mantQuery = createQueryMock({ data: rawItems, error: null })
      return mantQuery
    }
    mockMantDb.tables.camiones = () =>
      createQueryMock({
        data: [
          { id: 'c1', placa: 'ABC-123' },
          { id: 'c2', placa: 'XYZ-987' },
        ],
        error: null,
      })

    const wrapper = mount(MantenimientosView, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(mantQuery.calls.order).toEqual([
      ['fecha_programada', { ascending: true }],
      ['created_at', { ascending: true }],
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(4)
    expect(rows[0].text()).toContain('05/10/2026')
    expect(rows[0].text()).toContain('Revisión de frenos traseros')
    expect(rows[1].text()).toContain('05/10/2026')
    expect(rows[1].text()).toContain('Revisión de luces y sistema eléctrico')
    expect(rows[2].text()).toContain('14/11/2026')
    expect(rows[3].text()).toContain('28/12/2026')

    // Búsqueda por descripción
    const searchInput = wrapper.find('input[aria-label="Buscar mantenimientos por placa o descripción"]')
    await searchInput.setValue('frenos')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.text()).toContain('Revisión de frenos traseros')

    // Búsqueda sin resultados
    await searchInput.setValue('INEXISTENTE-404')
    expect(wrapper.text()).toContain('No se encontraron mantenimientos que coincidan con')
    expect(wrapper.text()).toContain('"INEXISTENTE-404"')

    const clearBtn = wrapper.findAll('button').find((b) => b.text().includes('Limpiar búsqueda'))
    await clearBtn.trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(4)
  })

  it('permite editar y eliminar mantenimientos correctamente', async () => {
    let updatedPayload = null
    let deletedId = null

    mockMantDb.tables.mantenimientos = () =>
      createQueryMock((calls) => {
        if (calls.update.length > 0) {
          updatedPayload = calls.update[0][0]
          return {
            data: {
              id: 'm1',
              ...updatedPayload,
              camiones: { placa: 'ABC-123' },
            },
            error: null,
          }
        }
        if (calls.delete.length > 0) {
          deletedId = calls.eq[0][1]
          return { data: null, error: null }
        }
        return { data: [], error: null }
      })

    // 1. Edición
    const editModal = mount(MantenimientoModal, {
      props: {
        open: true,
        mantenimiento: {
          id: 'm1',
          fecha_programada: '2026-12-10',
          camion_id: 'c1',
          descripcion: 'Descripción inicial',
        },
        camiones: [{ id: 'c1', placa: 'ABC-123' }],
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const descTextarea = document.body.querySelector('#mantenimiento-descripcion')
    descTextarea.value = 'Cambio de filtros y correas'
    descTextarea.dispatchEvent(new Event('input'))

    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    expect(updatedPayload).toEqual({
      fecha_programada: '2026-12-10',
      camion_id: 'c1',
      descripcion: 'Cambio de filtros y correas',
    })
    expect(editModal.emitted('saved')[0][0].mode).toBe('edit')
    editModal.unmount()

    // 2. Eliminación
    const deleteModal = mount(DeleteMantenimientoModal, {
      props: {
        open: true,
        mantenimiento: {
          id: 'm1',
          fecha_programada: '2026-12-10',
          descripcion: 'Cambio de filtros y correas',
          camiones: { placa: 'ABC-123' },
        },
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const deleteBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent.trim().includes('Eliminar')
    )
    deleteBtn.click()
    await flushPromises()

    expect(deletedId).toBe('m1')
    expect(deleteModal.emitted('deleted')).toBeTruthy()
  })
})
