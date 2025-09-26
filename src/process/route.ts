import { NextRequest, NextResponse } from 'next/server';

const PYTHON_API_URL = process.env.BACKEND_URL ? `${process.env.BACKEND_URL}/api/process` : 'http://localhost:8000/api/process';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    
    // Directly forward the FormData to the Python backend
    const response = await fetch(PYTHON_API_URL, {
      method: 'POST',
      body: formData,
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      try {
        const errorJson = JSON.parse(errorText);
        return NextResponse.json({ error: `Python backend error: ${errorJson.detail || errorText}` }, { status: response.status });
      } catch {
        return NextResponse.json({ error: `Python backend error: ${errorText}` }, { status: response.status });
      }
    }
    
    const data = await response.json();
    return NextResponse.json(data);

  } catch (error: any) {
    console.error('Error processing request:', error);
    return NextResponse.json({ error: `Failed to process request: ${error.message}` }, { status: 500 });
  }
}