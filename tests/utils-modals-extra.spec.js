import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockExtra = vi.hoisted(() => ({
  session: { access_token: 'tok-admin' },
  invokeResult: { data: {}, error: null },
  deleteError: null,
}))

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getSession: vi.fn(async () => ({ data: { session: mockExtra.session }, error: null })),
      refreshSession: vi.fn(async () => ({ data: { user: null }, error: null })),
    },
    from: vi.fn(() => ({
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn(async () => ({ error: mockExtra.deleteError })),
    })),
    functions: {
      invoke: vi.fn(async () => mockExtra.invokeResult),
    },
  },
}))

import EditProfileModal from '@/components/auth/EditProfileModal.vue'
import DeleteUserModal from '@/components/usuarios/DeleteUserModal.vue'
import DeleteViajeModal from '@/components/viajes/DeleteViajeModal.vue'
import { useAuthStore } from '@/stores/auth'
import {
  formatCOP,
  formatDate,
  getCamionPlaca,
  getViajeUtilidad,
  roundCurrency,
} from '@/utils/formatters'

describe('8. Utilidades, Modales Adicionales y Casos Borde', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    mockExtra.deleteError = null
    mockExtra.invokeResult = { data: {}, error: null }

    const authStore = useAuthStore()
    authStore.user = { id: 'admin-1', email: 'admin@empresa.com', user_metadata: { nombre: 'Admin' } }
    authStore.profile = {
      id: 'admin-1',
      nombre: 'Admin',
      email: 'admin@empresa.com',
      rol: 'administrador',
    }
    authStore.initialized = true
  })

  it('formatters: maneja NaN, null, undefined, relaciones en array, fechas inválidas y decimales IEEE-754', () => {
    expect(formatCOP(NaN)).toBe('$ 0')
    expect(formatCOP(null)).toBe('$ 0')
    expect(formatCOP(undefined)).toBe('$ 0')
    expect(formatCOP(1500000)).toContain('1.500.000')
    expect(formatCOP(-250000)).toContain('250.000')

    expect(formatDate('')).toBe('—')
    expect(formatDate(null)).toBe('—')
    expect(formatDate('2026-12-28')).toBe('28/12/2026')
    expect(formatDate('fecha-invalida')).toBe('fecha-invalida')

    expect(getCamionPlaca({ camiones: [{ placa: 'ARR-001' }] })).toBe('ARR-001')
    expect(getCamionPlaca({ camiones: { placa: 'OBJ-002' } })).toBe('OBJ-002')
    expect(getCamionPlaca({})).toBe('—')

    expect(roundCurrency(0.1 + 0.2)).toBe(0.3)
    expect(getViajeUtilidad({ flete: 1000.1, gastos: 400.05 })).toBe(600.05)
    expect(getViajeUtilidad({ flete: 500, gastos: 500 })).toBe(0)
    expect(getViajeUtilidad({ flete: 300, gastos: 500 })).toBe(-200)
    expect(getViajeUtilidad({ utilidad: 750 })).toBe(750)
    expect(getViajeUtilidad({})).toBe(0)
  })

  it('DeleteUserModal: impide eliminar administradores o la propia cuenta, y permite eliminar lectores', async () => {
    // Intento de eliminar la propia cuenta
    const selfModal = mount(DeleteUserModal, {
      props: {
        open: true,
        usuario: { id: 'admin-1', nombre: 'Admin', rol: 'administrador' },
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    Array.from(document.body.querySelectorAll('button'))
      .find((b) => b.textContent.trim().includes('Eliminar'))
      .click()
    await flushPromises()
    expect(document.body.textContent).toContain('No puedes eliminar tu propia cuenta.')
    selfModal.unmount()

    // Intento de eliminar otro administrador
    const otherAdminModal = mount(DeleteUserModal, {
      props: {
        open: true,
        usuario: { id: 'admin-2', nombre: 'Otro Admin', rol: 'administrador' },
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    Array.from(document.body.querySelectorAll('button'))
      .find((b) => b.textContent.trim().includes('Eliminar'))
      .click()
    await flushPromises()
    expect(document.body.textContent).toContain('Solo se pueden eliminar usuarios con rol lector.')
    otherAdminModal.unmount()

    // Eliminación exitosa de lector
    const lectorModal = mount(DeleteUserModal, {
      props: {
        open: true,
        usuario: { id: 'lector-1', nombre: 'Pedro Lector', email: 'pedro@emp.com', rol: 'lector' },
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    Array.from(document.body.querySelectorAll('button'))
      .find((b) => b.textContent.trim().includes('Eliminar'))
      .click()
    await flushPromises()
    expect(lectorModal.emitted('deleted')).toBeTruthy()
    lectorModal.unmount()
  })

  it('DeleteViajeModal y EditProfileModal: validan permisos, errores de RLS y edición de perfil', async () => {
    mockExtra.deleteError = { code: '42501', message: 'new row violates row-level security policy' }
    const deleteViaje = mount(DeleteViajeModal, {
      props: {
        open: true,
        viaje: {
          id: 'v1',
          fecha: '2026-12-20',
          numero_manifiesto: 'MAN-01',
          camiones: { placa: 'ABC-123' },
        },
      },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    Array.from(document.body.querySelectorAll('button'))
      .find((b) => b.textContent.trim().includes('Eliminar'))
      .click()
    await flushPromises()
    expect(document.body.textContent).toContain('No tienes permisos para eliminar viajes.')
    deleteViaje.unmount()

    // EditProfileModal: valida correo mal formado y nombre vacío
    const editProfile = mount(EditProfileModal, {
      props: { open: true },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const nombreEl = document.body.querySelector('#edit-profile-nombre')
    const emailEl = document.body.querySelector('#edit-profile-email')

    nombreEl.value = ''
    nombreEl.dispatchEvent(new Event('input'))
    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()
    expect(document.body.textContent).toContain('El nombre es obligatorio.')

    nombreEl.value = 'Admin Actualizado'
    nombreEl.dispatchEvent(new Event('input'))
    emailEl.value = 'correo-invalido'
    emailEl.dispatchEvent(new Event('input'))
    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()
    expect(document.body.textContent).toContain('Debes proporcionar un correo electrónico válido.')

    editProfile.unmount()
  })
})
