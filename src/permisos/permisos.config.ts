/**
 * RF-02 / RF-03: matriz de permisos por rol (opción A: configuración en código).
 *
 * - Para cambiar quién puede hacer qué, se edita SOLO este archivo.
 * - El superadmin tiene acceso total y no necesita aparecer aquí.
 * - `campos` lista únicamente los campos restringidos; un campo que no aparece
 *   sigue los permisos de su módulo.
 */
import { Role } from '../auth/enums/role.enum.js';

export const ACCIONES = ['ver', 'crear', 'editar', 'eliminar', 'cerrar'] as const;
export type Accion = (typeof ACCIONES)[number];

export const MODULOS = [
  'panel',
  'ot_equipo',
  'dashboard_equipo',
  'ot_persona',
  'dashboard_persona',
  'inscripcion',
  'factura',
  'dashboard_factura',
  'seguimiento_factura',
  'compra',
  'empresa',
  'curso',
  'reporte',
  'reclamacion',
  'usuario',
] as const;
export type Modulo = (typeof MODULOS)[number];

type RolesPorAccion = Partial<Record<Accion, Role[]>>;
type AccionCampo = 'ver' | 'editar';

const { ADMIN, INSPECTOR, GERENTE, CONTADOR } = Role;
const TODOS = [ADMIN, INSPECTOR, GERENTE, CONTADOR];

export const PERMISOS_MODULOS: Record<Modulo, RolesPorAccion> = {
  panel: { ver: TODOS },
  ot_equipo: {
    ver: TODOS,
    crear: TODOS,
    editar: [ADMIN, INSPECTOR, GERENTE],
    cerrar: [ADMIN], // por confirmar
  },
  // RF-DE: dashboard de OT Equipos; hoy lo ven los mismos roles que ven OT Equipos
  dashboard_equipo: { ver: TODOS },
  ot_persona: {
    ver: TODOS,
    crear: TODOS,
    editar: [ADMIN, INSPECTOR, GERENTE],
    cerrar: [ADMIN], // por confirmar
  },
  // RF-DP: dashboard de OT Personas; hoy lo ven los mismos roles que ven OT Personas (pregunta 34)
  dashboard_persona: { ver: TODOS },
  inscripcion: {
    // por confirmar
    ver: [ADMIN, INSPECTOR, GERENTE],
    crear: [ADMIN, INSPECTOR],
    editar: [ADMIN],
  },
  factura: {
    ver: [GERENTE, CONTADOR],
    crear: [CONTADOR],
    editar: [CONTADOR],
  },
  // RF-DF: dashboard de Facturación; hoy solo el Contador (pregunta 42)
  dashboard_factura: { ver: [CONTADOR] },
  // Seguimiento facturación (hoja del Gerente): por ahora solo el Contador
  seguimiento_factura: { ver: [CONTADOR] },
  compra: {
    ver: [CONTADOR],
    crear: [CONTADOR],
    editar: [CONTADOR],
  },
  empresa: {
    ver: [ADMIN, GERENTE, CONTADOR],
    crear: [ADMIN],
    editar: [ADMIN],
  },
  curso: {
    ver: [ADMIN],
    crear: [ADMIN],
    editar: [ADMIN],
  },
  reporte: {
    ver: [GERENTE, CONTADOR],
  },
  // Libro de Reclamaciones: el registro es público (web-corporativa); aquí, la consulta y la respuesta
  reclamacion: {
    ver: TODOS,
    editar: [ADMIN, CONTADOR], // registrar o corregir la respuesta del proveedor
  },
  usuario: {}, // RF-36: solo el superadmin gestiona usuarios (decidido; se puede abrir al admin aquí)
};

export const PERMISOS_CAMPOS: Partial<
  Record<Modulo, Record<string, Partial<Record<AccionCampo, Role[]>>>>
> = {
  ot_persona: {
    costoSoles: { ver: [ADMIN, GERENTE, CONTADOR], editar: [CONTADOR] },
    costoDolares: { ver: [ADMIN, GERENTE, CONTADOR], editar: [CONTADOR] },
    tipoCambio: { ver: [ADMIN, GERENTE, CONTADOR], editar: [] },
    // RF-18: certificado de la persona (PDF o imagen); todos los que ven la OT lo pueden ver
    certificado: { editar: [ADMIN, INSPECTOR] },
  },
  ot_equipo: {
    certificadoPdf: { editar: [ADMIN, INSPECTOR] },
    informeFinalPdf: { editar: [ADMIN, INSPECTOR] },
    informeCampoPdf: { editar: [ADMIN, INSPECTOR] },
    fotos: { editar: [ADMIN, INSPECTOR] },
  },
  factura: {
    numeroServicio: { ver: [GERENTE, CONTADOR], editar: [CONTADOR] },
    numeroCotizacion: { ver: [GERENTE, CONTADOR], editar: [CONTADOR] },
  },
};
