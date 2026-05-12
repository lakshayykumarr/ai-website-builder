import { chatSession } from "@/configs/AiModel";
import Prompt from "@/data/Prompt"; // <-- Don't forget this import!

export async function POST(request) {
    try {
        const { prompt } = await request.json();
        
        // This array is what makes this route act as an "Enhancer" instead of a normal chat
        const result = await chatSession.sendMessageStream([
            Prompt.ENHANCE_PROMPT_RULES,
            `Original prompt: ${prompt}`
        ]);
        
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
            async start(controller) {
                let fullText = '';
                try {
                    // Try to read the whole stream
                    for await (const chunk of result.stream) {
                        const chunkText = chunk.text();
                        fullText += chunkText;
                        controller.enqueue(encoder.encode(`data: ${JSON.stringify({chunk: chunkText})}\n\n`));
                    }
                } catch (streamError) {
                    // Don't crash if it hiccups!
                    console.warn("Enhance prompt stream interrupted, salvaging text...", streamError);
                }
                
                // Send final complete response - Frontend expects 'enhancedPrompt' here
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({enhancedPrompt: fullText.trim(), done: true})}\n\n`));
                controller.close();
            },
        });

        return new Response(stream, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            },
        });
    } catch (e) {
        console.error("FATAL ENHANCE PROMPT CRASH:", e);
        return new Response(JSON.stringify({ 
            error: e.message || 'Prompt enhancement failed',
            success: false 
        }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}