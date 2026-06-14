import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { messages, maxTokens, action, analyzeType, systemPrompt, contentForSummary } = body;

    const apiKey = process.env.ZHIPU_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'server missing ZHIPU_API_KEY' }, { status: 500 });
    }

    async function callZhipu(messages: any[], max_tokens: number, temperature = 0.7) {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({ model: 'glm-4-flash', messages, max_tokens, temperature }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'API call failed');
      return data.choices[0].message.content;
    }

    if (action === 'summarize') {
      const userContent = contentForSummary || (messages && messages[0]?.content) || '';
      if (!userContent) return NextResponse.json({ error: 'no content' }, { status: 400 });
      const summaryPrompt = `Generate a structured summary of the provided novel chapters. Include:
1. Protagonist status (identity, key experiences, hidden settings)
2. Timeline of important events (with chapter numbers)
3. Key characters and their current status (alive/dead, relationships)
4. World state (background, conflicts)
Be concise and factual.`;
      try {
        const summary = await callZhipu(
          [{ role: 'system', content: summaryPrompt }, { role: 'user', content: userContent.slice(0, 30000) }],
          2500, 0.5
        );
        return NextResponse.json({ content: summary });
      } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
      }
    }

    if (action === 'analyze') {
      let analysisPrompt = '';
      if (analyzeType === 'characters') analysisPrompt = 'Extract characters, relationships, and whether they are alive.';
      else if (analyzeType === 'world') analysisPrompt = 'Extract world building, background, rules.';
      else analysisPrompt = 'Analyze writing style, tone, sentence structure.';
      const userContent = messages?.[0]?.content;
      if (!userContent) return NextResponse.json({ error: 'no content' }, { status: 400 });
      try {
        const analysis = await callZhipu(
          [{ role: 'system', content: analysisPrompt }, { role: 'user', content: userContent.slice(0, 12000) }],
          2000, 0.5
        );
        return NextResponse.json({ content: analysis });
      } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
      }
    }

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'missing messages' }, { status: 400 });
    }
    const reply = await callZhipu(messages, maxTokens || 2000, 0.8);
    return NextResponse.json({ content: reply });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'internal server error' }, { status: 500 });
  }
}