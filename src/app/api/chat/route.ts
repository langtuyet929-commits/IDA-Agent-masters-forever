import { NextRequest, NextResponse } from 'next/server';

const PYTHON_API_URL = 'http://localhost:8000/api/chat';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    
    // 直接将前端的 FormData 转发给后端
    const response = await fetch(PYTHON_API_URL, {
      method: 'POST',
      body: formData,
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Python backend error:', errorText);
      return NextResponse.json({ error: `Python后端错误: ${errorText}` }, { status: response.status });
    }
    
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('处理请求时出错:', error);
    return NextResponse.json({ error: `处理请求时出错: ${error}` }, { status: 500 });
  }
}