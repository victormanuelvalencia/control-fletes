import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    redirect: '/camiones',
  },
  {
    path: '/camiones',
    name: 'camiones',
    component: () => import('@/views/CamionesView.vue'),
    meta: { title: 'Camiones', subtitle: 'Gestión y estado de la flota vehicular' },
  },
  {
    path: '/viajes',
    name: 'viajes',
    component: () => import('@/views/ViajesView.vue'),
    meta: { title: 'Viajes', subtitle: 'Programación y seguimiento de fletes' },
  },
  {
    path: '/mantenimientos',
    name: 'mantenimientos',
    component: () => import('@/views/MantenimientosView.vue'),
    meta: { title: 'Mantenimientos', subtitle: 'Control preventivo y correctivo de unidades' },
  },
  {
    path: '/reportes',
    name: 'reportes',
    component: () => import('@/views/ReportesView.vue'),
    meta: { title: 'Reportes', subtitle: 'Indicadores operativos y financieros' },
  },
  {
    path: '/usuarios',
    name: 'usuarios',
    component: () => import('@/views/UsuariosView.vue'),
    meta: { title: 'Usuarios', subtitle: 'Administración de accesos y roles' },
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

router.afterEach((to) => {
  const title = to.meta?.title ? `${to.meta.title} | Control de Fletes` : 'Control de Fletes'
  document.title = title
})

export default router
