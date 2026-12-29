import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    functions: { invoke: vi.fn() },
  },
}))

import ActionTooltip from '@/components/common/ActionTooltip.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useFeedback } from '@/composables/useFeedback'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

function createLayoutRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/camiones',
        name: 'camiones',
        component: { template: '<div class="test-page">Flota</div>' },
        meta: { title: 'Camiones' },
      },
      {
        path: '/viajes',
        name: 'viajes',
        component: { template: '<div class="test-page">Viajes</div>' },
        meta: { title: 'Viajes' },
      },
    ],
  })
}

describe('7. UI, Responsive y Tema (Claro / Oscuro / Drawer Móvil)', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)

    const authStore = useAuthStore()
    authStore.user = {
      id: 'u-1',
      email: 'admin@empresa.com',
      user_metadata: { must_change_password: true },
    }
    authStore.profile = {
      id: 'u-1',
      nombre: 'Víctor Administrador',
      email: 'admin@empresa.com',
      rol: 'administrador',
    }
    authStore.initialized = true
  })

  it('alterna correctamente entre modo claro y modo oscuro actualizando html.dark y localStorage', async () => {
    const { isDark, setTheme, toggleTheme } = useTheme()
    setTheme('light')

    expect(isDark.value).toBe(false)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('control-fletes-theme')).toBe('light')

    toggleTheme()
    expect(isDark.value).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('control-fletes-theme')).toBe('dark')

    toggleTheme()
    expect(isDark.value).toBe(false)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('define color-scheme para inputs nativos en claro/oscuro y mantiene contraste explícito en banner, modales, inputs y tablas', async () => {
    const css = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf-8')
    expect(css).toContain('color-scheme: light')
    expect(css).toContain('html.dark')
    expect(css).toContain('color-scheme: dark')

    const router = createLayoutRouter()
    await router.push('/camiones')
    await router.isReady()

    const wrapper = mount(AppLayout, {
      global: { plugins: [pinia, router] },
    })
    await flushPromises()

    // Banner de seguridad con clases de alto contraste tanto en modo claro como oscuro
    const alertBanner = wrapper.find('[role="alert"]')
    expect(alertBanner.classes()).toContain('bg-amber-50/90')
    expect(alertBanner.classes()).toContain('text-amber-950')
    expect(alertBanner.classes()).toContain('dark:bg-amber-950/35')
    expect(alertBanner.classes()).toContain('dark:text-amber-100')

    // Prevención de desbordamiento horizontal en 375px, 768px y 1280px+
    const rootContainer = wrapper.find('div')
    expect(rootContainer.classes()).toContain('overflow-x-clip')
    expect(wrapper.find('main').classes()).toContain('min-w-0')
  })

  it('el drawer móvil abre con el botón hamburguesa y cierra con botón X, clic en backdrop, tecla Escape y cambio de ruta', async () => {
    const uiStore = useUiStore()
    const router = createLayoutRouter()
    await router.push('/camiones')
    await router.isReady()

    const wrapper = mount(AppLayout, {
      global: { plugins: [pinia, router] },
    })
    await flushPromises()

    const aside = wrapper.find('aside[aria-label="Navegación principal"]')
    expect(uiStore.isSidebarOpen).toBe(false)
    expect(aside.classes()).toContain('-translate-x-full')

    // 1. Abrir con botón hamburguesa del topbar
    const openBtn = wrapper.find('button[aria-label="Abrir menú de navegación"]')
    await openBtn.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(true)
    expect(aside.classes()).toContain('translate-x-0')

    // 2. Cerrar con botón X dentro del drawer
    const closeBtn = wrapper.find('button[aria-label="Cerrar menú"]')
    await closeBtn.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(false)
    expect(aside.classes()).toContain('-translate-x-full')

    // 3. Abrir y cerrar haciendo clic en el backdrop móvil
    await openBtn.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(true)
    const backdrop = wrapper.find('div.fixed.inset-0.z-40')
    expect(backdrop.exists()).toBe(true)
    await backdrop.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(false)

    // 4. Abrir y cerrar con tecla Escape
    await openBtn.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(uiStore.isSidebarOpen).toBe(false)

    // 5. Abrir y cerrar automáticamente al navegar a otra ruta
    await openBtn.trigger('click')
    expect(uiStore.isSidebarOpen).toBe(true)
    await router.push('/viajes')
    await flushPromises()
    expect(uiStore.isSidebarOpen).toBe(false)
  })

  it('audita todos los componentes Vue para garantizar contraste claro/oscuro en inputs/tablas/modales y ausencia de desbordamiento en 375px, 768px y 1280px+', () => {
    function collectVueFiles(dir) {
      const results = []
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) {
          results.push(...collectVueFiles(full))
        } else if (full.endsWith('.vue')) {
          results.push(full)
        }
      }
      return results
    }

    const srcDir = resolve(process.cwd(), 'src')
    const vueFiles = collectVueFiles(srcDir)
    expect(vueFiles.length).toBeGreaterThanOrEqual(20)

    // 1. Verificar que todas las vistas con tablas tengan contenedor overflow-x-auto en tablet/desktop (768px / 1280px+) y tarjetas md:hidden en móvil (375px)
    const tableViews = [
      'CamionesView.vue',
      'ViajesView.vue',
      'MantenimientosView.vue',
      'ReportesView.vue',
      'UsuariosView.vue',
    ]
    for (const viewName of tableViews) {
      const file = vueFiles.find((f) => f.endsWith(viewName))
      const content = readFileSync(file, 'utf-8')
      expect(content, `${viewName} debe envolver tabla en overflow-x-auto`).toContain(
        'hidden overflow-x-auto md:block'
      )
      expect(content, `${viewName} debe tener tarjetas móviles md:hidden`).toContain('md:hidden')
    }

    // 2. Verificar que todos los inputs, selects y textareas tengan clases explícitas de fondo y texto en modo claro y oscuro
    for (const file of vueFiles) {
      const content = readFileSync(file, 'utf-8')
      const controlMatches = content.match(/<(?:input|select|textarea)\b[\s\S]*?>/g) || []
      for (const tag of controlMatches) {
        expect(tag, `Control en ${file} debe definir color de texto oscuro/claro`).toMatch(
          /dark:text-/
        )
        expect(tag, `Control en ${file} debe definir fondo en modo oscuro`).toMatch(/dark:bg-/)
      }

      // 3. Verificar que todos los modales (role="dialog") tengan padding p-4 móvil y superficie dark:bg-zinc-900
      if (content.includes('role="dialog"')) {
        expect(content, `Modal en ${file} debe tener padding p-4 para 375px`).toContain(
          'fixed inset-0 z-50 flex items-center justify-center p-4'
        )
        expect(content, `Modal en ${file} debe tener superficie dark:bg-zinc-900`).toContain(
          'dark:bg-zinc-900'
        )
        expect(content, `Modal en ${file} debe usar w-full con max-w`).toMatch(/w-full max-w-/)
      }
    }
  })

  it('ActionTooltip oculta el nombre por defecto y lo muestra al pasar el cursor encima', async () => {
    const wrapper = mount(ActionTooltip, {
      props: { text: 'Nuevo Camión' },
      slots: {
        default: '<button type="button" aria-label="Nuevo Camión">+</button>',
      },
    })

    expect(document.body.querySelector('[role="tooltip"]')).toBeNull()

    await wrapper.find('span').trigger('mouseenter')
    await flushPromises()

    const tooltip = document.body.querySelector('[role="tooltip"]')
    expect(tooltip).not.toBeNull()
    expect(tooltip.textContent.trim()).toBe('Nuevo Camión')

    await wrapper.find('span').trigger('mouseleave')
    await flushPromises()

    expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    wrapper.unmount()
  })

  it('useFeedback oculta automáticamente los avisos después de 3 segundos', async () => {
    vi.useFakeTimers()
    try {
      let api
      const TestHost = {
        setup() {
          api = useFeedback(3000)
          return {}
        },
        template: '<div />',
      }
      const wrapper = mount(TestHost)

      api.setFeedback('success', 'Usuario "Prueba" eliminado correctamente.')
      expect(api.feedback.value).toEqual({
        type: 'success',
        message: 'Usuario "Prueba" eliminado correctamente.',
      })

      vi.advanceTimersByTime(2999)
      expect(api.feedback.value).not.toBeNull()

      vi.advanceTimersByTime(1)
      expect(api.feedback.value).toBeNull()

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
