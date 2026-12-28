<script setup>
import { Loader2 } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const isReady = computed(() => authStore.initialized && route.matched.length > 0)
const isAuthLayout = computed(() => route.meta?.layout === 'auth')

watch(
  () => [authStore.user, authStore.isAdmin, authStore.initialized],
  ([currentUser, isAdmin, isInit]) => {
    if (!isInit) return
    if (!currentUser && !route.meta?.public) {
      router.replace({ name: 'login' })
      return
    }
    if (currentUser && route.meta?.requiresAdmin && !isAdmin) {
      router.replace({ path: '/viajes' })
    }
  }
)
</script>

<template>
  <div
    v-if="!isReady"
    class="flex min-h-screen items-center justify-center bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
  >
    <div class="flex flex-col items-center gap-3">
      <Loader2 class="h-7 w-7 animate-spin text-brand-light dark:text-brand-dark" />
      <p class="text-sm text-slate-500 dark:text-slate-400">Cargando sesión...</p>
    </div>
  </div>
  <RouterView v-else-if="isAuthLayout" />
  <AppLayout v-else />
</template>
