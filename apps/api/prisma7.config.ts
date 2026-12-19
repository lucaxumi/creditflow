import { defineConfig } from 'prisma/config';

// Generation and schema validation need no connection. Migration deploy
// requires an explicit DATABASE_URL (owner role in the isolated migrate job).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['DATABASE_URL'] },
});
