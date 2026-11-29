import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  type ValidationOptions,
} from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { hoyLima } from '../numero-hoja.js';
import {
  DEPARTAMENTOS,
  PROVEEDORES,
  TIPOS_CONSUMO,
  TIPOS_DOCUMENTO,
  TIPOS_RECLAMO,
  type Proveedor,
  type TipoConsumo,
  type TipoDocumento,
  type TipoReclamo,
} from '../reclamacion.enums.js';

/** Mismas reglas que `ReclamoCrearSchema` de web-corporativa. */
const DOCUMENTO = /^[A-Za-z0-9-]{6,20}$/;
const MENSAJE_OPCION = 'Selecciona una opción';
const MENSAJE_DOCUMENTO = 'Ingresa un número de documento válido';

/** Fecha AAAA-MM-DD real (no 2026-02-30) y no posterior a hoy en hora de Lima. */
function FechaPasadaValida(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'fechaPasadaValida',
      validator: {
        validate: (valor: unknown) => {
          if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor))
            return false;
          const fecha = new Date(`${valor}T00:00:00Z`);
          return (
            !Number.isNaN(fecha.getTime()) &&
            fecha.toISOString().startsWith(valor) &&
            valor <= hoyLima()
          );
        },
      },
    },
    options,
  );
}

const texto = (campo: string, max: number) => [
  Trim(),
  IsString({ message: `Ingresa ${campo}` }),
  IsNotEmpty({ message: `Ingresa ${campo}` }),
  MaxLength(max, { message: `Máximo ${max} caracteres` }),
];

/** Decora una propiedad con varios decoradores a la vez. */
const aplicar =
  (...decoradores: PropertyDecorator[]): PropertyDecorator =>
  (target, key) => {
    for (const d of decoradores) d(target, key);
  };

/** RF-REC-001 a RF-REC-011: hoja de reclamación enviada desde el formulario público. */
export class CreateReclamacionDto {
  /**
   * Empresa dueña del Libro. La envía el servidor de la web de cada empresa (no el navegador);
   * si no llega, OVERHAUL (web-corporativa no la envía).
   */
  @IsOptional()
  @IsIn(PROVEEDORES, { message: 'Proveedor no válido (OVERHAUL o PREXA)' })
  proveedor?: Proveedor;

  // 1. Identificación del consumidor
  @aplicar(...texto('tus nombres', 100))
  nombres: string;

  @aplicar(...texto('tus apellidos', 100))
  apellidos: string;

  @IsIn(TIPOS_DOCUMENTO, { message: MENSAJE_OPCION })
  tipoDocumento: TipoDocumento;

  @Trim()
  @IsString({ message: MENSAJE_DOCUMENTO })
  @Matches(DOCUMENTO, { message: MENSAJE_DOCUMENTO })
  numeroDocumento: string;

  @Trim()
  @IsString({ message: 'Ingresa un celular válido de 9 dígitos' })
  @Matches(/^9\d{8}$/, { message: 'Ingresa un celular válido de 9 dígitos' })
  celular: string;

  @Trim()
  @IsEmail({}, { message: 'Ingresa un correo válido' })
  @MaxLength(255, { message: 'Máximo 255 caracteres' })
  correo: string;

  @IsIn(DEPARTAMENTOS, { message: MENSAJE_OPCION })
  departamento: string;

  @aplicar(...texto('la provincia', 100))
  provincia: string;

  @aplicar(...texto('el distrito', 100))
  distrito: string;

  @aplicar(...texto('la dirección', 200))
  direccion: string;

  @aplicar(...texto('una referencia', 200))
  referencia: string;

  @IsBoolean({ message: 'Indica si es menor de edad' })
  menorEdad: boolean;

  /** RF-REC-005: obligatorio solo si es menor de edad; si no, se ignora. */
  @ValidateIf((o: CreateReclamacionDto) => o.menorEdad === true)
  @aplicar(...texto('el nombre del apoderado', 150))
  apoderadoNombre?: string;

  @ValidateIf((o: CreateReclamacionDto) => o.menorEdad === true)
  @Trim()
  @IsString({ message: MENSAJE_DOCUMENTO })
  @Matches(DOCUMENTO, { message: MENSAJE_DOCUMENTO })
  apoderadoDocumento?: string;

  // 2. Bien contratado
  @IsIn(TIPOS_CONSUMO, { message: MENSAJE_OPCION })
  tipoConsumo: TipoConsumo;

  /** CL-06: opcional; vacío = sin número de pedido. */
  @ValidateIf((o: CreateReclamacionDto) => Boolean(o.numeroPedido))
  @aplicar(...texto('el número de pedido', 50))
  numeroPedido?: string | null;

  @FechaPasadaValida({
    message: 'Ingresa una fecha del incidente válida que no sea futura',
  })
  fechaIncidente: string;

  /** CL-06: opcional. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'Ingresa un monto válido (ej. 150.00)' },
  )
  @Min(0, { message: 'El monto no puede ser negativo' })
  @Max(9_999_999_999.99, { message: 'El monto es demasiado alto' })
  monto?: number | null;

  @aplicar(...texto('la descripción', 1000))
  descripcionBien: string;

  // 3. Detalle de la reclamación
  @IsIn(TIPOS_RECLAMO, { message: MENSAJE_OPCION })
  tipoReclamo: TipoReclamo;

  @aplicar(...texto('el detalle', 3000))
  detalle: string;

  @aplicar(...texto('tu pedido', 2000))
  pedido: string;

  /** RF-REC-011 */
  @Equals(true, { message: 'Debes aceptar los términos para continuar' })
  conformidad: boolean;

  /** CL-02: consentimiento para tratar los datos según la política de privacidad (Ley 29733). */
  @Equals(true, {
    message: 'Debes aceptar la Política de Privacidad para continuar',
  })
  aceptaPrivacidad: boolean;

  /** Versión de la política que se mostró al aceptar (fecha AAAA-MM-DD). */
  @IsString({ message: 'Falta la versión de la Política de Privacidad' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Falta la versión de la Política de Privacidad',
  })
  versionPoliticaPrivacidad: string;

  /** CL-03: opcional; si no llega, no autoriza. */
  @IsOptional()
  @IsBoolean({ message: 'Indica si autorizas la encuesta de satisfacción' })
  autorizaEncuesta?: boolean;

  /** Token de Cloudflare Turnstile que entrega el widget del formulario. */
  @IsString({ message: 'Completa la verificación de seguridad' })
  @IsNotEmpty({ message: 'Completa la verificación de seguridad' })
  @MaxLength(2048)
  captchaToken: string;
}
