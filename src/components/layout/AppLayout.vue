<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import { useUiStore } from '@/stores/ui'

const uiStore = useUiStore()
const route = useRoute()

function handleKeydown(event) {
  if (event.key === 'Escape' && uiStore.isSidebarOpen) {
    uiStore.closeSidebar()
  }
}

watch(
  () => route.fullPath,
  () => {
    uiStore.closeSidebar()
  }
)

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
    <AppSidebar :open="uiStore.isSidebarOpen" @close="uiStore.closeSidebar" />

    <div class="flex min-h-screen flex-col lg:pl-64">
      <AppTopbar @toggle-sidebar="uiStore.toggleSidebar" />

      <main class="flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div class="mx-auto max-w-7xl">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>
