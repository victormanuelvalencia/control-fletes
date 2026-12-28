<script setup>
import { AlertCircle, CheckCircle2, Loader2, Plus, RefreshCw, Shield, User, X } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import PageSection from '@/components/common/PageSection.vue'
import CreateUserModal from '@/components/usuarios/CreateUserModal.vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const users = ref([])
const loading = ref(false)
const loadError = ref('')
const isCreateModalOpen = ref(false)
const updatingIds = ref({})
const feedback = ref(null)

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

function setFeedback(type, message) {
  feedback.value = { type, message }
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

  if (!usuario?.id || !nextRole || usuario.rol === nextRole) return
  if (isCurrentUser(usuario)) {
    if (selectEl) selectEl.value = usuario.rol
    return
  }

  const previousRole = usuario.rol
  updatingIds.value = { ...updatingIds.value, [usuario.id]: true }
  feedback.value = null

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
      <button
        type="button"
        :disabled="loading"
        class="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        title="Actualizar lista"
        @click="fetchUsers"
      >
        <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" />
        <span class="hidden sm:inline">Actualizar</span>
      </button>

      <button
        type="button"
        class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-light px-3.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 dark:bg-brand-dark dark:text-zinc-950 dark:hover:bg-teal-400"
        @click="isCreateModalOpen = true"
      >
        <Plus class="h-4 w-4" />
        <span>Nuevo Usuario</span>
      </button>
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
          @click="feedback = null"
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
                <th scope="col" class="py-3 pl-4 pr-1 text-right">Cambio de rol</th>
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
                  <span
                    :class="[
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                      usuario.rol === 'administrador'
                        ? 'bg-teal-50 text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20'
                        : 'bg-zinc-100 text-slate-700 ring-1 ring-inset ring-zinc-300/60 dark:bg-zinc-800 dark:text-slate-300 dark:ring-zinc-700',
                    ]"
                  >
                    <Shield v-if="usuario.rol === 'administrador'" class="h-3 w-3" />
                    <User v-else class="h-3 w-3" />
                    {{ getRoleLabel(usuario.rol) }}
                  </span>
                </td>

                <td class="whitespace-nowrap py-3.5 pl-4 pr-1 text-right">
                  <div class="inline-flex items-center justify-end gap-2">
                    <Loader2
                      v-if="updatingIds[usuario.id]"
                      class="h-4 w-4 animate-spin text-brand-light dark:text-brand-dark"
                    />
                    <select
                      :value="usuario.rol"
                      :disabled="Boolean(updatingIds[usuario.id]) || isCurrentUser(usuario)"
                      :title="isCurrentUser(usuario) ? 'No puedes cambiar tu propio rol' : 'Cambiar rol del usuario'"
                      :aria-label="`Cambiar rol de ${usuario.nombre || usuario.email || 'usuario'}`"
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
            <div class="flex items-start justify-between gap-3">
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

              <span
                :class="[
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
                  usuario.rol === 'administrador'
                    ? 'bg-teal-50 text-brand-light ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/70 dark:text-brand-dark dark:ring-teal-400/20'
                    : 'bg-zinc-100 text-slate-700 ring-1 ring-inset ring-zinc-300/60 dark:bg-zinc-800 dark:text-slate-300 dark:ring-zinc-700',
                ]"
              >
                <Shield v-if="usuario.rol === 'administrador'" class="h-3 w-3" />
                <User v-else class="h-3 w-3" />
                {{ getRoleLabel(usuario.rol) }}
              </span>
            </div>

            <div class="mt-3 flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cambiar rol
              </span>
              <div class="flex items-center gap-2">
                <Loader2
                  v-if="updatingIds[usuario.id]"
                  class="h-4 w-4 animate-spin text-brand-light dark:text-brand-dark"
                />
                <select
                  :value="usuario.rol"
                  :disabled="Boolean(updatingIds[usuario.id]) || isCurrentUser(usuario)"
                  :aria-label="`Cambiar rol de ${usuario.nombre || usuario.email || 'usuario'}`"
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
          </div>
        </div>
      </template>
    </div>

    <CreateUserModal
      :open="isCreateModalOpen"
      @close="isCreateModalOpen = false"
      @created="handleUserCreated"
    />
  </PageSection>
</template>
