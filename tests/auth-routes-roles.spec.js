import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

const mockState = vi.hoisted(() => ({
  tables: {},
  session: null,
  signInResult: { data: { user: null }, error: null },
  invokeResult: { data: null, error: null },
}))

vi.mock('@/services/supabase', () => {
  return {
    supabase: {
      auth: {
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
        getSession: vi.fn(async () => ({ data: { session: mockState.session }, error: null })),
        signInWithPassword: vi.fn(async () => mockState.signInResult),
        signOut: vi.fn(async () => ({ error: null })),
        updateUser: vi.fn(async () => ({ data: { user: null }, error: null })),
        refreshSession: vi.fn(async () => ({ data: { user: null }, error: null })),
      },
      from: vi.fn((table) => {
        const handler = mockState.tables[table]
        if (typeof handler === 'function') return handler()
        return handler
      }),
      functions: {
        invoke: vi.fn(async () => mockState.invokeResult),
      },
    },
  }
})

vi.mock('@/utils/viajesExport', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    exportViajesToExcel: vi.fn(async (viajes) => ({
      fileName: 'viajes_test.xlsx',
      rowCount: viajes.length,
      totals: actual.computeViajesTotals(viajes),
    })),
    exportViajesToPDF: vi.fn(async (viajes) => ({
      fileName: 'viajes_test.pdf',
      rowCount: viajes.length,
      totals: actual.computeViajesTotals(viajes),
    })),
  }
})

vi.mock('@/utils/reportesExport', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    exportReporteToExcel: vi.fn(async ({ rows = [], totals }) => ({
      fileName: 'reporte_test.xlsx',
      rowCount: rows.length,
      totals,
    })),
    exportReporteToPDF: vi.fn(async ({ rows = [], totals }) => ({
      fileName: 'reporte_test.pdf',
      rowCount: rows.length,
      totals,
    })),
  }
})

import AppSidebar from '@/components/layout/AppSidebar.vue'
import CreateUserModal from '@/components/usuarios/CreateUserModal.vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { exportReporteToExcel, exportReporteToPDF } from '@/utils/reportesExport'
import { exportViajesToExcel, exportViajesToPDF } from '@/utils/viajesExport'
import CamionesView from '@/views/CamionesView.vue'
import LoginView from '@/views/LoginView.vue'
import MantenimientosView from '@/views/MantenimientosView.vue'
import ReportesView from '@/views/ReportesView.vue'
import UsuariosView from '@/views/UsuariosView.vue'
import ViajesView from '@/views/ViajesView.vue'
import { createQueryMock } from './helpers/supabaseMock'

function buildTestRouter() {
  const routes = [
    { path: '/login', name: 'login', component: LoginView, meta: { public: true, layout: 'auth' } },
    { path: '/', redirect: '/camiones' },
    { path: '/camiones', name: 'camiones', component: CamionesView, meta: { requiresAuth: true } },
    { path: '/viajes', name: 'viajes', component: ViajesView, meta: { requiresAuth: true } },
    {
      path: '/mantenimientos',
      name: 'mantenimientos',
      component: MantenimientosView,
      meta: { requiresAuth: true },
    },
    { path: '/reportes', name: 'reportes', component: ReportesView, meta: { requiresAuth: true } },
    {
      path: '/usuarios',
      name: 'usuarios',
      component: UsuariosView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    { path: '/:pathMatch(.*)*', redirect: '/camiones' },
  ]

  const router = createRouter({
    history: createMemoryHistory(),
    routes,
  })

  router.beforeEach(async (to) => {
    const authStore = useAuthStore()
    if (!authStore.initialized) {
      await authStore.fetchSession()
    }

    const isAuthenticated = authStore.isAuthenticated
    const isPublicRoute = Boolean(to.meta?.public)

    if (!isPublicRoute && !isAuthenticated) {
      return {
        name: 'login',
        query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
      }
    }

    if (isPublicRoute && isAuthenticated) {
      const redirect = to.query?.redirect
      if (
        typeof redirect === 'string' &&
        redirect.startsWith('/') &&
        !redirect.startsWith('//') &&
        redirect !== '/login'
      ) {
        return redirect
      }
      return { path: '/camiones' }
    }

    if (to.meta?.requiresAdmin && !authStore.isAdmin) {
      return { path: '/viajes' }
    }

    return true
  })

  return router
}

describe('1. Autenticación, Rutas y Roles', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    mockState.session = null
    mockState.tables = {
      profiles: () => createQueryMock({ data: null, error: null }),
      camiones: () =>
        createQueryMock({
          data: [{ id: 'c1', placa: 'ABC-123', marca: 'Kenworth' }],
          error: null,
        }),
      viajes: () =>
        createQueryMock({
          data: [
            {
              id: 'v1',
              fecha: '2026-12-10',
              numero_manifiesto: 'MAN-001',
              camion_id: 'c1',
              flete: 1200000,
              gastos: 400000,
              utilidad: 800000,
              camiones: { placa: 'ABC-123' },
            },
          ],
          error: null,
        }),
      mantenimientos: () =>
        createQueryMock({
          data: [
            {
              id: 'm1',
              fecha_programada: '2026-12-15',
              camion_id: 'c1',
              descripcion: 'Cambio de aceite',
              camiones: { placa: 'ABC-123' },
            },
          ],
          error: null,
        }),
    }
  })

  it.each(['/camiones', '/viajes', '/mantenimientos', '/reportes', '/usuarios'])(
    'redirige a /login cuando se intenta acceder sin sesión a %s',
    async (protectedPath) => {
      const router = buildTestRouter()
      await router.push(protectedPath)
      await router.isReady()

      expect(router.currentRoute.value.name).toBe('login')
      expect(router.currentRoute.value.query.redirect).toBe(protectedPath)
    }
  )

  describe('LoginView: validación de campos vacíos, correo mal formado y credenciales inválidas', () => {
    it('rechaza campos vacíos sin llamar a Supabase', async () => {
      const router = buildTestRouter()
      await router.push('/login')
      await router.isReady()

      const wrapper = mount(LoginView, {
        global: { plugins: [pinia, router] },
      })

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('Ingresa tu correo electrónico y contraseña.')
      expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled()

      // Solo correo sin contraseña
      await wrapper.find('#login-email').setValue('admin@empresa.com')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(wrapper.text()).toContain('Ingresa tu correo electrónico y contraseña.')
      expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled()
    })

    it.each(['correo-malformado', 'usuario@', '@empresa.com', 'user@dominio', 'con espacio@emp.com'])(
      'rechaza correo mal formado (%s) con mensaje claro sin llamar a Supabase',
      async (badEmail) => {
        const router = buildTestRouter()
        await router.push('/login')
        await router.isReady()

        const wrapper = mount(LoginView, {
          global: { plugins: [pinia, router] },
        })

        await wrapper.find('#login-email').setValue(badEmail)
        await wrapper.find('#login-password').setValue('123456')
        await wrapper.find('form').trigger('submit')
        await flushPromises()

        expect(wrapper.text()).toContain('Ingresa un correo electrónico válido.')
        expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled()
      }
    )

    it('muestra error en español cuando las credenciales son inválidas', async () => {
      mockState.signInResult = {
        data: { user: null },
        error: new Error('Invalid login credentials'),
      }

      const router = buildTestRouter()
      await router.push('/login')
      await router.isReady()

      const wrapper = mount(LoginView, {
        global: { plugins: [pinia, router] },
      })

      await wrapper.find('#login-email').setValue('admin@empresa.com')
      await wrapper.find('#login-password').setValue('claveIncorrecta')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'admin@empresa.com',
        password: 'claveIncorrecta',
      })
      expect(wrapper.text()).toContain('Correo electrónico o contraseña incorrectos.')
    })
  })

  describe('Rol Lector: restricciones de escritura/rutas y permisos de consulta/exportación', () => {
    beforeEach(() => {
      const authStore = useAuthStore()
      authStore.user = { id: 'u-lector', email: 'lector@empresa.com', user_metadata: {} }
      authStore.profile = {
        id: 'u-lector',
        nombre: 'Juan Lector',
        email: 'lector@empresa.com',
        rol: 'lector',
      }
      authStore.initialized = true
    })

    it('no muestra el enlace /usuarios en el sidebar y redirige a /viajes si intenta entrar por URL a /usuarios', async () => {
      const router = buildTestRouter()
      await router.push('/usuarios')
      await router.isReady()

      expect(router.currentRoute.value.path).toBe('/viajes')

      const sidebar = mount(AppSidebar, {
        props: { open: true },
        global: { plugins: [pinia, router] },
      })

      expect(sidebar.text()).toContain('Camiones')
      expect(sidebar.text()).toContain('Viajes')
      expect(sidebar.text()).toContain('Mantenimientos')
      expect(sidebar.text()).toContain('Reportes')
      expect(sidebar.text()).not.toContain('Usuarios')
    })

    it('no ve botones de crear/editar/eliminar en Camiones, Viajes ni Mantenimientos, pero sí consulta todo y exporta Excel/PDF', async () => {
      const router = buildTestRouter()
      await router.push('/camiones')
      await router.isReady()

      // 1. Camiones
      const camionesWrapper = mount(CamionesView, { global: { plugins: [pinia, router] } })
      await flushPromises()
      expect(camionesWrapper.text()).toContain('ABC-123')
      expect(camionesWrapper.find('button[aria-label="Nuevo Camión"]').exists()).toBe(false)
      expect(camionesWrapper.find('button[aria-label^="Editar camión"]').exists()).toBe(false)
      expect(camionesWrapper.find('button[aria-label^="Eliminar camión"]').exists()).toBe(false)

      // 2. Viajes + Exportación Excel/PDF permitida para lector
      const viajesWrapper = mount(ViajesView, { global: { plugins: [pinia, router] } })
      await flushPromises()
      expect(viajesWrapper.text()).toContain('MAN-001')
      expect(viajesWrapper.find('button[aria-label="Nuevo Viaje"]').exists()).toBe(false)
      expect(viajesWrapper.find('button[aria-label^="Editar viaje"]').exists()).toBe(false)
      expect(viajesWrapper.find('button[aria-label^="Eliminar viaje"]').exists()).toBe(false)

      const excelBtn = viajesWrapper.find('button[aria-label="Exportar viajes filtrados a Excel"]')
      const pdfBtn = viajesWrapper.find('button[aria-label="Exportar viajes filtrados a PDF"]')
      expect(excelBtn.exists()).toBe(true)
      expect(pdfBtn.exists()).toBe(true)
      expect(excelBtn.attributes('disabled')).toBeUndefined()
      expect(pdfBtn.attributes('disabled')).toBeUndefined()

      await excelBtn.trigger('click')
      await pdfBtn.trigger('click')
      await flushPromises()
      expect(exportViajesToExcel).toHaveBeenCalledTimes(1)
      expect(exportViajesToPDF).toHaveBeenCalledTimes(1)

      // 3. Mantenimientos
      const mantWrapper = mount(MantenimientosView, { global: { plugins: [pinia, router] } })
      await flushPromises()
      expect(mantWrapper.text()).toContain('Cambio de aceite')
      expect(mantWrapper.find('button[aria-label="Programar Mantenimiento"]').exists()).toBe(false)
      expect(mantWrapper.find('button[aria-label^="Editar mantenimiento"]').exists()).toBe(false)
      expect(mantWrapper.find('button[aria-label^="Eliminar mantenimiento"]').exists()).toBe(false)

      // 4. Reportes + Exportación Excel/PDF permitida para lector
      const repWrapper = mount(ReportesView, { global: { plugins: [pinia, router] } })
      await flushPromises()
      expect(repWrapper.text()).toContain('ABC-123')

      const repExcelBtn = repWrapper.find('button[aria-label="Exportar reporte actual a Excel"]')
      const repPdfBtn = repWrapper.find('button[aria-label="Exportar reporte actual a PDF"]')
      await repExcelBtn.trigger('click')
      await repPdfBtn.trigger('click')
      await flushPromises()
      expect(exportReporteToExcel).toHaveBeenCalledTimes(1)
      expect(exportReporteToPDF).toHaveBeenCalledTimes(1)
    })
  })

  describe('Rol Administrador: acceso total, cambio de rol y creación de usuarios sin cerrar su propia sesión', () => {
    beforeEach(() => {
      const authStore = useAuthStore()
      authStore.user = { id: 'u-admin', email: 'admin@empresa.com', user_metadata: {} }
      authStore.profile = {
        id: 'u-admin',
        nombre: 'Admin Principal',
        email: 'admin@empresa.com',
        rol: 'administrador',
      }
      authStore.initialized = true
      mockState.session = {
        access_token: 'admin-jwt-token',
        user: authStore.user,
      }
    })

    it('tiene acceso a /usuarios, puede cambiar el rol de otros usuarios y no puede cambiar su propio rol', async () => {
      let updateQuery = null
      mockState.tables.profiles = () => {
        const q = createQueryMock((calls) => {
          if (calls.update.length > 0) {
            updateQuery = q
            return {
              data: {
                id: 'u-lector',
                nombre: 'María Lector',
                email: 'maria@empresa.com',
                rol: calls.update[0][0].rol,
              },
              error: null,
            }
          }
          return {
            data: [
              {
                id: 'u-admin',
                nombre: 'Admin Principal',
                email: 'admin@empresa.com',
                rol: 'administrador',
              },
              {
                id: 'u-lector',
                nombre: 'María Lector',
                email: 'maria@empresa.com',
                rol: 'lector',
              },
            ],
            error: null,
          }
        })
        return q
      }

      const router = buildTestRouter()
      await router.push('/usuarios')
      await router.isReady()
      expect(router.currentRoute.value.path).toBe('/usuarios')

      const wrapper = mount(UsuariosView, { global: { plugins: [pinia, router] } })
      await flushPromises()

      const newUserBtn = wrapper.find('button[aria-label="Nuevo Usuario"]')
      expect(newUserBtn.exists()).toBe(true)
      expect(newUserBtn.text().trim()).toBe('')
      expect(wrapper.text()).toContain('María Lector')

      // El select del propio admin está deshabilitado
      const adminSelect = wrapper.find('select[aria-label="Rol de Admin Principal"]')
      expect(adminSelect.attributes('disabled')).toBeDefined()

      // Cambiar rol de María Lector a Administrador
      const mariaSelect = wrapper.find('select[aria-label="Rol de María Lector"]')
      expect(mariaSelect.attributes('disabled')).toBeUndefined()
      await mariaSelect.setValue('administrador')
      await flushPromises()

      expect(updateQuery).not.toBeNull()
      expect(updateQuery.calls.update[0][0]).toEqual({ rol: 'administrador' })
      expect(wrapper.text()).toContain('Rol de María Lector actualizado a Administrador.')

      // Su sesión sigue intacta
      const authStore = useAuthStore()
      expect(authStore.user.id).toBe('u-admin')
      expect(authStore.isAdmin).toBe(true)
    })

    it('crea nuevos usuarios invocando la Edge Function create-user sin cerrar ni alterar la sesión del administrador', async () => {
      const authStore = useAuthStore()
      mockState.invokeResult = {
        data: {
          message: 'Usuario creado correctamente.',
          user: {
            id: 'u-nuevo',
            email: 'nuevo@empresa.com',
            nombre: 'Carlos Nuevo',
            rol: 'lector',
          },
        },
        error: null,
      }

      const wrapper = mount(CreateUserModal, {
        props: { open: true },
        global: { plugins: [pinia] },
      })

      await flushPromises()

      const nombreInput = document.body.querySelector('#new-user-nombre')
      const emailInput = document.body.querySelector('#new-user-email')
      const form = document.body.querySelector('form')

      nombreInput.value = 'Carlos Nuevo'
      nombreInput.dispatchEvent(new Event('input'))
      emailInput.value = 'NUEVO@empresa.com'
      emailInput.dispatchEvent(new Event('input'))
      await flushPromises()

      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()

      expect(supabase.functions.invoke).toHaveBeenCalledWith('create-user', {
        body: {
          nombre: 'Carlos Nuevo',
          email: 'nuevo@empresa.com',
          rol: 'lector',
        },
        headers: {
          Authorization: 'Bearer admin-jwt-token',
        },
      })
      expect(supabase.auth.signOut).not.toHaveBeenCalled()
      expect(authStore.user.id).toBe('u-admin')
      expect(authStore.isAuthenticated).toBe(true)
      expect(wrapper.emitted('created')).toBeTruthy()
    })
  })
})
