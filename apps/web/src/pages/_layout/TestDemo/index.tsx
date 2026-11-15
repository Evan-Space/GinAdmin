import { createFileRoute } from '@tanstack/react-router'
import { TextToImage } from '@src/pages/_layout/TestDemo/-components/TextToImage.tsx'

export const Route = createFileRoute('/_layout/TestDemo/')({
    component: RouteComponent,
})

function RouteComponent() {
    return (
        <div>
            <h1>Demo 测试页面</h1>
            <TextToImage />
        </div>
    )
}
