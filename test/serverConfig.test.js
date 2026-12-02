import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/http/app.js';
import { startServer } from '../src/server.js';

const TOKEN_SECRET = 'login-secret-with-more-than-thirty-two-bytes';
const TICKET_SECRET = 'ticket-secret-with-more-than-thirty-two-bytes';

test('server requires separate login and ticket-signing secrets', () => {
  assert.throws(() => startServer({
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: 'short',
  }), /TICKET_TOKEN_SECRET/);

  assert.throws(() => startServer({
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: TOKEN_SECRET,
  }), /must be different/);

  assert.throws(() => createApp({
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: TOKEN_SECRET,
  }), /must be different/);

  assert.doesNotThrow(() => createApp({
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: TICKET_SECRET,
  }));
});
