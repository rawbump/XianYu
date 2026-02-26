"""
商品知识摘要生成器
从同一商品的所有历史聊天数据中提取 FAQ 和知识摘要
"""

import json
import time
from typing import Optional, Dict, List
from loguru import logger
from db_manager import db_manager


class ItemKnowledgeGenerator:
    """商品知识摘要生成器"""
    
    def __init__(self):
        self.generate_prompt = '''你是一个电商知识提取专家。请根据以下同一商品的所有买家咨询历史，提取出有价值的知识。

商品信息：
{item_info}

历史聊天记录（来自{conv_count}个不同买家）：
{chat_history}

请提取出以下内容，并以JSON格式输出：
{{
    "summary": "商品卖点和注意事项的简要总结（100字以内）",
    "faq": [
        {{"q": "买家常问的问题", "a": "最佳回答"}},
        ...
    ]
}}

要求：
1. FAQ 最多提取10条，只保留最有代表性的问答
2. 答案应该简洁专业，适合直接用于自动回复
3. 如果卖家之前的回答有好的表述，直接采用
4. 合并相似问题，避免重复
5. 只输出JSON，不要其他内容'''

    def _get_ai_client_and_settings(self, cookie_id: str):
        """获取AI客户端和设置"""
        from ai_reply_engine import ai_reply_engine
        settings = db_manager.get_ai_reply_settings(cookie_id)
        if not settings.get('api_key'):
            logger.warning(f"账号 {cookie_id} 未配置AI API Key，跳过知识生成")
            return None, None
        return ai_reply_engine, settings

    def _call_ai(self, ai_engine, settings: dict, prompt: str, cookie_id: str) -> Optional[str]:
        """调用AI生成知识摘要"""
        messages = [
            {"role": "system", "content": "你是一个电商知识提取专家，只输出JSON格式内容。"},
            {"role": "user", "content": prompt}
        ]
        
        try:
            if ai_engine._is_gemini_api(settings):
                return ai_engine._call_gemini_api(settings, messages, max_tokens=2000, temperature=0.3)
            elif ai_engine._is_dashscope_api(settings):
                return ai_engine._call_dashscope_api(settings, messages, max_tokens=2000, temperature=0.3)
            else:
                from openai import OpenAI
                client = OpenAI(api_key=settings['api_key'], base_url=settings['base_url'])
                return ai_engine._call_openai_api(client, settings, messages, max_tokens=2000, temperature=0.3)
        except Exception as e:
            logger.error(f"AI调用失败 (cookie_id={cookie_id}): {e}")
            return None

    def _format_chat_history(self, chats: list) -> str:
        """格式化聊天记录为文本"""
        if not chats:
            return "暂无聊天记录"
        
        # 按会话分组
        conversations = {}
        for msg in chats:
            cid = msg['chat_id']
            if cid not in conversations:
                conversations[cid] = []
            conversations[cid].append(msg)
        
        result = []
        for i, (chat_id, msgs) in enumerate(conversations.items(), 1):
            if i > 20:  # 最多展示20个会话
                result.append(f"... 还有 {len(conversations) - 20} 个会话")
                break
            conv_lines = [f"[会话{i}]"]
            for msg in msgs[-10:]:  # 每个会话最多取10条
                role_name = "买家" if msg['role'] == 'user' else "卖家"
                conv_lines.append(f"  {role_name}: {msg['content']}")
            result.append("\n".join(conv_lines))
        
        return "\n".join(result)

    def _get_item_info_str(self, item_id: str) -> str:
        """获取商品信息字符串"""
        try:
            with db_manager.lock:
                cursor = db_manager.conn.cursor()
                cursor.execute('SELECT data FROM ai_item_cache WHERE item_id = ?', (item_id,))
                row = cursor.fetchone()
                if row and row[0]:
                    data = json.loads(row[0])
                    title = data.get('title', '未知')
                    price = data.get('price', '未知')
                    desc = data.get('desc', '无')
                    return f"标题: {title}\n价格: {price}元\n描述: {desc}"
        except Exception as e:
            logger.error(f"获取商品信息失败: {e}")
        return f"商品ID: {item_id}"

    def generate_knowledge(self, item_id: str, cookie_id: str) -> bool:
        """为单个商品生成知识摘要"""
        logger.info(f"开始为商品 {item_id} 生成知识摘要 (账号: {cookie_id})")
        
        # 1. 获取AI客户端
        ai_engine, settings = self._get_ai_client_and_settings(cookie_id)
        if not ai_engine:
            return False
        
        # 2. 获取聊天历史
        chats = db_manager.get_item_chat_history(item_id, cookie_id, limit=200)
        if len(chats) < 4:
            logger.info(f"商品 {item_id} 聊天记录不足（{len(chats)}条），跳过")
            return False
        
        # 统计会话数
        conv_count = len(set(msg['chat_id'] for msg in chats))
        
        # 3. 构建prompt
        item_info = self._get_item_info_str(item_id)
        chat_text = self._format_chat_history(chats)
        
        prompt = self.generate_prompt.format(
            item_info=item_info,
            conv_count=conv_count,
            chat_history=chat_text
        )
        
        # 4. 调用AI
        response = self._call_ai(ai_engine, settings, prompt, cookie_id)
        if not response:
            logger.error(f"商品 {item_id} 知识生成AI调用失败")
            return False
        
        # 5. 解析JSON
        try:
            # 去除可能的markdown代码块标记
            clean_response = response.strip()
            if clean_response.startswith('```'):
                clean_response = clean_response.split('\n', 1)[1] if '\n' in clean_response else clean_response[3:]
            if clean_response.endswith('```'):
                clean_response = clean_response[:-3]
            clean_response = clean_response.strip()
            
            knowledge = json.loads(clean_response)
            summary = knowledge.get('summary', '')
            faq_list = knowledge.get('faq', [])
            faq_json = json.dumps(faq_list, ensure_ascii=False)
            
            logger.info(f"商品 {item_id} 知识提取成功: summary={summary[:50]}..., FAQ数量={len(faq_list)}")
        except json.JSONDecodeError as e:
            logger.error(f"商品 {item_id} 知识JSON解析失败: {e}, response={response[:200]}")
            # 即使JSON解析失败，也保存原始响应作为摘要
            summary = response[:500]
            faq_json = "[]"
        
        # 6. 保存到数据库
        return db_manager.save_item_knowledge(
            item_id=item_id,
            cookie_id=cookie_id,
            summary=summary,
            faq_json=faq_json,
            conversation_count=conv_count,
            message_count=len(chats)
        )

    def update_all_knowledge(self, cookie_id: str, min_new_messages: int = 10) -> dict:
        """批量更新需要更新的商品知识"""
        logger.info(f"开始批量更新商品知识 (账号: {cookie_id})")
        
        items = db_manager.get_items_needing_knowledge_update(cookie_id, min_new_messages=min_new_messages)
        
        results = {'total': len(items), 'success': 0, 'failed': 0, 'items': []}
        
        for item in items:
            item_id = item['item_id']
            try:
                success = self.generate_knowledge(item_id, cookie_id)
                if success:
                    results['success'] += 1
                    results['items'].append({'item_id': item_id, 'status': 'success', 'reason': item['reason']})
                else:
                    results['failed'] += 1
                    results['items'].append({'item_id': item_id, 'status': 'failed', 'reason': item['reason']})
                
                # 避免API频率限制
                time.sleep(2)
            except Exception as e:
                logger.error(f"商品 {item_id} 知识更新失败: {e}")
                results['failed'] += 1
                results['items'].append({'item_id': item_id, 'status': 'error', 'error': str(e)})
        
        logger.info(f"批量更新完成: 共{results['total']}个商品, 成功{results['success']}, 失败{results['failed']}")
        return results


# 全局实例
item_knowledge_generator = ItemKnowledgeGenerator()
