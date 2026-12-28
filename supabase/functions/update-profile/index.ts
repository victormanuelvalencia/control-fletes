import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

interface UpdateProfilePayload {
  nombre?: unknown
  email?: unknown
}

const LOCALHOST_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i
const NETLIFY_ORIGIN_REGEX = /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.netlify\.app$/i
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isAllowedOrigin(origin: string): boolean {
  if (LOCALHOST_ORIGIN_REGEX.test(origin) || NETLIFY_ORIGIN_REGEX.test(origin)) {
    return true
  }

  const extraOrigins = Deno.env.get('ALLOWED_ORIGINS')
  if (!extraOrigins) return false

  return extraOrigins
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .includes(origin)
}

function getCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }

  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }

  return headers
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('Origin')
  const corsHeaders = getCorsHeaders(origin)

  if (origin && !isAllowedOrigin(origin)) {
    return jsonResponse({ error: 'Origen no permitido por CORS.' }, 403, corsHeaders)
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido. Usa POST.' }, 405, corsHeaders)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    console.error('Faltan variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.')
    return jsonResponse(
      { error: 'Configuración del servidor incompleta.' },
      500,
      corsHeaders,
    )
  }

  const authHeader = req.headers.get('Authorization')
  const bearerMatch = authHeader?.match(/^Bearer\s+(.+)$/i)

  if (!bearerMatch?.[1]) {
    return jsonResponse(
      { error: 'Header Authorization faltante o inválido.' },
      401,
      corsHeaders,
    )
  }

  const jwt = bearerMatch[1].trim()

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  // 1. Validar JWT del usuario autenticado (cualquier rol puede editar su propio perfil)
  const {
    data: { user: callerUser },
    error: authError,
  } = await supabaseAdmin.auth.getUser(jwt)

  if (authError || !callerUser) {
    return jsonResponse({ error: 'JWT inválido o sesión expirada.' }, 401, corsHeaders)
  }

  // 2. Parsear y validar payload
  let payload: UpdateProfilePayload
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'El cuerpo de la petición debe ser un objeto JSON.' }, 400, corsHeaders)
    }
    payload = parsed as UpdateProfilePayload
  } catch {
    return jsonResponse({ error: 'JSON inválido en el cuerpo de la petición.' }, 400, corsHeaders)
  }

  const nombre = typeof payload.nombre === 'string' ? payload.nombre.trim() : ''
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''

  if (!nombre) {
    return jsonResponse({ error: 'El nombre es obligatorio.' }, 400, corsHeaders)
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return jsonResponse({ error: 'Debes proporcionar un correo electrónico válido.' }, 400, corsHeaders)
  }

  const previousEmail = (callerUser.email || '').trim().toLowerCase()
  const previousMetadata = callerUser.user_metadata || {}
  const emailChanged = email !== previousEmail

  // 3. Actualizar usuario en Supabase Auth
  const authUpdatePayload: {
    email?: string
    email_confirm?: boolean
    user_metadata: Record<string, unknown>
  } = {
    user_metadata: {
      ...previousMetadata,
      nombre,
    },
  }

  if (emailChanged) {
    authUpdatePayload.email = email
    authUpdatePayload.email_confirm = true
  }

  const { data: updatedAuthData, error: updateAuthError } =
    await supabaseAdmin.auth.admin.updateUserById(callerUser.id, authUpdatePayload)

  if (updateAuthError || !updatedAuthData.user) {
    const rawMessage = updateAuthError?.message || ''
    const normalized = rawMessage.toLowerCase()

    if (
      normalized.includes('already been registered') ||
      normalized.includes('already exists') ||
      normalized.includes('duplicate') ||
      normalized.includes('unique')
    ) {
      return jsonResponse(
        { error: 'Ya existe otro usuario registrado con ese correo electrónico.' },
        409,
        corsHeaders,
      )
    }

    const status =
      updateAuthError?.status && updateAuthError.status >= 400 && updateAuthError.status < 500
        ? updateAuthError.status
        : 400

    return jsonResponse(
      { error: rawMessage || 'No se pudo actualizar los datos de autenticación.' },
      status,
      corsHeaders,
    )
  }

  // 4. Actualizar perfil en public.profiles (solo nombre y email, nunca rol)
  let profileResult = await supabaseAdmin
    .from('profiles')
    .update({
      nombre,
      email,
    })
    .eq('id', callerUser.id)
    .select()
    .single()

  // Si la tabla public.profiles no define columna email, reintentar solo con nombre
  if (
    profileResult.error &&
    (profileResult.error.code === 'PGRST204' || profileResult.error.code === '42703') &&
    profileResult.error.message?.toLowerCase().includes('email')
  ) {
    profileResult = await supabaseAdmin
      .from('profiles')
      .update({
        nombre,
      })
      .eq('id', callerUser.id)
      .select()
      .single()
  }

  if (profileResult.error) {
    console.error('Error al actualizar public.profiles:', profileResult.error)

    // Revertir cambios en Auth para mantener consistencia
    const rollbackPayload: {
      email?: string
      email_confirm?: boolean
      user_metadata: Record<string, unknown>
    } = {
      user_metadata: previousMetadata,
    }
    if (emailChanged && previousEmail) {
      rollbackPayload.email = previousEmail
      rollbackPayload.email_confirm = true
    }

    const { error: rollbackError } = await supabaseAdmin.auth.admin.updateUserById(
      callerUser.id,
      rollbackPayload,
    )

    if (rollbackError) {
      console.error('Error al revertir Auth tras fallo en public.profiles:', rollbackError)
    }

    return jsonResponse(
      { error: 'No se pudo actualizar tu perfil en el sistema.' },
      500,
      corsHeaders,
    )
  }

  return jsonResponse(
    {
      message: 'Perfil actualizado correctamente.',
      user: {
        id: updatedAuthData.user.id,
        email: updatedAuthData.user.email,
        nombre,
      },
      profile: profileResult.data,
    },
    200,
    corsHeaders,
  )
})
