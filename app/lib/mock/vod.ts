// ============================================================================
// Mock：多平台点播（VOD）下载
// ----------------------------------------------------------------------------
// 对应上游 v1.4.0 起的 `/v1/vod/*`（WebUI「视频下载」页 `/downloads`）：
//   GET    /v1/vod/platforms
//   POST   /v1/vod/probe
//   GET    /v1/vod/tasks
//   POST   /v1/vod/tasks                    （201）
//   GET    /v1/vod/tasks/{id}
//   DELETE /v1/vod/tasks/{id}               （204，?delete_file=1 连文件一起删）
//   POST   /v1/vod/tasks/{id}/cancel
//   POST   /v1/vod/tasks/{id}/retry
//   GET    /v1/vod/tasks/{id}/file          （播放 / 下载成品）
//   POST   /v1/vod/tasks/{id}/upload        （202，投到上传队列）
//
// 数据有状态：新建的任务会「真的在下载」——按时间推进 queued → probing →
// downloading → muxing → completed，进度与速度都是算出来的，刷新页面复位。
// ============================================================================

import type { MockCtx, MockHandler } from './types'
import { json, noContent, notFound, badRequest, ok } from './util'
import { uploadHandlers } from './uploads'

/* ============ 平台元数据（与后端 supported_vod_platforms 对齐） ============ */

const PLATFORMS = [
  { id: 'bilibili', name: 'bilibili', display_name: 'B 站', example_urls: ['https://www.bilibili.com/video/BV1xx411c7mD'], supports_quality_selection: true, supports_multi_page: true },
  { id: 'youtube', name: 'youtube', display_name: 'YouTube', example_urls: ['https://www.youtube.com/watch?v=dQw4w9WgXcQ'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'douyin', name: 'douyin', display_name: '抖音', example_urls: ['https://www.douyin.com/video/7000000000000000000'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'tiktok', name: 'tiktok', display_name: 'TikTok', example_urls: ['https://www.tiktok.com/@user/video/7000000000000000000'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'kuaishou', name: 'kuaishou', display_name: '快手', example_urls: ['https://www.kuaishou.com/short-video/xxxx'], supports_quality_selection: false, supports_multi_page: false },
  { id: 'xiaohongshu', name: 'xiaohongshu', display_name: '小红书', example_urls: ['https://www.xiaohongshu.com/explore/xxxx'], supports_quality_selection: false, supports_multi_page: false },
  { id: 'weibo', name: 'weibo', display_name: '微博', example_urls: ['https://weibo.com/tv/show/1034:xxxx'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'twitter', name: 'twitter', display_name: 'X (Twitter)', example_urls: ['https://x.com/user/status/1000000000000000000'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'acfun', name: 'acfun', display_name: 'AcFun', example_urls: ['https://www.acfun.cn/v/ac12345678'], supports_quality_selection: true, supports_multi_page: true },
  { id: 'twitch', name: 'twitch', display_name: 'Twitch', example_urls: ['https://www.twitch.tv/videos/1000000000'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'vimeo', name: 'vimeo', display_name: 'Vimeo', example_urls: ['https://vimeo.com/76979871'], supports_quality_selection: true, supports_multi_page: false },
  { id: 'direct', name: 'direct', display_name: '直链 / HLS / 通用网页', example_urls: ['https://example.com/video.mp4'], supports_quality_selection: true, supports_multi_page: false },
]

/* ============ 解析结果（假数据，但字段与 vod/types.rs 一一对应） ============ */

interface MockFormat {
  format_id: string
  label: string
  quality_rank: number
  width: number | null
  height: number | null
  fps: number | null
  vcodec: string | null
  acodec: string | null
  bitrate_kbps: number | null
  filesize: number | null
  ext: string
  kind: any
  requires_login: boolean
  audio_only: boolean
}

const SAMPLE_TITLES = [
  ['【4K 修复】深夜直播间名场面合集', '老番茄'],
  ['2026 秋季赛 · 决胜局完整回放', '解说小课堂'],
  ['从零搭一套直播录制环境（完整版）', '阿瓦隆研究所'],
  ['城市夜骑 4K 骑行日记 Ep.12', '一路向北'],
  ['单机游戏全流程 · 第 8 章', '摸鱼主播'],
]

const DEMO_URL = 'https://www.bilibili.com/video/BV1xx411c7mD'

function pickTitle(url: string): [string, string] {
  let h = 0
  for (let i = 0; i < url.length; i++) h = (h * 31 + url.charCodeAt(i)) >>> 0
  return SAMPLE_TITLES[h % SAMPLE_TITLES.length] as [string, string]
}

function detectPlatform(url: string): string {
  const u = url.toLowerCase()
  if (u.includes('bilibili.com') || u.includes('b23.tv')) return 'bilibili'
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube'
  if (u.includes('douyin.com')) return 'douyin'
  if (u.includes('tiktok.com')) return 'tiktok'
  if (u.includes('kuaishou.com')) return 'kuaishou'
  if (u.includes('xiaohongshu.com') || u.includes('xhslink.com')) return 'xiaohongshu'
  if (u.includes('weibo.com') || u.includes('weibo.cn')) return 'weibo'
  if (u.includes('twitter.com') || u.includes('x.com')) return 'twitter'
  if (u.includes('acfun.cn')) return 'acfun'
  if (u.includes('twitch.tv')) return 'twitch'
  if (u.includes('vimeo.com')) return 'vimeo'
  return 'direct'
}

function makeFormats(durationSecs: number, ext = 'mp4'): MockFormat[] {
  // 码率按「接近真实」估：4K ≈ 16 Mbps，1080p ≈ 6 Mbps …
  const tiers: Array<[string, string, number, number, number, number, boolean]> = [
    ['4k', '4K 超清', 4, 3840, 2160, 16000, true],
    ['1080p60', '1080P60 高帧率', 3, 1920, 1080, 8000, true],
    ['1080p', '1080P 高清', 2, 1920, 1080, 6000, true],
    ['720p', '720P 高清', 1, 1280, 720, 3000, false],
    ['480p', '480P 清晰', 0, 854, 480, 1200, false],
  ]
  const out: MockFormat[] = tiers.map(([id, label, rank, w, h, kbps, login]) => ({
    format_id: id,
    label,
    quality_rank: rank,
    width: w,
    height: h,
    fps: id.includes('60') ? 60 : 30,
    vcodec: 'avc1.640028',
    acodec: 'mp4a.40.2',
    bitrate_kbps: kbps,
    filesize: Math.round((kbps * 1000 * durationSecs) / 8),
    ext,
    kind: { type: 'dash', video_url: `https://example.invalid/${id}/video.m4s`, audio_url: `https://example.invalid/${id}/audio.m4s` },
    requires_login: login,
    audio_only: false,
  }))
  out.push({
    format_id: 'audio',
    label: '仅音频 (M4A 128k)',
    quality_rank: -1,
    width: null,
    height: null,
    fps: null,
    vcodec: null,
    acodec: 'mp4a.40.2',
    bitrate_kbps: 128,
    filesize: Math.round((128 * 1000 * durationSecs) / 8),
    ext: 'm4a',
    kind: { type: 'dash', video_url: '', audio_url: 'https://example.invalid/audio.m4s' },
    requires_login: false,
    audio_only: true,
  })
  return out
}

function buildProbe(url: string, page?: number) {
  const [title, uploader] = pickTitle(url)
  const platform = detectPlatform(url)
  const duration = 1800 + (title.length * 37) % 3600
  const multiPage = platform === 'bilibili' || platform === 'acfun'
  return {
    platform,
    id: 'BV1xx411c7mD',
    title,
    uploader,
    duration_secs: duration,
    cover_url: null,
    webpage_url: url,
    description: '演示站假数据：这是一个由浏览器内 mock 层生成的解析结果，不代表真实视频。',
    current_page: multiPage ? (page ?? 1) : null,
    pages: multiPage
      ? [
          { index: 1, title: 'P1 开场与设备介绍', duration_secs: 726, url: `${url}?p=1` },
          { index: 2, title: 'P2 录制参数逐个过', duration_secs: 1042, url: `${url}?p=2` },
          { index: 3, title: 'P3 常见问题答疑', duration_secs: 659, url: `${url}?p=3` },
        ]
      : [],
    formats: makeFormats(duration),
  }
}

/* ============ 任务状态机 ============ */

interface MockTask {
  id: number
  url: string
  platform: string
  title: string
  uploader: string | null
  cover_url: string | null
  duration_secs: number | null
  page_index: number | null
  format_id: string
  format_label: string
  ext: string
  status: string
  stage: string | null
  total_bytes: number
  speed_bytes_per_sec: number
  file_name: string
  error: string | null
  created_at: number
  /** 任务开始时间（毫秒），进度由它推算 */
  started: number
  cancelled: boolean
  /** 完成之后固定下来，避免每次重算 */
  frozen_progress?: number
}

const now = () => Date.now()
let seq = 9100

function labelOfFormat(formatId: string): string {
  const f = makeFormats(3600).find((x) => x.format_id === formatId)
  return f ? f.label : formatId
}
function extOfFormat(formatId: string): string {
  const f = makeFormats(3600).find((x) => x.format_id === formatId)
  return f ? f.ext : 'mp4'
}
function bytesOfFormat(formatId: string, duration: number): number {
  const f = makeFormats(duration).find((x) => x.format_id === formatId)
  return f?.filesize ?? Math.round(duration * 750000)
}

const TASKS: MockTask[] = []

/** 预置两条任务：一条已完成、一条正在下载，页面一进来就有东西看 */
function seed() {
  if (TASKS.length) return
  const c1 = now() - 1000 * 60 * 25
  TASKS.push({
    id: seq++,
    url: DEMO_URL,
    platform: 'bilibili',
    title: '【直播回放】深夜杂谈 #128',
    uploader: '老番茄',
    cover_url: null,
    duration_secs: 5320,
    page_index: 1,
    format_id: '1080p',
    format_label: '1080P 高清',
    ext: 'mp4',
    status: 'completed',
    stage: 'completed',
    total_bytes: 3990000000,
    speed_bytes_per_sec: 0,
    file_name: '【直播回放】深夜杂谈 #128.mp4',
    error: null,
    created_at: c1,
    started: c1,
    cancelled: false,
    frozen_progress: 3990000000,
  })
  const c2 = now() - 1000 * 14
  TASKS.push({
    id: seq++,
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    platform: 'youtube',
    title: '城市夜骑 4K 骑行日记 Ep.12',
    uploader: '一路向北',
    cover_url: null,
    duration_secs: 2680,
    page_index: null,
    format_id: '4k',
    format_label: '4K 超清',
    ext: 'mp4',
    status: 'downloading',
    stage: 'downloading_video',
    total_bytes: 5360000000,
    speed_bytes_per_sec: 0,
    file_name: '城市夜骑 4K 骑行日记 Ep.12.mp4',
    error: null,
    created_at: c2,
    started: c2,
    cancelled: false,
  })
}
seed()

/** 按时间推进任务状态，返回给前端的视图 */
function advance(t: MockTask) {
  if (t.status === 'completed' || t.status === 'failed' || t.status === 'canceled') return t
  if (t.cancelled) {
    t.status = 'canceled'
    t.stage = null
    t.speed_bytes_per_sec = 0
    return t
  }
  const elapsed = (now() - t.started) / 1000
  // 总时长：按 8 MB/s 估，最少 25 秒，最多 4 分钟
  const totalSecs = Math.min(240, Math.max(25, t.total_bytes / (8 * 1024 * 1024)))
  const ratio = Math.min(1, elapsed / totalSecs)
  if (ratio >= 1) {
    t.status = 'completed'
    t.stage = 'completed'
    t.speed_bytes_per_sec = 0
    t.frozen_progress = t.total_bytes
    return t
  }
  if (ratio < 0.04) {
    t.status = 'probing'
    t.stage = 'probing'
  } else if (ratio < 0.94) {
    t.status = 'downloading'
    t.stage = ratio < 0.5 ? 'downloading_video' : 'downloading_audio'
  } else {
    t.status = 'muxing'
    t.stage = 'muxing'
  }
  const downloaded = Math.round(t.total_bytes * ratio)
  t.frozen_progress = downloaded
  t.speed_bytes_per_sec = t.status === 'downloading' ? 6_500_000 + Math.round(Math.random() * 3_000_000) : 0
  return t
}

function toView(t: MockTask) {
  const downloaded = t.status === 'completed' ? t.total_bytes : (t.frozen_progress ?? 0)
  return {
    id: t.id,
    url: t.url,
    platform: t.platform,
    title: t.title,
    uploader: t.uploader,
    cover_url: t.cover_url,
    duration_secs: t.duration_secs,
    page_index: t.page_index,
    format_id: t.format_id,
    format_label: t.format_label,
    ext: t.ext,
    status: t.status,
    stage: t.stage,
    downloaded_bytes: downloaded,
    total_bytes: t.total_bytes,
    speed_bytes_per_sec: t.speed_bytes_per_sec,
    segments_done: t.status === 'downloading' ? Math.round((downloaded / t.total_bytes) * 240) : null,
    segments_total: t.status === 'downloading' ? 240 : null,
    file_name: t.file_name,
    output_path: t.status === 'completed' ? `/opt/downloads/${t.file_name}` : null,
    error: t.error,
    created_at: new Date(t.created_at).toISOString(),
    updated_at: new Date().toISOString(),
    completed_at: t.status === 'completed' ? new Date(t.started + 60000).toISOString() : null,
  }
}

/* ============ 路由 ============ */

const TASK_RE = /^\/v1\/vod\/tasks\/(\d+)(?:\/(cancel|retry|file|upload))?$/

export const vodHandlers: MockHandler[] = [
  // 平台清单
  (ctx: MockCtx) =>
    ctx.method === 'GET' && ctx.path === '/v1/vod/platforms' ? json(PLATFORMS) : undefined,

  // 解析链接
  (ctx: MockCtx) => {
    if (ctx.method !== 'POST' || ctx.path !== '/v1/vod/probe') return undefined
    const url = String(ctx.body?.url ?? '').trim()
    if (!url) return badRequest('请提供视频链接')
    const page = Number(ctx.body?.page ?? 0) || undefined
    return json(buildProbe(url, page))
  },

  // 任务列表
  (ctx: MockCtx) => {
    if (ctx.method !== 'GET' || ctx.path !== '/v1/vod/tasks') return undefined
    TASKS.forEach(advance)
    return json(TASKS.map(toView))
  },

  // 新建任务
  (ctx: MockCtx) => {
    if (ctx.method !== 'POST' || ctx.path !== '/v1/vod/tasks') return undefined
    const body = ctx.body ?? {}
    const url = String(body.url ?? '').trim()
    if (!url) return badRequest('请提供视频链接')
    const info = buildProbe(url, body.page)
    const formatId = String(body.format_id ?? body.quality ?? '1080p')
    const duration = info.duration_secs ?? 1800
    const title = String(body.filename ?? info.title).replace(/\.[a-z0-9]+$/i, '')
    const ext = extOfFormat(formatId)
    const task: MockTask = {
      id: seq++,
      url,
      platform: info.platform,
      title,
      uploader: info.uploader,
      cover_url: null,
      duration_secs: duration,
      page_index: info.current_page,
      format_id: formatId,
      format_label: labelOfFormat(formatId),
      ext,
      status: 'queued',
      stage: null,
      total_bytes: bytesOfFormat(formatId, duration),
      speed_bytes_per_sec: 0,
      file_name: `${title}.${ext}`,
      error: null,
      created_at: now(),
      started: now(),
      cancelled: false,
    }
    TASKS.unshift(task)
    advance(task)
    return json(toView(task), 201)
  },

  // 单任务 / 动作
  (ctx: MockCtx) => {
    const m = ctx.path.match(TASK_RE)
    if (!m) return undefined
    const id = Number(m[1])
    const action = m[2]
    const t = TASKS.find((x) => x.id === id)
    if (!t) return notFound('下载任务不存在')

    if (action === 'file') {
      if (t.status !== 'completed') return json({ message: '下载尚未完成，文件暂不可用' }, 409)
      // 演示站没有真实文件：返回一段说明文本，播放器 / 下载链接不会白屏
      return new Response(`biliup 演示站：这里是「${t.file_name}」的占位内容（mock 数据，没有真实视频）。`, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      })
    }

    if (ctx.method === 'DELETE') {
      const idx = TASKS.findIndex((x) => x.id === id)
      if (idx >= 0) TASKS.splice(idx, 1)
      return noContent()
    }

    if (action === 'cancel') {
      if (t.status === 'completed') return json({ message: '任务已完成，无法取消' }, 409)
      t.cancelled = true
      advance(t)
      return json(toView(t))
    }

    if (action === 'retry') {
      t.cancelled = false
      t.status = 'queued'
      t.stage = null
      t.error = null
      t.started = now()
      t.created_at = now()
      t.frozen_progress = 0
      advance(t)
      return json(toView(t))
    }

    if (action === 'upload') {
      if (t.status !== 'completed') return json({ message: '只有已完成的下载任务才能投稿' }, 409)
      const templateId = Number(ctx.body?.template_id ?? 0)
      if (!templateId) return badRequest('请选择一个投稿模板')
      // 顺手往上传队列里塞一条，页面跳过去能看到
      const hook = uploadHandlers[0]
      if (hook) {
        try {
          hook({
            method: 'POST',
            path: '/v1/uploads',
            query: new URLSearchParams(),
            body: { files: [t.file_name], template_id: templateId },
            headers: new Headers(),
            url: new URL('http://localhost/v1/uploads'),
          } as MockCtx)
        } catch {
          /* 上传队列模块不接受这个形状也无所谓，这里只是锦上添花 */
        }
      }
      return json({ ok: true, message: '已加入上传队列' }, 202)
    }

    if (ctx.method === 'GET') {
      advance(t)
      return json(toView(t))
    }
    return undefined
  },
]
