import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

// Define the absolute path to your data directory
const dataDir = path.join(process.cwd(), 'data');

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ filename: string }> }) {
  try {
    // --- 关键修复 ---
    // 1. 等待 params 解析
    const resolvedParams = await params;
    // 2. 从解析后的 params 中获取 filename
    const { filename } = resolvedParams;
    // --- 修复结束 ---

    // 使用解构后的filename变量构建路径
    const filePath = path.join(dataDir, filename);

    // 检查文件是否存在
    try {
      await fs.access(filePath);
    } catch {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    
    // 删除文件
    await fs.unlink(filePath);
    
    return NextResponse.json({ message: 'File deleted successfully' });

  } catch (error) {
    console.error('Error deleting file:', error);
    return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
  }
}
