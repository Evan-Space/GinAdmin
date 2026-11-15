import { GoogleGenAI } from '@google/genai'

import * as fs from 'node:fs'

export const useTestDemoHook =  () => {
    const handleClickBtn = async  () => {
        console.log(import.meta.env.VITE_GOOGLE_API_KEY)
        const ai = new GoogleGenAI({
            apiKey: import.meta.env.VITE_GOOGLE_API_KEY,
        })

        const interaction = await ai.interactions.create({
            model: 'gemini-nano-banana-2.1',
            input: '',
        })
        const generatedImage = interaction.output_image
        if (generatedImage) {
            if (generatedImage && generatedImage.data) {
                const buffer = Buffer.from(generatedImage.data, 'base64')
                fs.writeFileSync('gemini-native-image.png', buffer)
            }
            console.log('Image saved as gemini-native-image.png')
        }
    }

    return {
        handleClickBtn,
    }
}


// async function main() {
//     const ai = new GoogleGenAI({})
//
//     const prompt =
//         'Create a picture of a nano banana dish in a fancy restaurant with a Gemini theme'
//
//     const interaction = await ai.interactions.create({
//         model: 'gemini-nano-banana-2.1',
//         input: prompt,
//     })
//     const generatedImage = interaction.output_image
//     if (generatedImage) {
//         if (generatedImage && generatedImage.data) {
//             const buffer = Buffer.from(generatedImage.data, 'base64')
//             fs.writeFileSync('gemini-native-image.png', buffer)
//         }
//         console.log('Image saved as gemini-native-image.png')
//     }
// }
//
// await main()