import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en, zh } from '../src/client/locale.ts'
import { FIELDS } from '../src/shared/fields.ts'
import { SETTINGS_BLOCKS } from '../src/shared/settings.ts'

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(?:ts|tsx)$/.test(name) ? [path] : []
  })
}

const files = sourceFiles('src/client')
const sources = files.map((file) => ({ file, text: readFileSync(file, 'utf8') }))

describe('client i18n', () => {
  it('keeps the Chinese and English dictionaries in lockstep', () => {
    const zhKeys = Object.keys(zh).sort()
    const enKeys = Object.keys(en).sort()
    expect(zhKeys).toEqual(enKeys)
    for (const key of zhKeys) {
      expect(zh[key as keyof typeof zh], key).toEqual(expect.any(String))
      expect(en[key as keyof typeof en], key).toEqual(expect.any(String))
      expect(String(zh[key as keyof typeof zh]).trim().length, key).toBeGreaterThan(0)
      expect(String(en[key as keyof typeof en]).trim().length, key).toBeGreaterThan(0)
    }
  })

  it('has copy for every tab, status and settings block', () => {
    for (const key of [
      'tabs.overview',
      'tabs.threads',
      'tabs.reviews',
      'tabs.tasks',
      'tabs.targets',
      'tabs.persona',
      'tabs.knowledge',
      'tabs.settings',
      'tabs.audit',
      'common.refresh',
      'common.retry',
      'common.saved',
      'errors.offline',
      'errors.conflict',
      'errors.channelUnavailable',
      'dialog.close',
      'session.notReady',
      'session.notListed',
    ]) {
      expect(zh[key as keyof typeof zh], key).toEqual(expect.any(String))
      expect(en[key as keyof typeof en], key).toEqual(expect.any(String))
    }
    for (const status of [
      'captured',
      'awaiting-approval',
      'queued',
      'running',
      'succeeded',
      'failed',
      'rejected',
      'cancelled',
      'expired',
    ]) {
      expect(zh[`tasks.status.${status}` as keyof typeof zh], status).toEqual(expect.any(String))
    }
    for (const approval of ['pending', 'approved', 'rejected', 'expired']) {
      expect(zh[`tasks.approval.${approval}` as keyof typeof zh], approval).toEqual(expect.any(String))
    }
    for (const kind of ['at-me', 'group', 'dm']) {
      expect(zh[`threads.kind.${kind}` as keyof typeof zh], kind).toEqual(expect.any(String))
      expect(zh[`targets.kind.${kind}` as keyof typeof zh], kind).toEqual(expect.any(String))
    }
    // WS22: the fourth target kind is a target-row kind only; threads/messages never carry `all`.
    expect(zh['targets.kind.all']).toEqual(expect.any(String))
    expect(en['targets.kind.all']).toEqual(expect.any(String))
    expect('threads.kind.all' in zh).toBe(false)
    for (const key of ['settings.rows.addAll', 'settings.rows.idHint.all', 'settings.rows.mentionOnly.all'] as const) {
      expect(zh[key], key).toEqual(expect.any(String))
      expect(en[key], key).toEqual(expect.any(String))
    }
    // The all-specific copy explains the fixed marker and the group-only mention rule.
    expect(zh['settings.rows.idHint.all']).toContain('@all')
    expect(zh['settings.rows.mentionOnly.all']).toContain('@')
    expect(en['settings.rows.idHint.all']).toContain('@all')
    expect(en['settings.rows.mentionOnly.all']).toContain('@')
    expect(zh['targets.kind.all']).not.toBe(en['targets.kind.all'])
    for (const mode of ['auto', 'review', 'off']) {
      expect(zh[`targets.replyMode.${mode}` as keyof typeof zh], mode).toEqual(expect.any(String))
    }
    for (const check of ['state', 'stateDir', 'database', 'lock', 'settings', 'channel', 'executor']) {
      expect(zh[`health.check.${check}` as keyof typeof zh], check).toEqual(expect.any(String))
    }
    for (const block of SETTINGS_BLOCKS) {
      expect(zh[`settings.block.${block}.label` as keyof typeof zh], block).toEqual(expect.any(String))
    }
  })

  it('keeps every settings field label and hint translated', () => {
    for (const field of FIELDS) {
      for (const key of [field.labelKey, field.hintKey]) {
        expect(zh[key as keyof typeof zh], key).toEqual(expect.any(String))
        expect(en[key as keyof typeof en], key).toEqual(expect.any(String))
        expect(String(zh[key as keyof typeof zh]).trim().length, key).toBeGreaterThan(0)
        expect(String(en[key as keyof typeof en]).trim().length, key).toBeGreaterThan(0)
      }
    }
  })

  it('has complete review inbox copy in both languages', () => {
    for (const key of [
      'tabs.reviews',
      'reviews.subtitle',
      'reviews.list.title',
      'reviews.refreshAria',
      'reviews.loadError',
      'reviews.loadMore',
      'reviews.loadMoreError',
      'reviews.loadMoreRetry',
      'reviews.empty.title',
      'reviews.empty.hint',
      'reviews.card.title',
      'reviews.card.badge',
      'reviews.card.id',
      'reviews.card.createdAt',
      'reviews.card.updatedAt',
      'reviews.draft.label',
      'reviews.draft.readonlyNote',
      'reviews.target.label',
      'reviews.target.title',
      'reviews.target.type',
      'reviews.target.type.group',
      'reviews.target.type.dm',
      'reviews.target.threadKey',
      'reviews.target.targetId',
      'reviews.target.conversationId',
      'reviews.target.peer',
      'reviews.target.missing',
      'reviews.target.missingShort',
      'reviews.action.approve',
      'reviews.action.reject',
      'reviews.action.approveAria',
      'reviews.action.rejectAria',
      'reviews.action.objectFallback',
      'reviews.action.busy',
      'reviews.action.unconfirmed',
      'reviews.approve.unavailable.history',
      'reviews.history.label',
      'reviews.history.unavailable',
      'reviews.history.empty',
      'reviews.history.direction.incoming',
      'reviews.history.direction.outgoing',
      'reviews.history.author.assistant',
      'reviews.confirm.title.approve',
      'reviews.confirm.title.reject',
      'reviews.confirm.readonlyNote',
      'reviews.confirm.approveConsequence',
      'reviews.confirm.rejectConsequence',
      'reviews.confirm.approveButton',
      'reviews.confirm.rejectButton',
      'reviews.confirm.pending',
      'reviews.confirm.pendingHint',
      'reviews.confirm.refresh',
      'reviews.success.approve',
      'reviews.success.reject',
      'reviews.error.processed',
      'reviews.error.contextMissing',
      'reviews.error.unavailable',
      'reviews.error.actionFailed',
      'reviews.notice.unconfirmedPending',
      'reviews.notice.unconfirmedRemoved',
      'reviews.notice.unconfirmedStillPresent',
      'reviews.notice.unconfirmedCheckedMixed',
      'reviews.notice.unconfirmedReloadFailed',
      'reviews.notice.processedPending',
      'reviews.notice.processedResolved',
      'reviews.notice.contextMissingPending',
      'reviews.notice.contextMissingResolved',
    ]) {
      expect(zh[key as keyof typeof zh], `zh:${key}`).toEqual(expect.any(String))
      expect(en[key as keyof typeof en], `en:${key}`).toEqual(expect.any(String))
      expect(String(zh[key as keyof typeof zh]).trim().length, `zh:${key}`).toBeGreaterThan(0)
      expect(String(en[key as keyof typeof en]).trim().length, `en:${key}`).toBeGreaterThan(0)
    }
    expect(zh['reviews.success.approve']).toBe('已批准并进入发送队列')
    expect(zh['reviews.success.reject']).toBe('已驳回且不会发送')
    expect(zh['reviews.success.approve']).not.toContain('已发送')
    expect(zh['reviews.success.approve']).not.toContain('已送达')
    expect(zh['reviews.success.reject']).not.toContain('已发送')
  })

  it('translates every delivery state, count bucket and stable reason code', () => {
    const check = (key: string) => {
      expect(zh[key as keyof typeof zh], `zh:${key}`).toEqual(expect.any(String))
      expect(en[key as keyof typeof en], `en:${key}`).toEqual(expect.any(String))
    }
    for (const state of ['done', 'skipped', 'failed']) check(`tasks.delivery.state.${state}`)
    for (const bucket of ['sent', 'unknown', 'failed', 'gone', 'skipped']) {
      check(`tasks.delivery.count.${bucket}`)
      check(`tasks.delivery.itemState.${bucket}`)
    }
    for (const kind of ['user', 'group']) check(`tasks.delivery.kind.${kind}`)
    for (const code of [
      'delivery_disabled',
      'delivery_unsafe_path',
      'delivery_multiple',
      'delivery_unterminated',
      'delivery_invalid_json',
      'delivery_invalid_shape',
      'delivery_too_many_recipients',
      'delivery_too_many_files',
      'delivery_refused',
      'delivery_unproven',
      'send_failed',
      'file_outside_workspace',
      'file_missing',
      'file_not_regular',
      'file_too_large',
      'workspace_missing',
      'recipient_not_found',
      'recipient_ambiguous',
      'recipient_unresolved',
    ]) {
      check(`tasks.delivery.reason.${code}`)
    }
  })

  it('uses only keys that exist in both dictionaries', () => {
    const referenced = new Set<string>()
    for (const { text } of sources) {
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) if (match[1]) referenced.add(match[1])
    }
    expect(referenced.size).toBeGreaterThan(150)
    for (const key of referenced) {
      expect(zh[key as keyof typeof zh], `zh:${key}`).toEqual(expect.any(String))
      expect(en[key as keyof typeof en], `en:${key}`).toEqual(expect.any(String))
    }
  })

  it('has no hard-coded CJK text in client sources', () => {
    for (const { file, text } of sources) {
      expect(text, file).not.toMatch(/[\u4e00-\u9fff]/)
    }
  })

  it('has no placeholder copy left in either language', () => {
    for (const dictionary of [zh, en]) {
      for (const [key, value] of Object.entries(dictionary)) {
        if (typeof value !== 'string') continue
        expect(value, key).not.toMatch(/TODO|FIXME|TBD/)
      }
    }
  })

  it('keeps the English dictionary free of Chinese copy', () => {
    for (const [key, value] of Object.entries(en)) {
      if (typeof value !== 'string') continue
      expect(value, key).not.toMatch(/[\u4e00-\u9fff]/)
    }
  })
})
