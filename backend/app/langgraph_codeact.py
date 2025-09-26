from typing import Dict, TypedDict, Annotated, Sequence, List, Optional, Literal, Union, Any
from langchain_core.messages import BaseMessage
from langgraph.prebuilt import ToolNode

def create_codeact() -> ToolNode:
    """创建代码执行工具节点"""
    tools = [
        {
            "name": "generate_code",
            "description": "生成Python代码来分析或处理数据",
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "要生成的Python代码"
                    }
                },
                "required": ["code"]
            }
        },
        {
            "name": "execute_code",
            "description": "执行生成的代码并获取结果",
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "要执行的Python代码"
                    }
                },
                "required": ["code"]
            }
        },
        {
            "name": "final_answer",
            "description": "提供最终答案，结束对话",
            "parameters": {
                "type": "object",
                "properties": {
                    "answer": {
                        "type": "string",
                        "description": "最终答案"
                    }
                },
                "required": ["answer"]
            }
        }
    ]
    
    return ToolNode(tools=tools)