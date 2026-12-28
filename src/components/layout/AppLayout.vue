<script setup>
import { AlertTriangle, KeyRound } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import ChangePasswordModal from '@/components/auth/ChangePasswordModal.vue'
import EditProfileModal from '@/components/auth/EditProfileModal.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const authStore = useAuthStore()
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
  <div class="min-h-screen overflow-x-clip bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
    <AppSidebar :open="uiStore.isSidebarOpen" @close="uiStore.closeSidebar" />

    <div class="flex min-h-screen min-w-0 flex-col lg:pl-64">
      <AppTopbar @toggle-sidebar="uiStore.toggleSidebar" />

      <main class="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div class="mx-auto max-w-7xl">
          <div
            v-if="authStore.mustChangePassword"
            role="alert"
            class="mb-6 rounded-xl border border-amber-300/80 bg-amber-50/90 p-4 text-amber-950 shadow-sm dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-100"
          >
            <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div class="flex items-start gap-3">
                <div class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                  <AlertTriangle class="h-4 w-4" />
                </div>

                <div class="space-y-1.5 text-sm">
                  <p class="font-semibold text-amber-950 dark:text-amber-100">
                    Estás usando la contraseña temporal por defecto
                  </p>
                  <p class="text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90 sm:text-sm">
                    Por seguridad, te recomendamos cambiarla cuanto antes siguiendo estos pasos:
                  </p>
                  <ol class="space-y-0.5 text-xs leading-relaxed text-amber-900/85 dark:text-amber-200/85">
                    <li>1. Haz clic en tu nombre en la esquina superior derecha.</li>
                    <li>2. Selecciona 'Cambiar contraseña'.</li>
                    <li>3. Ingresa tu contraseña actual y define una nueva.</li>
                  </ol>
                </div>
              </div>

              <button
                type="button"
                class="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-500/40 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400 sm:self-center sm:text-sm"
                @click="uiStore.openChangePasswordModal()"
              >
                <KeyRound class="h-4 w-4" />
                <span>Cambiar ahora</span>
              </button>
            </div>
          </div>

          <RouterView />
        </div>
      </main>
    </div>

    <EditProfileModal
      :open="uiStore.isEditProfileModalOpen"
      @close="uiStore.closeEditProfileModal()"
    />

    <ChangePasswordModal
      :open="uiStore.isChangePasswordModalOpen"
      @close="uiStore.closeChangePasswordModal()"
    />
  </div>
</template>
