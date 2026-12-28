<script setup>
import { BarChart3, Route, Truck, Users, Wrench, X } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const route = useRoute()
const authStore = useAuthStore()

const allNavigation = [
  { name: 'Camiones', to: '/camiones', icon: Truck },
  { name: 'Viajes', to: '/viajes', icon: Route },
  { name: 'Mantenimientos', to: '/mantenimientos', icon: Wrench },
  { name: 'Reportes', to: '/reportes', icon: BarChart3 },
  { name: 'Usuarios', to: '/usuarios', icon: Users, requiresAdmin: true },
]

const navigation = computed(() =>
  allNavigation.filter((item) => !item.requiresAdmin || authStore.isAdmin)
)

function isActive(path) {
  return route.path === path || route.path.startsWith(`${path}/`)
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-40 bg-zinc-950/50 lg:hidden"
    aria-hidden="true"
    @click="emit('close')"
  />

  <aside
    :class="[
      'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 ease-in-out dark:border-zinc-800 dark:bg-zinc-900 lg:translate-x-0',
      open ? 'translate-x-0' : '-translate-x-full',
    ]"
    aria-label="Navegación principal"
  >
    <div class="flex h-16 shrink-0 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
      <div class="flex items-center gap-3">
        <div class="flex h-9 w-9 items-center justify-center rounded-md bg-brand-light text-white dark:bg-brand-dark dark:text-zinc-950">
          <Truck class="h-5 w-5" />
        </div>
        <div class="leading-tight">
          <p class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Control Fletes
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Operaciones
          </p>
        </div>
      </div>

      <button
        type="button"
        class="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 lg:hidden"
        aria-label="Cerrar menú"
        @click="emit('close')"
      >
        <X class="h-5 w-5" />
      </button>
    </div>

    <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      <RouterLink
        v-for="item in navigation"
        :key="item.to"
        :to="item.to"
        :class="[
          'group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
          isActive(item.to)
            ? 'border-l-2 border-brand-light bg-teal-50 text-brand-light dark:border-brand-dark dark:bg-teal-950/60 dark:text-brand-dark'
            : 'text-slate-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
        ]"
        @click="emit('close')"
      >
        <component
          :is="item.icon"
          :class="[
            'h-4 w-4 shrink-0',
            isActive(item.to)
              ? 'text-brand-light dark:text-brand-dark'
              : 'text-slate-400 group-hover:text-zinc-700 dark:text-slate-500 dark:group-hover:text-zinc-200',
          ]"
        />
        <span>{{ item.name }}</span>
      </RouterLink>
    </nav>

    <div class="border-t border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
      <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
        Sistema de Gestión Logística
      </p>
    </div>
  </aside>
</template>
