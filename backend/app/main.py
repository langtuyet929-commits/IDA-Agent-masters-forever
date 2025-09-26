from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import os
import logging
from typing import Optional, List, Dict
from .langgraph_workflow import process_query
import time
import aiofiles
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage

# 日志配置
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'data'))
os.makedirs(DATA_DIR, exist_ok=True)

# 使用内存字典来存储会话状态
session_state: Dict[str, List[BaseMessage]] = {}
file_state: Dict[str, Optional[str]] = {}

@app.post("/api/process")
async def process_request(
    instruction: str = Form(...),
    session_id: str = Form(...),
    file: Optional[UploadFile] = File(None)
):
    if not session_id:
        raise HTTPException(status_code=422, detail="Session ID is required.")

    # 获取或初始化会话
    if session_id not in session_state:
        logger.info(f"创建新会话: {session_id}")
        session_state[session_id] = []
        file_state[session_id] = None
        
    # 为当前请求创建一个消息列表副本
    current_messages = list(session_state.get(session_id, []))
    
    file_path = file_state.get(session_id)
    if file:
        try:
            original_name = os.path.basename(file.filename)
            name, ext = os.path.splitext(original_name)
            timestamp = int(time.time())
            safe_name = f"{name}_{timestamp}{ext}"
            new_file_path = os.path.join(DATA_DIR, safe_name)

            async with aiofiles.open(new_file_path, 'wb') as out_file:
                content = await file.read()
                await out_file.write(content)
            
            file_state[session_id] = new_file_path
            file_path = new_file_path
            # 在消息历史中记录文件上传事件
            current_messages.append(HumanMessage(content=f"用户上传了文件 '{safe_name}'。"))
            logger.info(f"会话 {session_id} 上传了文件: {safe_name}")
        except Exception as e:
            logger.error(f"文件处理错误: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=f"文件处理错误: {str(e)}")

    # 将用户的当前指令添加到本次请求的消息列表中
    current_messages.append(HumanMessage(content=instruction))

    try:
        # 使用当前消息列表调用工作流
        result_dict = process_query(current_messages, file_path)
        
        # 使用工作流返回的、已更新的完整消息历史来替换旧的会话状态
        session_state[session_id] = result_dict["messages"]
        logger.info(f"会话 {session_id} 状态已更新。")

        return {"response": result_dict["response"]}
    except Exception as e:
        logger.error(f"处理请求时出错 (会话 {session_id}): {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理请求时出错: {str(e)}")

@app.get("/api/files", response_model=List[str])
async def list_files():
    try:
        return [f for f in os.listdir(DATA_DIR) if os.path.isfile(os.path.join(DATA_DIR, f))]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"无法读取文件列表: {str(e)}")

@app.delete("/api/files/{filename}")
async def delete_file(filename: str):
    try:
        file_path = os.path.join(DATA_DIR, filename)
        if os.path.exists(file_path):
            os.remove(file_path)
            return {"message": "文件删除成功"}
        else:
            raise HTTPException(status_code=404, detail="文件未找到")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"删除文件时出错: {str(e)}")