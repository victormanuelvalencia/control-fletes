<script setup>
import { AlertCircle, CheckCircle2, Loader2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import ActionTooltip from '@/components/common/ActionTooltip.vue'
import PageSection from '@/components/common/PageSection.vue'
import CreateUserModal from '@/components/usuarios/CreateUserModal.vue'
import DeleteUserModal from '@/components/usuarios/DeleteUserModal.vue'
import { useFeedback } from '@/composables/useFeedback'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const authStore = useAuthStore()
const uiStore = useUiStore()

const users = ref([])
const loading = ref(false)
const loadError = ref('')
const isCreateModalOpen = ref(false)
const isDeleteModalOpen = ref(false)
const userToDelete = ref(null)
const updatingIds = ref({})
const { feedback, setFeedback, clearFeedback } = useFeedback(3000)

const ROLE_OPTIONS = [
  { value: 'administrador', label: 'Administrador' },
  { value: 'lector', label: 'Lector' },
]

function getRoleLabel(rol) {
  return ROLE_OPTIONS.find((item) => item.value === rol)?.label || rol || 'Sin rol'
}

function isCurrentUser(usuario) {
  return Boolean(authStore.user?.id && usuario.id === authStore.user.id)
}

function canDeleteUser(usuario) {
  return Boolean(
    authStore.isAdmin &&
      usuario?.id &&
      usuario.rol === 'lector' &&
      !isCurrentUser(usuario)
  )
}

function openDeleteModal(usuario) {
  if (!canDeleteUser(usuario)) return
  userToDelete.value = usuario
  isDeleteModalOpen.value = true
}

function closeDeleteModal() {
  isDeleteModalOpen.value = false
  userToDelete.value = null
}

async function fetchUsers() {
  loading.value = true
  loadError.value = ''

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('nombre', { ascending: true })

    if (error) {
      throw error
    }

    users.value = data || []
  } catch (error) {
    console.error('Error al cargar usuarios:', error)
    loadError.value = error?.message || 'No se pudo cargar la lista de usuarios.'
  } finally {
    loading.value = false
  }
}

async function handleRoleChange(usuario, event) {
  const selectEl = event?.target
  const nextRole = selectEl?.value

  if (!authStore.isAdmin || !usuario?.id || !nextRole || usuario.rol === nextRole) return
  if (isCurrentUser(usuario)) {
    if (selectEl) selectEl.value = usuario.rol
    return
  }

  const previousRole = usuario.rol
  updatingIds.value = { ...updatingIds.value, [usuario.id]: true }
  clearFeedback()

  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ rol: nextRole })
      .eq('id', usuario.id)
      .select()
      .single()

    if (error) {
      throw error
    }

    users.value = users.value.map((item) =>
      item.id === usuario.id ? { ...item, ...(data || { rol: nextRole }) } : item
    )

    setFeedback(
      'success',
      `Rol de ${usuario.nombre || usuario.email || 'usuario'} actualizado a ${getRoleLabel(nextRole)}.`
    )
  } catch (error) {
    console.error('Error al actualizar rol:', error)
    if (selectEl) {
      selectEl.value = previousRole
    }
    users.value = users.value.map((item) =>
      item.id === usuario.id ? { ...item, rol: previousRole } : item
    )
    setFeedback('error', error?.message || 'No se pudo actualizar el rol del usuario.')
  } finally {
    const nextUpdating = { ...updatingIds.value }
    delete nextUpdating[usuario.id]
    updatingIds.value = nextUpdating
  }
}

async function handleUserCreated(result) {
  setFeedback(
    'success',
    result?.user?.nombre
      ? `Usuario "${result.user.nombre}" creado correctamente con la contraseña temporal 123456.`
      : 'Usuario creado correctamente con la contraseña temporal 123456.'
  )
  await fetchUsers()
}

async function handleUserDeleted(usuario) {
  setFeedback(
    'success',
    `Usuario "${usuario?.nombre || usuario?.email || 'usuario'}" eliminado correctamente.`
  )
  await fetchUsers()
}

watch(
  () => [authStore.profile?.nombre, authStore.profile?.email, authStore.displayEmail],
  ([nombre, profileEmail, displayEmail]) => {
    const currentId = authStore.user?.id
    if (!currentId || users.value.length === 0) return

    users.value = users.value.map((item) => {
      if (item.id !== currentId) return item
      return {
        ...item,
        nombre: nombre || item.nombre,
        email: profileEmail || displayEmail || item.email,
      }
    })
  }
)

onMounted(() => {
  fetchUsers()
})
</script>

<template>
  <PageSection
    title="Usuarios"
    subtitle="Administración de cuentas, permisos y roles del sistema."
  >
    <template #actions>
      <ActionTooltip text="Actualizar">
        <button
          type="button"
          :disabled="loading"
          class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          aria-label="Actualizar lista de usuarios"
          @click="fetchUsers"
        >
          <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" />
        </button>
      </ActionTooltip>

      <ActionTooltip v-if="authStore.isAdmin" text="Nuevo Usuario">
        <button
          type="button"
          class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
          aria-label="Nuevo Usuario"
          @click="isCreateModalOpen = true"
        >
          <Plus class="h-4 w-4" />
        </button>
      </ActionTooltip>
    </template>

    <div class="space-y-4">
      <div
        v-if="feedback"
        role="status"
        :class="[
          'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm',
          feedback.type === 'success'
            ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300'
            : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300',
        ]"
      >
        <div class="flex items-center gap-2.5">
          <CheckCircle2 v-if="feedback.type === 'success'" class="h-4 w-4 shrink-0" />
          <AlertCircle v-else class="h-4 w-4 shrink-0" />
          <span>{{ feedback.message }}</span>
        </div>
        <button
          type="button"
          class="rounded p-1 opacity-70 hover:opacity-100"
          aria-label="Cerrar aviso"
          @click="clearFeedback"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="loading && users.length === 0"
        class="flex flex-col items-center justify-center gap-3 py-12 text-slate-500 dark:text-slate-400"
      >
        <Loader2 class="h-6 w-6 animate-spin text-brand-light dark:text-brand-dark" />
        <p class="text-sm">Cargando usuarios...</p>
      </div>

      <div
        v-else-if="loadError"
        class="flex flex-col items-center justify-center gap-3 rounded-lg border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30"
      >
        <AlertCircle class="h-6 w-6 text-red-600 dark:text-red-400" />
        <p class="text-sm text-red-700 dark:text-red-300">{{ loadError }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/50"
          @click="fetchUsers"
        >
          Reintentar
        </button>
      </div>

      <div
        v-else-if="users.length === 0"
        class="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
      >
        No hay usuarios registrados en el sistema.
      </div>

      <template v-else>
        <!-- Vista de tabla (pantallas medianas y grandes) -->
        <div class="hidden overflow-x-auto md:block">
          <table class="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
            <thead>
              <tr class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th scope="col" class="py-3 pl-1 pr-4">Nombre</th>
                <th scope="col" class="px-4 py-3">Correo</th>
                <th scope="col" class="px-4 py-3">Rol</th>
                <th scope="col" class="py-3 pl-4 pr-1 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr
                v-for="usuario in users"
                :key="usuario.id"
                class="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
              >
                <td class="whitespace-nowrap py-3.5 pl-1 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                  <div class="flex items-center gap-2">
                    <span>{{ usuario.nombre || 'Sin nombre' }}</span>
                    <span
                      v-if="isCurrentUser(usuario)"
                      class="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-zinc-800 dark:text-slate-300"
                    >
                      Tú
                    </span>
                  </div>
                </td>

                <td class="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                  {{ usuario.email || '—' }}
                </td>

                <td class="whitespace-nowrap px-4 py-3.5">
                  <div class="inline-flex items-center gap-2">
                    <select
                      :value="usuario.rol"
                      :disabled="!authStore.isAdmin || Boolean(updatingIds[usuario.id]) || isCurrentUser(usuario)"
                      :title="isCurrentUser(usuario) ? 'No puedes cambiar tu propio rol' : 'Cambiar rol del usuario'"
                      :aria-label="`Rol de ${usuario.nombre || usuario.email || 'usuario'}`"
                      class="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
                      @change="handleRoleChange(usuario, $event)"
                    >
                      <option
                        v-for="option in ROLE_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </option>
                    </select>
                    <Loader2
                      v-if="updatingIds[usuario.id]"
                      class="h-4 w-4 animate-spin text-brand-light dark:text-brand-dark"
                    />
                  </div>
                </td>

                <td class="whitespace-nowrap py-3.5 pl-4 pr-1 text-right">
                  <div class="inline-flex items-center justify-end gap-2">
                    <ActionTooltip v-if="isCurrentUser(usuario)" text="Editar">
                      <button
                        type="button"
                        class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                        aria-label="Editar mi perfil"
                        @click="uiStore.openEditProfileModal()"
                      >
                        <Pencil class="h-3.5 w-3.5" />
                      </button>
                    </ActionTooltip>

                    <ActionTooltip v-else-if="canDeleteUser(usuario)" text="Eliminar">
                      <button
                        type="button"
                        :disabled="Boolean(updatingIds[usuario.id])"
                        class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                        :aria-label="`Eliminar usuario ${usuario.nombre || usuario.email || 'usuario'}`"
                        @click="openDeleteModal(usuario)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </button>
                    </ActionTooltip>

                    <span
                      v-else
                      class="text-xs text-slate-400 dark:text-slate-500"
                    >
                      —
                    </span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Vista de tarjetas (móvil) -->
        <div class="space-y-3 md:hidden">
          <div
            v-for="usuario in users"
            :key="usuario.id"
            class="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {{ usuario.nombre || 'Sin nombre' }}
                </p>
                <span
                  v-if="isCurrentUser(usuario)"
                  class="rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-zinc-800 dark:text-slate-300"
                >
                  Tú
                </span>
              </div>
              <p class="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                {{ usuario.email || '—' }}
              </p>
            </div>

            <div class="mt-3 flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">
                Rol
              </span>
              <div class="flex items-center gap-2">
                <Loader2
                  v-if="updatingIds[usuario.id]"
                  class="h-4 w-4 animate-spin text-brand-light dark:text-brand-dark"
                />
                <select
                  :value="usuario.rol"
                  :disabled="Boolean(updatingIds[usuario.id]) || isCurrentUser(usuario)"
                  :aria-label="`Rol de ${usuario.nombre || usuario.email || 'usuario'}`"
                  class="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:focus:border-brand-dark dark:focus:ring-brand-dark/20"
                  @change="handleRoleChange(usuario, $event)"
                >
                  <option
                    v-for="option in ROLE_OPTIONS"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select>
              </div>
            </div>

            <div
              v-if="isCurrentUser(usuario) || canDeleteUser(usuario)"
              class="mt-3 flex justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800"
            >
              <ActionTooltip v-if="isCurrentUser(usuario)" text="Editar">
                <button
                  type="button"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-brand-light hover:text-brand-light dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-brand-dark dark:hover:text-brand-dark"
                  aria-label="Editar mi perfil"
                  @click="uiStore.openEditProfileModal()"
                >
                  <Pencil class="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>

              <ActionTooltip v-else-if="canDeleteUser(usuario)" text="Eliminar">
                <button
                  type="button"
                  :disabled="Boolean(updatingIds[usuario.id])"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                  :aria-label="`Eliminar usuario ${usuario.nombre || usuario.email || 'usuario'}`"
                  @click="openDeleteModal(usuario)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
            </div>
          </div>
        </div>
      </template>
    </div>

    <CreateUserModal
      v-if="authStore.isAdmin"
      :open="isCreateModalOpen"
      @close="isCreateModalOpen = false"
      @created="handleUserCreated"
    />

    <DeleteUserModal
      v-if="authStore.isAdmin"
      :open="isDeleteModalOpen"
      :usuario="userToDelete"
      @close="closeDeleteModal"
      @deleted="handleUserDeleted"
    />
  </PageSection>
</template>
