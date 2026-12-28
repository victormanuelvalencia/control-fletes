import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockCamionesDb = vi.hoisted(() => ({
  handler: null,
}))

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getSession: vi.fn(),
    },
    from: vi.fn((table) => mockCamionesDb.handler(table)),
  },
}))

import CamionModal from '@/components/camiones/CamionModal.vue'
import DeleteCamionModal from '@/components/camiones/DeleteCamionModal.vue'
import { useAuthStore } from '@/stores/auth'
import CamionesView from '@/views/CamionesView.vue'
import { createQueryMock } from './helpers/supabaseMock'

describe('3. Módulo de Camiones', () => {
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

  it('normaliza la placa a mayúsculas en tiempo real y al guardar', async () => {
    let insertedPayload = null
    mockCamionesDb.handler = () =>
      createQueryMock((calls) => {
        if (calls.insert.length > 0) {
          insertedPayload = calls.insert[0][0]
          return { data: { id: 'c-new', ...insertedPayload }, error: null }
        }
        return { data: [], error: null }
      })

    const wrapper = mount(CamionModal, {
      props: { open: true },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const placaInput = document.body.querySelector('#camion-placa')
    const marcaInput = document.body.querySelector('#camion-marca')

    placaInput.value = '   xyz-789  '
    placaInput.dispatchEvent(new Event('input'))
    await flushPromises()

    // En tiempo real el input pasa a mayúsculas
    expect(placaInput.value).toBe('   XYZ-789  ')

    marcaInput.value = '  Volvo  '
    marcaInput.dispatchEvent(new Event('input'))

    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    expect(insertedPayload).toEqual({
      placa: 'XYZ-789',
      marca: 'Volvo',
    })
    expect(wrapper.emitted('saved')).toBeTruthy()
  })

  it('rechaza placas duplicadas (código 23505 / unique constraint) con un mensaje claro', async () => {
    mockCamionesDb.handler = () =>
      createQueryMock({
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "camiones_placa_key"',
        },
      })

    const wrapper = mount(CamionModal, {
      props: { open: true },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const placaInput = document.body.querySelector('#camion-placa')
    const marcaInput = document.body.querySelector('#camion-marca')

    placaInput.value = 'abc-123'
    placaInput.dispatchEvent(new Event('input'))
    marcaInput.value = 'Kenworth'
    marcaInput.dispatchEvent(new Event('input'))

    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    expect(document.body.textContent).toContain('Ya existe un camión registrado con esta placa.')
    expect(wrapper.emitted('saved')).toBeFalsy()
    expect(wrapper.emitted('close')).toBeFalsy()
  })

  it.each([
    {
      code: '23503',
      message: 'update or delete on table "camiones" violates foreign key constraint "viajes_camion_id_fkey"',
    },
    {
      code: '23001',
      message: 'restrict_violation on table "camiones"',
    },
    {
      status: 409,
      message: 'Key (id) is still referenced from table "mantenimientos".',
    },
  ])(
    'maneja ON DELETE RESTRICT (%o) al intentar eliminar un camión con viajes o mantenimientos asociados sin romper la UI',
    async (dbError) => {
      mockCamionesDb.handler = () => createQueryMock({ data: null, error: dbError })

      const camion = { id: 'c-1', placa: 'ABC-123', marca: 'Kenworth' }
      const wrapper = mount(DeleteCamionModal, {
        props: { open: true, camion },
        global: { plugins: [pinia] },
      })
      await flushPromises()

      const deleteBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
        b.textContent.trim().includes('Eliminar')
      )
      deleteBtn.click()
      await flushPromises()

      expect(document.body.textContent).toContain(
        'No se puede eliminar este camión porque tiene registros asociados (viajes o mantenimientos).'
      )
      // La UI sigue funcional: no emite deleted ni cierra abruptamente, y el botón vuelve a estar habilitado
      expect(wrapper.emitted('deleted')).toBeFalsy()
      expect(deleteBtn.disabled).toBe(false)
    }
  )

  it('filtra por placa o marca y muestra estado vacío limpio cuando la búsqueda no tiene resultados', async () => {
    mockCamionesDb.handler = () =>
      createQueryMock({
        data: [
          { id: '1', placa: 'ABC-123', marca: 'Kenworth' },
          { id: '2', placa: 'DEF-456', marca: 'Freightliner' },
          { id: '3', placa: 'GHI-789', marca: 'Volvo' },
        ],
        error: null,
      })

    const wrapper = mount(CamionesView, {
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const searchInput = wrapper.find('input[aria-label="Buscar camiones por placa o marca"]')

    // Búsqueda por placa
    await searchInput.setValue('def')
    expect(wrapper.text()).toContain('DEF-456')
    expect(wrapper.text()).not.toContain('ABC-123')
    expect(wrapper.text()).toContain('Mostrando 1 de 3 camiones')

    // Búsqueda por marca
    await searchInput.setValue('VOLVO')
    expect(wrapper.text()).toContain('GHI-789')
    expect(wrapper.text()).not.toContain('DEF-456')

    // Búsqueda sin resultados
    await searchInput.setValue('ZZZ-999')
    expect(wrapper.text()).toContain('No se encontraron camiones que coincidan con')
    expect(wrapper.text()).toContain('"ZZZ-999"')

    // Botón limpiar búsqueda restaura todos los registros
    const clearBtn = wrapper.findAll('button').find((b) => b.text().includes('Limpiar búsqueda'))
    await clearBtn.trigger('click')
    expect(wrapper.text()).toContain('3 camiones registrados')
    expect(wrapper.text()).toContain('ABC-123')
    expect(wrapper.text()).toContain('DEF-456')
    expect(wrapper.text()).toContain('GHI-789')
  })
})
