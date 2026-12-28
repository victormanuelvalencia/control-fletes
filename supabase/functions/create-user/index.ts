import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ALLOWED_ROLES = ['administrador', 'lector'] as const
type UserRole = (typeof ALLOWED_ROLES)[number]

interface CreateUserPayload {
  email?: unknown
  password?: unknown
  nombre?: unknown
  rol?: unknown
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

function isValidRole(value: string): value is UserRole {
  return (ALLOWED_ROLES as readonly string[]).includes(value)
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
      { error: 'Acceso denegado. Solo un administrador puede crear usuarios.' },
      403,
      corsHeaders,
    )
  }

  // 3. Parsear y validar payload
  let payload: CreateUserPayload
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'El cuerpo de la petición debe ser un objeto JSON.' }, 400, corsHeaders)
    }
    payload = parsed as CreateUserPayload
  } catch {
    return jsonResponse({ error: 'JSON inválido en el cuerpo de la petición.' }, 400, corsHeaders)
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  const password = typeof payload.password === 'string' ? payload.password : ''
  const nombre = typeof payload.nombre === 'string' ? payload.nombre.trim() : ''
  const rolRaw = typeof payload.rol === 'string' ? payload.rol.trim() : ''

  if (!email || !EMAIL_REGEX.test(email)) {
    return jsonResponse({ error: 'Debes proporcionar un email válido.' }, 400, corsHeaders)
  }

  if (!password || password.length < 6) {
    return jsonResponse(
      { error: 'La contraseña es obligatoria y debe tener al menos 6 caracteres.' },
      400,
      corsHeaders,
    )
  }

  if (!nombre) {
    return jsonResponse({ error: 'El nombre es obligatorio.' }, 400, corsHeaders)
  }

  if (!isValidRole(rolRaw)) {
    return jsonResponse(
      { error: "El rol debe ser 'administrador' o 'lector'." },
      400,
      corsHeaders,
    )
  }

  const rol: UserRole = rolRaw

  // 4. Crear el usuario en Supabase Auth sin afectar la sesión del administrador
  const { data: createdData, error: createUserError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre, rol },
    })

  if (createUserError || !createdData.user) {
    const status = createUserError?.status && createUserError.status >= 400 && createUserError.status < 500
      ? createUserError.status
      : 400
    return jsonResponse(
      { error: createUserError?.message ?? 'No se pudo crear el usuario en Auth.' },
      status,
      corsHeaders,
    )
  }

  const newUser = createdData.user

  // 5. Insertar (o actualizar si existe trigger) el perfil en public.profiles
  let profileResult = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: newUser.id,
        email,
        nombre,
        rol,
      },
      { onConflict: 'id' },
    )
    .select()
    .single()

  // Si la tabla public.profiles no define columna email, reintentar solo con id, nombre y rol
  if (
    profileResult.error &&
    (profileResult.error.code === 'PGRST204' || profileResult.error.code === '42703') &&
    profileResult.error.message?.toLowerCase().includes('email')
  ) {
    profileResult = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: newUser.id,
          nombre,
          rol,
        },
        { onConflict: 'id' },
      )
      .select()
      .single()
  }

  if (profileResult.error) {
    console.error('Error al insertar perfil en public.profiles:', profileResult.error)
    // Revertir creación en auth.users para evitar usuarios huérfanos
    const { error: rollbackError } = await supabaseAdmin.auth.admin.deleteUser(newUser.id)
    if (rollbackError) {
      console.error('Error al revertir usuario en Auth tras fallo de perfil:', rollbackError)
    }

    return jsonResponse(
      { error: 'Usuario creado en Auth pero falló el registro en public.profiles.' },
      500,
      corsHeaders,
    )
  }

  return jsonResponse(
    {
      message: 'Usuario creado correctamente.',
      user: {
        id: newUser.id,
        email: newUser.email,
        nombre,
        rol,
      },
      profile: profileResult.data,
    },
    201,
    corsHeaders,
  )
})
