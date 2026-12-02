export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Event Ticketing API',
    version: '2.0.0',
    description: 'Event Ticketing API. Mock payment does not use card details.',
  },
  servers: [{ url: 'http://localhost:3000' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      EventInput: {
        type: 'object',
        required: ['title', 'city', 'venue', 'date'],
        properties: {
          title: { type: 'string', example: 'Lagos Tech Meetup' },
          city: { type: 'string', example: 'Lagos' },
          venue: { type: 'string', example: 'Civic Centre' },
          date: { type: 'string', format: 'date-time', example: '2026-12-05T17:00:00Z' },
        },
      },
      TierInput: {
        type: 'object',
        required: ['name', 'priceCents', 'capacity'],
        properties: {
          name: { type: 'string', example: 'General' },
          priceCents: { type: 'integer', minimum: 0, example: 2500 },
          capacity: { type: 'integer', minimum: 1, example: 100 },
        },
      },
      BookingInput: {
        type: 'object',
        required: ['eventId', 'tierId', 'quantity'],
        properties: {
          eventId: { type: 'string' },
          tierId: { type: 'string' },
          quantity: { type: 'integer', minimum: 1, maximum: 10, example: 2 },
        },
      },
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
  },
  paths: {
    '/api/auth/signup': {
      post: {
        summary: 'Create an attendee, organizer, or staff account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  role: { type: 'string', enum: ['attendee', 'organizer', 'staff'] },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Account created and signed in' }, 409: { description: 'Email already registered' } },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Log in and receive a signed token',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'] } } },
        },
        responses: { 200: { description: 'Signed in' }, 401: { description: 'Invalid credentials' } },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Get the current account',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Current user, without password data' } },
      },
    },
    '/api/organizer/events': {
      get: {
        summary: 'List events owned by the current organizer',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Organizer events' } },
      },
    },
    '/api/events': {
      get: {
        summary: 'Search published events',
        parameters: [
          { in: 'query', name: 'q', schema: { type: 'string' } },
          { in: 'query', name: 'city', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'to', schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'maxPriceCents', schema: { type: 'integer', minimum: 0 } },
          { in: 'query', name: 'onlyAvailable', schema: { type: 'boolean' } },
          {
            in: 'query',
            name: 'sort',
            schema: { type: 'string', enum: ['date', 'price', 'availability'], default: 'date' },
          },
        ],
        responses: {
          200: {
            description: 'Matching published events',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
      post: {
        summary: 'Create an event',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EventInput' } } },
        },
        responses: {
          201: { description: 'Event created' },
          400: {
            description: 'Invalid event',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/events/{id}': {
      get: {
        summary: 'Get an event',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Event details' } },
      },
    },
    '/api/events/{id}/tiers': {
      post: {
        summary: 'Add a ticket tier',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/TierInput' } } },
        },
        responses: { 201: { description: 'Ticket tier created' } },
      },
    },
    '/api/events/{id}/publish': {
      post: {
        summary: 'Publish an event',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Event published' } },
      },
    },
    '/api/events/{id}/unpublish': {
      post: {
        summary: 'Unpublish an event',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Event unpublished' } },
      },
    },
    '/api/bookings': {
      get: {
        summary: 'List bookings owned by the current attendee',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'The current attendee bookings' } },
      },
      post: {
        summary: 'Book tickets',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/BookingInput' } } },
        },
        responses: { 201: { description: 'Booking created' } },
      },
    },
    '/api/bookings/{reference}': {
      get: {
        summary: 'Get a booking',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'reference', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Booking details' } },
      },
    },
    '/api/bookings/{reference}/ticket-token': {
      get: {
        summary: 'Get a signed check-in token for an owned paid booking',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'reference', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Signed ticket token containing only a booking reference and issued-at time',
            content: { 'application/json': { schema: { type: 'object', required: ['ticketToken'] } } },
          },
          409: { description: 'Booking is not paid' },
        },
      },
    },
    '/api/bookings/{reference}/pay': {
      post: {
        summary: 'Pay for a booking with the mock gateway',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'reference', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { decline: { type: 'boolean', default: false } },
                description: 'Set decline to true to simulate a declined payment; do not send card details.',
              },
            },
          },
        },
        responses: {
          200: { description: 'Payment succeeded' },
          402: { description: 'Mock payment declined' },
        },
      },
    },
    '/api/bookings/{reference}/cancel': {
      post: {
        summary: 'Cancel a booking and issue the policy refund',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'reference', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Booking cancelled and seats released' } },
      },
    },
    '/api/bookings/{reference}/cancellation-quote': {
      get: {
        summary: 'Preview the refund before cancelling a paid booking',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'reference', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Refund amount in whole cents' } },
      },
    },
    '/api/waitlist': {
      get: {
        summary: 'List the current attendee waitlist entries and offers',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Waitlist entries for the current attendee' } },
      },
      post: {
        summary: 'Join a sold-out ticket tier waitlist',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['eventId', 'tierId', 'quantity'],
                properties: {
                  eventId: { type: 'string' },
                  tierId: { type: 'string' },
                  quantity: { type: 'integer', minimum: 1, maximum: 10 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Waitlist entry created' },
          409: { description: 'Tier is not sold out or the attendee is already waiting' },
        },
      },
    },
    '/api/waitlist/{id}/accept': {
      post: {
        summary: 'Accept a timed waitlist offer and create a pending booking',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Offer accepted; pay the returned pending booking' },
          409: { description: 'Offer expired or is no longer active' },
        },
      },
    },
    '/api/checkin': {
      post: {
        summary: 'Check in a paid ticket at its event',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['ticketToken', 'eventId'],
                properties: {
                  ticketToken: { type: 'string' },
                  eventId: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Ticket checked in' },
          403: { description: 'Staff role required' },
          409: { description: 'Wrong event or ticket already checked in' },
        },
      },
    },
  },
};
