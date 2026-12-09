/**
 * FARMARED CHILE - UTILIDADES COMPARTIDAS
 * API Client seguro (Cookies HttpOnly), Validación RUT Módulo 11, Exportación Real PDF (jsPDF) y Excel (.xlsx SheetJS)
 */

(function (global) {
  'use strict';

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCLP(value) {
    const n = Math.round(Number(value) || 0);
    return '$' + n.toLocaleString('es-CL');
  }

  function cleanRut(rut) {
    return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
  }

  function validarRutChile(rut) {
    const c = cleanRut(rut);
    if (c.length < 7 || c.length > 9) return false;
    const body = c.slice(0, -1);
    const dv = c.slice(-1);
    if (!/^\d+$/.test(body)) return false;

    let sum = 0;
    let mult = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += parseInt(body[i], 10) * mult;
      mult = mult === 7 ? 2 : mult + 1;
    }
    const rem = 11 - (sum % 11);
    const expected = rem === 11 ? '0' : (rem === 10 ? 'K' : String(rem));
    return dv === expected;
  }

  function formatearRutChile(rut) {
    const c = cleanRut(rut);
    if (c.length < 2) return rut || '';
    const body = c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${body}-${c.slice(-1)}`;
  }

  async function apiFetch(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };
    if (opts.body && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
    }

    const res = await fetch(url, opts);
    let json = null;
    try {
      json = await res.json();
    } catch (e) {
      throw new Error(`Respuesta inválida del servidor (HTTP ${res.status})`);
    }

    if (!res.ok || !json.success) {
      const err = new Error(json.message || json.error || `Error HTTP ${res.status}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  }

  /**
   * Exportación REAL a PDF mediante jsPDF + jsPDF-AutoTable
   */
  function exportarReportePDF(reportData, filenameBase) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      throw new Error('La librería jsPDF no está disponible. Verifique conexión a internet.');
    }
    const { jsPDF } = global.jspdf;
    const cols = reportData.columnas || (reportData.data && reportData.data.length ? Object.keys(reportData.data[0]) : []);
    const orientation = cols.length > 7 ? 'landscape' : 'portrait';
    const doc = new jsPDF({ orientation, unit: 'pt', format: 'letter' });

    const pageWidth = doc.internal.pageSize.getWidth();

    // Cabecera corporativa
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 64, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('FARMARED CHILE SpA — SISTEMA DE FARMACIA PRIVADA', 32, 26);

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(reportData.titulo || 'Reporte Administrativo', 32, 44);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `RUT Emisor: 76.849.201-8  |  Generado: ${reportData.generado_en || new Date().toLocaleString('es-CL')}  |  Por: ${reportData.generado_por || 'Sistema'}  |  Registros: ${(reportData.data || []).length}`,
      32,
      57
    );

    const head = [cols.map(c => c.replace(/_/g, ' '))];
    const body = (reportData.data || []).map(row =>
      cols.map(c => (row[c] === null || row[c] === undefined ? '' : String(row[c])))
    );

    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        head,
        body: body.length ? body : [['Sin registros para los criterios seleccionados']],
        startY: 78,
        margin: { left: 24, right: 24 },
        styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        didDrawPage: function (data) {
          const str = `Página ${doc.internal.getNumberOfPages()}`;
          doc.setFontSize(8);
          doc.setTextColor(100);
          doc.text(str, pageWidth - 65, doc.internal.pageSize.getHeight() - 18);
        }
      });
    }

    const safeName = (filenameBase || 'reporte_farmared') + '_' + new Date().toISOString().slice(0, 10) + '.pdf';
    doc.save(safeName);
  }

  /**
   * Exportación REAL a Excel (.xlsx) mediante SheetJS
   */
  function exportarReporteExcel(reportData, filenameBase) {
    if (!global.XLSX) {
      throw new Error('La librería SheetJS (XLSX) no está disponible. Verifique conexión a internet.');
    }
    const rows = reportData.data || [];
    const wb = global.XLSX.utils.book_new();
    const ws = global.XLSX.utils.json_to_sheet(rows.length ? rows : [{ Mensaje: 'Sin registros disponibles' }]);

    // Ajustar anchos de columna automáticamente
    if (rows.length > 0) {
      const keys = Object.keys(rows[0]);
      ws['!cols'] = keys.map(k => {
        const maxLen = Math.max(
          k.length,
          ...rows.slice(0, 100).map(r => String(r[k] ?? '').length)
        );
        return { wch: Math.min(42, Math.max(10, maxLen + 3)) };
      });
    }

    // Hoja de metadatos
    const metaWs = global.XLSX.utils.json_to_sheet([
      { Campo: 'Sistema', Valor: 'FarmaRed Chile — Farmacia Privada' },
      { Campo: 'Reporte', Valor: reportData.titulo || filenameBase },
      { Campo: 'Generado En', Valor: reportData.generado_en || new Date().toLocaleString('es-CL') },
      { Campo: 'Generado Por', Valor: reportData.generado_por || 'Sistema' },
      { Campo: 'Total Registros', Valor: rows.length }
    ]);
    metaWs['!cols'] = [{ wch: 20 }, { wch: 55 }];

    global.XLSX.utils.book_append_sheet(wb, ws, 'Datos');
    global.XLSX.utils.book_append_sheet(wb, metaWs, 'Resumen');

    const safeName = (filenameBase || 'reporte_farmared') + '_' + new Date().toISOString().slice(0, 10) + '.xlsx';
    global.XLSX.writeFile(wb, safeName);
  }

  /**
   * Exportar comprobante DTE (Boleta o Factura Electrónica) a PDF
   */
  function exportarDtePDF(dte) {
    if (!global.jspdf || !global.jspdf.jsPDF || !dte) return;
    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a5' });

    const esFactura = Number(dte.codigo_sii) === 33 || dte.tipo_dte === 'FACTURA_ELECTRONICA';
    const docTitle = esFactura ? 'FACTURA ELECTRONICA' : 'BOLETA ELECTRONICA';

    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(1.5);
    doc.rect(240, 20, 155, 58);
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text('R.U.T.: 76.849.201-8', 317, 36, { align: 'center' });
    doc.text(docTitle, 317, 50, { align: 'center' });
    doc.text(`N° ${dte.folio}`, 317, 65, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text('FARMARED CHILE SpA', 24, 34);
    doc.setFontSize(8);
    doc.setFont(undefined, 'normal');
    doc.text('Giro: Venta Minorista de Medicamentos e Insumos', 24, 48);
    doc.text("Alameda Lib. B. O'Higgins 1245, Santiago Centro", 24, 60);
    doc.text('S.I.I. - SANTIAGO CENTRO', 24, 72);

    let y = 96;
    doc.setDrawColor(203, 213, 225);
    doc.line(24, y - 8, 395, y - 8);
    doc.setFontSize(8.5);
    doc.text(`Fecha Emisión: ${dte.fecha || ''}`, 24, y);
    doc.text(`Cajero: ${dte.cajero || ''}`, 230, y);
    y += 14;
    doc.text(`Receptor: ${dte.cliente || ''}`, 24, y);
    doc.text(`RUT: ${dte.rut || ''}`, 275, y);
    y += 14;
    if (esFactura) {
      doc.text(`Giro: ${dte.receptor_giro || '-'}`, 24, y);
      y += 13;
      doc.text(`Dirección: ${dte.receptor_direccion || '-'}`, 24, y);
      y += 13;
    }
    doc.text(`Convenio: ${dte.convenio_salud || 'PARTICULAR'}${dte.seguro_nombre ? ' + ' + dte.seguro_nombre : ''}`, 24, y);
    doc.text(`Pago: ${dte.metodo_pago || ''}`, 275, y);
    y += 14;

    const rows = (dte.items || []).map(it => [
      `${it.nombre}${it.lote ? ' [' + it.lote + ']' : ''}`,
      String(it.cantidad),
      formatCLP(it.precio_unitario),
      formatCLP(it.subtotal)
    ]);

    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        head: [['Descripción / Lote FEFO', 'Cant.', 'P. Unit.', 'Subtotal']],
        body: rows,
        startY: y,
        margin: { left: 24, right: 24 },
        styles: { fontSize: 7.5, cellPadding: 3 },
        headStyles: { fillColor: [15, 23, 42] }
      });
      y = doc.lastAutoTable.finalY + 14;
    }

    doc.setFontSize(8.5);
    doc.text(`Subtotal Bruto: ${formatCLP(dte.subtotal_bruto)}`, 250, y); y += 13;
    if (Number(dte.ahorro_cenabast) > 0) { doc.text(`Ahorro CENABAST: -${formatCLP(dte.ahorro_cenabast)}`, 250, y); y += 13; }
    if (Number(dte.descuento_comercial) > 0) { doc.text(`Desc. Comercial: -${formatCLP(dte.descuento_comercial)}`, 250, y); y += 13; }
    if (Number(dte.descuento_isapre) > 0) { doc.text(`Bonif. Convenio: -${formatCLP(dte.descuento_isapre)}`, 250, y); y += 13; }
    if (Number(dte.descuento_seguro) > 0) { doc.text(`Seguro Comp.: -${formatCLP(dte.descuento_seguro)}`, 250, y); y += 13; }
    doc.text(`Monto Neto: ${formatCLP(dte.monto_neto)}`, 250, y); y += 13;
    doc.text(`IVA (19%): ${formatCLP(dte.monto_iva)}`, 250, y); y += 15;
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text(`TOTAL PAGADO: ${formatCLP(dte.copago_total)}`, 250, y);

    y += 22;
    doc.setFontSize(7);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Timbre Electrónico SII (TED SHA-256): ${String(dte.timbre_ted || '').slice(0, 48)}`, 24, y);
    doc.text('Verifique documento en www.sii.cl — Res. Ex. N° 19/2008', 24, y + 11);

    doc.save(`DTE_${dte.codigo_sii || 39}_Folio_${dte.folio}.pdf`);
  }

  global.FarmaCommon = {
    escapeHtml,
    formatCLP,
    cleanRut,
    validarRutChile,
    formatearRutChile,
    apiFetch,
    exportarReportePDF,
    exportarReporteExcel,
    exportarDtePDF
  };
})(window);
