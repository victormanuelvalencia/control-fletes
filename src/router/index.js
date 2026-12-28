import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: {
      title: 'Iniciar sesión',
      public: true,
      layout: 'auth',
    },
  },
  {
    path: '/',
    redirect: '/camiones',
  },
  {
    path: '/camiones',
    name: 'camiones',
    component: () => import('@/views/CamionesView.vue'),
    meta: {
      title: 'Camiones',
      subtitle: 'Gestión y estado de la flota vehicular',
      requiresAuth: true,
    },
  },
  {
    path: '/viajes',
    name: 'viajes',
    component: () => import('@/views/ViajesView.vue'),
    meta: {
      title: 'Viajes',
      subtitle: 'Programación y seguimiento de fletes',
      requiresAuth: true,
    },
  },
  {
    path: '/mantenimientos',
    name: 'mantenimientos',
    component: () => import('@/views/MantenimientosView.vue'),
    meta: {
      title: 'Mantenimientos',
      subtitle: 'Control preventivo y correctivo de unidades',
      requiresAuth: true,
    },
  },
  {
    path: '/reportes',
    name: 'reportes',
    component: () => import('@/views/ReportesView.vue'),
    meta: {
      title: 'Reportes',
      subtitle: 'Indicadores operativos y financieros',
      requiresAuth: true,
    },
  },
  {
    path: '/usuarios',
    name: 'usuarios',
    component: () => import('@/views/UsuariosView.vue'),
    meta: {
      title: 'Usuarios',
      subtitle: 'Administración de accesos y roles',
      requiresAuth: true,
      requiresAdmin: true,
    },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/camiones',
  },
]

const router = createRouter({
  history: createWebHistory(),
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
    if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') && redirect !== '/login') {
      return redirect
    }
    return { path: '/camiones' }
  }

  if (to.meta?.requiresAdmin && !authStore.isAdmin) {
    return { path: '/viajes' }
  }

  return true
})

router.afterEach((to) => {
  const title = to.meta?.title ? `${to.meta.title} | Control de Fletes` : 'Control de Fletes'
  document.title = title
})

export default router
