import { NextRequest, NextResponse } from 'next/server';

// Python后端API地址
const PYTHON_API_URL = process.env.BACKEND_URL ? `${process.env.BACKEND_URL}/api/process` : 'http://localhost:8000/api/process';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const instruction = formData.get('instruction') as string;
    const file = formData.get('file') as File | null;
    
    // --- 关键修复：从传入的formData中获取session_id ---
    const sessionId = formData.get('session_id') as string;

    if (!instruction) {
      return NextResponse.json({ error: '指令不能为空' }, { status: 400 });
    }
    
    // 如果session_id不存在，则返回错误
    if (!sessionId) {
        return NextResponse.json({ error: '会话ID缺失' }, { status: 400 });
    }
    
    // 创建新的FormData对象发送到Python后端
    const newFormData = new FormData();
    newFormData.append('instruction', instruction);
    
    // --- 关键修复：将session_id添加到新的formData中 ---
    newFormData.append('session_id', sessionId);
    
    if (file) {
      newFormData.append('file', file);
    }
    
    // 发送请求到Python后端
    const response = await fetch(PYTHON_API_URL, {
      method: 'POST',
      body: newFormData,
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      // 尝试解析后端的JSON错误以获得更清晰的信息
      try {
        const errorJson = JSON.parse(errorText);
        return NextResponse.json({ error: `Python后端错误: ${errorJson.detail || errorText}` }, { status: response.status });
      } catch {
        return NextResponse.json({ error: `Python后端错误: ${errorText}` }, { status: response.status });
      }
    }
    
    const data = await response.json();
    return NextResponse.json(data);

  } catch (error: any) {
    console.error('处理请求时出错:', error);
    return NextResponse.json({ error: `处理请求时出错: ${error.message}` }, { status: 500 });
  }
}