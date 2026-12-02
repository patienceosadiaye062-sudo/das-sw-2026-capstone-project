import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createApp } from './http/app.js';
import { getConfig } from './config.js';
import { createMaintenanceJob } from './jobs/maintenance.js';
import { systemClock } from './lib/clock.js';
import { SQLiteRepository } from './repositories/sqlite.js';
import { ensureSampleEvents } from './services/sampleEvents.js';
import { createWaitlistService } from './services/waitlistService.js';

const MAINTENANCE_INTERVAL_MS = 15 * 1000;

function requireSecrets(tokenSecret, ticketTokenSecret) {
  if (typeof tokenSecret !== 'string' || Buffer.byteLength(tokenSecret) < 32) {
    throw new Error('Set TOKEN_SECRET to a random value of at least 32 bytes before starting the server.');
  }
  if (typeof ticketTokenSecret !== 'string' || Buffer.byteLength(ticketTokenSecret) < 32) {
    throw new Error('Set TICKET_TOKEN_SECRET to a random value of at least 32 bytes before starting the server.');
  }
  if (ticketTokenSecret === tokenSecret) {
    throw new Error('TICKET_TOKEN_SECRET must be different from TOKEN_SECRET.');
  }
  return { tokenSecret, ticketTokenSecret };
}

export function startServer({
  port = getConfig().port,
  host = '0.0.0.0',
  repository,
  tokenSecret = process.env.TOKEN_SECRET,
  ticketTokenSecret = process.env.TICKET_TOKEN_SECRET,
  clock = systemClock,
} = {}) {
  const secrets = requireSecrets(tokenSecret, ticketTokenSecret);
  const activeRepository = repository ?? new SQLiteRepository();
  const server = createApp({
    repository: activeRepository,
    tokenSecret: secrets.tokenSecret,
    ticketTokenSecret: secrets.ticketTokenSecret,
    clock,
  });
  const maintenance = createMaintenanceJob({
    repository: activeRepository,
    waitlistService: createWaitlistService(activeRepository, { clock }),
    clock,
  });
  const runMaintenance = () => {
    maintenance.run().catch((error) => console.error('Maintenance job failed.', error));
  };
  const timer = setInterval(runMaintenance, MAINTENANCE_INTERVAL_MS);
  timer.unref();
  server.once('close', () => {
    clearInterval(timer);
    activeRepository.close?.();
  });
  runMaintenance();
  server.listen(port, host, () => {
    console.log(`Ticketing server listening on http://${host}:${server.address().port}`);
  });
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const secrets = requireSecrets(process.env.TOKEN_SECRET, process.env.TICKET_TOKEN_SECRET);
  const repository = new SQLiteRepository();
  try {
    await ensureSampleEvents(repository);
    startServer({ repository, ...secrets });
  } catch (error) {
    repository.close();
    throw error;
  }
}
