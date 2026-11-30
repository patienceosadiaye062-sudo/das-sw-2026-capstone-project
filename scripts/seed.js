import { SQLiteRepository } from '../src/repositories/sqlite.js';
import { ensureSampleEvents } from '../src/services/sampleEvents.js';

const repository = new SQLiteRepository();

try {
  const added = await ensureSampleEvents(repository);
  console.log(`Sample events ready (${added} added).`);
} finally {
  repository.close();
}