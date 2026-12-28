const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export function formatCOP(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) {
    return '$ 0'
  }
  return copFormatter.format(numeric).replace(/\u00a0/g, ' ')
}

export function formatDate(dateString) {
  if (!dateString) return '—'
  const match = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    const [, year, month, day] = match
    return `${day}/${month}/${year}`
  }

  const parsed = new Date(dateString)
  if (Number.isNaN(parsed.getTime())) {
    return String(dateString)
  }

  const day = String(parsed.getDate()).padStart(2, '0')
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const year = parsed.getFullYear()
  return `${day}/${month}/${year}`
}

export function getTodayDateInputValue() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDateTimeNow(date = new Date()) {
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${day}/${month}/${year} ${hours}:${minutes}`
}

export function getCamionPlaca(record) {
  if (Array.isArray(record?.camiones)) {
    return record.camiones[0]?.placa || '—'
  }
  return record?.camiones?.placa || '—'
}

export function getViajePlaca(viaje) {
  return getCamionPlaca(viaje)
}

export function getViajeUtilidad(viaje) {
  if (
    viaje?.utilidad !== null &&
    viaje?.utilidad !== undefined &&
    viaje?.utilidad !== '' &&
    Number.isFinite(Number(viaje.utilidad))
  ) {
    return Number(viaje.utilidad)
  }

  const flete = Number(viaje?.flete)
  const gastos = Number(viaje?.gastos)
  return (Number.isFinite(flete) ? flete : 0) - (Number.isFinite(gastos) ? gastos : 0)
}
