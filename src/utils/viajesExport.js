import {
  formatCOP,
  formatDate,
  formatDateTimeNow,
  getTodayDateInputValue,
  getViajePlaca,
  getViajeUtilidad,
  roundCurrency,
} from '@/utils/formatters'

function compareCreatedAtDesc(rawA, rawB) {
  const strA = String(rawA || '').trim()
  const strB = String(rawB || '').trim()
  if (!strA && !strB) return 0
  if (!strA) return 1
  if (!strB) return -1

  const timeA = Date.parse(strA)
  const timeB = Date.parse(strB)
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeB - timeA
  }

  if (strA === strB) return 0
  return strB < strA ? -1 : 1
}

export function sortViajesDesc(viajes = []) {
  if (!Array.isArray(viajes)) return []

  return [...viajes].sort((a, b) => {
    const fechaA = String(a?.fecha || '').trim().slice(0, 10)
    const fechaB = String(b?.fecha || '').trim().slice(0, 10)

    if (fechaA !== fechaB) {
      if (!fechaA) return 1
      if (!fechaB) return -1
      return fechaB < fechaA ? -1 : 1
    }

    return compareCreatedAtDesc(a?.created_at, b?.created_at)
  })
}

export function computeViajesTotals(viajes = []) {
  const safeViajes = Array.isArray(viajes) ? viajes : []
  const raw = safeViajes.reduce(
    (acc, viaje) => {
      const flete = Number(viaje?.flete)
      const gastos = Number(viaje?.gastos)
      const safeFlete = Number.isFinite(flete) ? flete : 0
      const safeGastos = Number.isFinite(gastos) ? gastos : 0
      const utilidad = getViajeUtilidad(viaje)

      acc.flete += safeFlete
      acc.gastos += safeGastos
      acc.utilidad += utilidad
      return acc
    },
    { flete: 0, gastos: 0, utilidad: 0 }
  )

  return {
    flete: roundCurrency(raw.flete),
    gastos: roundCurrency(raw.gastos),
    utilidad: roundCurrency(raw.utilidad),
  }
}

export async function exportViajesToExcel(viajes = [], { searchQuery = '' } = {}) {
  const XLSX = await import('xlsx')
  const safeViajes = sortViajesDesc(viajes)
  const now = new Date()
  const fechaGeneracion = formatDateTimeNow(now)
  const trimmedFilter = String(searchQuery || '').trim()
  const totals = computeViajesTotals(safeViajes)

  const rows = [
    ['Reporte de Viajes - Control de Fletes'],
    ['Fecha de generación:', fechaGeneracion],
  ]

  if (trimmedFilter) {
    rows.push(['Filtro aplicado:', trimmedFilter])
  }

  rows.push([])

  const headerRowIndex = rows.length
  rows.push(['Fecha', 'N° Manifiesto', 'Placa', 'Flete (COP)', 'Gastos (COP)', 'Utilidad (COP)'])

  const firstDataRowIndex = rows.length
  for (const viaje of safeViajes) {
    rows.push([
      formatDate(viaje?.fecha),
      viaje?.numero_manifiesto || '',
      getViajePlaca(viaje),
      roundCurrency(Number(viaje?.flete) || 0),
      roundCurrency(Number(viaje?.gastos) || 0),
      getViajeUtilidad(viaje),
    ])
  }

  const totalsRowIndex = rows.length
  rows.push([
    'TOTALES',
    `${safeViajes.length} ${safeViajes.length === 1 ? 'viaje' : 'viajes'}`,
    '',
    totals.flete,
    totals.gastos,
    totals.utilidad,
  ])

  const worksheet = XLSX.utils.aoa_to_sheet(rows)

  // Formato numérico en COP para columnas Flete (3), Gastos (4) y Utilidad (5)
  const currencyFormat = '"$" #,##0;-"$" #,##0;"$" 0'
  for (let rowIdx = firstDataRowIndex; rowIdx <= totalsRowIndex; rowIdx += 1) {
    for (const colIdx of [3, 4, 5]) {
      const cellAddress = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })
      const cell = worksheet[cellAddress]
      if (cell && typeof cell.v === 'number') {
        cell.z = currencyFormat
      }
    }
  }

  worksheet['!cols'] = [
    { wch: 15 },
    { wch: 22 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ]

  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }]

  // Activar autofiltro sobre la tabla (sin incluir la fila de totales)
  if (safeViajes.length > 0) {
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerRowIndex, c: 0 },
        e: { r: totalsRowIndex - 1, c: 5 },
      }),
    }
  }

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Viajes')

  const fileName = `viajes_${getTodayDateInputValue()}.xlsx`
  XLSX.writeFile(workbook, fileName)

  return { fileName, rowCount: safeViajes.length, totals }
}

export async function exportViajesToPDF(viajes = [], { searchQuery = '' } = {}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const safeViajes = sortViajesDesc(viajes)
  const now = new Date()
  const fechaGeneracion = formatDateTimeNow(now)
  const trimmedFilter = String(searchQuery || '').trim()
  const totals = computeViajesTotals(safeViajes)

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  })

  const marginLeft = 14
  const pageWidth = doc.internal.pageSize.getWidth()

  // Encabezado del documento
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(15, 118, 110)
  doc.text('Reporte de Viajes', marginLeft, 16)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(71, 85, 105)
  doc.text('Control de Fletes', marginLeft, 22)

  doc.text(`Fecha de generación: ${fechaGeneracion}`, pageWidth - marginLeft, 16, {
    align: 'right',
  })

  const summaryText = trimmedFilter
    ? `Filtro: "${trimmedFilter}" · Registros: ${safeViajes.length}`
    : `Registros exportados: ${safeViajes.length}`
  doc.text(summaryText, pageWidth - marginLeft, 22, { align: 'right' })

  const body = safeViajes.map((viaje) => {
    const utilidad = getViajeUtilidad(viaje)
    return [
      formatDate(viaje?.fecha),
      viaje?.numero_manifiesto || '—',
      getViajePlaca(viaje),
      formatCOP(viaje?.flete),
      formatCOP(viaje?.gastos),
      formatCOP(utilidad),
    ]
  })

  const foot = [
    [
      'TOTALES',
      `${safeViajes.length} ${safeViajes.length === 1 ? 'viaje' : 'viajes'}`,
      '',
      formatCOP(totals.flete),
      formatCOP(totals.gastos),
      formatCOP(totals.utilidad),
    ],
  ]

  autoTable(doc, {
    startY: 28,
    head: [['Fecha', 'N° Manifiesto', 'Placa', 'Flete', 'Gastos', 'Utilidad']],
    body,
    foot,
    showFoot: 'lastPage',
    theme: 'striped',
    margin: { left: marginLeft, right: marginLeft, bottom: 14 },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3,
      textColor: [24, 24, 27],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [240, 253, 250],
      textColor: [24, 24, 27],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 52 },
      2: { cellWidth: 32, fontStyle: 'bold' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      // Alinear encabezados numéricos a la derecha
      if (data.section === 'head' && data.column.index >= 3) {
        data.cell.styles.halign = 'right'
      }

      // Alinear totales numéricos a la derecha y resaltar utilidad total negativa en rojo
      if (data.section === 'foot' && data.column.index >= 3) {
        data.cell.styles.halign = 'right'
        if (data.column.index === 5) {
          data.cell.styles.textColor = totals.utilidad < 0 ? [220, 38, 38] : [15, 118, 110]
        }
      }

      // Resaltar utilidad negativa por fila en rojo
      if (data.section === 'body' && data.column.index === 5) {
        const viaje = safeViajes[data.row.index]
        const utilidad = getViajeUtilidad(viaje)
        if (utilidad < 0) {
          data.cell.styles.textColor = [220, 38, 38]
        } else if (utilidad > 0) {
          data.cell.styles.textColor = [15, 118, 110]
        }
      }
    },
    didDrawPage(data) {
      const pageHeight = doc.internal.pageSize.getHeight()
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(148, 163, 184)
      doc.text(`Página ${data.pageNumber}`, pageWidth - marginLeft, pageHeight - 7, {
        align: 'right',
      })
    },
  })

  const fileName = `viajes_${getTodayDateInputValue()}.pdf`
  doc.save(fileName)

  return { fileName, rowCount: safeViajes.length, totals }
}
