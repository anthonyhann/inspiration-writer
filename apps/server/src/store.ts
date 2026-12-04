import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  Timeline,
  newId,
  type Item,
  type OpResult,
  type Skill,
  type State,
  type TimelineEntry,
} from '@iw/core'
import type {
  ChannelDraftRecord,
  CollectRunLog,
  CollectRunSummary,
  DeviceInfo,
  GeneratedImage,
  PerformanceReport,
  PerformanceSnapshot,
  ProductionState,
  PublishJob,
  PublishStatus,
  Settings,
  TopicCandidate,
  TopicCandidateDraft,
  TrialInfo,
  User,
} from '@iw/shared'
import { normalizeTopicTitle } from '@iw/shared'

interface ItemRow {
  id: string
  kind: string
  title: string
  body: string
  tags: string
  status: string
  platform: string | null
  scheduled_at: string | null
  url: string | null
  pos: string | null
  created_at: string
  sort_order: number
}

interface SkillRow {
  id: string
  name: string
  rule: string
  status: string
  source: string
  created_at: string
  sort_order: number
}

interface TimelineRow {
  seq: number
  id: string
  at: string
  label: string
  actor: string
  ops: string
  receipts: string
  errors: string
}

interface UndoRow {
  id: number
  label: string
  before: string
  after: string
}

interface LocalAccountRow {
  email: string
  password_hash: string
  created_at: string
  updated_at: string
  email_verified_at: string | null
  verification_provider: string | null
}

export interface EmailChallengeRecord {
  id: string
  email: string
  purpose: string
  codeHash: string
  codeSalt: string
  attempts: number
  createdAt: string
  expiresAt: string
  consumedAt?: string
  deviceId?: string
}

interface EmailChallengeRow {
  id: string
  email: string
  purpose: string
  code_hash: string
  code_salt: string
  attempts: number
  created_at: string
  expires_at: string
  consumed_at: string | null
  device_id: string | null
}

interface TopicCandidateRow {
  id: string
  title: string
  title_key: string
  summary: string
  url: string
  source_id: string
  source_label: string
  track: string
  kind: string
  author: string | null
  published_at: string | null
  collected_at: string
  signal: number
  signal_detail: string
  cover_url: string | null
  imported_item_id: string | null
}

interface CollectRunRow {
  id: string
  started_at: string
  finished_at: string
  status: string
  added: number
  duplicates: number
  failed: number
  sources: string
}

interface CollectLogRow {
  id: string
  run_id: string
  at: string
  level: string
  source: string
  title: string
  detail: string
  amount: string | null
}

interface PerformanceRow {
  id: string
  item_id: string
  production_id: string | null
  channel: string
  label: string
  url: string | null
  views: number
  likes: number
  saves: number
  comments: number
  shares: number
  follows: number
  captured_at: string
  created_at: string
}

interface GeneratedImageRow {
  id: string
  item_id: string
  production_id: string | null
  kind: string
  image_index: number | null
  prompt: string
  caption: string | null
  url: string
  model: string
  created_at: string
}

const nowIso = () => new Date().toISOString()
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

function ratio(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 10_000) / 10_000 : 0
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return email
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
  return `${visible}${'*'.repeat(Math.max(2, Math.min(5, local.length - visible.length)))}@${domain}`
}

export class Store {
  private db: DatabaseSync
  private readonly dataDir: string

  constructor(dataDir: string) {
    this.dataDir = dataDir
    mkdirSync(dataDir, { recursive: true })
    this.db = new DatabaseSync(join(dataDir, 'app.sqlite'))
    this.db.exec('PRAGMA journal_mode = WAL')
    this.db.exec('PRAGMA foreign_keys = ON')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        platform TEXT,
        scheduled_at TEXT,
        url TEXT,
        pos TEXT,
        created_at TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS skills (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        rule TEXT NOT NULL,
        status TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS timeline (
        seq INTEGER PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        at TEXT NOT NULL,
        label TEXT NOT NULL,
        actor TEXT NOT NULL,
        ops TEXT NOT NULL,
        receipts TEXT NOT NULL,
        errors TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS undo (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        before TEXT NOT NULL,
        after TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        device_id TEXT,
        device_name TEXT
      );
      CREATE TABLE IF NOT EXISTS trial_ledger (
        email TEXT PRIMARY KEY,
        total INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS invite_codes (
        code TEXT PRIMARY KEY,
        credits INTEGER NOT NULL,
        max_uses INTEGER NOT NULL,
        uses INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS invite_redemptions (
        code TEXT NOT NULL,
        email TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY(code, email)
      );
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT NOT NULL,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        PRIMARY KEY(id, email)
      );
      CREATE TABLE IF NOT EXISTS local_accounts (
        email TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        email_verified_at TEXT,
        verification_provider TEXT
      );
      CREATE TABLE IF NOT EXISTS email_challenges (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        purpose TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        code_salt TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        consumed_at TEXT,
        device_id TEXT
      );
      CREATE INDEX IF NOT EXISTS email_challenges_email_idx
        ON email_challenges(email, purpose, created_at DESC);
      CREATE TABLE IF NOT EXISTS productions (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        status TEXT NOT NULL,
        stage TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        engine TEXT NOT NULL,
        degraded INTEGER NOT NULL DEFAULT 0,
        facts TEXT NOT NULL DEFAULT '[]',
        outline TEXT NOT NULL DEFAULT '[]',
        plan TEXT NOT NULL DEFAULT 'null',
        brief TEXT NOT NULL DEFAULT '',
        article TEXT NOT NULL DEFAULT '',
        error TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT
      );
      CREATE TABLE IF NOT EXISTS channel_drafts (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        label TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        cta TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        check_result TEXT NOT NULL DEFAULT '[]',
        engine TEXT NOT NULL,
        degraded INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS publish_jobs (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        draft_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        label TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        scheduled_at TEXT,
        approved_at TEXT,
        published_at TEXT,
        link TEXT,
        error TEXT,
        export_path TEXT,
        check_result TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS performance_snapshots (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        production_id TEXT,
        channel TEXT NOT NULL,
        label TEXT NOT NULL,
        url TEXT,
        views INTEGER NOT NULL DEFAULT 0,
        likes INTEGER NOT NULL DEFAULT 0,
        saves INTEGER NOT NULL DEFAULT 0,
        comments INTEGER NOT NULL DEFAULT 0,
        shares INTEGER NOT NULL DEFAULT 0,
        follows INTEGER NOT NULL DEFAULT 0,
        captured_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS performance_snapshots_item_idx
        ON performance_snapshots(item_id, captured_at DESC);
      CREATE TABLE IF NOT EXISTS generated_images (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        production_id TEXT,
        kind TEXT NOT NULL,
        image_index INTEGER,
        prompt TEXT NOT NULL,
        caption TEXT,
        url TEXT NOT NULL,
        model TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS generated_images_item_idx
        ON generated_images(item_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS topic_candidates (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        title_key TEXT NOT NULL UNIQUE,
        summary TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL,
        source_id TEXT NOT NULL,
        source_label TEXT NOT NULL,
        track TEXT NOT NULL,
        kind TEXT NOT NULL,
        author TEXT,
        published_at TEXT,
        collected_at TEXT NOT NULL,
        signal INTEGER NOT NULL DEFAULT 1,
        signal_detail TEXT NOT NULL DEFAULT '',
        cover_url TEXT,
        imported_item_id TEXT
      );
      CREATE INDEX IF NOT EXISTS topic_candidates_collected_idx
        ON topic_candidates(collected_at DESC);
      CREATE INDEX IF NOT EXISTS topic_candidates_track_idx
        ON topic_candidates(track);
      CREATE TABLE IF NOT EXISTS collect_runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        status TEXT NOT NULL,
        added INTEGER NOT NULL DEFAULT 0,
        duplicates INTEGER NOT NULL DEFAULT 0,
        failed INTEGER NOT NULL DEFAULT 0,
        sources TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE IF NOT EXISTS collect_logs (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        at TEXT NOT NULL,
        level TEXT NOT NULL,
        source TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL,
        amount TEXT
      );
      CREATE INDEX IF NOT EXISTS collect_logs_run_idx ON collect_logs(run_id, at);
    `)
    this.migrateAuthSchema()
    try {
      this.db.exec('ALTER TABLE items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE items ADD COLUMN pos TEXT')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE skills ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE sessions ADD COLUMN device_id TEXT')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE sessions ADD COLUMN device_name TEXT')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec("ALTER TABLE productions ADD COLUMN plan TEXT NOT NULL DEFAULT 'null'")
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec("ALTER TABLE productions ADD COLUMN brief TEXT NOT NULL DEFAULT ''")
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE local_accounts ADD COLUMN email_verified_at TEXT')
    } catch {
      // Already migrated.
    }
    try {
      this.db.exec('ALTER TABLE local_accounts ADD COLUMN verification_provider TEXT')
    } catch {
      // Already migrated.
    }
    this.db.prepare('DELETE FROM email_challenges WHERE created_at < ?').run(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    )
    this.seedOnce()
    this.seedInviteCode()
  }

  private migrateAuthSchema(): void {
    for (const table of ['sessions', 'trial_ledger', 'invite_redemptions', 'devices']) {
      const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]
      const names = new Set(columns.map(column => column.name))
      if (names.has('phone') && !names.has('email')) {
        this.db.exec(`ALTER TABLE ${table} RENAME COLUMN phone TO email`)
      }
    }
    const marker = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('authMode') as
      | { value: string }
      | undefined
    if (marker?.value !== 'email-password-v1') {
      // Phone-code sessions cannot be safely upgraded to an email identity.
      this.db.exec('DELETE FROM sessions')
      this.db
        .prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        .run('authMode', 'email-password-v1')
    }
  }

  private seedInviteCode(): void {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM invite_codes').get() as { count: number }
    if (row.count > 0) return
    this.db
      .prepare('INSERT INTO invite_codes(code, credits, max_uses, uses, created_at) VALUES(?, ?, ?, ?, ?)')
      .run('IW-BETA', 3, 1000, 0, nowIso())
  }

  private seedOnce(): void {
    const seeded = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('seeded') as
      | { value: string }
      | undefined
    if (seeded?.value === '1') return

    this.apply(
      '载入示例数据',
      [
        {
          op: 'add_item',
          kind: 'note',
          title: 'AI 编程工具的三条分水岭',
          body: '从补全到执行，差别在权限；从单文件到仓库，差别在上下文；从生成到可回退，差别在信任。',
          tags: ['AI', '内容工程'],
        },
        {
          op: 'add_item',
          kind: 'quote',
          title: '先记下来，剩下的慢慢来。',
          body: '灵感先落下来，再谈结构和文风。',
          tags: ['灵感'],
        },
        {
          op: 'add_item',
          kind: 'link',
          title: '内容工作流参考',
          body: '把内容当代码：每一步有记录，改坏了能回退。',
          tags: ['参考'],
          url: 'https://example.com/content-workflow',
        },
      ],
      'system',
      { undoable: false },
    )
    this.db
      .prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('seeded', '1')
  }

  private nextSeq(): number {
    const row = this.db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM timeline').get() as {
      seq: number
    }
    return row.seq
  }

  private settingsMap(): Record<string, string> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    return Object.fromEntries(rows.map(row => [row.key, row.value]))
  }

  loadState(): State {
    const itemRows = this.db.prepare('SELECT * FROM items ORDER BY sort_order ASC').all() as unknown as ItemRow[]
    const skillRows = this.db.prepare('SELECT * FROM skills ORDER BY sort_order ASC').all() as unknown as SkillRow[]
    const settings = this.settingsMap()

    const items: Item[] = itemRows.map(row => ({
      id: row.id,
      kind: row.kind as Item['kind'],
      title: row.title,
      body: row.body,
      tags: parseJson<string[]>(row.tags, []),
      status: row.status as Item['status'],
      platform: (row.platform ?? undefined) as Item['platform'],
      scheduledAt: row.scheduled_at,
      url: row.url ?? undefined,
      createdAt: row.created_at,
      production: null,
      ...(row.pos ? { pos: parseJson<Item['pos']>(row.pos, undefined) } : {}),
    }))

    const skills: Skill[] = skillRows.map(row => ({
      id: row.id,
      name: row.name,
      rule: row.rule,
      status: row.status as Skill['status'],
      source: row.source,
      createdAt: row.created_at,
    }))

    return {
      items,
      skills,
      activeStyleId: settings.activeStyleId ? settings.activeStyleId : null,
      draftFormat: (settings.draftFormat as State['draftFormat']) ?? 'article',
    }
  }

  private saveState(state: State): void {
    this.db.exec('BEGIN')
    try {
      this.db.exec('DELETE FROM items')
      this.db.exec('DELETE FROM skills')

      const insertItem = this.db.prepare(`
        INSERT INTO items(id, kind, title, body, tags, status, platform, scheduled_at, url, pos, created_at, sort_order)
        VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      state.items.forEach((item, index) => {
        insertItem.run(
          item.id,
          item.kind,
          item.title,
          item.body,
          JSON.stringify(item.tags),
          item.status,
          item.platform ?? null,
          item.scheduledAt ?? null,
          item.url ?? null,
          item.pos ? JSON.stringify(item.pos) : null,
          item.createdAt,
          index,
        )
      })

      const insertSkill = this.db.prepare(`
        INSERT INTO skills(id, name, rule, status, source, created_at, sort_order)
        VALUES(?, ?, ?, ?, ?, ?, ?)
      `)
      state.skills.forEach((skill, index) => {
        insertSkill.run(skill.id, skill.name, skill.rule, skill.status, skill.source, skill.createdAt, index)
      })

      const upsertSetting = this.db.prepare(`
        INSERT INTO settings(key, value) VALUES(?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `)
      upsertSetting.run('activeStyleId', state.activeStyleId ?? '')
      upsertSetting.run('draftFormat', state.draftFormat)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private insertTimeline(entry: TimelineEntry): void {
    this.db
      .prepare(
        `INSERT INTO timeline(seq, id, at, label, actor, ops, receipts, errors)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.seq,
        entry.id,
        entry.at,
        entry.label,
        entry.actor,
        JSON.stringify(entry.ops),
        JSON.stringify(entry.receipts),
        JSON.stringify(entry.errors),
      )
    const count = this.db.prepare('SELECT COUNT(*) AS count FROM timeline').get() as { count: number }
    if (count.count > 2000) {
      this.db.prepare('DELETE FROM timeline WHERE seq <= ?').run(entry.seq - 2000)
    }
  }

  apply(
    label: string,
    ops: unknown,
    actor: string,
    { undoable = true }: { undoable?: boolean } = {},
  ): { state: State; result: OpResult; entry: TimelineEntry } {
    const state = this.loadState()
    const before = structuredClone(state)
    const timeline = new Timeline(state)
    const { result, entry } = timeline.apply(label, ops, actor, { undoable })
    const nextState = timeline.read()
    this.saveState(nextState)

    entry.seq = this.nextSeq()
    this.insertTimeline(entry)

    if (undoable && JSON.stringify(before) !== JSON.stringify(nextState)) {
      this.db
        .prepare('INSERT INTO undo(label, before, after) VALUES(?, ?, ?)')
        .run(label, JSON.stringify(before), JSON.stringify(nextState))
      this.db.prepare('DELETE FROM undo WHERE id NOT IN (SELECT id FROM undo ORDER BY id DESC LIMIT 100)').run()
    }

    return { state: nextState, result, entry }
  }

  undo(): { ok: boolean; label: string | null; reason?: string; state: State } {
    const row = this.db.prepare('SELECT * FROM undo ORDER BY id DESC LIMIT 1').get() as UndoRow | undefined
    if (!row) {
      return { ok: false, label: null, reason: '没有可回退的步骤', state: this.loadState() }
    }

    const current = this.loadState()
    if (JSON.stringify(current) !== row.after) {
      return {
        ok: false,
        label: row.label,
        reason: '之后有更新的改动覆盖了这一步；逐字段三方合并将在后续版本提供',
        state: current,
      }
    }

    const before = JSON.parse(row.before) as State
    this.db.prepare('DELETE FROM undo WHERE id = ?').run(row.id)
    this.saveState(before)
    const seq = this.nextSeq()
    this.insertTimeline({
      seq,
      id: `undo_${Date.now().toString(36)}`,
      at: nowIso(),
      label: `回退：${row.label}`,
      actor: 'system',
      ops: [],
      receipts: [{ op: 'undo', text: `回退了「${row.label}」` }],
      errors: [],
    })
    return { ok: true, label: row.label, state: before }
  }

  timeline(limit = 100): TimelineEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM timeline ORDER BY seq DESC LIMIT ?')
      .all(limit) as unknown as TimelineRow[]
    return rows.reverse().map(row => ({
      seq: row.seq,
      id: row.id,
      at: row.at,
      label: row.label,
      actor: row.actor,
      ops: parseJson(row.ops, []) as TimelineEntry['ops'],
      receipts: parseJson(row.receipts, []) as TimelineEntry['receipts'],
      errors: parseJson(row.errors, []) as string[],
    }))
  }

  canUndo(): boolean {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM undo').get() as { count: number }
    return row.count > 0
  }

  filesDir(): string {
    const dir = join(this.dataDir, 'files')
    mkdirSync(dir, { recursive: true })
    return dir
  }

  settings(): Settings {
    const settings = this.settingsMap()
    return {
      theme: settings.theme === 'dark' ? 'dark' : 'light',
      exportDir: settings.exportDir ?? '',
      defaultPlatform: settings.defaultPlatform ?? 'xiaohongshu',
      modelRoutes: parseJson<NonNullable<Settings['modelRoutes']>>(settings.modelRoutes ?? '{}', {}),
      compactDensity: settings.compactDensity === 'true',
      reduceMotion: settings.reduceMotion === 'true',
      publishConfirm: settings.publishConfirm !== 'false',
      onboarded: settings.onboarded === 'true',
    }
  }

  updateSettings(patch: Settings): Settings {
    const upsert = this.db.prepare(`
      INSERT INTO settings(key, value) VALUES(?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `)
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue
      upsert.run(key, typeof value === 'string' ? value : JSON.stringify(value))
    }
    return this.settings()
  }

  backup(): { name: string; path: string; createdAt: string; files: string[] } {
    const root = join(this.dataDir, 'backups')
    mkdirSync(root, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const target = join(root, stamp)
    mkdirSync(target, { recursive: true })
    this.db.exec('PRAGMA wal_checkpoint(FULL)')
    const files: string[] = []
    const copy = (name: string) => {
      const source = join(this.dataDir, name)
      if (!existsSync(source)) return
      copyFileSync(source, join(target, name))
      files.push(name)
    }
    copy('app.sqlite')
    copy('app.sqlite-wal')
    copy('app.sqlite-shm')
    copy('secrets.json')
    if (existsSync(join(target, 'secrets.json'))) chmodSync(join(target, 'secrets.json'), 0o600)
    const filesDir = join(this.dataDir, 'files')
    if (existsSync(filesDir)) {
      cpSync(filesDir, join(target, 'files'), { recursive: true })
      files.push('files/')
    }
    const createdAt = new Date().toISOString()
    const manifest = { createdAt, files, size: files.reduce((sum, file) => sum + (existsSync(join(target, file)) ? statSync(join(target, file)).size : 0), 0) }
    writeFileSync(join(target, 'manifest.json'), JSON.stringify(manifest, null, 2))
    files.push('manifest.json')
    return { name: stamp, path: target, createdAt, files }
  }

  backups(): { name: string; path: string; createdAt: string; files: string[] }[] {
    const root = join(this.dataDir, 'backups')
    if (!existsSync(root)) return []
    return readdirSync(root)
      .filter(name => existsSync(join(root, name, 'manifest.json')))
      .map(name => {
        const manifest = JSON.parse(readFileSync(join(root, name, 'manifest.json'), 'utf8')) as { createdAt?: string; files?: string[] }
        return { name, path: join(root, name), createdAt: manifest.createdAt ?? name, files: manifest.files ?? [] }
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  }

  restore(name: string): void {
    const safeName = name.replace(/[^0-9A-Za-z._-]/g, '')
    if (!safeName || safeName !== name) throw new Error('备份名称无效')
    const source = join(this.dataDir, 'backups', safeName)
    if (!existsSync(join(source, 'app.sqlite'))) throw new Error('备份不存在或不完整')
    this.db.close()
    try {
      rmSync(join(this.dataDir, 'app.sqlite-wal'), { force: true })
      rmSync(join(this.dataDir, 'app.sqlite-shm'), { force: true })
      copyFileSync(join(source, 'app.sqlite'), join(this.dataDir, 'app.sqlite'))
      for (const file of ['app.sqlite-wal', 'app.sqlite-shm', 'secrets.json']) {
        if (existsSync(join(source, file))) copyFileSync(join(source, file), join(this.dataDir, file))
      }
      rmSync(join(this.dataDir, 'files'), { recursive: true, force: true })
      if (existsSync(join(source, 'files'))) cpSync(join(source, 'files'), join(this.dataDir, 'files'), { recursive: true })
      this.db = new DatabaseSync(join(this.dataDir, 'app.sqlite'))
      this.db.exec('PRAGMA journal_mode = WAL')
      this.db.exec('PRAGMA foreign_keys = ON')
    } catch (error) {
      this.db = new DatabaseSync(join(this.dataDir, 'app.sqlite'))
      this.db.exec('PRAGMA journal_mode = WAL')
      throw error
    }
  }

  private ensureTrial(email: string): void {
    this.db
      .prepare(
        `INSERT INTO trial_ledger(email, total, used, updated_at) VALUES(?, ?, 0, ?)
         ON CONFLICT(email) DO NOTHING`,
      )
      .run(email, 3, nowIso())
  }

  trial(email: string): TrialInfo {
    this.ensureTrial(email)
    const row = this.db.prepare('SELECT total, used FROM trial_ledger WHERE email = ?').get(email) as {
      total: number
      used: number
    }
    return { total: row.total, used: row.used, remaining: Math.max(0, row.total - row.used) }
  }

  consumeTrial(email: string): boolean {
    this.ensureTrial(email)
    const result = this.db
      .prepare('UPDATE trial_ledger SET used = used + 1, updated_at = ? WHERE email = ? AND used < total')
      .run(nowIso(), email)
    return result.changes > 0
  }

  redeemInvite(email: string, rawCode: string): { ok: boolean; message: string; trial: TrialInfo } {
    const code = rawCode.trim().toUpperCase()
    this.ensureTrial(email)
    const invite = this.db
      .prepare('SELECT code, credits, max_uses, uses FROM invite_codes WHERE code = ?')
      .get(code) as { code: string; credits: number; max_uses: number; uses: number } | undefined
    if (!invite) return { ok: false, message: '邀请码无效', trial: this.trial(email) }
    if (invite.uses >= invite.max_uses) return { ok: false, message: '这个邀请码已经用完', trial: this.trial(email) }

    const redeemed = this.db
      .prepare('SELECT 1 AS ok FROM invite_redemptions WHERE code = ? AND email = ?')
      .get(code, email) as { ok: number } | undefined
    if (redeemed) return { ok: false, message: '这个邀请码已经兑换过了', trial: this.trial(email) }

    this.db.exec('BEGIN')
    try {
      this.db
        .prepare('INSERT INTO invite_redemptions(code, email, created_at) VALUES(?, ?, ?)')
        .run(code, email, nowIso())
      this.db
        .prepare('UPDATE invite_codes SET uses = uses + 1 WHERE code = ?')
        .run(code)
      this.db
        .prepare('UPDATE trial_ledger SET total = total + ?, updated_at = ? WHERE email = ?')
        .run(invite.credits, nowIso(), email)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return { ok: true, message: `已兑换 ${invite.credits} 次试用额度`, trial: this.trial(email) }
  }

  devices(email: string): DeviceInfo[] {
    const rows = this.db
      .prepare('SELECT id, name, last_seen_at FROM devices WHERE email = ? ORDER BY last_seen_at DESC')
      .all(email) as { id: string; name: string; last_seen_at: string }[]
    return rows.map(row => ({ id: row.id, name: row.name, lastSeenAt: row.last_seen_at }))
  }

  saveProduction(job: ProductionState): void {
    this.db
      .prepare(
        `INSERT INTO productions(id, item_id, status, stage, progress, engine, degraded, facts, outline, plan, brief, article, error, started_at, finished_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           stage = excluded.stage,
           progress = excluded.progress,
           engine = excluded.engine,
           degraded = excluded.degraded,
           facts = excluded.facts,
           outline = excluded.outline,
           plan = excluded.plan,
           brief = excluded.brief,
           article = excluded.article,
           error = excluded.error,
           finished_at = excluded.finished_at`,
      )
      .run(
        job.id,
        job.itemId,
        job.status,
        job.stage,
        job.progress,
        job.engine,
        job.degraded ? 1 : 0,
        JSON.stringify(job.facts ?? []),
        JSON.stringify(job.outline ?? []),
        JSON.stringify(job.plan ?? null),
        job.brief ?? '',
        job.article ?? '',
        job.error ?? null,
        job.startedAt,
        job.finishedAt ?? null,
      )
  }

  getProduction(id: string): ProductionState | undefined {
    const row = this.db.prepare('SELECT * FROM productions WHERE id = ?').get(id) as
      | {
          id: string
          item_id: string
          status: string
          stage: string
          progress: number
          engine: string
          degraded: number
          facts: string
          outline: string
          plan: string
          brief: string
          article: string
          error: string | null
          started_at: string
          finished_at: string | null
        }
      | undefined
    if (!row) return undefined
    return {
      id: row.id,
      itemId: row.item_id,
      status: row.status as ProductionState['status'],
      stage: row.stage as ProductionState['stage'],
      progress: row.progress,
      engine: row.engine,
      degraded: Boolean(row.degraded),
      facts: parseJson(row.facts, []),
      outline: parseJson(row.outline, []),
      plan: parseJson<ProductionState['plan']>(row.plan, undefined) ?? undefined,
      brief: row.brief || undefined,
      article: row.article,
      error: row.error ?? undefined,
      startedAt: row.started_at,
      finishedAt: row.finished_at ?? undefined,
    }
  }

  latestProduction(itemId: string): ProductionState | undefined {
    const row = this.db
      .prepare('SELECT id FROM productions WHERE item_id = ? ORDER BY started_at DESC LIMIT 1')
      .get(itemId) as { id: string } | undefined
    return row ? this.getProduction(row.id) : undefined
  }

  saveChannelDraft(draft: ChannelDraftRecord): void {
    this.db
      .prepare(
        `INSERT INTO channel_drafts(id, item_id, channel, label, title, body, cta, tags, status, check_result, engine, degraded, created_at, updated_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           body = excluded.body,
           cta = excluded.cta,
           tags = excluded.tags,
           status = excluded.status,
           check_result = excluded.check_result,
           engine = excluded.engine,
           degraded = excluded.degraded,
           updated_at = excluded.updated_at`,
      )
      .run(
        draft.id,
        draft.itemId,
        draft.channel,
        draft.label,
        draft.title,
        draft.body,
        draft.cta,
        JSON.stringify(draft.tags),
        draft.status,
        JSON.stringify(draft.checkResult),
        draft.engine,
        draft.degraded ? 1 : 0,
        draft.updatedAt,
        draft.updatedAt,
      )
  }

  channelDrafts(itemId: string): ChannelDraftRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM channel_drafts WHERE item_id = ? ORDER BY updated_at ASC')
      .all(itemId) as unknown as {
        id: string
        item_id: string
        channel: string
        label: string
        title: string
        body: string
        cta: string
        tags: string
        status: string
        check_result: string
        engine: string
        degraded: number
        updated_at: string
      }[]
    return rows.map(row => ({
      id: row.id,
      itemId: row.item_id,
      channel: row.channel,
      label: row.label,
      title: row.title,
      body: row.body,
      cta: row.cta,
      tags: parseJson(row.tags, []),
      status: row.status as ChannelDraftRecord['status'],
      checkResult: parseJson(row.check_result, []),
      engine: row.engine,
      degraded: Boolean(row.degraded),
      updatedAt: row.updated_at,
    }))
  }

  getChannelDraft(id: string): ChannelDraftRecord | undefined {
    const row = this.db.prepare('SELECT item_id FROM channel_drafts WHERE id = ?').get(id) as { item_id: string } | undefined
    if (!row) return undefined
    return this.channelDrafts(row.item_id).find(draft => draft.id === id)
  }

  deleteChannelDrafts(itemId: string): void {
    this.db.prepare('DELETE FROM channel_drafts WHERE item_id = ?').run(itemId)
  }

  savePerformanceSnapshot(snapshot: PerformanceSnapshot): void {
    this.db
      .prepare(
        `INSERT INTO performance_snapshots(id, item_id, production_id, channel, label, url, views, likes, saves, comments, shares, follows, captured_at, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           label = excluded.label,
           url = excluded.url,
           views = excluded.views,
           likes = excluded.likes,
           saves = excluded.saves,
           comments = excluded.comments,
           shares = excluded.shares,
           follows = excluded.follows,
           captured_at = excluded.captured_at`,
      )
      .run(
        snapshot.id,
        snapshot.itemId,
        snapshot.productionId ?? null,
        snapshot.channel,
        snapshot.label,
        snapshot.url ?? null,
        snapshot.views,
        snapshot.likes,
        snapshot.saves,
        snapshot.comments,
        snapshot.shares,
        snapshot.follows,
        snapshot.capturedAt,
        snapshot.createdAt,
      )
  }

  performanceSnapshots(itemId: string, limit = 200): PerformanceSnapshot[] {
    const rows = this.db
      .prepare('SELECT * FROM performance_snapshots WHERE item_id = ? ORDER BY captured_at DESC, created_at DESC LIMIT ?')
      .all(itemId, Math.max(1, Math.min(1000, limit))) as unknown as PerformanceRow[]
    return rows.map(row => ({
      id: row.id,
      itemId: row.item_id,
      productionId: row.production_id ?? undefined,
      channel: row.channel,
      label: row.label,
      url: row.url ?? undefined,
      views: row.views,
      likes: row.likes,
      saves: row.saves,
      comments: row.comments,
      shares: row.shares,
      follows: row.follows,
      capturedAt: row.captured_at,
      createdAt: row.created_at,
    }))
  }

  deletePerformanceSnapshot(id: string): boolean {
    const result = this.db.prepare('DELETE FROM performance_snapshots WHERE id = ?').run(id)
    return Number(result.changes) > 0
  }

  performanceReport(itemId: string): PerformanceReport {
    const snapshots = this.performanceSnapshots(itemId)
    const latest = new Map<string, PerformanceSnapshot>()
    for (const snapshot of snapshots) {
      if (!latest.has(snapshot.channel)) latest.set(snapshot.channel, snapshot)
    }
    const channels = [...latest.values()]
      .map(snapshot => ({
        channel: snapshot.channel,
        label: snapshot.label,
        views: snapshot.views,
        likes: snapshot.likes,
        saves: snapshot.saves,
        comments: snapshot.comments,
        shares: snapshot.shares,
        follows: snapshot.follows,
        engagementRate: ratio(snapshot.likes + snapshot.saves + snapshot.comments + snapshot.shares, snapshot.views),
        saveRate: ratio(snapshot.saves, snapshot.views),
        followRate: ratio(snapshot.follows, snapshot.views),
        latestAt: snapshot.capturedAt,
      }))
      .sort((left, right) => right.views - left.views)
    const totals = channels.reduce((sum, channel) => ({
      views: sum.views + channel.views,
      likes: sum.likes + channel.likes,
      saves: sum.saves + channel.saves,
      comments: sum.comments + channel.comments,
      shares: sum.shares + channel.shares,
      follows: sum.follows + channel.follows,
      engagementRate: 0,
      saveRate: 0,
      followRate: 0,
    }), {
      views: 0,
      likes: 0,
      saves: 0,
      comments: 0,
      shares: 0,
      follows: 0,
      engagementRate: 0,
      saveRate: 0,
      followRate: 0,
    })
    totals.engagementRate = ratio(totals.likes + totals.saves + totals.comments + totals.shares, totals.views)
    totals.saveRate = ratio(totals.saves, totals.views)
    totals.followRate = ratio(totals.follows, totals.views)
    return {
      itemId,
      channels,
      totals,
      snapshotCount: snapshots.length,
      note: '按渠道取最新一条累计数据计算互动率；样本不足时只做方向参考。',
    }
  }

  saveGeneratedImage(image: GeneratedImage): void {
    this.db
      .prepare(
        `INSERT INTO generated_images(id, item_id, production_id, kind, image_index, prompt, caption, url, model, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           prompt = excluded.prompt,
           caption = excluded.caption,
           url = excluded.url,
           model = excluded.model`,
      )
      .run(
        image.id,
        image.itemId,
        image.productionId ?? null,
        image.kind,
        image.index ?? null,
        image.prompt,
        image.caption ?? null,
        image.url,
        image.model,
        image.createdAt,
      )
  }

  generatedImages(itemId: string): GeneratedImage[] {
    const rows = this.db
      .prepare('SELECT * FROM generated_images WHERE item_id = ? ORDER BY created_at DESC')
      .all(itemId) as unknown as GeneratedImageRow[]
    return rows.map(row => ({
      id: row.id,
      itemId: row.item_id,
      productionId: row.production_id ?? undefined,
      kind: row.kind === 'cover' ? 'cover' : 'image',
      ...(row.image_index !== null ? { index: row.image_index } : {}),
      prompt: row.prompt,
      caption: row.caption ?? undefined,
      url: row.url,
      model: row.model,
      createdAt: row.created_at,
    }))
  }

  savePublishJob(job: PublishJob): void {
    this.db
      .prepare(
        `INSERT INTO publish_jobs(id, item_id, draft_id, channel, label, title, status, scheduled_at, approved_at, published_at, link, error, export_path, check_result, created_at, updated_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           scheduled_at = excluded.scheduled_at,
           approved_at = excluded.approved_at,
           published_at = excluded.published_at,
           link = excluded.link,
           error = excluded.error,
           export_path = excluded.export_path,
           check_result = excluded.check_result,
           updated_at = excluded.updated_at`,
      )
      .run(
        job.id,
        job.itemId,
        job.draftId,
        job.channel,
        job.label,
        job.title,
        job.status,
        job.scheduledAt ?? null,
        job.approvedAt ?? null,
        job.publishedAt ?? null,
        job.link ?? null,
        job.error ?? null,
        job.exportPath ?? null,
        JSON.stringify(job.checkResult),
        job.createdAt,
        job.updatedAt,
      )
  }

  publishJobs(): PublishJob[] {
    const rows = this.db
      .prepare('SELECT * FROM publish_jobs ORDER BY COALESCE(scheduled_at, created_at) ASC')
      .all() as unknown as {
        id: string
        item_id: string
        draft_id: string
        channel: string
        label: string
        title: string
        status: string
        scheduled_at: string | null
        approved_at: string | null
        published_at: string | null
        link: string | null
        error: string | null
        export_path: string | null
        check_result: string
        created_at: string
        updated_at: string
      }[]
    return rows.map(row => ({
      id: row.id,
      itemId: row.item_id,
      draftId: row.draft_id,
      channel: row.channel,
      label: row.label,
      title: row.title,
      status: row.status as PublishStatus,
      scheduledAt: row.scheduled_at ?? undefined,
      approvedAt: row.approved_at ?? undefined,
      publishedAt: row.published_at ?? undefined,
      link: row.link ?? undefined,
      error: row.error ?? undefined,
      exportPath: row.export_path ?? undefined,
      checkResult: parseJson(row.check_result, []),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  }

  publishJob(id: string): PublishJob | undefined {
    return this.publishJobs().find(job => job.id === id)
  }

  createPublishJobs(itemId: string): PublishJob[] {
    const item = this.loadState().items.find(row => row.id === itemId)
    if (!item) return []
    const drafts = this.channelDrafts(itemId)
    for (const draft of drafts) {
      if (draft.status === 'blocked') continue
      const id = `pub_${draft.id}`
      if (this.publishJob(id)) continue
      const now = new Date().toISOString()
      this.savePublishJob({
        id,
        itemId,
        draftId: draft.id,
        channel: draft.channel,
        label: draft.label,
        title: draft.title,
        status: 'pending_review',
        scheduledAt: item.scheduledAt ?? undefined,
        checkResult: draft.checkResult,
        createdAt: now,
        updatedAt: now,
      })
    }
    return this.publishJobs().filter(job => job.itemId === itemId)
  }

  updatePublishJob(id: string, patch: Partial<Pick<PublishJob, 'status' | 'scheduledAt' | 'approvedAt' | 'publishedAt' | 'link' | 'error' | 'exportPath'>>): PublishJob | undefined {
    const job = this.publishJob(id)
    if (!job) return undefined
    const next: PublishJob = { ...job, ...patch, updatedAt: new Date().toISOString() }
    this.savePublishJob(next)
    return next
  }

  private topicCandidateFromRow(row: TopicCandidateRow): TopicCandidate {
    return {
      id: row.id,
      title: row.title,
      summary: row.summary,
      url: row.url,
      sourceId: row.source_id as TopicCandidate['sourceId'],
      sourceLabel: row.source_label,
      track: row.track as TopicCandidate['track'],
      kind: row.kind as TopicCandidate['kind'],
      author: row.author ?? undefined,
      publishedAt: row.published_at ?? undefined,
      collectedAt: row.collected_at,
      signal: Math.max(1, Math.min(3, row.signal)) as TopicCandidate['signal'],
      signalDetail: row.signal_detail,
      coverUrl: row.cover_url ?? undefined,
      importedItemId: row.imported_item_id ?? undefined,
    }
  }

  listTopicCandidates(limit = 1000): TopicCandidate[] {
    const rows = this.db
      .prepare('SELECT * FROM topic_candidates ORDER BY signal DESC, COALESCE(published_at, collected_at) DESC LIMIT ?')
      .all(Math.max(1, Math.min(5000, limit))) as unknown as TopicCandidateRow[]
    return rows.map(row => this.topicCandidateFromRow(row))
  }

  topicCandidatesByIds(ids: string[]): TopicCandidate[] {
    const unique = [...new Set(ids)].slice(0, 100)
    if (!unique.length) return []
    const placeholders = unique.map(() => '?').join(', ')
    const rows = this.db
      .prepare(`SELECT * FROM topic_candidates WHERE id IN (${placeholders})`)
      .all(...unique) as unknown as TopicCandidateRow[]
    const byId = new Map(rows.map(row => [row.id, this.topicCandidateFromRow(row)]))
    return unique.map(id => byId.get(id)).filter((row): row is TopicCandidate => Boolean(row))
  }

  addTopicCandidates(candidates: TopicCandidateDraft[]): {
    added: number
    duplicates: number
    candidates: TopicCandidate[]
    existing: TopicCandidate[]
  } {
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO topic_candidates(
        id, title, title_key, summary, url, source_id, source_label, track, kind,
        author, published_at, collected_at, signal, signal_detail, cover_url, imported_item_id
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `)
    const added: TopicCandidate[] = []
    const existing: TopicCandidate[] = []
    const collectedAt = nowIso()
    for (const candidate of candidates.slice(0, 300)) {
      const title = candidate.title.trim().slice(0, 200)
      const url = candidate.url.trim().slice(0, 2048)
      const titleKey = normalizeTopicTitle(title)
      if (!title || !titleKey || !url) continue
      const id = newId('tc')
      const result = insert.run(
        id,
        title,
        titleKey,
        candidate.summary.slice(0, 600),
        url,
        candidate.sourceId,
        candidate.sourceLabel.slice(0, 80),
        candidate.track,
        candidate.kind,
        candidate.author?.slice(0, 80) ?? null,
        candidate.publishedAt ?? null,
        collectedAt,
        Math.max(1, Math.min(3, candidate.signal)),
        candidate.signalDetail.slice(0, 240),
        candidate.coverUrl ?? null,
      )
      if (Number(result.changes) > 0) {
        const row = this.db.prepare('SELECT * FROM topic_candidates WHERE id = ?').get(id) as unknown as TopicCandidateRow
        added.push(this.topicCandidateFromRow(row))
      } else {
        const row = this.db
          .prepare('SELECT * FROM topic_candidates WHERE title_key = ?')
          .get(titleKey) as unknown as TopicCandidateRow | undefined
        if (row) existing.push(this.topicCandidateFromRow(row))
      }
    }
    return { added: added.length, duplicates: existing.length, candidates: added, existing }
  }

  markTopicCandidatesImported(pairs: { candidateId: string; itemId: string }[]): void {
    const update = this.db.prepare('UPDATE topic_candidates SET imported_item_id = ? WHERE id = ?')
    for (const pair of pairs.slice(0, 100)) {
      if (!pair.candidateId || !pair.itemId) continue
      update.run(pair.itemId, pair.candidateId)
    }
  }

  deleteTopicCandidates(ids: string[]): number {
    const unique = [...new Set(ids)].slice(0, 200)
    if (!unique.length) return 0
    const placeholders = unique.map(() => '?').join(', ')
    const result = this.db
      .prepare(`DELETE FROM topic_candidates WHERE id IN (${placeholders})`)
      .run(...unique)
    return Number(result.changes)
  }

  saveCollectRun(run: CollectRunSummary, logs: Omit<CollectRunLog, 'id' | 'runId'>[]): CollectRunLog[] {
    this.db
      .prepare(`
        INSERT OR REPLACE INTO collect_runs(id, started_at, finished_at, status, added, duplicates, failed, sources)
        VALUES(?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        run.id,
        run.startedAt,
        run.finishedAt,
        run.status,
        run.added,
        run.duplicates,
        run.failed,
        JSON.stringify(run.sources),
      )
    this.db.prepare('DELETE FROM collect_logs WHERE run_id = ?').run(run.id)
    const insert = this.db.prepare(`
      INSERT INTO collect_logs(id, run_id, at, level, source, title, detail, amount)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const saved: CollectRunLog[] = []
    for (const log of logs.slice(0, 100)) {
      const row: CollectRunLog = {
        id: newId('cl'),
        runId: run.id,
        ...log,
      }
      insert.run(
        row.id,
        row.runId,
        row.at,
        row.level,
        row.source.slice(0, 80),
        row.title.slice(0, 160),
        row.detail.slice(0, 600),
        row.amount ?? null,
      )
      saved.push(row)
    }
    this.db.prepare('DELETE FROM collect_logs WHERE id NOT IN (SELECT id FROM collect_logs ORDER BY at DESC LIMIT 1000)').run()
    return saved
  }

  latestCollectRun(): CollectRunSummary | undefined {
    const row = this.db
      .prepare('SELECT * FROM collect_runs ORDER BY finished_at DESC LIMIT 1')
      .get() as unknown as CollectRunRow | undefined
    if (!row) return undefined
    return {
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      status: row.status as CollectRunSummary['status'],
      added: row.added,
      duplicates: row.duplicates,
      failed: row.failed,
      sources: parseJson(row.sources, []),
    }
  }

  collectLogs(runId: string, limit = 100): CollectRunLog[] {
    const rows = this.db
      .prepare('SELECT * FROM collect_logs WHERE run_id = ? ORDER BY at ASC LIMIT ?')
      .all(runId, Math.max(1, Math.min(500, limit))) as unknown as CollectLogRow[]
    return rows.map(row => ({
      id: row.id,
      runId: row.run_id,
      at: row.at,
      level: row.level as CollectRunLog['level'],
      source: row.source,
      title: row.title,
      detail: row.detail,
      amount: row.amount ?? undefined,
    }))
  }

  account(email: string): {
    email: string
    passwordHash: string
    createdAt: string
    emailVerifiedAt?: string
    verificationProvider?: string
  } | undefined {
    const row = this.db
      .prepare('SELECT email, password_hash, created_at, updated_at, email_verified_at, verification_provider FROM local_accounts WHERE email = ?')
      .get(email) as unknown as LocalAccountRow | undefined
    if (!row) return undefined
    return {
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      ...(row.email_verified_at ? { emailVerifiedAt: row.email_verified_at } : {}),
      ...(row.verification_provider ? { verificationProvider: row.verification_provider } : {}),
    }
  }

  createAccount(
    email: string,
    passwordHash: string,
    verification?: { verifiedAt?: string; provider?: string },
  ): User {
    const createdAt = nowIso()
    this.db
      .prepare(
        `INSERT INTO local_accounts(email, password_hash, created_at, updated_at, email_verified_at, verification_provider)
         VALUES(?, ?, ?, ?, ?, ?)`,
      )
      .run(email, passwordHash, createdAt, createdAt, verification?.verifiedAt ?? null, verification?.provider ?? null)
    this.ensureTrial(email)
    return { id: email, email, emailMasked: maskEmail(email), createdAt }
  }

  createEmailChallenge(input: {
    email: string
    purpose: string
    codeHash: string
    codeSalt: string
    expiresAt: string
    deviceId?: string
  }): EmailChallengeRecord {
    const id = `emc_${randomBytes(12).toString('hex')}`
    const createdAt = nowIso()
    this.db
      .prepare(
        `INSERT INTO email_challenges(id, email, purpose, code_hash, code_salt, attempts, created_at, expires_at, device_id)
         VALUES(?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      )
      .run(id, input.email, input.purpose, input.codeHash, input.codeSalt, createdAt, input.expiresAt, input.deviceId ?? null)
    return {
      id,
      email: input.email,
      purpose: input.purpose,
      codeHash: input.codeHash,
      codeSalt: input.codeSalt,
      attempts: 0,
      createdAt,
      expiresAt: input.expiresAt,
      ...(input.deviceId ? { deviceId: input.deviceId } : {}),
    }
  }

  emailChallenge(id: string): EmailChallengeRecord | undefined {
    const row = this.db
      .prepare('SELECT * FROM email_challenges WHERE id = ?')
      .get(id) as unknown as EmailChallengeRow | undefined
    if (!row) return undefined
    return {
      id: row.id,
      email: row.email,
      purpose: row.purpose,
      codeHash: row.code_hash,
      codeSalt: row.code_salt,
      attempts: row.attempts,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      ...(row.consumed_at ? { consumedAt: row.consumed_at } : {}),
      ...(row.device_id ? { deviceId: row.device_id } : {}),
    }
  }

  emailChallengeStats(email: string, purpose: string): {
    lastSentAt?: string
    hourCount: number
    dayCount: number
    globalDayCount: number
  } {
    const now = Date.now()
    const hourAgo = new Date(now - 60 * 60 * 1000).toISOString()
    const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString()
    const last = this.db
      .prepare('SELECT created_at FROM email_challenges WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1')
      .get(email, purpose) as { created_at: string } | undefined
    const hour = this.db
      .prepare('SELECT COUNT(*) AS count FROM email_challenges WHERE email = ? AND purpose = ? AND created_at >= ?')
      .get(email, purpose, hourAgo) as { count: number }
    const day = this.db
      .prepare('SELECT COUNT(*) AS count FROM email_challenges WHERE email = ? AND purpose = ? AND created_at >= ?')
      .get(email, purpose, dayAgo) as { count: number }
    const globalDay = this.db
      .prepare('SELECT COUNT(*) AS count FROM email_challenges WHERE created_at >= ?')
      .get(dayAgo) as { count: number }
    return {
      ...(last ? { lastSentAt: last.created_at } : {}),
      hourCount: hour.count,
      dayCount: day.count,
      globalDayCount: globalDay.count,
    }
  }

  invalidateEmailChallenges(email: string, purpose: string): void {
    this.db
      .prepare('UPDATE email_challenges SET consumed_at = ? WHERE email = ? AND purpose = ? AND consumed_at IS NULL')
      .run(nowIso(), email, purpose)
  }

  consumeEmailChallenge(id: string): void {
    this.db.prepare('UPDATE email_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL').run(nowIso(), id)
  }

  incrementEmailChallengeAttempts(id: string): number {
    this.db.prepare('UPDATE email_challenges SET attempts = attempts + 1 WHERE id = ?').run(id)
    const row = this.db.prepare('SELECT attempts FROM email_challenges WHERE id = ?').get(id) as { attempts: number } | undefined
    return row?.attempts ?? 0
  }

  updateAccountPassword(email: string, passwordHash: string): boolean {
    const result = this.db
      .prepare('UPDATE local_accounts SET password_hash = ?, updated_at = ? WHERE email = ?')
      .run(passwordHash, nowIso(), email)
    return Number(result.changes) > 0
  }

  createSession(
    email: string,
    deviceId?: string,
    deviceName?: string,
    remember = true,
  ): { token: string; user: User } {
    const account = this.account(email)
    if (!account) throw new Error('本机账号不存在')
    this.ensureTrial(email)
    const token = randomBytes(32).toString('hex')
    const createdAt = nowIso()
    const ttl = remember ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000
    const expiresAt = new Date(Date.now() + ttl).toISOString()
    this.db
      .prepare(
        'INSERT INTO sessions(token_hash, email, created_at, expires_at, device_id, device_name) VALUES(?, ?, ?, ?, ?, ?)',
      )
      .run(hashToken(token), email, createdAt, expiresAt, deviceId ?? null, deviceName ?? null)
    if (deviceId) {
      this.db
        .prepare(
          `INSERT INTO devices(id, email, name, last_seen_at) VALUES(?, ?, ?, ?)
           ON CONFLICT(id, email) DO UPDATE SET name = excluded.name, last_seen_at = excluded.last_seen_at`,
        )
        .run(deviceId, email, deviceName ?? '本机设备', createdAt)
    }
    return {
      token,
      user: { id: email, email, emailMasked: maskEmail(email), createdAt: account.createdAt },
    }
  }

  getSession(token: string | undefined): User | null {
    if (!token) return null
    const row = this.db
      .prepare('SELECT email, expires_at FROM sessions WHERE token_hash = ?')
      .get(hashToken(token)) as { email: string; expires_at: string } | undefined
    if (!row) return null
    if (Date.parse(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
      return null
    }
    const account = this.account(row.email)
    if (!account) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
      return null
    }
    this.ensureTrial(row.email)
    return {
      id: row.email,
      email: row.email,
      emailMasked: maskEmail(row.email),
      createdAt: account.createdAt,
    }
  }

  deleteSession(token: string | undefined): void {
    if (!token) return
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
  }

  deleteOtherSessions(email: string, keepToken?: string): void {
    if (keepToken) {
      this.db
        .prepare('DELETE FROM sessions WHERE email = ? AND token_hash <> ?')
        .run(email, hashToken(keepToken))
    } else {
      this.db.prepare('DELETE FROM sessions WHERE email = ?').run(email)
    }
  }

  close(): void {
    this.db.close()
  }
}
