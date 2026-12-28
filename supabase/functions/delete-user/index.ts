import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

interface DeleteUserPayload {
  userId?: unknown
}

const LOCALHOST_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i
const NETLIFY_ORIGIN_REGEX = /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.netlify\.app$/i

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

  // 1. Validar JWT del usuario solicitante
  const {
    data: { user: callerUser },
    error: authError,
  } = await supabaseAdmin.auth.getUser(jwt)

  if (authError || !callerUser) {
    return jsonResponse({ error: 'JWT inválido o sesión expirada.' }, 401, corsHeaders)
  }

  // 2. Verificar en public.profiles que el solicitante tenga rol === 'administrador'
  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('profiles')
    .select('rol')
    .eq('id', callerUser.id)
    .maybeSingle()

  if (callerProfileError) {
    console.error('Error al consultar public.profiles:', callerProfileError)
    return jsonResponse(
      { error: 'No se pudo verificar los permisos del usuario.' },
      500,
      corsHeaders,
    )
  }

  if (!callerProfile || callerProfile.rol !== 'administrador') {
    return jsonResponse(
      { error: 'Acceso denegado. Solo un administrador puede eliminar usuarios.' },
      403,
      corsHeaders,
    )
  }

  // 3. Parsear y validar payload
  let payload: DeleteUserPayload
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'El cuerpo de la petición debe ser un objeto JSON.' }, 400, corsHeaders)
    }
    payload = parsed as DeleteUserPayload
  } catch {
    return jsonResponse({ error: 'JSON inválido en el cuerpo de la petición.' }, 400, corsHeaders)
  }

  const userId = typeof payload.userId === 'string' ? payload.userId.trim() : ''

  if (!userId) {
    return jsonResponse({ error: 'Debes indicar el ID del usuario a eliminar.' }, 400, corsHeaders)
  }

  if (userId === callerUser.id) {
    return jsonResponse(
      { error: 'No puedes eliminar tu propia cuenta.' },
      400,
      corsHeaders,
    )
  }

  // 4. Verificar que el usuario objetivo exista y tenga rol 'lector'
  const { data: targetProfile, error: targetProfileError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (targetProfileError) {
    console.error('Error al consultar el perfil del usuario objetivo:', targetProfileError)
    return jsonResponse(
      { error: 'No se pudo verificar el usuario a eliminar.' },
      500,
      corsHeaders,
    )
  }

  if (!targetProfile) {
    return jsonResponse({ error: 'El usuario no existe.' }, 404, corsHeaders)
  }

  if (targetProfile.rol !== 'lector') {
    return jsonResponse(
      { error: 'Solo se pueden eliminar usuarios con rol lector.' },
      403,
      corsHeaders,
    )
  }

  // 5. Eliminar primero de public.profiles (valida integridad referencial si aplica)
  const { error: deleteProfileError } = await supabaseAdmin
    .from('profiles')
    .delete()
    .eq('id', userId)
    .eq('rol', 'lector')

  if (deleteProfileError) {
    console.error('Error al eliminar perfil en public.profiles:', deleteProfileError)
    const combined = `${deleteProfileError.message || ''} ${deleteProfileError.details || ''}`
    if (
      deleteProfileError.code === '23503' ||
      /foreign key|still referenced/i.test(combined)
    ) {
      return jsonResponse(
        { error: 'No se puede eliminar este usuario porque tiene registros asociados.' },
        409,
        corsHeaders,
      )
    }

    return jsonResponse(
      { error: deleteProfileError.message || 'No se pudo eliminar el perfil del usuario.' },
      500,
      corsHeaders,
    )
  }

  // 6. Eliminar usuario de Supabase Auth
  const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(userId)

  if (deleteAuthError && deleteAuthError.status !== 404) {
    console.error('Error al eliminar usuario en Auth:', deleteAuthError)

    // Revertir eliminación del perfil para mantener consistencia
    const { error: rollbackError } = await supabaseAdmin
      .from('profiles')
      .upsert(targetProfile, { onConflict: 'id' })

    if (rollbackError) {
      console.error('Error al revertir perfil tras fallo en Auth:', rollbackError)
    }

    const status =
      deleteAuthError.status && deleteAuthError.status >= 400 && deleteAuthError.status < 500
        ? deleteAuthError.status
        : 500

    return jsonResponse(
      { error: deleteAuthError.message || 'No se pudo eliminar el usuario en Auth.' },
      status,
      corsHeaders,
    )
  }

  return jsonResponse(
    {
      message: 'Usuario eliminado correctamente.',
      userId,
    },
    200,
    corsHeaders,
  )
})
