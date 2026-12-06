import Link from '@/app/lib/nav'

const card: React.CSSProperties = {
  maxWidth: 640,
  margin: '8vh auto',
  padding: 32,
  borderRadius: 12,
  border: '1px solid var(--semi-color-border)',
  background: 'var(--semi-color-bg-1)',
}

export default function ProjectsPage() {
  return (
    <div style={card}>
      <h1 style={{ fontSize: 20, margin: '0 0 12px' }}>剪辑项目库</h1>
      <p style={{ color: 'var(--semi-color-text-2)', lineHeight: 1.8, margin: '0 0 16px' }}>
        演示站没有真实后端的剪辑项目数据，项目列表为空。编辑器与项目保存需要连接真实 biliup 实例。
      </p>
      <p style={{ margin: 0 }}>
        <Link href="/workbench">返回剪辑台说明</Link>
      </p>
    </div>
  )
}
