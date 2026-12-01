/**
 * dsh-ima-checkin — browser half.
 *
 * 左侧栏入口：sidebar.panellist 图标 → main keyed slot（key='ima-checkin'）。
 * 面板：凭据配置 + 自动签到开关 + 签到时间 + 立即签到 + 本周进度 + 最近记录。
 * 只用 React（来自模块表）与 --dsw-alias-* 主题 token，不依赖任何 Harness Client 包。
 */

window.__ModuleLoader__.load({
  id: 'dsh-ima-checkin',
  factory(require) {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement

    const NS = 'imaCheckin'
    const ROUTES = {
      status: 'api/ima-checkin/status',
      run: 'api/ima-checkin/run',
      config: 'api/ima-checkin/config',
      credentials: 'api/ima-checkin/credentials',
      desktopSync: 'api/ima-checkin/desktop-sync',
    }

    const zh = {
      navLabel: 'ima 签到',
      title: 'ima 每日签到',
      subtitle: '每天自动领取 ima 算力，可在下方查看进度与手动签到。',
      sectionStatus: '签到状态',
      sectionConfig: '自动签到',
      sectionCredentials: '凭据',
      sectionHistory: '最近记录',
      loading: '加载中…',
      loadingStatus: '正在读取签到状态…',
      enabled: '自动签到',
      timeLabel: '签到时间',
      timeInvalid: '时间格式应为 HH:mm',
      todayChecked: '今日已签到',
      todayPending: '今日未签到',
      notConfigured: '未配置凭据',
      tokenInvalid: 'token 已失效',
      weekProgress: '本周已签 {days}/7 天 · 累计 {points} 算力',
      bonusAvailable: '满签奖励可领',
      bonusReceived: '满签奖励已领',
      bonusLocked: '满签奖励未解锁',
      runNow: '立即签到',
      checkedShort: '今日已签',
      running: '签到中…',
      alreadyChecked: '今天已经签过了',
      runOk: '签到成功 · +{n} 算力',
      runOkPlain: '签到成功',
      runFailed: '签到失败：{msg}',
      configFailed: '保存失败：{msg}',
      loadFailed: '读取签到状态失败：{msg}',
      retry: '重试',
      cookieLabel: 'x-ima-cookie',
      cookieHint: '从已登录的 ima.qq.com 复制完整 cookie（含 IMA-TOKEN），粘贴到此处。凭据只写入 DSH 凭据库，不落在插件目录。',
      bknLabel: 'x-ima-bkn（可选）',
      bknHint: '留空时按 cookie 里的 IMA-TOKEN 自动推导。',
      saveCredentials: '保存并验证',
      saving: '保存中…',
      syncDesktop: '从 IMA 桌面客户端同步',
      syncing: '同步中…',
      clearCredentials: '清除凭据',
      credentialOk: '凭据已保存并验证',
      credentialBad: '凭据校验失败，未保存：{msg}',
      credentialCleared: '凭据已清除',
      configured: '凭据已配置',
      unconfigured: '凭据未配置',
      masked: '已配置：{mask}',
      emptyHistory: '暂无记录',
      lastRunOk: '{date} 成功 · +{n}',
      lastRunFail: '{date} 失败',
      ruleNote: '每天可领 1 次；同周满 7 天额外随机算力。活动至 2026-12-31。',
      savingConfig: '保存中…',
    }
    const en = {
      navLabel: 'ima check-in',
      title: 'ima daily check-in',
      subtitle: 'Claim ima credits automatically every day; check progress and check in manually below.',
      sectionStatus: 'Check-in status',
      sectionConfig: 'Automatic check-in',
      sectionCredentials: 'Credentials',
      sectionHistory: 'Recent runs',
      loading: 'Loading…',
      loadingStatus: 'Reading check-in status…',
      enabled: 'Auto check-in',
      timeLabel: 'Check-in time',
      timeInvalid: 'Time must be HH:mm',
      todayChecked: 'Checked in today',
      todayPending: 'Not checked in today',
      notConfigured: 'Credentials not configured',
      tokenInvalid: 'Token expired',
      weekProgress: '{days}/7 days this week · {points} credits total',
      bonusAvailable: 'Weekly bonus available',
      bonusReceived: 'Weekly bonus claimed',
      bonusLocked: 'Weekly bonus locked',
      runNow: 'Check in now',
      checkedShort: 'Checked in',
      running: 'Checking in…',
      alreadyChecked: 'Already checked in today',
      runOk: 'Checked in · +{n} credits',
      runOkPlain: 'Checked in',
      runFailed: 'Check-in failed: {msg}',
      configFailed: 'Save failed: {msg}',
      loadFailed: 'Failed to read check-in status: {msg}',
      retry: 'Retry',
      cookieLabel: 'x-ima-cookie',
      cookieHint: 'Copy the full cookie from a signed-in ima.qq.com (including IMA-TOKEN) and paste it here. Credentials go to the DSH credential store only.',
      bknLabel: 'x-ima-bkn (optional)',
      bknHint: 'Leave blank to derive from IMA-TOKEN in the cookie.',
      saveCredentials: 'Save and verify',
      saving: 'Saving…',
      syncDesktop: 'Sync from IMA desktop client',
      syncing: 'Syncing…',
      clearCredentials: 'Clear credentials',
      credentialOk: 'Credentials saved and verified',
      credentialBad: 'Verification failed, not saved: {msg}',
      credentialCleared: 'Credentials cleared',
      configured: 'Credentials configured',
      unconfigured: 'Credentials not configured',
      masked: 'Configured: {mask}',
      emptyHistory: 'No runs yet',
      lastRunOk: '{date} success · +{n}',
      lastRunFail: '{date} failed',
      ruleNote: 'Claim once a day; 7 days in a week unlock a bonus. Event ends 2026-12-31.',
      savingConfig: 'Saving…',
    }

    let tImpl = (key, params) => {
      const template = zh[key] === undefined ? key : zh[key]
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/gu, (m, name) => (name in params ? String(params[name]) : m))
    }

    const S = {
      page: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0, maxWidth: '720px', margin: '0 auto', padding: '20px 24px 40px', boxSizing: 'border-box', color: 'var(--dsw-alias-label-primary)', fontSize: '13px', lineHeight: '20px' },
      section: { display: 'flex', flexDirection: 'column', gap: '10px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', borderRadius: '10px', padding: '14px 16px', minWidth: 0 },
      title: { margin: 0, fontSize: '18px', fontWeight: 600, lineHeight: '24px' },
      subtitle: { margin: 0, color: 'var(--dsw-alias-label-secondary)', fontSize: '12.5px', lineHeight: '18px' },
      sectionTitle: { margin: 0, fontSize: '13px', fontWeight: 600, lineHeight: '20px' },
      row: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', minWidth: 0 },
      between: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', minWidth: 0 },
      label: { color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' },
      badge: { flex: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', borderRadius: '999px', padding: '1px 9px', fontSize: '11px', lineHeight: '18px', whiteSpace: 'nowrap' },
      badgeOk: { color: 'var(--dsw-alias-state-success-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent)' },
      badgeWarn: { color: 'var(--dsw-alias-state-warn-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent)' },
      badgeError: { color: 'var(--dsw-alias-state-error-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent)' },
      badgeNeutral: { color: 'var(--dsw-alias-label-secondary)', background: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 14%, transparent)' },
      hint: { margin: 0, color: 'var(--dsw-alias-label-secondary)', fontSize: '12px', lineHeight: '18px' },
      notice: { margin: 0, borderRadius: '6px', padding: '6px 10px', fontSize: '12px', lineHeight: '18px', overflowWrap: 'anywhere' },
      noticeOk: { color: 'var(--dsw-alias-state-success-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent)' },
      noticeError: { color: 'var(--dsw-alias-state-error-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent)' },
      button: { flex: 'none', border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '12.5px', lineHeight: '18px', cursor: 'pointer', borderRadius: '6px', padding: '5px 11px' },
      buttonPrimary: { border: '1px solid var(--dsw-alias-brand-primary)', color: 'var(--dsw-alias-brand-primary)' },
      buttonDanger: { border: '1px solid var(--dsw-alias-state-error-primary)', color: 'var(--dsw-alias-state-error-primary)' },
      buttonDisabled: { opacity: 0.45, cursor: 'not-allowed' },
      input: { width: '100%', boxSizing: 'border-box', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', borderRadius: '6px', outline: 'none', padding: '6px 10px', fontSize: '12.5px', lineHeight: '18px' },
      textarea: { width: '100%', boxSizing: 'border-box', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontFamily: 'var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace)', borderRadius: '6px', outline: 'none', padding: '8px 10px', fontSize: '11.5px', lineHeight: '17px', minHeight: '64px', resize: 'vertical' },
      field: { display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 },
      switchTrack: { flex: 'none', position: 'relative', width: '36px', height: '20px', boxSizing: 'border-box', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', borderRadius: '999px', cursor: 'pointer', padding: 0, transition: 'background 120ms ease, border-color 120ms ease' },
      switchOn: { border: '1px solid var(--dsw-alias-brand-primary)', background: 'var(--dsw-alias-brand-primary)' },
      switchKnob: { position: 'absolute', top: '2px', left: '2px', width: '14px', height: '14px', borderRadius: '50%', background: 'var(--dsw-alias-label-secondary)', transition: 'transform 120ms ease, background 120ms ease' },
      switchKnobOn: { transform: 'translateX(16px)', background: 'var(--dsw-alias-bg-layer-1)' },
      histRow: { display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '4px 0', borderTop: '1px solid var(--dsw-alias-border-l1)', fontSize: '12px' },
    }

    async function postJson(path, body) {
      let response
      try {
        response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body === undefined ? {} : body),
          credentials: 'same-origin',
          cache: 'no-store',
        })
      } catch (cause) {
        throw new Error('网络异常，无法连接宿主路由。')
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`)
      let payload
      try {
        payload = await response.json()
      } catch {
        throw new Error('宿主返回了无法识别的响应。')
      }
      if (payload && payload.ok === true) return payload.value
      const message = payload?.error?.message || 'host rejected the request'
      throw new Error(message)
    }

    function Icon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 16
      return h('svg', {
        xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 24 24',
        width: size, height: size, 'aria-hidden': 'true', focusable: 'false',
        style: { display: 'block' },
      },
        h('path', { fill: 'currentColor', d: 'M12 2.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 8.8l6-.8L12 2.5z' }),
      )
    }

    function Badge({ text, tone }) {
      return h('span', { style: { ...S.badge, ...(tone === 'ok' ? S.badgeOk : tone === 'warn' ? S.badgeWarn : tone === 'error' ? S.badgeError : S.badgeNeutral) } }, text)
    }

    function Switch({ on, onClick, disabled }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': on ? 'true' : 'false',
        disabled: disabled,
        onClick: onClick,
        style: { ...S.switchTrack, ...(on ? S.switchOn : {}), ...(disabled ? S.buttonDisabled : {}) },
      }, h('span', { style: { ...S.switchKnob, ...(on ? S.switchKnobOn : {}) } }))
    }

    const { useState, useEffect: useReactEffect } = React

    function Panel() {
      const [data, setData] = useState(null)
      const [phase, setPhase] = useState('loading')
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const [timeDraft, setTimeDraft] = useState('')
      const [timeInvalid, setTimeInvalid] = useState(false)
      const [savingConfig, setSavingConfig] = useState(false)
      const [running, setRunning] = useState(false)
      const [cookieDraft, setCookieDraft] = useState('')
      const [bknDraft, setBknDraft] = useState('')
      const [credSaving, setCredSaving] = useState(false)
      const [syncing, setSyncing] = useState(false)

      async function refresh() {
        setPhase('loading')
        setError(null)
        try {
          const value = await postJson(ROUTES.status, {})
          setData(value)
          setTimeDraft(value.time || '09:00')
          setPhase('done')
        } catch (e) {
          setError(e.message)
          setPhase('error')
        }
      }

      useReactEffect(() => { refresh() }, [])

      async function toggleEnabled() {
        if (!data || savingConfig) return
        const next = !data.enabled
        setSavingConfig(true)
        setData({ ...data, enabled: next })
        try {
          const value = await postJson(ROUTES.config, { enabled: next })
          setData((d) => ({ ...d, enabled: value.enabled, time: value.time }))
        } catch (e) {
          setData((d) => ({ ...d, enabled: !next }))
          setNotice({ ok: false, text: tImpl('configFailed', { msg: e.message }) })
        } finally {
          setSavingConfig(false)
        }
      }

      async function commitTime() {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/u.test(timeDraft)) {
          setTimeInvalid(true)
          return
        }
        setTimeInvalid(false)
        if (!data || timeDraft === data.time) return
        setSavingConfig(true)
        try {
          const value = await postJson(ROUTES.config, { time: timeDraft })
          setData((d) => ({ ...d, enabled: value.enabled, time: value.time }))
        } catch (e) {
          setNotice({ ok: false, text: tImpl('configFailed', { msg: e.message }) })
        } finally {
          setSavingConfig(false)
        }
      }

      async function runNow() {
        setRunning(true)
        setNotice(null)
        try {
          const value = await postJson(ROUTES.run, {})
          if (value.error) {
            setNotice({ ok: false, text: value.error.message })
          } else if (value.alreadyChecked || (value.today && value.today.checked && !(value.claimed && (value.claimed.daily || value.claimed.bonus)))) {
            setNotice({ ok: true, text: tImpl('alreadyChecked') })
          } else if (value.reward > 0) {
            setNotice({ ok: true, text: tImpl('runOk', { n: value.reward }) })
          } else {
            setNotice({ ok: true, text: tImpl('runOkPlain') })
          }
          await refresh()
        } catch (e) {
          setNotice({ ok: false, text: tImpl('runFailed', { msg: e.message }) })
        } finally {
          setRunning(false)
        }
      }

      async function saveCredentials() {
        setCredSaving(true)
        setNotice(null)
        try {
          const value = await postJson(ROUTES.credentials, { action: 'set', cookie: cookieDraft, bkn: bknDraft })
          if (value.tokenValid === false) {
            setNotice({ ok: false, text: tImpl('credentialBad', { msg: value.error || 'unknown' }) })
          } else {
            setNotice({ ok: true, text: tImpl('credentialOk') })
            setCookieDraft('')
            setBknDraft('')
            await refresh()
          }
        } catch (e) {
          setNotice({ ok: false, text: tImpl('credentialBad', { msg: e.message }) })
        } finally {
          setCredSaving(false)
        }
      }

      async function syncDesktop() {
        setSyncing(true)
        setNotice(null)
        try {
          const value = await postJson(ROUTES.desktopSync, { action: 'sync' })
          if (value.ok === false) {
            setNotice({ ok: false, text: value.error || 'sync failed' })
          } else {
            setNotice({ ok: true, text: tImpl('credentialOk') })
            await refresh()
          }
        } catch (e) {
          setNotice({ ok: false, text: e.message })
        } finally {
          setSyncing(false)
        }
      }

      async function clearCredentials() {
        setNotice(null)
        try {
          await postJson(ROUTES.credentials, { action: 'clear' })
          setNotice({ ok: true, text: tImpl('credentialCleared') })
          await refresh()
        } catch (e) {
          setNotice({ ok: false, text: e.message })
        }
      }

      const configured = data?.configured === true
      const checked = data?.today?.checked === true
      const invalid = data?.tokenValid === false

      let statusBadge
      if (!configured || data?.error?.code === 'NOT_CONFIGURED') {
        statusBadge = h(Badge, { text: tImpl('notConfigured'), tone: 'neutral' })
      } else if (invalid) {
        statusBadge = h(Badge, { text: tImpl('tokenInvalid'), tone: 'error' })
      } else if (checked) {
        statusBadge = h(Badge, { text: tImpl('todayChecked'), tone: 'ok' })
      } else {
        statusBadge = h(Badge, { text: tImpl('todayPending'), tone: 'warn' })
      }

      const week = data?.week
      const bonusBadge = week?.bonusReceived
        ? h(Badge, { text: tImpl('bonusReceived'), tone: 'ok' })
        : week?.bonusAvailable
          ? h(Badge, { text: tImpl('bonusAvailable'), tone: 'warn' })
          : null

      return h('div', { style: S.page, 'data-ima-checkin': 'panel' },
        h('div', null,
          h('h2', { style: S.title }, tImpl('title')),
          h('p', { style: S.subtitle }, tImpl('subtitle')),
        ),

        // 状态
        h('section', { style: S.section },
          h('h3', { style: S.sectionTitle }, tImpl('sectionStatus')),
          phase === 'loading' && !data
            ? h('p', { style: S.hint }, tImpl('loadingStatus'))
            : h('div', { style: S.row },
              statusBadge,
              week ? h('span', { style: S.label }, tImpl('weekProgress', { days: week.checkinDays, points: week.totalRewardPoints })) : null,
              bonusBadge,
            ),
          data?.error && configured ? h('p', { style: { ...S.notice, ...S.noticeError } }, data.error.message) : null,
          phase === 'error' ? h('div', { style: S.row },
            h('p', { style: { ...S.notice, ...S.noticeError } }, tImpl('loadFailed', { msg: error })),
            h('button', { type: 'button', style: S.button, onClick: refresh }, tImpl('retry')),
          ) : null,
          notice ? h('p', { style: { ...S.notice, ...(notice.ok ? S.noticeOk : S.noticeError) } }, notice.text) : null,
          h('p', { style: S.hint }, tImpl('ruleNote')),
        ),

        // 自动签到配置
        h('section', { style: S.section },
          h('h3', { style: S.sectionTitle }, tImpl('sectionConfig')),
          h('div', { style: S.between },
            h('span', { style: S.label }, tImpl('enabled')),
            h(Switch, { on: data?.enabled === true, onClick: toggleEnabled, disabled: savingConfig || !data }),
          ),
          h('div', { style: S.row },
            h('span', { style: S.label }, tImpl('timeLabel')),
            h('input', {
              style: { ...S.input, width: '92px' }, type: 'text',
              value: timeDraft, disabled: savingConfig,
              onChange: (e) => { setTimeDraft(e.target.value); setTimeInvalid(false) },
              onBlur: commitTime,
              onKeyDown: (e) => { if (e.key === 'Enter') commitTime() },
            }),
            timeInvalid ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '11px' } }, tImpl('timeInvalid')) : null,
            savingConfig ? h('span', { style: S.label }, tImpl('savingConfig')) : null,
          ),
          h('div', { style: S.row },
            h('button', {
              type: 'button',
              style: { ...S.button, ...S.buttonPrimary, ...(running || !configured ? S.buttonDisabled : {}) },
              disabled: running || !configured,
              onClick: runNow,
            }, running ? tImpl('running') : (checked ? tImpl('checkedShort') : tImpl('runNow'))),
          ),
        ),

        // 凭据
        h('section', { style: S.section },
          h('h3', { style: S.sectionTitle }, tImpl('sectionCredentials')),
          h('div', { style: S.row },
            h(Badge, { text: configured ? tImpl('configured') : tImpl('unconfigured'), tone: configured ? 'ok' : 'neutral' }),
          ),
          h('div', { style: S.field },
            h('label', { style: S.label }, tImpl('cookieLabel')),
            h('textarea', { style: S.textarea, value: cookieDraft, onChange: (e) => setCookieDraft(e.target.value), placeholder: 'IMA-UID=...; IMA-TOKEN=...; IMA-REFRESH-TOKEN=...', spellCheck: false }),
            h('p', { style: S.hint }, tImpl('cookieHint')),
          ),
          h('div', { style: S.field },
            h('label', { style: S.label }, tImpl('bknLabel')),
            h('input', { style: S.input, value: bknDraft, onChange: (e) => setBknDraft(e.target.value), placeholder: 'optional', spellCheck: false }),
            h('p', { style: S.hint }, tImpl('bknHint')),
          ),
          h('div', { style: S.row },
            h('button', { type: 'button', style: { ...S.button, ...S.buttonPrimary, ...(credSaving || !cookieDraft.trim() ? S.buttonDisabled : {}) }, disabled: credSaving || !cookieDraft.trim(), onClick: saveCredentials }, credSaving ? tImpl('saving') : tImpl('saveCredentials')),
            h('button', { type: 'button', style: { ...S.button, ...(syncing ? S.buttonDisabled : {}) }, disabled: syncing, onClick: syncDesktop }, syncing ? tImpl('syncing') : tImpl('syncDesktop')),
            h('button', { type: 'button', style: { ...S.button, ...S.buttonDanger }, onClick: clearCredentials, disabled: !configured }, tImpl('clearCredentials')),
          ),
        ),

        // 最近记录
        h('section', { style: S.section },
          h('h3', { style: S.sectionTitle }, tImpl('sectionHistory')),
          data?.history?.length
            ? h('div', null, data.history.slice(0, 8).map((r, i) =>
              h('div', { key: i, style: S.histRow },
                h('span', null, r.ok ? tImpl('lastRunOk', { date: r.date, n: r.reward }) : tImpl('lastRunFail', { date: r.date })),
                r.alreadyChecked ? h('span', { style: S.label }, tImpl('alreadyChecked')) : null,
              ),
            ))
            : h('p', { style: S.hint }, tImpl('emptyHistory')),
        ),
      )
    }

    function SettingsCard({ t }) {
      if (typeof t === 'function') tImpl = t
      return h(Panel)
    }

    const inject = ['slots', 'locale']

    function apply(ctx) {
      if (typeof ctx.locale?.register === 'function') {
        ctx.effect(() => ctx.locale.register(NS, { zh: zh, en: en }), 'ima-checkin: dictionaries')
        const bound = ctx.locale.bind(NS)
        if (typeof bound === 'function') tImpl = bound
      }

      try {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'ima-checkin', order: 31,
          label: () => tImpl('navLabel'),
        }, Icon))
      } catch (error) {
        console.error('[dsh-ima-checkin] sidebar.panellist unavailable:', error)
      }

      try {
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'ima-checkin', inject: () => ({ t: tImpl }),
        }, Panel))
      } catch (error) {
        console.error('[dsh-ima-checkin] main panel unavailable:', error)
      }

      try {
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config', key: 'dsh-ima-checkin', locale: NS,
        }, SettingsCard))
      } catch (error) {
        console.error('[dsh-ima-checkin] settings card unavailable:', error)
      }
    }

    exports.name = 'dsh-ima-checkin'
    exports.inject = inject
    exports.apply = apply
    return module.exports
  },
})
