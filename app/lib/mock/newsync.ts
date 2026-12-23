// ============================================================================
// Mock：v1.3.5 ~ v1.3.8 新增的接口（演示站同步补丁）
// ----------------------------------------------------------------------------
// 上游在 v1.3.5 之后新增了剪辑工作流（/v1/editor/*）、成片发布（/v1/outputs/*）、
// 单场分享（/v1/sessions/{id}/share）等接口。演示站没有真实后端，这里给出
// **最小可用的空数据**，让新页面能正常渲染空态而不是 404 报错。
//
// 原则：只回「不会崩」的合法空结构；真实交互（剪辑、导出、发布）在演示站里
// 不做承诺，界面上会显示空列表 / 未生成。
// ============================================================================

import type { MockHandler } from './types'
import { json, ok } from './util'
import { NOW_SEC } from './state'

/** 演示站固定的分享密钥前缀（不是真实签名，只让链接看起来成立） */
const DEMO_SHARE_SECRET = 'demo-share-secret'

/**
 * 剪辑项目库的演示工程（仅静态展示用）。
 * 结构与上游 ProjectSummary 一致：{id, session_id, name, revision, created_at, updated_at}。
 * 时间戳相对 NOW_SEC 生成；注意前端 `new Date()` 按毫秒解析，所以要 ×1000，
 * 否则会显示成 1970 年。
 */
const NOW_MS = NOW_SEC * 1000
const DEMO_PROJECTS = [
  { id: 101, session_id: 5101, name: '老番茄 8 月 24 日直播 · 精剪版', revision: 12, created_at: NOW_MS - 86400e3 * 3, updated_at: NOW_MS - 3600e3 * 2 },
  { id: 102, session_id: 5102, name: '周末游戏实况 · 高能名场面合集', revision: 8, created_at: NOW_MS - 86400e3 * 6, updated_at: NOW_MS - 86400e3 * 1 },
  { id: 103, session_id: 5103, name: '王者荣耀排位 · 五杀回放', revision: 5, created_at: NOW_MS - 86400e3 * 9, updated_at: NOW_MS - 86400e3 * 3 },
  { id: 104, session_id: null, name: '新品开箱 Vlog · 待复盘', revision: 3, created_at: NOW_MS - 86400e3 * 12, updated_at: NOW_MS - 86400e3 * 7 },
  { id: 105, session_id: 5105, name: '天涯明月刀 · 帮派战高光', revision: 21, created_at: NOW_MS - 86400e3 * 15, updated_at: NOW_MS - 86400e3 * 10 },
  { id: 106, session_id: null, name: 'DNF 手游 · 副本速通解说', revision: 2, created_at: NOW_MS - 86400e3 * 20, updated_at: NOW_MS - 86400e3 * 18 },
]

export const newsyncHandlers: MockHandler[] = [
  // ---- 剪辑项目库：返回一小组演示工程，让真实项目库组件有内容可渲染 ----
  (ctx) => {
    if (ctx.path === '/v1/editor/projects' && ctx.method === 'GET') {
      return json(DEMO_PROJECTS)
    }
    if (ctx.path === '/v1/editor/projects' && ctx.method === 'POST') {
      const body = ctx.body ?? {}
      const now = NOW_SEC
      return json(
        {
          id: Math.floor(now % 100000),
          session_id: typeof body.session_id === 'number' ? body.session_id : null,
          name: typeof body.name === 'string' && body.name ? body.name : '演示项目',
          revision: 1,
          created_at: now,
          updated_at: now,
        },
        201,
      )
    }
    return undefined
  },

  // ---- 编辑器初始化相关：返回空配置，避免首屏请求直接 404 ----
  (ctx) => {
    if (!ctx.path.startsWith('/v1/editor/')) return undefined
    if (ctx.path === '/v1/editor/setup' && ctx.method === 'GET') {
      // 编辑器自检：演示站没有 FFmpeg / 模型，全部标记为不可用
      return json({ ok: false, checks: [] })
    }
    if (ctx.path === '/v1/editor/keys' && ctx.method === 'GET') return json([])
    if (ctx.path === '/v1/editor/model' && ctx.method === 'GET') {
      return json({ provider: '', model: '', base_url: '', has_key: false })
    }
    if (ctx.path === '/v1/editor/generators' && ctx.method === 'GET') return json([])
    if (ctx.path === '/v1/editor/transcription' && ctx.method === 'GET') {
      return json({ state: 'idle', languages: [] })
    }
    return undefined
  },

  // ---- 成片与导出：列表 / 处理中都返回合法空结构 ----
  (ctx) => {
    if (ctx.method !== 'GET') return undefined
    if (ctx.path === '/v1/outputs/processing') return json({ tasks: [], total: 0 })
    if (ctx.path === '/v1/outputs') return json({ jobs: [], total: 0 })
    return undefined
  },

  // ---- 访客分享链接：演示站没有真实录像，打开后显示空列表 ----
  (ctx) => {
    const m = ctx.path.match(/^\/v1\/shared\/(\d+)\/(open|items)$/)
    if (!m) return undefined
    if (m[2] === 'open' && ctx.method === 'POST') return ok()
    if (m[2] === 'items' && ctx.method === 'GET') {
      return json({ title: '演示站分享（无真实录像）', items: [] })
    }
    return undefined
  },

  // ---- 单场录像分享：回一个 secret，前端自己拼链接 ----
  (ctx) => {
    const m = ctx.path.match(/^\/v1\/sessions\/(\d+)\/share$/)
    if (m && ctx.method === 'POST') {
      return json({ secret: DEMO_SHARE_SECRET })
    }
    return undefined
  },

  // ---- 其它演示站无能力实现的编辑器写接口：接受并回成功，避免红色报错 ----
  (ctx) => {
    if (!ctx.path.startsWith('/v1/editor/') && !ctx.path.startsWith('/v1/outputs/')) return undefined
    if (ctx.method === 'GET') return json([])
    return ok()
  },
]
