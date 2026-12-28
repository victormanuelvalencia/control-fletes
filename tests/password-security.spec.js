import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

const mockAuth = vi.hoisted(() => ({
  currentPasswordInDb: '123456',
  currentUser: null,
  currentProfile: null,
}))

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      getSession: vi.fn(async () => ({
        data: {
          session: mockAuth.currentUser ? { user: mockAuth.currentUser, access_token: 'tok' } : null,
        },
        error: null,
      })),
      signInWithPassword: vi.fn(async ({ email, password }) => {
        if (
          mockAuth.currentUser &&
          email === mockAuth.currentUser.email &&
          password === mockAuth.currentPasswordInDb
        ) {
          return { data: { user: mockAuth.currentUser }, error: null }
        }
        return { data: { user: null }, error: new Error('Invalid login credentials') }
      }),
      updateUser: vi.fn(async ({ password, data }) => {
        if (password) {
          mockAuth.currentPasswordInDb = password
        }
        mockAuth.currentUser = {
          ...mockAuth.currentUser,
          user_metadata: {
            ...(mockAuth.currentUser?.user_metadata || {}),
            ...(data || {}),
          },
        }
        return { data: { user: mockAuth.currentUser }, error: null }
      }),
      signOut: vi.fn(async () => ({ error: null })),
      refreshSession: vi.fn(async () => ({ data: { user: mockAuth.currentUser }, error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(async () => ({ data: mockAuth.currentProfile, error: null })),
    })),
    functions: { invoke: vi.fn() },
  },
}))

import ChangePasswordModal from '@/components/auth/ChangePasswordModal.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

function createSimpleRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/viajes',
        name: 'viajes',
        component: { template: '<div>Contenido Viajes</div>' },
        meta: { title: 'Viajes' },
      },
    ],
  })
  return router
}

describe('2. Contraseña por defecto (123456) y Seguridad', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()

    mockAuth.currentPasswordInDb = '123456'
    mockAuth.currentUser = {
      id: 'u-temp',
      email: 'nuevo@empresa.com',
      user_metadata: {
        nombre: 'Usuario Temporal',
        rol: 'lector',
        must_change_password: true,
      },
    }
    mockAuth.currentProfile = {
      id: 'u-temp',
      nombre: 'Usuario Temporal',
      email: 'nuevo@empresa.com',
      rol: 'lector',
    }
  })

  it('muestra el banner de seguridad con los 3 pasos y el botón "Cambiar ahora" cuando el usuario recién creado entra con 123456', async () => {
    const authStore = useAuthStore()
    const uiStore = useUiStore()
    await authStore.login('nuevo@empresa.com', '123456')

    expect(authStore.mustChangePassword).toBe(true)

    const router = createSimpleRouter()
    await router.push('/viajes')
    await router.isReady()

    const wrapper = mount(AppLayout, {
      global: { plugins: [pinia, router] },
    })
    await flushPromises()

    const banner = wrapper.find('[role="alert"]')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('Estás usando la contraseña temporal por defecto')
    expect(banner.text()).toContain('1. Haz clic en tu nombre en la esquina superior derecha.')
    expect(banner.text()).toContain("2. Selecciona 'Cambiar contraseña'.")
    expect(banner.text()).toContain('3. Ingresa tu contraseña actual y define una nueva.')

    const changeNowBtn = banner.findAll('button').find((b) => b.text().includes('Cambiar ahora'))
    expect(changeNowBtn).toBeDefined()

    await changeNowBtn.trigger('click')
    expect(uiStore.isChangePasswordModalOpen).toBe(true)
  })

  it('valida en el formulario de cambio de contraseña: actual incorrecta, < 6 caracteres, nueva === 123456 y confirmación distinta', async () => {
    const authStore = useAuthStore()
    await authStore.login('nuevo@empresa.com', '123456')

    mount(ChangePasswordModal, {
      props: { open: true },
      global: { plugins: [pinia] },
    })
    await flushPromises()

    const setField = (selector, val) => {
      const el = document.body.querySelector(selector)
      el.value = val
      el.dispatchEvent(new Event('input'))
    }
    const submitForm = async () => {
      document.body
        .querySelector('form')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()
    }

    // Caso A: Nueva contraseña menor a 6 caracteres
    setField('#change-password-current', '123456')
    setField('#change-password-new', '12345')
    setField('#change-password-confirm', '12345')
    await submitForm()
    expect(document.body.textContent).toContain('La nueva contraseña debe tener al menos 6 caracteres.')

    // Caso B: Nueva contraseña es 123456
    setField('#change-password-current', '123456')
    setField('#change-password-new', '123456')
    setField('#change-password-confirm', '123456')
    await submitForm()
    expect(document.body.textContent).toContain(
      'La nueva contraseña debe ser diferente a la contraseña temporal 123456.'
    )

    // Caso C: Confirmación no coincide
    setField('#change-password-current', '123456')
    setField('#change-password-new', 'Segura2026*')
    setField('#change-password-confirm', 'OtraClave2026*')
    await submitForm()
    expect(document.body.textContent).toContain('La confirmación de la nueva contraseña no coincide.')

    // Caso D: Contraseña actual incorrecta
    setField('#change-password-current', 'claveEquivocada')
    setField('#change-password-new', 'Segura2026*')
    setField('#change-password-confirm', 'Segura2026*')
    await submitForm()
    expect(document.body.textContent).toContain('La contraseña actual es incorrecta')
  })

  it('al cambiar la contraseña con éxito, el banner desaparece inmediatamente y no vuelve a aparecer al recargar la sesión', async () => {
    const authStore = useAuthStore()
    const uiStore = useUiStore()
    await authStore.login('nuevo@empresa.com', '123456')

    const router = createSimpleRouter()
    await router.push('/viajes')
    await router.isReady()

    const layout = mount(AppLayout, {
      global: { plugins: [pinia, router] },
    })
    await flushPromises()

    expect(layout.text()).toContain('Estás usando la contraseña temporal por defecto')

    // Abrir modal desde el botón "Cambiar ahora"
    uiStore.openChangePasswordModal()
    await flushPromises()

    const setField = (selector, val) => {
      const el = document.body.querySelector(selector)
      el.value = val
      el.dispatchEvent(new Event('input'))
    }

    setField('#change-password-current', '123456')
    setField('#change-password-new', 'NuevaClaveSegura99')
    setField('#change-password-confirm', 'NuevaClaveSegura99')

    document.body
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    // Mensaje de éxito en modal y desaparición inmediata del banner en AppLayout
    expect(document.body.textContent).toContain('Tu contraseña se actualizó correctamente.')
    expect(authStore.mustChangePassword).toBe(false)
    expect(layout.text()).not.toContain('Estás usando la contraseña temporal por defecto')

    // Simular recarga completa de la aplicación (nuevo store que lee getSession)
    const freshPinia = createPinia()
    setActivePinia(freshPinia)
    const reloadedAuthStore = useAuthStore()
    await reloadedAuthStore.fetchSession({ force: true })

    expect(reloadedAuthStore.isAuthenticated).toBe(true)
    expect(reloadedAuthStore.mustChangePassword).toBe(false)

    const reloadedLayout = mount(AppLayout, {
      global: { plugins: [freshPinia, router] },
    })
    await flushPromises()
    expect(reloadedLayout.text()).not.toContain('Estás usando la contraseña temporal por defecto')
  })
})
