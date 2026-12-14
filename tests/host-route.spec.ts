/**
 * The host registration seam: DSH 0.3.0 defaults `webServer.register` auth to
 * `required`, so the management route must declare its policy explicitly.
 *
 * These tests mount `registerHttp` on a recording fake and call the captured
 * handler directly; no socket is opened and no runtime state is read.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it } from 'vitest'
import { registerHttp } from '../src/app/http.ts'
import type { Runtime } from '../src/app/runtime.ts'
import { API_PREFIX } from '../src/shared/api.ts'

interface Mounted {
  readonly route: WebRoute
  readonly dispose: () => void
}

/** Mount `registerHttp` on a fake web server and return the captured route. */
function mount(): Mounted {
  const routes: WebRoute[] = []
  const ctx = {
    webServer: {
      register(route: WebRoute) {
        routes.push(route)
        return () => {}
      },
    },
  } as unknown as Context
  // `httpDeps` only captures the runtime; the handler under test stops at the
  // same-origin guard before any getter is read, so no runtime is constructed.
  const dispose = registerHttp(ctx, {} as unknown as Runtime)
  const route = routes[0]
  if (route === undefined || routes.length !== 1) throw new Error('registerHttp must mount exactly one route')
  return { route, dispose }
}

interface Captured {
  status?: number
  headers?: Record<string, string>
  body?: string
}

/** The two response methods `sendJson` uses, captured instead of written. */
function fakeResponse(captured: Captured): ServerResponse {
  return {
    writeHead(status: number, headers: Record<string, string>) {
      captured.status = status
      captured.headers = headers
    },
    end(chunk?: string) {
      captured.body = chunk ?? ''
    },
  } as unknown as ServerResponse
}

function fakeRequest(authenticated: boolean): IncomingMessage {
  return {
    method: 'GET',
    url: `${API_PREFIX}state`,
    headers: authenticated ? { 'x-whale-chan-request': '1' } : {},
  } as unknown as IncomingMessage
}

describe('management route registration', () => {
  it('mounts one prefix route and declares anonymous auth', () => {
    const { route, dispose } = mount()
    expect(route.kind).toBe('prefix')
    expect(route.path).toBe('/whale-chan')
    expect(route.auth).toBe('anonymous')
    expect(typeof route.handler).toBe('function')
    dispose()
  })

  it('keeps the same-origin guard: no header means 403', async () => {
    const { route } = mount()
    const captured: Captured = {}
    await route.handler(fakeRequest(false), fakeResponse(captured))
    expect(captured.status).toBe(403)
    expect(captured.headers?.['content-type']).toContain('application/json')
    expect(JSON.parse(captured.body ?? '')).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })
})
