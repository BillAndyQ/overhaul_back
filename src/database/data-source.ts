import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';

// Carga .env (Node >= 20.12) sin dependencias extra. Si no existe, se usan las
// variables del entorno (útil en Docker / producción).
try {
  process.loadEnvFile();
} catch {
  /* sin .env */
}

// Este archivo se ejecuta compilado desde dist/database/, así que los globs
// apuntan a los .js generados por `nest build`.
const distRoot = join(import.meta.dirname, '..');

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.POSTGRES_USER ?? 'postgres',
  password: process.env.POSTGRES_PASSWORD ?? 'postgres',
  database: process.env.POSTGRES_DB ?? 'mi_db',
  entities: [join(distRoot, '**', '*.entity.js')],
  migrations: [join(distRoot, 'database', 'migrations', '*.js')],
  synchronize: false, // el esquema lo controlan las migraciones
  migrationsRun: false,
};

// Export default que usa el CLI de TypeORM (-d dist/database/data-source.js)
export default new DataSource(dataSourceOptions);
