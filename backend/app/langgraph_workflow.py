from typing import Dict, TypedDict, Annotated, Sequence, List, Optional, Any
import os, sys, json, logging, tempfile, shutil, subprocess, time, re
from langgraph.graph import StateGraph, END
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, SystemMessage
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)
load_dotenv()

FRONTEND_PUBLIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'charts'))
os.makedirs(FRONTEND_PUBLIC_DIR, exist_ok=True)

class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], "消息历史"]
    file_path: Optional[str]
    code_to_execute: Optional[str]
    execution_result: Optional[str]
    current_step: int

llm = ChatOpenAI(model=os.getenv("OPENAI_MODEL_NAME", "gpt-4o"), temperature=0)

def safe_code_executor(code: str, file_path: Optional[str]) -> str:
    with tempfile.TemporaryDirectory() as temp_dir:
        if file_path and os.path.exists(file_path):
            file_name = os.path.basename(file_path)
            shutil.copy(file_path, os.path.join(temp_dir, file_name))
            code_with_filepath = f"file_path = '{file_name}'\n{code}"
        else:
            code_with_filepath = code
        script_path = os.path.join(temp_dir, "script.py")
        with open(script_path, "w", encoding="utf-8") as f:
            f.write(code_with_filepath)
        try:
            process = subprocess.run(
                [sys.executable, script_path],
                capture_output=True, text=True, cwd=temp_dir, timeout=120
            )
            
            result = process.stdout
            
            if process.stderr:
                actual_errors = [
                    line for line in process.stderr.splitlines()
                    if "UserWarning" not in line
                ]
                if actual_errors:
                    result += f"\n---错误信息---\n" + "\n".join(actual_errors)

            images = [f for f in os.listdir(temp_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
            image_urls = []
            for image_file in images:
                unique_filename = f"{int(time.time())}_{image_file}"
                temp_image_path = os.path.join(temp_dir, image_file)
                public_image_path = os.path.join(FRONTEND_PUBLIC_DIR, unique_filename)
                shutil.move(temp_image_path, public_image_path)
                image_url = f"/charts/{unique_filename}"
                image_urls.append(image_url)

            if image_urls:
                result += "\n---生成的图表---\n"
                for i, url in enumerate(image_urls, 1):
                    result += f"图表{i}\n![chart]({url})\n"

            return result
        except subprocess.TimeoutExpired:
            return "错误：代码执行超时（超过120秒）。"
        except Exception as e:
            return f"执行代码时发生未知错误: {str(e)}"

def react_agent_node(state: AgentState) -> AgentState:
    logger.info(f"第 {state.get('current_step', 0) + 1} 步: Agent开始思考...")
    
    file_name_prompt = "你是一个高级数据分析助手。"
    if state.get("file_path"):
        file_name = os.path.basename(state["file_path"])
        file_name_prompt = f"""你是一个高级数据分析助手。你已经接收到了一个文件。

**当前文件信息:**
- 文件名: `{file_name}`
- 文件路径: (在代码中，你可以直接使用变量 `file_path` 来访问这个文件)
"""
    
    # --- 关键修改：添加关于如何处理非数值数据的指令 ---
    system_prompt = f"""{file_name_prompt}
你的任务是根据用户的指令，生成并执行Python代码来分析这个文件。

**你的能力包括:**
- **统计分析:** 对数据集进行描述性统计。
- **高级分析:** 进行相关性分析、时滞分析和异常检测。
- **机器学习:** 构建、训练和评估传统的机器学习模型。
- **报告生成:** 生成数据分析和模型评估报告，包括文本摘要和可视化图表。

**严格按照以下格式回应:**
Thought: (在此处分析问题并思考解决方案)
Action: execute_code
Action Input: {{
  "code": "(在此处编写你的Python代码)"
}}

**代码生成要求 (必须严格遵守):**
1.  **处理非数值数据:** 在进行任何数学计算或绘图（如 `df.describe()`, `df.hist()`, `df.corr()`）之前，**必须**首先使用 `df.select_dtypes(include=['number'])` 来筛选出只包含数值的列，以避免出现 `ValueError`。
2.  **中文字体:** 如果绘图包含中文，必须加入 `plt.rcParams['font.sans-serif'] = ['SimHei']`。
3.  **保存图表:** 所有图表必须直接保存为`.png`文件。例如：`plt.savefig('my_chart.png')`。
4.  **单一保存:** 每个图表在代码末尾**只能使用一次 `plt.savefig()`** 进行保存。**不要重复此命令**。
5.  **输出结果:** 必须使用 `print()` 语句输出所有关键结果。
"""
    
    messages = [SystemMessage(content=system_prompt)] + list(state["messages"])
    response = llm.invoke(messages)
    response_content = response.content
    logger.info(f"LLM响应: {response_content[:500]}...")
    state['code_to_execute'] = None
    state['execution_result'] = None
    try:
        if "Action: execute_code" in response_content:
            code_match = re.search(r'"code"\s*:\s*"((?:.|\n)*?)"\s*\}', response_content)
            if code_match:
                code_content = code_match.group(1)
                cleaned_code = code_content.replace('\\n', '\n').replace('\\"', '"').replace("\\'", "'")
                state["code_to_execute"] = cleaned_code
            else:
                state["execution_result"] = "错误：模型意图执行代码，但未能提取有效的代码块。"
        else:
            state["execution_result"] = response_content
    except Exception as e:
        logger.error(f"解析LLM响应时发生未知错误: {e}。")
        state["execution_result"] = response_content
    return state

def execute_code_node(state: AgentState) -> AgentState:
    code = state.get("code_to_execute")
    if not code:
        return state
    result = safe_code_executor(code, state.get("file_path"))
    state['messages'] = list(state['messages']) + [HumanMessage(content=f"代码执行的观察结果: {result}")]
    state['current_step'] = state.get('current_step', 0) + 1
    state['execution_result'] = result
    return state

def should_continue(state: AgentState) -> str:
    if state.get("code_to_execute"):
        return "continue"
    return "end"

def process_query(messages: List[BaseMessage], file_path: Optional[str] = None) -> Dict:
    initial_state: AgentState = {
        "messages": messages,
        "file_path": file_path,
        "code_to_execute": None,
        "execution_result": None,
        "current_step": 0,
    }
    workflow = StateGraph(AgentState)
    workflow.add_node("agent", react_agent_node)
    workflow.add_node("executor", execute_code_node)
    workflow.set_entry_point("agent")
    workflow.add_conditional_edges(
        "agent",
        should_continue,
        {"continue": "executor", "end": END}
    )
    workflow.add_edge('executor', END)
    app = workflow.compile()
    final_state = app.invoke(initial_state)
    final_response_text = final_state.get("execution_result") or "Agent没有返回结果。"
    final_messages = list(final_state.get("messages", []))
    final_messages.append(AIMessage(content=final_response_text))
    return {
        "response": final_response_text,
        "messages": final_messages
    }