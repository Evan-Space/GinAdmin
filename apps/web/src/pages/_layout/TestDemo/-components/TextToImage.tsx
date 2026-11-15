import { Button } from "antd"
import { useTestDemoHook } from "../hooks"
export const TextToImage = () => {

    const { handleClickBtn } = useTestDemoHook()
    return (
        <div>
            <hr />
            <Button onClick={handleClickBtn}>请求图片</Button>
        </div>
    )
}