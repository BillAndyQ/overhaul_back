/**
 * Crea (o actualiza la contraseña de) la cuenta superadmin.
 * Uso: definir SUPERADMIN_USERNAME y SUPERADMIN_PASSWORD en .env y ejecutar
 *   npm run seed:superadmin
 */
import bcrypt from 'bcrypt';
import { SALT_ROUNDS } from '../../auth/auth.service.js';
import { User } from '../../auth/entities/user.entity.js';
import { Role } from '../../auth/enums/role.enum.js';
import dataSource from '../data-source.js';

const username = process.env.SUPERADMIN_USERNAME;
const password = process.env.SUPERADMIN_PASSWORD;

if (!username || !password || password.length < 8) {
  console.error('Defina SUPERADMIN_USERNAME y SUPERADMIN_PASSWORD (mínimo 8 caracteres) en .env');
  process.exit(1);
}

await dataSource.initialize();
try {
  const repo = dataSource.getRepository(User);
  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  const existing = await repo.findOneBy({ username });

  if (existing) {
    // versionSesion + 1: las sesiones abiertas con la contraseña anterior dejan de valer
    await repo.update(existing.id, {
      password: hash,
      role: Role.SUPERADMIN,
      activo: true,
      versionSesion: existing.versionSesion + 1,
    });
    console.log(`Superadmin "${username}" actualizado`);
  } else {
    await repo.save(repo.create({ username, password: hash, role: Role.SUPERADMIN }));
    console.log(`Superadmin "${username}" creado`);
  }
} finally {
  await dataSource.destroy();
}
