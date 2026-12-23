// 演示站：剪辑台静态高保真还原（DemoEditor）。
// 上游真实编辑器依赖 62 条 /v1/editor/* 接口与真实媒体，mock 无法驱动，
// 因此这里以静态数据还原视觉界面，保留选中片段 / 播放头两处轻量交互。
import DemoEditor from './DemoEditor'

export default function Workbench() {
  return <DemoEditor />
}
