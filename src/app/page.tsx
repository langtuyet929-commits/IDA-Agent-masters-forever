"use client";

import { useState, useEffect, useRef } from "react";
import ResponseDisplay from "../components/ResponseDisplay";
import { v4 as uuidv4 } from 'uuid';

interface Message {
  role: 'user' | 'assistant';
  content: any;
}

export default function Home() {
  const [sessionId] = useState<string>(() => uuidv4());
  const [messages, setMessages] = useState<Message[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchFiles();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchFiles = async () => {
    try {
      const response = await fetch("/api/files");
      if (!response.ok) throw new Error("获取文件列表失败");
      const data = await response.json();
      setFiles(data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteFile = async (filename: string) => {
    try {
      const response = await fetch(`/api/files/${filename}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('删除文件失败');
      fetchFiles();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() && !file) {
      setError("请输入指令或选择一个文件。");
      return;
    }

    setLoading(true);
    setError(null);

    const userMessageContent = file ? `${instruction} (文件: ${file.name})` : instruction;
    setMessages((prev) => [...prev, { role: 'user', content: userMessageContent }]);

    const formData = new FormData();
    formData.append("instruction", instruction);
    formData.append("session_id", sessionId);
    if (file) {
      formData.append("file", file);
    }

    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || "请求处理失败");
      }
      
      const result = await response.json();
      setMessages((prev) => [...prev, { role: 'assistant', content: result }]);
      
      setInstruction("");
      setFile(null);
      if(fileInputRef.current) fileInputRef.current.value = "";
      
      if(file) fetchFiles();

    } catch (err: any) {
      const errorMessage = `错误: ${err.message}`;
      setError(errorMessage);
      setMessages((prev) => [...prev, { role: 'assistant', content: { response: errorMessage } }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-sans">
      <aside className="w-1/4 max-w-xs p-4 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        <h2 className="text-xl font-bold mb-4 flex-shrink-0">数据文件管理</h2>
        <div className="space-y-2 overflow-y-auto">
          {files.length > 0 ? files.map((f) => (
            <div key={f} className="flex justify-between items-center p-2 bg-gray-200 dark:bg-gray-800 rounded-md text-sm">
              <span className="truncate pr-2" title={f}>{f}</span>
              <button onClick={() => handleDeleteFile(f)} className="text-red-500 hover:text-red-700 font-bold flex-shrink-0">
                删除
              </button>
            </div>
          )) : <p className="text-sm text-gray-500">暂无文件。</p>}
        </div>
      </aside>

      <main className="flex-1 flex flex-col">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((msg, index) => (
            <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`p-3 rounded-lg max-w-3xl shadow-md ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-800'}`}>
                {msg.role === 'assistant' 
                  ? <ResponseDisplay response={msg.content} /> 
                  : <div className="whitespace-pre-wrap">{msg.content}</div>
                }
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>
        
        {error && !loading && <div className="mx-6 mb-2 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md text-sm">{error}</div>}

        <div className="border-t border-gray-200 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-800">
            <form onSubmit={handleSubmit} className="flex items-center space-x-4">
              <input
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  className="flex-1 p-2 border rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="输入您的指令..."
                  disabled={loading}
              />
              <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                  className="text-sm"
                  disabled={loading}
              />
              <button type="submit" disabled={loading} className={`py-2 px-4 rounded-md text-white font-medium transition-colors ${loading ? "bg-blue-400 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"}`}>
                  {loading ? "处理中..." : "发送"}
              </button>
            </form>
        </div>
      </main>
    </div>
  );
}