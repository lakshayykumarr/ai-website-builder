import { GenAiCode } from '@/configs/AiModel';

export async function POST(req) {
    const {prompt} = await req.json();
    try {
        const result = await GenAiCode.sendMessageStream(prompt);
        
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
                    // If Google's connection hiccups at the end, DON'T CRASH. 
                    // Just print the error and move on to save the code we already got.
                    console.warn("Stream interrupted by Google, but salvaging downloaded code...", streamError);
                }

                // Clean the Markdown backticks and try to parse the final code
                try {
                    const cleanText = fullText.replace(/```json/gi, '').replace(/```/g, '').trim();
                    const parsedData = JSON.parse(cleanText);
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({final: parsedData, done: true})}\n\n`));
                } catch (parseError) {
                    console.error("JSON PARSE FAILED. Raw Text was:", fullText);
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({error: 'Invalid JSON response', done: true})}\n\n`));
                }
                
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
    } catch(e) {
        console.error("FATAL GEN-AI CRASH:", e);
        return new Response(JSON.stringify({error: e.message || 'Code generation failed'}), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}