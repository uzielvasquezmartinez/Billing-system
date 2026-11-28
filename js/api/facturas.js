/**
 * Servicios de API para Facturas (Identificadores UUID)
 * Cumple con el contrato de la API REST Flask + Oracle + DynamoDB.
 */

import { apiClient } from './client.js';

/**
 * Valida los productos contra DynamoDB ListServices en el backend
 * Envía { servicioId, cantidad } por renglón usando el UUID del servicio.
 * @param {Array<{servicioId: string, cantidad: number}>} productos
 * @returns {Promise<{subtotal: number, impuestos: number, total: number, itemsValidados?: Array}>}
 */
export async function validarProductos(productos) {
  return apiClient('/facturas/validar', {
    method: 'POST',
    body: JSON.stringify({ productos })
  });
}

/**
 * Registra una nueva factura en estado PENDIENTE
 * @param {object} datosFactura - CrearFacturaRequestDTO
 * @returns {Promise<{id: string, uuid?: string, folio: number, serie: string, estado: string, subtotal: number, impuestos: number, total: number}>}
 */
export async function crearFactura(datosFactura) {
  return apiClient('/facturas', {
    method: 'POST',
    body: JSON.stringify(datosFactura)
  });
}

/**
 * Consulta el detalle completo de una factura por UUID
 * @param {string} uuid - UUID de la factura
 * @returns {Promise<object>} FacturaDetalleResponseDTO
 */
export async function consultarFactura(uuid) {
  return apiClient(`/facturas/${encodeURIComponent(uuid)}`, {
    method: 'GET'
  });
}

/**
 * Solicita el timbrado y emisión oficial de la factura por UUID
 * @param {string} uuid - UUID de la factura creada
 * @returns {Promise<object>} FacturaDetalleResponseDTO
 */
export async function emitirFactura(uuid) {
  return apiClient(`/facturas/${encodeURIComponent(uuid)}/emitir`, {
    method: 'POST'
  });
}

/**
 * Cancela una factura timbrada con motivo auditable por UUID
 * @param {string} uuid - UUID de la factura
 * @param {string} motivo - Motivo de cancelación (5..300 caracteres)
 * @returns {Promise<object>}
 */
export async function cancelarFactura(uuid, motivo) {
  return apiClient(`/facturas/${encodeURIComponent(uuid)}/cancelar`, {
    method: 'POST',
    body: JSON.stringify({ motivo })
  });
}

/**
 * Obtiene la URL prefirmada de Amazon S3 para descarga en formato PDF o XML por UUID
 * @param {string} uuid - UUID de la factura
 * @param {'pdf' | 'xml'} formato
 * @returns {Promise<{formato: string, url: string, expiraEnSegundos: number}>}
 */
export async function exportarFactura(uuid, formato = 'pdf') {
  return apiClient(`/facturas/${encodeURIComponent(uuid)}/exportar?formato=${encodeURIComponent(formato)}`, {
    method: 'GET'
  });
}
