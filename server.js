// Vercel detects Express only in a root entry file that imports express itself.
import 'express';
import { app, ensureSchemaAndAdmin, pool } from './server/index.js';

const port = Number(process.env.PORT || 10000);
await ensureSchemaAndAdmin();
app.listen(port, '0.0.0.0', () => console.log(`HealthCRM API listening on port ${port}`));

process.on('SIGTERM', async () => {
  await pool.end();
  process.exit(0);
});
