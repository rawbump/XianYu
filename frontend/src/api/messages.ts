import { get, post } from '@/utils/request'

// 会话类型
export interface Conversation {
    chat_id: string
    cookie_id: string
    user_id: string
    item_id: string
    last_message: string
    last_role: string
    last_time: string
    message_count: number
}

// 消息类型
export interface ChatMessage {
    id: number
    cookie_id: string
    chat_id: string
    user_id: string
    item_id: string
    role: string
    content: string
    intent: string | null
    created_at: string
    image_url: string | null
}

// 获取会话列表
export const getConversations = async (
    cookieId?: string,
    page: number = 1,
    pageSize: number = 20,
    search?: string
): Promise<{ success: boolean; conversations: Conversation[]; total: number; total_pages: number; page: number }> => {
    const params = new URLSearchParams()
    if (cookieId) params.append('cookie_id', cookieId)
    params.append('page', String(page))
    params.append('page_size', String(pageSize))
    if (search) params.append('search', search)

    try {
        const result = await get<{ success: boolean; conversations: Conversation[]; total: number; total_pages: number; page: number }>(`/api/conversations?${params.toString()}`)
        return result
    } catch {
        return { success: false, conversations: [], total: 0, total_pages: 0, page: 1 }
    }
}

// 获取会话消息
export const getConversationMessages = async (
    chatId: string,
    page: number = 1,
    pageSize: number = 50
): Promise<{ success: boolean; messages: ChatMessage[]; total: number; total_pages: number; page: number }> => {
    const params = new URLSearchParams()
    params.append('page', String(page))
    params.append('page_size', String(pageSize))

    try {
        const result = await get<{ success: boolean; messages: ChatMessage[]; total: number; total_pages: number; page: number }>(`/api/conversations/${chatId}/messages?${params.toString()}`)
        return result
    } catch {
        return { success: false, messages: [], total: 0, total_pages: 0, page: 1 }
    }
}

// 发送快速回复
export const sendQuickReply = async (
    chatId: string,
    cookieId: string,
    userId: string,
    message: string
): Promise<{ success: boolean; message?: string }> => {
    try {
        const result = await post<{ success: boolean; message?: string }>(`/api/conversations/${chatId}/reply`, {
            cookie_id: cookieId,
            user_id: userId,
            message
        })
        return result
    } catch (err: unknown) {
        const error = err as { response?: { data?: { detail?: string } } }
        return { success: false, message: error?.response?.data?.detail || '发送失败' }
    }
}
