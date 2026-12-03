import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
// `cookies()` from next/headers only works inside a real Next.js request
// scope, so it is mocked. NextResponse is the real implementation.
const cookieStore = vi.hoisted(() => ({
    set: vi.fn(),
}));
const cookiesMock = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({
    cookies: cookiesMock,
}));

import { POST } from './route';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function jsonRequest(body: unknown): Request {
    return new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

function rawRequest(rawBody: string): Request {
    return new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
    });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('POST /api/auth/session (set auth-token cookie)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cookiesMock.mockResolvedValue(cookieStore);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    describe('success', () => {
        it('returns 200 with a success message', async () => {
            const res = await POST(jsonRequest({ token: 'abc123' }));

            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ message: 'Session created successfully' });
        });

        it('stores the token in the "auth-token" cookie', async () => {
            await POST(jsonRequest({ token: 'abc123' }));

            expect(cookieStore.set).toHaveBeenCalledTimes(1);
            const [name, value] = cookieStore.set.mock.calls[0];
            expect(name).toBe('auth-token');
            expect(value).toBe('abc123');
        });

        it('sets the cookie as httpOnly, sameSite=lax, path=/ and a 7-day maxAge', async () => {
            await POST(jsonRequest({ token: 'abc123' }));

            const [, , options] = cookieStore.set.mock.calls[0];
            expect(options).toMatchObject({
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7,
            });
            expect(options.maxAge).toBe(604800);
        });

        it('stores long, JWT-shaped tokens unchanged', async () => {
            const jwt =
                'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

            await POST(jsonRequest({ token: jwt }));

            expect(cookieStore.set.mock.calls[0][1]).toBe(jwt);
        });

        it('ignores unrelated fields in the request body', async () => {
            const res = await POST(jsonRequest({ token: 'abc123', role: 'admin', extra: 1 }));

            expect(res.status).toBe(200);
            expect(cookieStore.set).toHaveBeenCalledTimes(1);
            expect(cookieStore.set.mock.calls[0][1]).toBe('abc123');
        });

        it('does not put the token in the response body', async () => {
            const res = await POST(jsonRequest({ token: 'super-secret-token' }));

            expect(JSON.stringify(await res.json())).not.toContain('super-secret-token');
        });
    });

    describe('secure flag depends on NODE_ENV', () => {
        it('is true in production', async () => {
            vi.stubEnv('NODE_ENV', 'production');

            await POST(jsonRequest({ token: 'abc123' }));

            expect(cookieStore.set.mock.calls[0][2].secure).toBe(true);
        });

        it.each(['development', 'test'])('is false in %s', async (env) => {
            vi.stubEnv('NODE_ENV', env);

            await POST(jsonRequest({ token: 'abc123' }));

            expect(cookieStore.set.mock.calls[0][2].secure).toBe(false);
        });
    });

    describe('validation (400)', () => {
        it.each([
            ['missing token', {}],
            ['empty string token', { token: '' }],
            ['null token', { token: null }],
            ['zero token', { token: 0 }],
            ['false token', { token: false }],
        ])('returns 400 for %s', async (_label, body) => {
            const res = await POST(jsonRequest(body));

            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: 'Token is required' });
        });

        it('does not touch cookies when the token is missing', async () => {
            await POST(jsonRequest({}));

            expect(cookiesMock).not.toHaveBeenCalled();
            expect(cookieStore.set).not.toHaveBeenCalled();
        });
    });

    describe('error handling (500)', () => {
        it('returns 500 for a malformed JSON body', async () => {
            const res = await POST(rawRequest('{not valid json'));

            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({ error: 'Internal Server Error' });
        });

        it('returns 500 for an empty body', async () => {
            const res = await POST(rawRequest(''));

            expect(res.status).toBe(500);
        });

        it('returns 500 when the JSON body is literally null', async () => {
            // Destructuring `null` throws a TypeError, which the catch turns into a 500.
            const res = await POST(rawRequest('null'));

            expect(res.status).toBe(500);
        });

        it('returns 500 when cookies() rejects', async () => {
            cookiesMock.mockRejectedValue(new Error('no request scope'));

            const res = await POST(jsonRequest({ token: 'abc123' }));

            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({ error: 'Internal Server Error' });
        });

        it('returns 500 when setting the cookie throws', async () => {
            cookieStore.set.mockImplementationOnce(() => {
                throw new Error('headers already sent');
            });

            const res = await POST(jsonRequest({ token: 'abc123' }));

            expect(res.status).toBe(500);
        });

        it('does not leak internal error details in the response', async () => {
            cookiesMock.mockRejectedValue(new Error('db password is hunter2'));

            const res = await POST(jsonRequest({ token: 'abc123' }));

            expect(JSON.stringify(await res.json())).not.toContain('hunter2');
        });
    });

    describe('current behavior worth knowing about', () => {
        // Characterization tests: they pin what the route does today.
        // If you tighten validation later, update or remove them.

        it('accepts any truthy non-string token without validating its type', async () => {
            const res = await POST(jsonRequest({ token: { nested: 'object' } }));

            expect(res.status).toBe(200);
            expect(cookieStore.set.mock.calls[0][1]).toEqual({ nested: 'object' });
        });

        it('accepts a whitespace-only token', async () => {
            const res = await POST(jsonRequest({ token: '   ' }));

            expect(res.status).toBe(200);
        });

        it('reports a malformed body as 500 rather than 400', async () => {
            const res = await POST(rawRequest('{oops'));

            expect(res.status).toBe(500);
        });

        it.todo('verifies the token (signature/expiry) before creating the session');
        it.todo('rejects non-string tokens with a 400');
    });
});