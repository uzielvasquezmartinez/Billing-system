/**
 * Servicios de API para Auditoría y Cierres Fiscales (RBAC: AUDITOR / ADMIN_ACADEMICO)
 */

import { apiClient } from './client.js';

/**
 * Obtiene la bitácora de eventos auditables
 * @param {object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @returns {Promise<object | Array>}
 */
export async function getBitacora({ page = 1, limit = 20 } = {}) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit)
  });
  return apiClient(`/auditoria/bitacora?${query.toString()}`, {
    method: 'GET'
  });
}

/**
 * Genera un cierre fiscal mensual (exclusivo ADMIN_ACADEMICO)
 * @param {object} payload
 * @param {string} payload.periodo - Periodo en formato YYYY-MM
 * @param {string} payload.fechaInicio - Primer día del mes (YYYY-MM-01)
 * @param {string} payload.fechaFin - Último día real del mes (YYYY-MM-DD)
 * @param {string} [payload.observaciones] - Observaciones opcionales
 * @returns {Promise<object>}
 */
export async function generarCierreFiscal(payload) {
  return apiClient('/auditoria/cierres', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}
