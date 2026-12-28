import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { supabase } from '@/services/supabase'

const ROLE_LABELS = {
  administrador: 'Administrador',
  lector: 'Lector',
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const profile = ref(null)
  const loading = ref(false)
  const initialized = ref(false)

  let authListenerInitialized = false
  let sessionPromise = null

  const isAuthenticated = computed(() => Boolean(user.value))
  const isAdmin = computed(() => profile.value?.rol === 'administrador')
  const isLector = computed(() => profile.value?.rol === 'lector')
  const mustChangePassword = computed(() => user.value?.user_metadata?.must_change_password === true)

  const displayName = computed(() => {
    const profileName = profile.value?.nombre?.trim()
    if (profileName) return profileName

    const metadataName = user.value?.user_metadata?.nombre?.trim()
    if (metadataName) return metadataName

    return user.value?.email || 'Usuario'
  })

  const displayEmail = computed(() => {
    const authEmail = user.value?.email?.trim()
    if (authEmail) return authEmail

    return profile.value?.email?.trim() || ''
  })

  const roleLabel = computed(() => {
    const role = profile.value?.rol
    if (!role) return 'Sin rol'
    return ROLE_LABELS[role] || role
  })

  async function fetchProfile(userId) {
    if (!userId) {
      profile.value = null
      return null
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Error al cargar el perfil del usuario:', error)
      profile.value = null
      return null
    }

    profile.value = data || null
    return profile.value
  }

  function setupAuthListener() {
    if (authListenerInitialized) return
    authListenerInitialized = true

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        user.value = null
        profile.value = null
        return
      }

      user.value = session.user

      if (profile.value?.id !== session.user.id || event === 'USER_UPDATED') {
        const userId = session.user.id
        setTimeout(() => {
          if (user.value?.id === userId && (profile.value?.id !== userId || event === 'USER_UPDATED')) {
            fetchProfile(userId)
          }
        }, 0)
      }
    })
  }

  async function fetchSession({ force = false } = {}) {
    setupAuthListener()

    if (initialized.value && !force) {
      return { user: user.value, profile: profile.value }
    }

    if (sessionPromise && !force) {
      return sessionPromise
    }

    sessionPromise = (async () => {
      loading.value = true
      try {
        const { data, error } = await supabase.auth.getSession()

        if (error) {
          console.error('Error al obtener la sesión actual:', error)
          user.value = null
          profile.value = null
          return { user: null, profile: null }
        }

        const sessionUser = data?.session?.user ?? null
        user.value = sessionUser

        if (sessionUser) {
          await fetchProfile(sessionUser.id)
        } else {
          profile.value = null
        }

        return { user: user.value, profile: profile.value }
      } finally {
        initialized.value = true
        loading.value = false
        sessionPromise = null
      }
    })()

    return sessionPromise
  }

  async function login(emailOrCredentials, passwordArg) {
    setupAuthListener()

    const emailRaw =
      typeof emailOrCredentials === 'object' && emailOrCredentials !== null
        ? emailOrCredentials.email
        : emailOrCredentials
    const password =
      typeof emailOrCredentials === 'object' && emailOrCredentials !== null
        ? emailOrCredentials.password
        : passwordArg

    const email = typeof emailRaw === 'string' ? emailRaw.trim().toLowerCase() : ''

    loading.value = true
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        throw error
      }

      user.value = data.user
      await fetchProfile(data.user?.id)
      initialized.value = true

      return { user: user.value, profile: profile.value }
    } finally {
      loading.value = false
    }
  }

  async function changePassword({ currentPassword, newPassword } = {}) {
    if (!currentPassword) {
      throw new Error('Ingresa tu contraseña actual.')
    }

    if (!newPassword || newPassword.length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.')
    }

    if (newPassword === '123456') {
      throw new Error('La nueva contraseña debe ser diferente a la contraseña temporal 123456.')
    }

    if (newPassword === currentPassword) {
      throw new Error('La nueva contraseña debe ser diferente a la contraseña actual.')
    }

    const email =
      user.value?.email?.trim().toLowerCase() || profile.value?.email?.trim().toLowerCase() || ''

    if (!email) {
      throw new Error('No se pudo obtener el correo del usuario autenticado.')
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    })

    if (signInError) {
      throw new Error('La contraseña actual es incorrecta')
    }

    const { data: updatedData, error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
      data: { must_change_password: false },
    })

    if (updateError) {
      throw updateError
    }

    if (updatedData?.user) {
      user.value = {
        ...updatedData.user,
        user_metadata: {
          ...(updatedData.user.user_metadata || {}),
          must_change_password: false,
        },
      }
    } else if (user.value) {
      user.value = {
        ...user.value,
        user_metadata: {
          ...(user.value.user_metadata || {}),
          must_change_password: false,
        },
      }
    }

    return { user: user.value }
  }

  async function extractFunctionError(error, fallbackMessage) {
    if (error?.context && typeof error.context.json === 'function') {
      try {
        const payload = await error.context.json()
        if (payload?.error) return payload.error
      } catch {
        // Fallback to generic message
      }
    }

    return error?.message || fallbackMessage
  }

  async function updateProfile({ nombre, email }) {
    const trimmedNombre = typeof nombre === 'string' ? nombre.trim() : ''
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

    if (!trimmedNombre) {
      throw new Error('El nombre es obligatorio.')
    }

    if (!normalizedEmail) {
      throw new Error('Debes proporcionar un correo electrónico válido.')
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session?.access_token) {
      throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.')
    }

    const { data, error } = await supabase.functions.invoke('update-profile', {
      body: {
        nombre: trimmedNombre,
        email: normalizedEmail,
      },
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    })

    if (error) {
      const message = await extractFunctionError(error, 'No se pudo actualizar el perfil.')
      throw new Error(message)
    }

    if (data?.error) {
      throw new Error(data.error)
    }

    const { data: refreshedData } = await supabase.auth.refreshSession()

    if (refreshedData?.user) {
      user.value = refreshedData.user
    } else if (user.value) {
      user.value = {
        ...user.value,
        email: data?.user?.email || normalizedEmail,
        user_metadata: {
          ...(user.value.user_metadata || {}),
          nombre: trimmedNombre,
        },
      }
    }

    if (data?.profile) {
      profile.value = data.profile
    } else if (user.value?.id) {
      await fetchProfile(user.value.id)
    }

    return { user: user.value, profile: profile.value }
  }

  async function logout() {
    loading.value = true
    try {
      const { error } = await supabase.auth.signOut()
      if (error) {
        console.error('Error al cerrar sesión:', error)
      }
    } finally {
      user.value = null
      profile.value = null
      initialized.value = true
      loading.value = false
    }
  }

  return {
    user,
    profile,
    loading,
    initialized,
    isAuthenticated,
    isAdmin,
    isLector,
    mustChangePassword,
    displayName,
    displayEmail,
    roleLabel,
    fetchProfile,
    fetchSession,
    login,
    changePassword,
    updateProfile,
    logout,
  }
})
