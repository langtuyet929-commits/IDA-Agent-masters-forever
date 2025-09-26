"use client";
import { useState } from 'react';
import Image from 'next/image';

// 图片模态框组件
interface ImageModalProps {
  imageUrl: string;
  onClose: () => void;
}
const ImageModal = ({ imageUrl, onClose }: ImageModalProps) => (
  <div 
    className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50"
    onClick={onClose}
  >
    <div 
      className="relative"
      onClick={(e) => e.stopPropagation()}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt="Enlarged Chart"
        style={{ maxHeight: '90vh', maxWidth: '90vw' }}
        className="rounded-lg"
      />
      <button
        onClick={onClose}
        className="absolute -top-4 -right-4 bg-white rounded-full p-1 text-black"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  </div>
);


// 主组件
interface ResponseDisplayProps {
  response: {
    response: string;
  } | null;
}

const ResponseDisplay = ({ response }: ResponseDisplayProps) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  if (!response || !response.response) {
    return null;
  }

  // --- 关键修复：修正正则表达式，移除多余的捕获组 ---
  // 这个正则表达式现在只捕获整个Markdown图片标签，作为分割点
  const imageRegex = /(!\[chart\]\(.*?\))/g;
  const parts = response.response.split(imageRegex);

  return (
    <>
      <div className="prose dark:prose-invert max-w-none">
        {parts.map((part, index) => {
          // 检查当前部分是否是完整的图片标签
          if (imageRegex.test(part)) {
            const imageUrl = part.match(/\((.*?)\)/)?.[1]; // 从标签中提取URL
            if (!imageUrl) return null;

            return (
              <div key={index} className="my-4">
                <button onClick={() => setSelectedImage(imageUrl)} className="cursor-pointer block w-full">
                  <div className="relative w-full h-96">
                    <Image
                      src={imageUrl}
                      alt="Generated Chart Thumbnail"
                      layout="fill"
                      objectFit="contain"
                      className="rounded-md bg-white"
                      unoptimized
                    />
                  </div>
                </button>
              </div>
            );
          }
          
          const cleanPart = part.replace("---生成的图表---", "").replace("---错误信息---", "").trim();

          if (cleanPart) {
            return (
              <div key={index} className="whitespace-pre-wrap">
                {cleanPart}
              </div>
            );
          }
          
          return null;
        })}
      </div>

      {selectedImage && <ImageModal imageUrl={selectedImage} onClose={() => setSelectedImage(null)} />}
    </>
  );
};

export default ResponseDisplay;