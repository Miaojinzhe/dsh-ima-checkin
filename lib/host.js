/**
 * dsh-ima-checkin — Host half.
 *
 * IMA (ima.qq.com) 每日签到领算力：后台定时执行 + 左侧栏面板可见可控。
 * 上游接口与幂等口径来自 2026-11-06 真机实测契约（docs/API.md）。
 *
 * 凭据存于 DSH credential store（不落插件目录）：
 *   IMA_X_IMA_COOKIE / IMA_X_IMA_BKN / IMA_X_IMA_TOKEN_EXPIRES_AT
 * token 到期前主动续期，撞 code 41 自动续期，最后回退到重新读取 IMA 桌面客户端凭据。
 */

import {
  ImaApiError,
  classifyError,
  getBkn,
  normalizeHeaderValue,
  parseCookie,
  refreshToken,
} from './ima-api.js'
import {
  getCheckinStatus,
  runCheckin,
} from './checkin.js'
import {
  createCheckinStore,
  formatLocalDate,
  isValidCheckinTime,
} from './checkin-store.js'
import { createCheckinScheduler } from './checkin-scheduler.js'
import {
  NON_WINDOWS_REASON,
  probeDesktopClient,
  readDesktopCredentials,
} from './desktop-sync.js'
import { buildCookie } from './ima-api.js'

export const name = 'ima-checkin'
export const inject = ['credentials', 'connection']

// ── 凭据 ref ──────────────────────────────────────────────────────
export const COOKIE_REF = 'IMA_X_IMA_COOKIE'
export const BKN_REF = 'IMA_X_IMA_BKN'
export const EXPIRES_REF = 'IMA_X_IMA_TOKEN_EXPIRES_AT'

const CONFIG_HINT =
  '请点左侧栏「ima 签到」图标打开面板，粘贴从已登录 ima.qq.com 复制的完整 x-ima-cookie（或点「从 IMA 桌面客户端同步」）。'

// ── 路由 ──────────────────────────────────────────────────────────
const ROUTE_STATUS = '/api/ima-checkin/status'
const ROUTE_RUN = '/api/ima-checkin/run'
const ROUTE_CONFIG = '/api/ima-checkin/config'
const ROUTE_CREDENTIALS = '/api/ima-checkin/credentials'
const ROUTE_DESKTOP_SYNC = '/api/ima-checkin/desktop-sync'

const ERR = {
  badRequest: 'BAD_REQUEST',
  notConfigured: 'NOT_CONFIGURED',
  tokenExpired: 'TOKEN_EXPIRED',
  upstream: 'UPSTREAM',
  internal: 'INTERNAL',
}

const PROACTIVE_REFRESH_SKEW_MS = 5 * 60 * 1000

// ── 工具函数 ──────────────────────────────────────────────────────

function assertCapability(path, value, expected) {
  if (typeof value !== 'function') throw new Error(`${path} missing (expected ${expected})`)
}

async function useEffect(ctx, install, label) {
  if (typeof ctx.effect === 'function') return ctx.effect(install, label)
  return install()
}

function okJson(value) {
  return Response.json({ ok: true, value }, { headers: { 'cache-control': 'no-store' } })
}

function failJson(code, message) {
  return Response.json({ ok: false, error: { code, message } }, { headers: { 'cache-control': 'no-store' } })
}

function errorOf(error) {
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof ImaApiError) {
    const kind = error.kind ?? classifyError(error.code).kind
    const code = kind === 'token-expired' || kind === 'session-expired'
      ? ERR.tokenExpired
      : kind === 'bad-request' ? ERR.badRequest : ERR.upstream
    return { code, message }
  }
  if (/未配置|IMA_X_IMA_COOKIE/u.test(message)) return { code: ERR.notConfigured, message }
  return { code: ERR.internal, message }
}

function failFromError(error) {
  const { code, message } = errorOf(error)
  return failJson(code, message)
}

async function readBody(request) {
  try {
    const body = await request.json()
    return body !== null && typeof body === 'object' && !Array.isArray(body) ? body : undefined
  } catch {
    return undefined
  }
}

async function readSecret(credentials, ref) {
  let resolved
  try {
    resolved = await credentials.resolve(ref)
  } catch (error) {
    if (error instanceof Error && /not configured|unconfigured|unknown reference/iu.test(error.message)) return undefined
    throw new Error(`读取凭据 ${ref} 失败：${error instanceof Error ? error.message : String(error)}`)
  }
  if (resolved === undefined || resolved === null) return undefined
  const raw = typeof resolved === 'string' ? resolved : resolved.value
  if (typeof raw !== 'string') return undefined
  const value = raw.replace(/\uFEFF/gu, '').trim()
  return value.length === 0 ? undefined : value
}

async function writeSecret(credentials, ref, value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`拒绝把空值写入 ${ref}`)
  }
  const info = await credentials.describe(ref)
  if (info !== null && typeof info === 'object' && info.writable === false) {
    throw new Error(`凭据 ${ref} 不可写（source=${info.source ?? 'unknown'}），请在设置里手动填写。`)
  }
  await credentials.set(ref, value)
}

async function unsetSecret(credentials, ref) {
  const info = await credentials.describe(ref)
  if (info !== null && typeof info === 'object' && info.writable === false) return
  if (typeof credentials.unset === 'function') await credentials.unset(ref)
}

function expiryOf(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const ms = typeof value === 'number' ? value : Number(value.trim())
  return Number.isFinite(ms) && ms > 0 ? ms : undefined
}

async function readRuntime(credentials, operation) {
  const [cookie, storedBkn, expiresValue] = await Promise.all([
    readSecret(credentials, COOKIE_REF),
    readSecret(credentials, BKN_REF),
    readSecret(credentials, EXPIRES_REF),
  ])
  if (cookie === undefined) throw new Error(`${operation}: 未配置 ${COOKIE_REF}；${CONFIG_HINT}`)
  let bkn = storedBkn
  if (bkn === undefined) {
    const token = parseCookie(cookie).token
    if (token === undefined) throw new Error(`${operation}: cookie 里没有 IMA-TOKEN，请重新复制完整 cookie。`)
    bkn = getBkn(token)
  }
  return { cookie, bkn, expiresAt: expiryOf(expiresValue) }
}

async function persistRefreshed(credentials, refreshed, now = Date.now()) {
  await writeSecret(credentials, COOKIE_REF, refreshed.cookie)
  if (typeof refreshed.bkn === 'string' && refreshed.bkn.length > 0) {
    await writeSecret(credentials, BKN_REF, refreshed.bkn)
  }
  const expiresAt = Number.isFinite(refreshed.tokenTtlSeconds) && refreshed.tokenTtlSeconds > 0
    ? now + refreshed.tokenTtlSeconds * 1000
    : undefined
  if (expiresAt !== undefined) await writeSecret(credentials, EXPIRES_REF, String(expiresAt))
  return { cookie: refreshed.cookie, bkn: refreshed.bkn, expiresAt }
}

async function refreshRuntime(credentials, runtime) {
  const refreshed = await refreshToken({ cookie: runtime.cookie, bkn: runtime.bkn })
  return await persistRefreshed(credentials, refreshed)
}

/** 从 IMA 桌面客户端读取凭据 → 校验 → 落盘（失败零写入）。 */
async function syncDesktop(credentials) {
  const found = await readDesktopCredentials()
  // 用最廉价的签到状态接口校验候选凭据，成功才落盘。
  const { token, refreshToken: refreshSecret, account } = found
  let cookie = normalizeHeaderValue(buildCookie({ uid: account.uid, token, refresh: refreshSecret }))
  let bkn = getBkn(token)
  let expiresAt = Number.isFinite(found.tokenValidTime) ? found.tokenValidTime * 1000 : undefined
  try {
    await getCheckinStatus({ cookie, bkn })
  } catch (error) {
    const classified = classifyError(error instanceof ImaApiError ? error.code : undefined, error.message)
    if (!classified.needsRefresh) {
      return { ok: false, error: `桌面客户端凭据校验失败，未保存：${error.message}` }
    }
    const refreshed = await refreshToken({ cookie, bkn })
    cookie = normalizeHeaderValue(refreshed.cookie)
    bkn = refreshed.bkn
    if (Number.isFinite(refreshed.tokenTtlSeconds) && refreshed.tokenTtlSeconds > 0) {
      expiresAt = Date.now() + refreshed.tokenTtlSeconds * 1000
    }
    try {
      await getCheckinStatus({ cookie, bkn })
    } catch (retryError) {
      return { ok: false, error: `续期后仍校验失败，未保存：${retryError.message}` }
    }
  }
  await unsetSecret(credentials, BKN_REF)
  await writeSecret(credentials, COOKIE_REF, cookie)
  await writeSecret(credentials, BKN_REF, bkn)
  if (expiresAt !== undefined) await writeSecret(credentials, EXPIRES_REF, String(expiresAt))
  return { ok: true }
}

async function recoverCredentials(credentials, operation) {
  const runtime = await readRuntime(credentials, operation)
  const reasons = []
  try {
    return await refreshRuntime(credentials, runtime)
  } catch (error) {
    reasons.push(`自动续期失败（${error instanceof Error ? error.message : String(error)}）`)
  }
  try {
    const synced = await syncDesktop(credentials)
    if (synced.ok) return await readRuntime(credentials, operation)
    reasons.push(synced.error)
  } catch (error) {
    reasons.push(error instanceof Error ? error.message : String(error))
  }
  throw new Error(`${operation}: ${reasons.join('；')}。请在 IMA 桌面客户端重新登录后再试。`)
}

async function ensureFresh(credentials, operation) {
  const runtime = await readRuntime(credentials, operation)
  if (runtime.expiresAt !== undefined && runtime.expiresAt - Date.now() <= PROACTIVE_REFRESH_SKEW_MS) {
    try {
      return await refreshRuntime(credentials, runtime)
    } catch {
      return runtime
    }
  }
  return runtime
}

async function withTokenRefresh(credentials, operation, run) {
  const runtime = await ensureFresh(credentials, operation)
  try {
    return await run({ cookie: runtime.cookie, bkn: runtime.bkn })
  } catch (error) {
    const code = error instanceof ImaApiError ? error.code : undefined
    if (!classifyError(code, error.message).needsRefresh) throw error
    const recovered = await recoverCredentials(credentials, operation)
    return await run({ cookie: recovered.cookie, bkn: recovered.bkn })
  }
}

function todayView(status) {
  return {
    date: formatLocalDate(Date.now()),
    checked: status?.today?.checked === true,
    status: typeof status?.today?.status === 'number' ? status.today.status : null,
    reward: typeof status?.today?.reward === 'string' ? status.today.reward : null,
  }
}

function weekView(status) {
  return {
    checkinDays: typeof status?.checkinDays === 'number' ? status.checkinDays : 0,
    totalRewardPoints: typeof status?.totalRewardPoints === 'number' ? status.totalRewardPoints : 0,
    bonusAvailable: status?.bonus?.available === true,
    bonusReceived: status?.bonus?.received === true,
  }
}

function tokenValidOf(error) {
  if (error instanceof ImaApiError) {
    const c = classifyError(error.code)
    return c.needsRefresh || c.needsRelogin ? false : 'unknown'
  }
  return /自动续期失败|重新登录/u.test(error instanceof Error ? error.message : String(error)) ? false : 'unknown'
}

/** 一轮签到：凭据未配置 → 静默跳过；errors 折叠成异常让账本记为失败。 */
async function performCheckin(credentials, operation) {
  if (await readSecret(credentials, COOKIE_REF) === undefined) {
    return { skipped: true, reason: 'credentials-not-configured' }
  }
  const result = await withTokenRefresh(credentials, operation, (creds) => runCheckin(creds))
  if (Array.isArray(result?.errors) && result.errors.length > 0) {
    throw new ImaApiError(`签到未完全成功：${result.errors.join('；')}`, { operation })
  }
  return result
}

// ── 路由 ──────────────────────────────────────────────────────────

function createRoutes(credentials, options = {}) {
  const store = options.store
  const scheduler = options.scheduler

  const baseOf = (state) => ({
    enabled: state.config.enabled,
    time: state.config.time,
    history: state.history,
    lastRun: state.lastRun,
  })

  const statusRoute = {
    path: ROUTE_STATUS,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch() {
      try {
        const state = await store.read()
        const info = await credentials.describe(COOKIE_REF)
        const configured = info !== null && typeof info === 'object' && info.configured === true
        if (!configured) {
          return okJson({
            configured: false, tokenValid: false, ...baseOf(state),
            today: null, week: null,
            error: { code: ERR.notConfigured, message: `未配置 ${COOKIE_REF}；${CONFIG_HINT}` },
          })
        }
        try {
          const status = await withTokenRefresh(
            credentials, 'ima_checkin_status', (creds) => getCheckinStatus(creds),
          )
          return okJson({ configured: true, tokenValid: true, ...baseOf(state), today: todayView(status), week: weekView(status) })
        } catch (error) {
          return okJson({
            configured: true, tokenValid: tokenValidOf(error), ...baseOf(state),
            today: null, week: null, error: errorOf(error),
          })
        }
      } catch (error) {
        return failFromError(error)
      }
    },
  }

  const runRoute = {
    path: ROUTE_RUN,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch() {
      try {
        if (typeof scheduler?.runNow !== 'function') return failJson(ERR.internal, '签到调度器未初始化')
        const result = await scheduler.runNow('manual')
        const latest = await store.read()
        if (result?.skipped === true) {
          return okJson({
            configured: false, checked: false, alreadyChecked: false,
            claimed: { daily: false, bonus: false }, reward: 0, total: 0,
            today: null, week: null, lastRun: latest.lastRun,
            error: { code: ERR.notConfigured, message: `未配置 ${COOKIE_REF}；${CONFIG_HINT}` },
          })
        }
        return okJson({
          checked: result?.checked === true,
          alreadyChecked: result?.alreadyChecked === true,
          claimed: {
            daily: result?.claimed?.daily === true,
            bonus: result?.claimed?.bonus === true,
          },
          reward: typeof result?.reward === 'number' ? result.reward : 0,
          total: typeof result?.total === 'number' ? result.total : 0,
          today: todayView(result?.status),
          week: weekView(result?.status),
          lastRun: latest.lastRun,
        })
      } catch (error) {
        return failFromError(error)
      }
    },
  }

  const configRoute = {
    path: ROUTE_CONFIG,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      const body = await readBody(request)
      const patch = {}
      if (body?.enabled !== undefined) {
        if (typeof body.enabled !== 'boolean') return failJson(ERR.badRequest, 'enabled 必须是布尔值')
        patch.enabled = body.enabled
      }
      if (body?.time !== undefined) {
        if (!isValidCheckinTime(body.time)) return failJson(ERR.badRequest, 'time 必须是 HH:mm')
        patch.time = body.time
      }
      try {
        const config = await store.setConfig(patch)
        scheduler?.start?.()
        return okJson({ enabled: config.enabled, time: config.time })
      } catch (error) {
        return failFromError(error)
      }
    },
  }

  const credentialsRoute = {
    path: ROUTE_CREDENTIALS,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        const body = await readBody(request)
        const action = typeof body?.action === 'string' ? body.action : 'get'
        if (action === 'get') {
          const [cookie, bkn, info] = await Promise.all([
            readSecret(credentials, COOKIE_REF),
            readSecret(credentials, BKN_REF),
            credentials.describe(COOKIE_REF),
          ])
          const mask = (v, head, tail) => {
            if (!v || v.length <= head + tail) return v ? '…' : undefined
            return `${v.slice(0, head)}…${v.slice(-tail)}`
          }
          return okJson({
            configured: info !== null && typeof info === 'object' && info.configured === true,
            cookieMasked: cookie ? mask(parseCookie(cookie).token ?? cookie, 4, 4) : undefined,
            bknMasked: bkn ? mask(bkn, 2, 2) : undefined,
            uid: cookie ? parseCookie(cookie).uid : undefined,
          })
        }
        if (action === 'clear') {
          for (const ref of [COOKIE_REF, BKN_REF, EXPIRES_REF]) await unsetSecret(credentials, ref)
          scheduler?.stop?.()
          return okJson({ configured: false })
        }
        if (action === 'set') {
          const cookie = normalizeHeaderValue(typeof body?.cookie === 'string' ? body.cookie : '')
          if (cookie.length === 0) return failJson(ERR.badRequest, 'cookie 必须是非空字符串')
          let bkn = normalizeHeaderValue(typeof body?.bkn === 'string' ? body.bkn : '')
          if (bkn.length === 0) {
            const token = parseCookie(cookie).token
            if (!token) return okJson({ configured: true, tokenValid: false, error: 'cookie 里没有 IMA-TOKEN' })
            bkn = getBkn(token)
          }
          // 先校验：候选凭据真打一次签到状态接口。
          try {
            await getCheckinStatus({ cookie, bkn })
          } catch (error) {
            return okJson({ configured: true, tokenValid: false, error: `凭据校验失败，未保存：${error.message}` })
          }
          await unsetSecret(credentials, BKN_REF)
          await writeSecret(credentials, COOKIE_REF, cookie)
          await writeSecret(credentials, BKN_REF, bkn)
          await unsetSecret(credentials, EXPIRES_REF)
          scheduler?.start?.()
          return okJson({ configured: true, tokenValid: true, uid: parseCookie(cookie).uid })
        }
        return failJson(ERR.badRequest, '未知的 action')
      } catch (error) {
        return failFromError(error)
      }
    },
  }

  const desktopSyncRoute = {
    path: ROUTE_DESKTOP_SYNC,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        const body = await readBody(request)
        if (body?.action === 'probe') {
          try {
            const state = await probeDesktopClient()
            return okJson({ supported: true, ...state })
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return okJson({ supported: message !== NON_WINDOWS_REASON, error: message })
          }
        }
        const synced = await syncDesktop(credentials)
        if (!synced.ok) return okJson({ ok: false, error: synced.error })
        scheduler?.start?.()
        return okJson({ ok: true, configured: true })
      } catch (error) {
        return failFromError(error)
      }
    },
  }

  return [statusRoute, runRoute, configRoute, credentialsRoute, desktopSyncRoute]
}

// ── 插件入口 ──────────────────────────────────────────────────────

export function apply(ctx, config = {}) {
  const credentials = typeof ctx.get === 'function' ? ctx.get('credentials') : ctx.credentials
  assertCapability('ctx.credentials.resolve', credentials?.resolve, '(ref) => Promise')

  const store = config.store ?? createCheckinStore()
  const scheduler = config.scheduler ?? createCheckinScheduler({
    store,
    run: (reason) => performCheckin(credentials, `ima_checkin_scheduled:${reason}`),
    logger: console,
  })

  useEffect(ctx, () => {
    scheduler.start()
    return () => scheduler.stop()
  }, 'ima-checkin: scheduler')

  const installRoutes = () => {
    const connection = typeof ctx.get === 'function' ? ctx.get('connection') : ctx.connection
    assertCapability('ctx.connection.fetch.register', connection?.fetch?.register, '({path,methods,fetch}) => disposer')
    useEffect(ctx, () => {
      const disposers = createRoutes(credentials, { store, scheduler })
        .map((route) => connection.fetch.register(route))
      return () => { for (const dispose of disposers) if (typeof dispose === 'function') void dispose() }
    }, 'ima-checkin: http routes')
  }
  if (typeof ctx.inject === 'function') ctx.inject(['connection'], installRoutes)
  else installRoutes()
}
