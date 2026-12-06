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

export const newsyncHandlers: MockHandler[] = [
  // ---- 剪辑项目库：列表返回空，新建时回一个合法项目 ----
  (ctx) => {
    if (ctx.path === '/v1/editor/projects' && ctx.method === 'GET') {
      return json([])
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
