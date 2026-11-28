/**
 * Utilidades de Formato y Aritmética de Moneda
 * Formato estándar mexicano (MXN) mediante Intl.NumberFormat con soporte exacto de centavos.
 */

const mxnFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/**
 * Formatea un valor numérico a moneda mexicana (ej. $4,150.00)
 * @param {number | string} amount
 * @returns {string}
 */
export function formatMoney(amount) {
  const num = typeof amount === 'number' ? amount : parseFloat(amount);
  if (!Number.isFinite(num)) {
    return mxnFormatter.format(0);
  }
  return mxnFormatter.format(num);
}

/**
 * Normaliza un número decimal a 2 decimales exactos sin truncar a entero
 * @param {number | string} num
 * @returns {number}
 */
export function toTwoDecimals(num) {
  const parsed = typeof num === 'number' ? num : parseFloat(num);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Number(parsed.toFixed(2));
}
