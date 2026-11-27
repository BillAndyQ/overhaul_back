export enum TipoOt {
  EQUIPOS = 'equipos',
  PERSONAS = 'personas',
}

export enum EstadoOt {
  ABIERTA = 'abierta',
  CERRADA = 'cerrada',
}

export enum Certificadora {
  OVERHAUL = 'OVERHAUL',
  PREXA = 'PREXA',
}

/** RF-11: archivos de cada equipo. Los tres PDF son únicos por equipo; las fotos, varias. */
export enum TipoArchivo {
  CERTIFICADO = 'certificado',
  INFORME_FINAL = 'informe_final',
  INFORME_CAMPO = 'informe_campo',
  FOTO = 'foto',
}

export enum TipoServicio {
  NDT = 'NDT',
  IZAJE = 'IZAJE',
  MANTENIMIENTO_INDUSTRIAL = 'MANTENIMIENTO_INDUSTRIAL',
  FARADAY = 'FARADAY',
  METROLOGIA = 'METROLOGIA',
  CALCULO_ESTRUCTURAL = 'CALCULO_ESTRUCTURAL',
}

/** RF-15: modalidad del curso en OT Personas. */
export enum Modalidad {
  PRESENCIAL = 'presencial',
  VIRTUAL = 'virtual',
}

/** RF-18: archivos de cada persona. Hoy solo el certificado (PDF o imagen), uno por persona. */
export enum TipoArchivoPersona {
  CERTIFICADO = 'certificado',
}
