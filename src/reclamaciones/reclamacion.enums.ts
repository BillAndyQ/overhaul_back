/**
 * Catálogos del Libro de Reclamaciones. Copiados tal cual de `web-corporativa/src/lib/reclamo-schema.ts`
 * (TIPOS_DOCUMENTO, TIPOS_CONSUMO, TIPOS_RECLAMO, DEPARTAMENTOS): si cambian allá, cambiarlos aquí.
 */
/**
 * Empresa dueña de la hoja: cada una tiene su Libro de Reclamaciones (su RUC) y su correlativo.
 * Lo fija el servidor de la web de cada empresa (web-corporativa = OVERHAUL, prexa_web = PREXA).
 */
export const PROVEEDORES = ['OVERHAUL', 'PREXA'] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

export const TIPOS_DOCUMENTO = [
  'DNI',
  'Carné de extranjería',
  'Pasaporte',
  'RUC',
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export const TIPOS_CONSUMO = ['Producto', 'Servicio'] as const;
export type TipoConsumo = (typeof TIPOS_CONSUMO)[number];

export const TIPOS_RECLAMO = ['Reclamo', 'Queja'] as const;
export type TipoReclamo = (typeof TIPOS_RECLAMO)[number];

/** Propuesta inicial: una reclamación nace Pendiente y pasa a Respondido con la respuesta del proveedor. */
export const ESTADOS_RECLAMACION = ['Pendiente', 'Respondido'] as const;
export type EstadoReclamacion = (typeof ESTADOS_RECLAMACION)[number];

export const DEPARTAMENTOS = [
  'Amazonas',
  'Áncash',
  'Apurímac',
  'Arequipa',
  'Ayacucho',
  'Cajamarca',
  'Callao',
  'Cusco',
  'Huancavelica',
  'Huánuco',
  'Ica',
  'Junín',
  'La Libertad',
  'Lambayeque',
  'Lima',
  'Loreto',
  'Madre de Dios',
  'Moquegua',
  'Pasco',
  'Piura',
  'Puno',
  'San Martín',
  'Tacna',
  'Tumbes',
  'Ucayali',
] as const;
