/**
 * Controlador de la Vista: Auditoría y Cierres Fiscales
 * - AUDITOR y ADMIN_ACADEMICO: consulta de bitácora (GET /auditoria/bitacora)
 * - ADMIN_ACADEMICO: generación de cierre fiscal (POST /auditoria/cierres)
 */

import { getBitacora, generarCierreFiscal } from '../api/auditoria.js';
import { ApiError } from '../api/client.js';
import { session, formatRoleLabel } from '../auth/session.js';
import { formatMoney } from '../utils/money.js';
import { AlertManager } from './alerts.js';

const PAGE_LIMIT = 20;

export class AuditoriaController {
  constructor() {
    this.container = document.getElementById('viewAuditoria');
    this.roleBadgeEl = document.getElementById('auditoriaRoleBadge');
    this.alertManager = new AlertManager(document.getElementById('auditoriaAlert'));

    this.cierrePanel = document.getElementById('cierreFiscalPanel');
    this.cierreForm = document.getElementById('cierreFiscalForm');
    this.mesSelect = document.getElementById('cierreMes');
    this.anioSelect = document.getElementById('cierreAnio');
    this.observacionesInput = document.getElementById('cierreObservaciones');
    this.generarCierreBtn = document.getElementById('generarCierreBtn');
    this.cierreResultBox = document.getElementById('cierreResultBox');

    this.refreshBtn = document.getElementById('refreshBitacoraBtn');
    this.tableBody = document.getElementById('bitacoraTableBody');
    this.paginationInfo = document.getElementById('bitacoraPaginationInfo');
    this.prevBtn = document.getElementById('bitacoraPrevBtn');
    this.nextBtn = document.getElementById('bitacoraNextBtn');

    this.currentPage = 1;
    this.totalPages = 1;
    this.totalItems = 0;
    this.items = [];
    this.isGeneratingCierre = false;
    this.requestSeq = 0;
  }

  init() {
    if (!this.container || !session.isAuthenticated()) return;

    const role = session.getRole();
    if (role !== 'AUDITOR' && role !== 'ADMIN_ACADEMICO') return;

    if (this.roleBadgeEl) {
      this.roleBadgeEl.textContent = formatRoleLabel(role);
    }

    if (this.cierrePanel) {
      const canCreateCierre = role === 'ADMIN_ACADEMICO';
      this.cierrePanel.classList.toggle('is-hidden', !canCreateCierre);

      if (canCreateCierre) {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

        if (this.mesSelect) {
          this.mesSelect.value = currentMonth;
        }

        if (this.anioSelect) {
          const years = [currentYear - 1, currentYear, currentYear + 1];
          const frag = document.createDocumentFragment();
          years.forEach((y) => {
            const opt = document.createElement('option');
            opt.value = String(y);
            opt.textContent = String(y);
            frag.appendChild(opt);
          });
          this.anioSelect.replaceChildren(frag);
          this.anioSelect.value = String(currentYear);
        }
      }
    }

    this.bindEvents();
    this.loadBitacora(1);
  }

  bindEvents() {
    this.refreshBtn?.addEventListener('click', () => {
      this.loadBitacora(this.currentPage);
    });

    this.prevBtn?.addEventListener('click', () => {
      if (this.currentPage > 1) {
        this.loadBitacora(this.currentPage - 1);
      }
    });

    this.nextBtn?.addEventListener('click', () => {
      if (this.currentPage < this.totalPages) {
        this.loadBitacora(this.currentPage + 1);
      }
    });

    this.cierreForm?.addEventListener('submit', (e) => {
      this.handleGenerarCierre(e);
    });
  }

  formatDateTime(value) {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return String(value);
    }
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'short',
      timeStyle: 'medium'
    }).format(parsed);
  }

  async loadBitacora(page = 1) {
    const seq = ++this.requestSeq;
    this.currentPage = page;

    if (this.paginationInfo) {
      this.paginationInfo.textContent = 'Cargando bitácora...';
    }
    if (this.prevBtn) this.prevBtn.disabled = true;
    if (this.nextBtn) this.nextBtn.disabled = true;

    try {
      const response = await getBitacora({ page, limit: PAGE_LIMIT });
      if (seq !== this.requestSeq) return;

      const items = Array.isArray(response)
        ? response
        : response?.items || response?.bitacora || response?.registros || response?.data || [];

      const total = Number(
        response?.total ?? response?.totalItems ?? response?.pagination?.total ?? items.length
      );
      const resolvedPage = Number(response?.page ?? response?.pagination?.page ?? page);
      const resolvedLimit = Number(response?.limit ?? response?.pagination?.limit ?? PAGE_LIMIT);
      const resolvedTotalPages = Number(
        response?.totalPages ??
          response?.total_pages ??
          response?.pagination?.totalPages ??
          Math.max(1, Math.ceil(total / (resolvedLimit || PAGE_LIMIT)))
      );

      this.items = items;
      this.currentPage = Math.max(1, resolvedPage);
      this.totalItems = Number.isFinite(total) ? total : items.length;
      this.totalPages = Math.max(1, Number.isFinite(resolvedTotalPages) ? resolvedTotalPages : 1);

      this.renderTable(this.items);
      this.updatePaginationUI();
    } catch (err) {
      if (seq !== this.requestSeq) return;
      const msg =
        err instanceof ApiError ? err.message : 'No fue posible cargar la bitácora de auditoría.';
      this.alertManager.showError(msg);
      this.items = [];
      this.renderTable([]);
      if (this.paginationInfo) {
        this.paginationInfo.textContent = 'Error al cargar bitácora';
      }
    }
  }

  renderTable(items) {
    if (!this.tableBody) return;

    const fragment = document.createDocumentFragment();

    if (!items || items.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'summary-note';
      td.textContent = 'No hay registros en la bitácora de auditoría.';
      tr.appendChild(td);
      fragment.appendChild(tr);
      this.tableBody.replaceChildren(fragment);
      return;
    }

    items.forEach((ev) => {
      const tr = document.createElement('tr');

      const tdFecha = document.createElement('td');
      tdFecha.className = 'font-mono';
      tdFecha.textContent = this.formatDateTime(ev.fechaEvento || ev.fecha_evento || ev.fecha);

      const tdAccion = document.createElement('td');
      tdAccion.className = 'font-mono font-semibold';
      tdAccion.textContent = String(ev.accion || '—');

      const tdUsuario = document.createElement('td');
      tdUsuario.textContent = String(ev.usuario || ev.email || '—');

      const tdFactura = document.createElement('td');
      tdFactura.className = 'font-mono';
      tdFactura.textContent = String(ev.facturaUuid || ev.facturaId || ev.idFactura || ev.id_factura || '—');

      const tdDesc = document.createElement('td');
      tdDesc.textContent = String(ev.descripcion || '—');

      const tdIp = document.createElement('td');
      tdIp.className = 'font-mono';
      tdIp.textContent = String(ev.ipOrigen || ev.ip_origen || '—');

      tr.appendChild(tdFecha);
      tr.appendChild(tdAccion);
      tr.appendChild(tdUsuario);
      tr.appendChild(tdFactura);
      tr.appendChild(tdDesc);
      tr.appendChild(tdIp);
      fragment.appendChild(tr);
    });

    this.tableBody.replaceChildren(fragment);
  }

  updatePaginationUI() {
    if (this.paginationInfo) {
      if (this.totalItems === 0 || this.items.length === 0) {
        this.paginationInfo.textContent = 'Sin eventos registrados';
      } else {
        const start = (this.currentPage - 1) * PAGE_LIMIT + 1;
        const end = start + this.items.length - 1;
        this.paginationInfo.textContent =
          `Mostrando ${start}-${end} de ${this.totalItems} eventos (Página ${this.currentPage} de ${this.totalPages})`;
      }
    }

    if (this.prevBtn) this.prevBtn.disabled = this.currentPage <= 1;
    if (this.nextBtn) this.nextBtn.disabled = this.currentPage >= this.totalPages;
  }

  async handleGenerarCierre(e) {
    e.preventDefault();
    if (this.isGeneratingCierre || session.getRole() !== 'ADMIN_ACADEMICO') return;

    this.alertManager.clear();

    const mes = String(this.mesSelect?.value || '').trim().padStart(2, '0');
    const anio = String(this.anioSelect?.value || '').trim();
    const monthNum = Number(mes);
    const yearNum = Number(anio);
    const observaciones = (this.observacionesInput?.value || '').trim();

    if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12 || !Number.isFinite(yearNum) || yearNum < 2000) {
      this.alertManager.showError('Selecciona un mes y año válidos para el cierre fiscal.');
      return;
    }

    const lastDay = new Date(yearNum, monthNum, 0).getDate();
    const periodo = `${yearNum}-${mes}`;
    const fechaInicio = `${yearNum}-${mes}-01`;
    const fechaFin = `${yearNum}-${mes}-${String(lastDay).padStart(2, '0')}`;

    const btnSpan = this.generarCierreBtn?.querySelector('span');
    this.isGeneratingCierre = true;
    if (this.generarCierreBtn) {
      this.generarCierreBtn.disabled = true;
      this.generarCierreBtn.setAttribute('aria-busy', 'true');
    }
    if (btnSpan) btnSpan.textContent = 'Generando cierre...';

    try {
      const payload = {
        periodo,
        fechaInicio,
        fechaFin,
        ...(observaciones ? { observaciones } : {})
      };

      const cierre = await generarCierreFiscal(payload);
      this.renderCierreResult(cierre, { periodo, fechaInicio, fechaFin });
      this.alertManager.showSuccess('Cierre fiscal generado y registrado correctamente.');
      this.loadBitacora(1);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'No fue posible generar el cierre fiscal.';
      this.alertManager.showError(msg);
    } finally {
      this.isGeneratingCierre = false;
      if (this.generarCierreBtn) {
        this.generarCierreBtn.disabled = false;
        this.generarCierreBtn.setAttribute('aria-busy', 'false');
      }
      if (btnSpan) btnSpan.textContent = 'Generar cierre fiscal';
    }
  }

  cleanDateOnly(value) {
    if (!value) return '—';
    return String(value).trim().split('T')[0];
  }

  renderCierreResult(cierre, fallback = {}) {
    if (!this.cierreResultBox || !cierre || typeof cierre !== 'object') return;

    const data = cierre.cierre || cierre.data || cierre;

    const cierreId =
      data.idCierre ??
      data.cierreId ??
      data.id_cierre ??
      data.id ??
      data.uuid ??
      data.folio ??
      '—';

    const periodoVal = data.periodo || fallback.periodo || '—';
    const rawInicio = data.fechaInicio ?? data.fecha_inicio ?? fallback.fechaInicio;
    const rawFin = data.fechaFin ?? data.fecha_fin ?? fallback.fechaFin;
    const rangoVal = `${this.cleanDateOnly(rawInicio)} a ${this.cleanDateOnly(rawFin)}`;

    const facturasVal =
      data.totalFacturas ??
      data.cantidadFacturas ??
      data.total_facturas ??
      data.cantidad_facturas ??
      data.facturas ??
      '—';

    const subtotalVal = data.montoSubtotal ?? data.subtotal ?? data.monto_subtotal;
    const ivaVal =
      data.montoImpuestos ??
      data.iva ??
      data.impuestos ??
      data.monto_impuestos ??
      data.totalImpuestos ??
      data.total_impuestos;
    const totalVal = data.montoTotal ?? data.total ?? data.monto_total;

    const rows = [
      { label: 'ID / Folio de Cierre', value: String(cierreId) },
      { label: 'Periodo', value: `${periodoVal} (${rangoVal})` },
      { label: 'Facturas incluidas', value: String(facturasVal) },
      { label: 'Subtotal acumulado', value: subtotalVal !== undefined && subtotalVal !== null ? formatMoney(subtotalVal) : '—' },
      { label: 'IVA acumulado', value: ivaVal !== undefined && ivaVal !== null ? formatMoney(ivaVal) : '—' },
      { label: 'Total del cierre', value: totalVal !== undefined && totalVal !== null ? formatMoney(totalVal) : '—' }
    ];

    const fragment = document.createDocumentFragment();
    rows.forEach(({ label, value }) => {
      const line = document.createElement('div');
      line.className = 'emitted-total-line';
      line.style.width = '100%';

      const spanLabel = document.createElement('span');
      spanLabel.textContent = label;

      const strongVal = document.createElement('strong');
      strongVal.className = 'font-mono';
      strongVal.textContent = String(value);

      line.appendChild(spanLabel);
      line.appendChild(strongVal);
      fragment.appendChild(line);
    });

    this.cierreResultBox.replaceChildren(fragment);
    this.cierreResultBox.classList.remove('is-hidden');
  }
}
