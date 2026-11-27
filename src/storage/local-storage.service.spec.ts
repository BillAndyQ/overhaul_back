import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';

describe('LocalStorageService', () => {
  let dir: string;
  let storage: import('./local-storage.service.js').LocalStorageService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'oversite-storage-'));
    process.env.UPLOADS_DIR = dir;
    const { LocalStorageService } = await import('./local-storage.service.js');
    storage = new LocalStorageService();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    delete process.env.UPLOADS_DIR;
  });

  it('guarda, lee y elimina un archivo', async () => {
    await storage.save('ot/OM-1/a.pdf', Buffer.from('hola'));
    expect(await text((await storage.read('ot/OM-1/a.pdf'))!)).toBe('hola');

    await storage.delete('ot/OM-1/a.pdf');
    expect(await storage.read('ot/OM-1/a.pdf')).toBeNull();
  });

  it('no sobrescribe un archivo existente', async () => {
    await storage.save('x.pdf', Buffer.from('1'));
    await expect(storage.save('x.pdf', Buffer.from('2'))).rejects.toThrow();
  });

  it('impide salir de la carpeta con ../', async () => {
    await expect(storage.save('../fuera.pdf', Buffer.from('x'))).rejects.toThrow('no válida');
    await expect(storage.read('../../etc/passwd')).rejects.toThrow('no válida');
  });

  it('eliminar algo inexistente no falla', async () => {
    await expect(storage.delete('no-existe.pdf')).resolves.toBeUndefined();
  });
});
