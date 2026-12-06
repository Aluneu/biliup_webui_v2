import Link from '@/app/lib/nav'

const card: React.CSSProperties = {
  maxWidth: 640,
  margin: '8vh auto',
  padding: 32,
  borderRadius: 12,
  border: '1px solid var(--semi-color-border)',
  background: 'var(--semi-color-bg-1)',
}

/**
 * 演示站不提供剪辑编辑器：编辑器依赖 62 条 /v1/editor/* 接口与真实媒体文件，
 * mock 只能给出空数据，点进去会像「演示站坏了」。这里改为明确说明的占位页。
 */
export default function Workbench() {
  return (
    <div style={card}>
      <h1 style={{ fontSize: 20, margin: '0 0 12px' }}>剪辑台</h1>
      <p style={{ color: 'var(--semi-color-text-2)', lineHeight: 1.8, margin: '0 0 16px' }}>
        本演示站同步了 biliup v1.3.8 的界面与导航，但剪辑编辑器需要真实后端接口和媒体文件，
        浏览器内的 mock 数据无法驱动，因此这里暂以占位页代替。
      </p>
      <p style={{ color: 'var(--semi-color-text-2)', lineHeight: 1.8, margin: 0 }}>
        你可以继续体验
        <Link href="/workbench/projects"> 剪辑项目库 </Link>
        与
        <Link href="/sessions"> 媒体库 </Link>
        ；完整剪辑功能请使用真实部署的 biliup。
      </p>
    </div>
  )
}
