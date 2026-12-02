import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import sharp from 'sharp';
import { buscarContenidoActivo, RevisionArchivosService } from './revision-archivos.service.js';

const PDF = { mime: 'application/pdf', ext: 'pdf', esImagen: false };
const JPG = { mime: 'image/jpeg', ext: 'jpg', esImagen: true };
const PNG = { mime: 'image/png', ext: 'png', esImagen: true };

/** Simula la salida de `qpdf --json=2 --json-key=qpdf` con los objetos dados. */
const qpdfJson = (objetos: Record<string, unknown>) => ({ qpdf: [{ jsonversion: 2 }, objetos] });

describe('buscarContenidoActivo', () => {
  it('acepta un PDF normal, con enlaces y con "abrir en la página 1"', () => {
    const json = qpdfJson({
      'obj:1 0 R': { value: { '/Type': '/Catalog', '/OpenAction': ['3 0 R', '/Fit'] } },
      'obj:2 0 R': { value: { '/Type': '/Annot', '/Subtype': '/Link', '/A': { '/S': '/URI', '/URI': 'u:https://x' } } },
      'obj:3 0 R': { stream: { dict: { '/Length': 10, '/Filter': '/FlateDecode' } } },
    });
    expect(buscarContenidoActivo(json)).toBeNull();
  });

  it('rechaza JavaScript, programas, adjuntos y multimedia', () => {
    const casos: Record<string, unknown>[] = [
      { '/S': '/JavaScript', '/JS': 'u:app.alert(1)' },
      { '/Names': { '/JavaScript': '5 0 R' } },
      { '/S': '/Launch', '/F': 'u:cmd.exe' },
      { '/S': '/SubmitForm' },
      { '/Names': { '/EmbeddedFiles': '5 0 R' } },
      { '/Type': '/Filespec', '/EF': { '/F': '6 0 R' } },
      { '/Type': '/Annot', '/Subtype': '/FileAttachment' },
      { '/AcroForm': { '/XFA': '7 0 R' } },
      { '/Type': '/Annot', '/Subtype': '/RichMedia' },
    ];
    for (const valor of casos) {
      expect(buscarContenidoActivo(qpdfJson({ 'obj:1 0 R': { value: valor } })), JSON.stringify(valor)).not.toBeNull();
    }
  });

  it('encuentra el contenido activo aunque esté dentro de arreglos o en el diccionario de un stream', () => {
    const anidado = qpdfJson({ 'obj:1 0 R': { value: { '/Kids': [[{ '/AA': { '/O': { '/S': '/JavaScript' } } }]] } } });
    expect(buscarContenidoActivo(anidado)).toBe('acción /JavaScript');
    const stream = qpdfJson({ 'obj:1 0 R': { stream: { dict: { '/Type': '/EmbeddedFile' } } } });
    expect(buscarContenidoActivo(stream)).toBe('tipo /EmbeddedFile');
  });

  it('no confunde un texto con un nombre de PDF', () => {
    // "u:/JavaScript" es un texto escrito en el documento, no una acción
    const json = qpdfJson({ 'obj:1 0 R': { value: { '/Title': 'u:/JavaScript', '/S': 'u:/Launch' } } });
    expect(buscarContenidoActivo(json)).toBeNull();
  });

  it('una respuesta sin objetos cuenta como problema', () => {
    expect(buscarContenidoActivo({})).not.toBeNull();
  });
});

/** PDF mínimo de una página con xref correcto. `catalogo`: claves extra del catálogo; `extra`: objetos 6, 7, ... */
function crearPdf(catalogo = '', extra: string[] = []) {
  const contenido = 'BT /F1 12 Tf 20 100 Td (Certificado) Tj ET';
  const objetos = [
    `<< /Type /Catalog /Pages 2 0 R ${catalogo} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...extra,
  ];
  let pdf = '%PDF-1.7\n';
  const posiciones = objetos.map((o, i) => {
    const pos = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return pos;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// QPDF_PATH puede venir de .env (en Windows qpdf no suele estar en el PATH)
try {
  process.loadEnvFile();
} catch {
  /* sin .env */
}
const QPDF = process.env.QPDF_PATH || 'qpdf';
const hayQpdf = (() => {
  try {
    execFileSync(QPDF, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hayQpdf)('RevisionArchivosService con PDF reales (necesita qpdf)', () => {
  let service: RevisionArchivosService;
  let dir: string;
  beforeAll(() => {
    process.env.QPDF_PATH = QPDF;
    service = new RevisionArchivosService();
    dir = mkdtempSync(join(tmpdir(), 'revision-pdf-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** Pasa el PDF por qpdf para guardar los objetos comprimidos en un object stream. */
  const comprimir = (pdf: Buffer) => {
    const entrada = join(dir, 'entrada.pdf');
    const salida = join(dir, 'salida.pdf');
    writeFileSync(entrada, pdf);
    execFileSync(QPDF, ['--object-streams=generate', '--compress-streams=y', entrada, salida]);
    return readFileSync(salida);
  };

  it('acepta un PDF normal y lo devuelve sin cambios', async () => {
    const pdf = crearPdf('/OpenAction [3 0 R /Fit]');
    await expect(service.revisar(pdf, PDF)).resolves.toBe(pdf);
  });

  it('rechaza JavaScript que se ejecuta al abrir', async () => {
    const pdf = crearPdf('/OpenAction 6 0 R', ['<< /S /JavaScript /JS (app.alert(1)) >>']);
    await expect(service.revisar(pdf, PDF)).rejects.toThrow(/JavaScript/);
  });

  it('rechaza JavaScript escondido con códigos hex en los nombres', async () => {
    const pdf = crearPdf('/OpenAction 6 0 R', ['<< /S /J#61vaScript /J#53 (app.alert(1)) >>']);
    await expect(service.revisar(pdf, PDF)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza JavaScript comprimido dentro de un object stream (invisible en los bytes)', async () => {
    const pdf = comprimir(crearPdf('/OpenAction 6 0 R', ['<< /S /JavaScript /JS (app.alert(1)) >>']));
    expect(pdf.includes('JavaScript')).toBe(false);
    await expect(service.revisar(pdf, PDF)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un programa adjunto', async () => {
    const pdf = crearPdf('/Names << /EmbeddedFiles 6 0 R >>', [
      '<< /Names [(a.exe) 7 0 R] >>',
      '<< /Type /Filespec /F (a.exe) /EF << /F 8 0 R >> >>',
      '<< /Type /EmbeddedFile /Length 2 >>\nstream\nMZ\nendstream',
    ]);
    await expect(service.revisar(pdf, PDF)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un archivo que solo empieza como PDF', async () => {
    const falso = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('MZ'), Buffer.alloc(500)]);
    await expect(service.revisar(falso, PDF)).rejects.toThrow(/dañado/);
  });

  it('si qpdf no está instalado, rechaza la subida (no la deja pasar)', async () => {
    process.env.QPDF_PATH = join(dir, 'no-existe-qpdf');
    const sinQpdf = new RevisionArchivosService();
    process.env.QPDF_PATH = QPDF;
    await expect(sinQpdf.revisar(crearPdf(), PDF)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('RevisionArchivosService con imágenes', () => {
  const service = new RevisionArchivosService();
  const basura = Buffer.from('<script>alert(1)</script>MZ-programa-escondido');

  it('vuelve a codificar un JPG: quita metadatos y lo que venga pegado al final', async () => {
    const original = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#0b2a5b' } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: 'dato-escondido' } } })
      .toBuffer();
    const limpio = await service.revisar(Buffer.concat([original, basura]), JPG);

    expect(limpio.includes('dato-escondido')).toBe(false);
    expect(limpio.includes('<script>')).toBe(false);
    const meta = await sharp(limpio).metadata();
    expect([meta.format, meta.width, meta.height, meta.exif]).toEqual(['jpeg', 40, 30, undefined]);
  });

  it('respeta la orientación de la foto del celular al quitar los metadatos', async () => {
    // Foto guardada de 40×30 con la marca "girar 90°": se ve de 30×40
    const original = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#fff' } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const meta = await sharp(await service.revisar(original, JPG)).metadata();
    expect([meta.width, meta.height, meta.orientation]).toEqual([30, 40, undefined]);
  });

  it('vuelve a codificar un PNG sin lo que venga pegado al final', async () => {
    const original = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#000' } })
      .png()
      .toBuffer();
    const limpio = await service.revisar(Buffer.concat([original, basura]), PNG);
    expect(limpio.includes('<script>')).toBe(false);
    expect((await sharp(limpio).metadata()).format).toBe('png');
  });

  it('rechaza una imagen dañada', async () => {
    const danada = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
    await expect(service.revisar(danada, JPG)).rejects.toThrow(/dañada/);
  });

  it('rechaza una imagen que dice medir 50 000 × 50 000 píxeles (bomba de descompresión)', async () => {
    const bloque = (tipo: string, datos: Buffer) => {
      const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
      const largo = Buffer.alloc(4);
      largo.writeUInt32BE(datos.length);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(cuerpo));
      return Buffer.concat([largo, cuerpo, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(50_000, 0);
    ihdr.writeUInt32BE(50_000, 4);
    ihdr.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
    const bomba = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      bloque('IHDR', ihdr),
      bloque('IEND', Buffer.alloc(0)),
    ]);
    await expect(service.revisar(bomba, PNG)).rejects.toBeInstanceOf(BadRequestException);
  });
});
