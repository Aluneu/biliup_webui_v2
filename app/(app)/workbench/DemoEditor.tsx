'use client'

/**
 * 演示站剪辑台 · 高保真静态还原
 * ---------------------------------------------------------------------------
 * 上游真实编辑器依赖 62 条 /v1/editor/* 接口和真实媒体文件，mock 无法驱动。
 * 这里用静态数据 1:1 还原编辑器的视觉骨架（配色/布局取自上游 workspace 样式），
 * 让访客能直观看到 biliup 的剪辑能力；带轻微本地交互（选中片段 / 播放头移动），
 * 但不承诺真实剪辑功能。项目库页 (/workbench/projects) 用的是真实组件。
 */
import { useState } from 'react'
import {
  Clapperboard, Undo2, Redo2, Check, Download, Settings, Search,
  Film, Type, Music2, Sparkles, Wand2, Layers, Bot, PanelLeft, PanelRight,
  PanelBottom, Play, Pause, Volume2, Maximize, Magnet, Scissors, Slice, Hand,
  MousePointer2, ZoomIn, ZoomOut, Flag, Lock, Eye, Link2,
} from 'lucide-react'
import s from './demo-editor.module.css'

const railItems = [
  { icon: Film, label: '素材', active: true },
  { icon: Type, label: '文字' },
  { icon: Music2, label: '音频' },
  { icon: Sparkles, label: '特效' },
  { icon: Layers, label: '转场' },
  { icon: Wand2, label: '品牌' },
  { icon: Bot, label: '助手' },
]

const library = [
  { name: '老番茄_直播_8月24日_P01.mp4', meta: '屏幕录制 · 00:45:20', cls: s.t1, dur: '45:20' },
  { name: '摄像头_正面_1080p.mkv', meta: '摄像头 · 00:45:18', cls: s.t2, dur: '45:18' },
  { name: '开场音乐_史诗鼓点.mp3', meta: '音频 · 03:12', cls: s.t3, dur: '03:12' },
  { name: '片尾Logo动画.mov', meta: '图形 · 00:08', cls: s.t4, dur: '00:08' },
  { name: '弹幕录屏_高能时刻.mp4', meta: '屏幕录制 · 02:36', cls: s.t5, dur: '02:36' },
  { name: '解说配音_后期.wav', meta: '配音 · 12:44', cls: s.t6, dur: '12:44' },
]

type Clip = {
  id: string; left: number; width: number; top: number;
  label: string; sub: string; cls: string; wave?: boolean;
}
const clips: Clip[] = [
  // 文字轨
  { id: 'txt1', left: 6, width: 16, top: 0, label: '标题 · 高能来袭', sub: '00:00 → 00:12', cls: s.clipText },
  { id: 'txt2', left: 52, width: 13, top: 0, label: '字幕 · “这也行？”', sub: '00:39 → 00:49', cls: s.clipText },
  // 主视频轨
  { id: 'v1', left: 3, width: 25, top: 1, label: '直播录像 P01', sub: '00:00 → 00:19', cls: s.clipVideo },
  { id: 'v2', left: 28.5, width: 22, top: 1, label: '直播录像 P01', sub: '00:19 → 00:35', cls: s.clipVideo },
  { id: 'v3', left: 51, width: 22, top: 1, label: '直播录像 P02', sub: '00:35 → 00:52', cls: s.clipVideo },
  { id: 'v4', left: 73.5, width: 22, top: 1, label: '直播录像 P02', sub: '00:52 → 01:09', cls: s.clipVideo },
  // 画中画 / 摄像头
  { id: 'cam', left: 12, width: 30, top: 2, label: '摄像头 · 正面', sub: '画中画 12%', cls: s.clipCam },
  // 音频
  { id: 'aud', left: 3, width: 70, top: 3, label: '开场音乐 + 现场声', sub: '立体声 · -6.2 dB', cls: s.clipAudio, wave: true },
  // 弹幕
  { id: 'dm', left: 40, width: 24, top: 4, label: '弹幕特效层', sub: 'Sprites · 18 条', cls: s.clipDanmaku },
]

const trackHeads = [
  { icon: Type, name: '文字', kind: 'TEXT', locked: false },
  { icon: Film, name: '主视频', kind: 'V1', locked: false },
  { icon: Eye, name: '画中画', kind: 'V2', locked: false },
  { icon: Music2, name: '音频 1', kind: 'A1', locked: false },
  { icon: Clapperboard, name: '弹幕', kind: 'FX', locked: true },
]

function waveBars(seed: number) {
  return Array.from({ length: 120 }, (_, i) => ({
    h: 20 + ((i * 37 + seed * 13) % 70),
  }))
}

export default function DemoEditor() {
  const [selected, setSelected] = useState('v2')
  const [playing, setPlaying] = useState(false)
  const current = clips.find((c) => c.id === selected) ?? clips[0]

  return (
    <div className={s.editor}>
      {/* ================= 顶部工具栏 ================= */}
      <div className={s.toolbar}>
        <div className={s.brand}>
          <span className={s.brandMark}><Clapperboard /></span>
          biliup
        </div>
        <span className={s.divider} />
        <div className={s.projectName}>
          <b>老番茄 8 月 24 日直播 · 精剪版</b>
          <span className={s.rev}>v12</span>
        </div>
        <span className={s.spacer} />
        <button className={s.iconBtn} title="撤销"><Undo2 /></button>
        <button className={s.iconBtn} title="重做"><Redo2 /></button>
        <span className={s.divider} />
        <div className={s.saved}><span className={s.dot} /> 已保存</div>
        <button className={s.iconBtn} title="设置"><Settings /></button>
        <button className={s.exportBtn}><Download /> 导出</button>
      </div>

      {/* ================= 左侧图标栏 ================= */}
      <nav className={s.rail}>
        {railItems.map(({ icon: Icon, label, active }) => (
          <button key={label} className={`${s.railBtn} ${active ? s.active : ''}`}>
            <Icon /> {label}
          </button>
        ))}
        <span className={s.railSpacer} />
        <button className={s.railBtn}><PanelLeft /> 面板</button>
      </nav>

      {/* ================= 素材库 ================= */}
      <aside className={s.library}>
        <div className={s.panelHead}>素材库 <span className={s.count}>6 项</span></div>
        <div className={s.searchRow}>
          <div className={s.search}><Search /> 搜索素材…</div>
        </div>
        <div className={s.libList}>
          {library.map((item, i) => (
            <div className={s.libItem} key={item.name}>
              <div className={`${s.thumb} ${item.cls}`}><span>{item.dur}</span></div>
              <div className={s.thumbLabel}>
                <b>{item.name}</b>
                <small>{item.meta}</small>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* ================= 中间：预览 + 时间线 ================= */}
      <main className={s.center}>
        <div className={s.stage}>
          <span className={s.stageBadge}>预览 · 1080P · 60fps</span>
          <div className={s.screen}>
            <span className={s.watermark}>biliup 演示站</span>
            <div className={s.screenGlow} />
            <button className={s.playGlyph} onClick={() => setPlaying((p) => !p)} aria-label="播放/暂停">
              {playing ? <Pause /> : <Play fill="currentColor" />}
            </button>
            <span className={s.subtitle}>这波团战 . . . 直接封神！</span>
          </div>
          <div className={s.transport}>
            <button className={s.iconBtn} onClick={() => setPlaying((p) => !p)}>{playing ? <Pause /> : <Play />}</button>
            <span className={s.timecode}>00:24:18 <em>/ 01:09:02</em></span>
            <div className={s.transportBar}><i /></div>
            <button className={s.iconBtn}><Volume2 /></button>
            <button className={s.iconBtn}><Maximize /></button>
          </div>
        </div>

        <section className={s.timeline}>
          <div className={s.tlToolbar}>
            <button className={`${s.iconBtn} ${s.active}`} title="选择"><MousePointer2 /></button>
            <button className={s.iconBtn} title="刀片"><Scissors /></button>
            <button className={s.iconBtn} title="切片"><Slice /></button>
            <button className={s.iconBtn} title="抓手"><Hand /></button>
            <span className={s.divider} />
            <button className={`${s.iconBtn} ${s.active}`} title="吸附"><Magnet /></button>
            <button className={s.iconBtn} title="标记"><Flag /></button>
            <button className={s.iconBtn} title="联动"><Link2 /></button>
            <span className={s.spacer} />
            <span className={s.tlLabel}>缩放</span>
            <div className={s.zoom}>
              <button className={s.iconBtn}><ZoomOut /></button>
              <div className={s.zoomTrack}><i /></div>
              <button className={s.iconBtn}><ZoomIn /></button>
            </div>
            <button className={s.iconBtn} title="显示时间线"><PanelBottom /></button>
          </div>

          <div className={s.tlBody}>
            <div className={s.trackHeads}>
              <div className={s.rulerSpacer} />
              {trackHeads.map(({ icon: Icon, name, kind, locked }) => (
                <div className={`${s.trackHead} ${locked ? s.locked : ''}`} key={name}>
                  <Icon /> {name} <span className={s.kind}>{kind}</span>
                  {locked && <Lock width={11} height={11} />}
                </div>
              ))}
            </div>
            <div className={s.lanes}>
              <div className={s.ruler}>
                {[0, 12, 24, 36, 48, 60].map((n) => (
                  <span key={n} style={{ left: `${4 + n * 0.92}%` }}>{`00:${String(n).padStart(2, '0')}`}</span>
                ))}
              </div>
              {[0, 1, 2, 3, 4].map((lane) => (
                <div className={s.lane} key={lane}>
                  {clips.filter((c) => c.top === lane).map((c) => (
                    <div
                      key={c.id}
                      className={`${s.clip} ${c.cls} ${selected === c.id ? s.sel : ''}`}
                      style={{ left: `${c.left}%`, width: `${c.width}%` }}
                      onClick={() => setSelected(c.id)}
                      title={c.label}
                    >
                      {c.wave && (
                        <span className={s.wave}>
                          {waveBars(3).map((b, i) => <i key={i} style={{ height: `${b.h}%` }} />)}
                        </span>
                      )}
                      <span style={{ position: 'relative' }}>{c.label}<small>{c.sub}</small></span>
                    </div>
                  ))}
                </div>
              ))}
              <div className={`${s.playhead} ${playing ? s.playing : ''}`} />
            </div>
          </div>
        </section>
      </main>

      {/* ================= 右侧属性面板 ================= */}
      <aside className={s.inspector}>
        <div className={s.panelHead}>属性 <span className={s.count}>片段</span></div>
        <div className={s.inspectorBody}>
          <div className={s.selTitle}>
            <span className={s.chip} />
            <span><b>{current.label}</b><small>{current.sub}</small></span>
          </div>

          <div className={s.group}>
            <div className={s.groupTitle}>变换</div>
            <div className={s.field}><label>位置 X</label><span className={s.val}>960</span><span className={s.unit}>px</span></div>
            <div className={s.field}><label>位置 Y</label><span className={s.val}>540</span><span className={s.unit}>px</span></div>
            <div className={s.field}><label>缩放</label><div className={s.slider}><i style={{ width: '100%' }} /></div><span className={s.val}>100%</span></div>
            <div className={s.field}><label>旋转</label><span className={s.val}>0.0</span><span className={s.unit}>°</span></div>
            <div className={s.field}><label>不透明度</label><div className={s.slider}><i style={{ width: '100%' }} /></div><span className={s.val}>100%</span></div>
          </div>

          <div className={s.group}>
            <div className={s.groupTitle}>速度</div>
            <div className={s.seg}>
              <button className={s.on}>0.5×</button>
              <button>1×</button>
              <button>2×</button>
              <button>4×</button>
            </div>
          </div>

          <div className={s.group}>
            <div className={s.groupTitle}>音频</div>
            <div className={s.field}><label>音量</label><div className={s.slider}><i style={{ width: '76%' }} /></div><span className={s.val}>76%</span></div>
            <div className={s.field}><label>淡入</label><span className={s.val}>00:00:00.5</span></div>
            <div className={s.field}><label>淡出</label><span className={s.val}>00:00:01.0</span></div>
          </div>

          <div className={s.group}>
            <div className={s.groupTitle}>效果 <span className={s.kind}>2 已启用</span></div>
            <div className={s.effect}><span>画面防抖</span><span className={s.sw} /></div>
            <div className={s.effect}><span>自动色阶</span><span className={s.sw} /></div>
            <div className={`${s.effect} ${s.off}`}><span>背景虚化</span><span className={s.sw} /></div>
          </div>
        </div>
        <div className={s.note}>
          <b>演示说明</b> · 此页为静态视觉还原，片段选中与播放头可交互；真实剪辑需在部署的 biliup 实例中进行。
        </div>
      </aside>
    </div>
  )
}
