// 演示站：项目库使用上游真实组件，数据由 mock/newsync.ts 提供（6 个演示工程）。
// 列表、搜索、分页、时间格式都与真实 biliup 一致；写操作被 mock 接受但刷新后恢复初始数据。
import ProjectLibrary from '@/app/ui/editor/ProjectLibrary'

export default function ProjectsPage() {
  return <ProjectLibrary />
}
