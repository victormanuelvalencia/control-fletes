import {
  formatCOP,
  formatDateTimeNow,
  getTodayDateInputValue,
  getViajePlaca,
  getViajeUtilidad,
  roundCurrency,
} from '@/utils/formatters'

export function groupViajesByCamion(viajes = []) {
  const safeViajes = Array.isArray(viajes) ? viajes : []
  const grouped = new Map()

  for (const viaje of safeViajes) {
    const rawPlaca = getViajePlaca(viaje)
    const placa = rawPlaca && rawPlaca !== '—' ? rawPlaca.toUpperCase() : '—'
    const key = viaje?.camion_id ? String(viaje.camion_id) : `placa:${placa}`

    let entry = grouped.get(key)
    if (!entry) {
      entry = {
        camionId: key,
        placa,
        numeroViajes: 0,
        totalFlete: 0,
        totalGastos: 0,
        utilidadNeta: 0,
      }
      grouped.set(key, entry)
    }

    const flete = Number(viaje?.flete)
    const gastos = Number(viaje?.gastos)
    entry.numeroViajes += 1
    entry.totalFlete = roundCurrency(entry.totalFlete + (Number.isFinite(flete) ? flete : 0))
    entry.totalGastos = roundCurrency(entry.totalGastos + (Number.isFinite(gastos) ? gastos : 0))
    entry.utilidadNeta = roundCurrency(entry.utilidadNeta + getViajeUtilidad(viaje))
  }

  const rows = Array.from(grouped.values()).sort((a, b) =>
    a.placa.localeCompare(b.placa, 'es', { numeric: true })
  )

  const totals = rows.reduce(
    (acc, row) => {
      acc.numeroViajes += row.numeroViajes
      acc.totalFlete = roundCurrency(acc.totalFlete + row.totalFlete)
      acc.totalGastos = roundCurrency(acc.totalGastos + row.totalGastos)
      acc.utilidadNeta = roundCurrency(acc.utilidadNeta + row.utilidadNeta)
      return acc
    },
    { numeroViajes: 0, totalFlete: 0, totalGastos: 0, utilidadNeta: 0 }
  )

  return { rows, totals }
}

function sanitizeFileSlug(slug) {
  const cleaned = String(slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')

  return cleaned || `reporte_${getTodayDateInputValue()}`
}

export async function exportReporteToExcel({
  rows = [],
  totals,
  title = 'Reporte por Camión',
  periodLabel = '',
  fileSlug = '',
} = {}) {
  const XLSX = await import('xlsx')
  const now = new Date()
  const fechaGeneracion = formatDateTimeNow(now)

  const safeRows = Array.isArray(rows) ? rows : []
  const safeTotals = totals || {
    numeroViajes: safeRows.reduce((sum, r) => sum + (Number(r.numeroViajes) || 0), 0),
    totalFlete: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.totalFlete) || 0), 0)),
    totalGastos: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.totalGastos) || 0), 0)),
    utilidadNeta: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.utilidadNeta) || 0), 0)),
  }

  const sheetRows = [
    [`${title} - Control de Fletes`],
    ['Período:', periodLabel || '—'],
    ['Fecha de generación:', fechaGeneracion],
    [],
  ]

  const headerRowIndex = sheetRows.length
  sheetRows.push([
    'Placa',
    'N° de Viajes',
    'Total Flete (COP)',
    'Total Gastos (COP)',
    'Utilidad Neta (COP)',
  ])

  const firstDataRowIndex = sheetRows.length
  for (const row of safeRows) {
    sheetRows.push([
      row.placa,
      Number(row.numeroViajes) || 0,
      roundCurrency(Number(row.totalFlete) || 0),
      roundCurrency(Number(row.totalGastos) || 0),
      roundCurrency(Number(row.utilidadNeta) || 0),
    ])
  }

  const totalsRowIndex = sheetRows.length
  sheetRows.push([
    'TOTALES GENERALES',
    Number(safeTotals.numeroViajes) || 0,
    roundCurrency(Number(safeTotals.totalFlete) || 0),
    roundCurrency(Number(safeTotals.totalGastos) || 0),
    roundCurrency(Number(safeTotals.utilidadNeta) || 0),
  ])

  const worksheet = XLSX.utils.aoa_to_sheet(sheetRows)

  const integerFormat = '#,##0'
  const currencyFormat = '"$" #,##0;-"$" #,##0;"$" 0'

  for (let rowIdx = firstDataRowIndex; rowIdx <= totalsRowIndex; rowIdx += 1) {
    const countAddress = XLSX.utils.encode_cell({ r: rowIdx, c: 1 })
    const countCell = worksheet[countAddress]
    if (countCell && typeof countCell.v === 'number') {
      countCell.z = integerFormat
    }

    for (const colIdx of [2, 3, 4]) {
      const cellAddress = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })
      const cell = worksheet[cellAddress]
      if (cell && typeof cell.v === 'number') {
        cell.z = currencyFormat
      }
    }
  }

  worksheet['!cols'] = [
    { wch: 22 },
    { wch: 15 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
  ]

  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }]

  if (safeRows.length > 0) {
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerRowIndex, c: 0 },
        e: { r: totalsRowIndex - 1, c: 4 },
      }),
    }
  }

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Reporte')

  const fileName = `${sanitizeFileSlug(fileSlug)}.xlsx`
  XLSX.writeFile(workbook, fileName)

  return { fileName, rowCount: safeRows.length, totals: safeTotals }
}

export async function exportReporteToPDF({
  rows = [],
  totals,
  title = 'Reporte por Camión',
  periodLabel = '',
  fileSlug = '',
} = {}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const now = new Date()
  const fechaGeneracion = formatDateTimeNow(now)

  const safeRows = Array.isArray(rows) ? rows : []
  const safeTotals = totals || {
    numeroViajes: safeRows.reduce((sum, r) => sum + (Number(r.numeroViajes) || 0), 0),
    totalFlete: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.totalFlete) || 0), 0)),
    totalGastos: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.totalGastos) || 0), 0)),
    utilidadNeta: roundCurrency(safeRows.reduce((sum, r) => sum + (Number(r.utilidadNeta) || 0), 0)),
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const marginLeft = 14
  const pageWidth = doc.internal.pageSize.getWidth()

  // Encabezado del documento
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(15, 118, 110)
  doc.text(title, marginLeft, 16)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(71, 85, 105)
  doc.text(`Control de Fletes · Período: ${periodLabel || '—'}`, marginLeft, 22)

  doc.text(`Generado: ${fechaGeneracion}`, pageWidth - marginLeft, 16, {
    align: 'right',
  })

  const camionesText = `${safeRows.length} ${safeRows.length === 1 ? 'camión' : 'camiones'}`
  const viajesText = `${safeTotals.numeroViajes} ${safeTotals.numeroViajes === 1 ? 'viaje' : 'viajes'}`
  doc.text(`${camionesText} · ${viajesText}`, pageWidth - marginLeft, 22, {
    align: 'right',
  })

  const body = safeRows.map((row) => [
    row.placa,
    String(row.numeroViajes),
    formatCOP(row.totalFlete),
    formatCOP(row.totalGastos),
    formatCOP(row.utilidadNeta),
  ])

  const foot = [
    [
      'TOTALES GENERALES',
      String(safeTotals.numeroViajes),
      formatCOP(safeTotals.totalFlete),
      formatCOP(safeTotals.totalGastos),
      formatCOP(safeTotals.utilidadNeta),
    ],
  ]

  autoTable(doc, {
    startY: 28,
    head: [['Placa', 'N° de Viajes', 'Total Flete', 'Total Gastos', 'Utilidad Neta']],
    body,
    foot,
    showFoot: 'lastPage',
    theme: 'striped',
    margin: { left: marginLeft, right: marginLeft, bottom: 14 },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3.2,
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
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: 26, halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'head' && data.column.index >= 1) {
        data.cell.styles.halign = 'right'
      }

      if (data.section === 'foot') {
        if (data.column.index >= 1) {
          data.cell.styles.halign = 'right'
        }
        if (data.column.index === 4) {
          data.cell.styles.textColor =
            safeTotals.utilidadNeta < 0 ? [220, 38, 38] : [15, 118, 110]
        }
      }

      if (data.section === 'body' && data.column.index === 4) {
        const row = safeRows[data.row.index]
        const utilidad = Number(row?.utilidadNeta) || 0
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

  const fileName = `${sanitizeFileSlug(fileSlug)}.pdf`
  doc.save(fileName)

  return { fileName, rowCount: safeRows.length, totals: safeTotals }
}
