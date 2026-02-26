import { useState, useEffect, useRef, useCallback } from 'react'
import { motion } from 'framer-motion'
import { MessageSquare, Search, Send, RefreshCw, ChevronLeft, ChevronRight, User, Bot, ArrowLeft, Wifi, WifiOff } from 'lucide-react'
import { getConversations, getConversationMessages, sendQuickReply } from '@/api/messages'
import type { Conversation, ChatMessage } from '@/api/messages'
import { getConnectionStatusList, type ConnectionStatus } from '@/api/connection'
import { get } from '@/utils/request'

interface Account {
    id: string
    value: string
}

export function Messages() {
    // 会话列表状态
    const [conversations, setConversations] = useState<Conversation[]>([])
    const [totalConv, setTotalConv] = useState(0)
    const [totalPages, setTotalPages] = useState(0)
    const [currentPage, setCurrentPage] = useState(1)
    const [loading, setLoading] = useState(false)

    // 筛选
    const [accounts, setAccounts] = useState<Account[]>([])
    const [selectedAccount, setSelectedAccount] = useState('')
    const [searchText, setSearchText] = useState('')
    const [searchInput, setSearchInput] = useState('')

    // 选中会话
    const [selectedChat, setSelectedChat] = useState<Conversation | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [msgLoading, setMsgLoading] = useState(false)

    // 快速回复
    const [replyText, setReplyText] = useState('')
    const [sending, setSending] = useState(false)
    const [replyError, setReplyError] = useState('')

    const messagesEndRef = useRef<HTMLDivElement>(null)

    // WebSocket 连接状态
    const [connectionStatuses, setConnectionStatuses] = useState<ConnectionStatus[]>([])

    const loadConnectionStatus = useCallback(async () => {
        try {
            const result = await getConnectionStatusList()
            if (Array.isArray(result)) {
                setConnectionStatuses(result)
            }
        } catch { /* ignore */ }
    }, [])

    useEffect(() => {
        loadConnectionStatus()
        const timer = setInterval(loadConnectionStatus, 10000)
        return () => clearInterval(timer)
    }, [loadConnectionStatus])

    // 获取当前选中账号的连接状态
    const getSelectedConnectionStatus = () => {
        if (!selectedAccount) {
            // 未选择具体账号时，显示所有账号的汇总
            const connected = connectionStatuses.filter(s => s.connected).length
            const total = connectionStatuses.length
            if (total === 0) return { color: 'bg-slate-400', text: '无账号', icon: 'off' as const }
            if (connected === total) return { color: 'bg-emerald-500', text: `全部已连接 (${connected})`, icon: 'on' as const }
            if (connected > 0) return { color: 'bg-amber-500', text: `${connected}/${total} 已连接`, icon: 'on' as const }
            return { color: 'bg-red-500', text: `全部未连接 (${total})`, icon: 'off' as const }
        }
        const status = connectionStatuses.find(s => s.cookie_id === selectedAccount)
        if (!status) return { color: 'bg-slate-400', text: '未知', icon: 'off' as const }
        if (status.connected) return { color: 'bg-emerald-500', text: '已连接', icon: 'on' as const }
        if (status.task_running) return { color: 'bg-amber-500', text: '连接中', icon: 'on' as const }
        return { color: 'bg-red-500', text: '未连接', icon: 'off' as const }
    }

    // 加载账号列表
    useEffect(() => {
        const loadAccounts = async () => {
            try {
                const result = await get<{ cookies?: Record<string, string> }>('/api/cookies')
                if (result.cookies) {
                    setAccounts(Object.entries(result.cookies).map(([id, value]) => ({ id, value: value as string })))
                }
            } catch { /* ignore */ }
        }
        loadAccounts()
    }, [])

    // 加载会话列表
    const loadConversations = async (page: number = 1) => {
        setLoading(true)
        try {
            const result = await getConversations(selectedAccount || undefined, page, 20, searchText || undefined)
            if (result.success) {
                setConversations(result.conversations)
                setTotalConv(result.total)
                setTotalPages(result.total_pages)
                setCurrentPage(result.page)
            }
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadConversations()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedAccount, searchText])

    // 加载消息详情
    const loadMessages = async (chatId: string) => {
        setMsgLoading(true)
        try {
            const result = await getConversationMessages(chatId, 1, 200)
            if (result.success) {
                setMessages(result.messages)
            }
        } finally {
            setMsgLoading(false)
        }
    }

    useEffect(() => {
        if (selectedChat) {
            loadMessages(selectedChat.chat_id)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedChat?.chat_id])

    // 滚动到底部
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    // 搜索
    const handleSearch = () => {
        setSearchText(searchInput)
    }

    // 发送回复
    const handleSendReply = async () => {
        if (!replyText.trim() || !selectedChat) return
        setSending(true)
        setReplyError('')
        try {
            const result = await sendQuickReply(
                selectedChat.chat_id,
                selectedChat.cookie_id,
                selectedChat.user_id,
                replyText.trim()
            )
            if (result.success) {
                setReplyText('')
                // 重新加载消息
                loadMessages(selectedChat.chat_id)
            } else {
                setReplyError(result.message || '发送失败')
            }
        } catch {
            setReplyError('发送失败，请重试')
        } finally {
            setSending(false)
        }
    }

    // 格式化时间（数据库存储的是UTC时间，需要转换为本地时间）
    const formatTime = (timeStr: string) => {
        if (!timeStr) return ''
        // 数据库时间格式如 "2026-02-25 13:24:16"，没有时区后缀
        // 加上 'Z' 明确标记为 UTC，让浏览器自动转换为本地时间（北京时间 UTC+8）
        const utcTimeStr = timeStr.includes('Z') || timeStr.includes('+') ? timeStr : timeStr.replace(' ', 'T') + 'Z'
        const date = new Date(utcTimeStr)
        const now = new Date()
        const diff = now.getTime() - date.getTime()
        const days = Math.floor(diff / (1000 * 60 * 60 * 24))
        if (days === 0) {
            return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        } else if (days === 1) {
            return '昨天'
        } else if (days < 7) {
            return `${days}天前`
        }
        return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
    }

    // 截断消息预览
    const truncateMsg = (msg: string, len: number = 40) => {
        return msg.length > len ? msg.slice(0, len) + '...' : msg
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="h-[calc(100vh-8rem)]"
        >
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                    {selectedChat && (
                        <button
                            onClick={() => setSelectedChat(null)}
                            className="md:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <ArrowLeft className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                        </button>
                    )}
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/20">
                        <MessageSquare className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900 dark:text-white">消息管理</h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">共 {totalConv} 个会话</p>
                    </div>
                </div>
                <button
                    onClick={() => loadConversations(currentPage)}
                    disabled={loading}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                    <RefreshCw className={`w-4 h-4 text-slate-600 dark:text-slate-400 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>

            {/* Main Content: Two-column layout */}
            <div className="flex gap-4 h-[calc(100%-4rem)]">
                {/* Left: Conversation List */}
                <div className={`${selectedChat ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 flex-shrink-0`}>
                    {/* Filters */}
                    <div className="space-y-2 mb-3">
                        <select
                            value={selectedAccount}
                            onChange={(e) => setSelectedAccount(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none"
                        >
                            <option value="">全部账号</option>
                            {accounts.map((acc) => (
                                <option key={acc.id} value={acc.id}>{acc.id}</option>
                            ))}
                        </select>
                        {/* WebSocket 连接状态指示器 */}
                        {(() => {
                            const wsStatus = getSelectedConnectionStatus()
                            return (
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                    {wsStatus.icon === 'on'
                                        ? <Wifi className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                                        : <WifiOff className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                                    }
                                    <div className={`w-2 h-2 rounded-full ${wsStatus.color} animate-pulse`} />
                                    <span className="text-xs text-slate-600 dark:text-slate-400">WS: {wsStatus.text}</span>
                                </div>
                            )
                        })()}
                        <div className="flex gap-2">
                            <input
                                type="text"
                                placeholder="搜索消息内容..."
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none"
                            />
                            <button
                                onClick={handleSearch}
                                className="px-3 py-2 rounded-lg bg-violet-500 hover:bg-violet-600 text-white transition-colors"
                            >
                                <Search className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* List */}
                    <div className="flex-1 overflow-y-auto space-y-1 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-2">
                        {loading && conversations.length === 0 ? (
                            <div className="flex items-center justify-center h-32">
                                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
                            </div>
                        ) : conversations.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-32 text-slate-400">
                                <MessageSquare className="w-8 h-8 mb-2 opacity-50" />
                                <span className="text-sm">暂无会话</span>
                            </div>
                        ) : (
                            conversations.map((conv) => (
                                <button
                                    key={conv.chat_id}
                                    onClick={() => setSelectedChat(conv)}
                                    className={`w-full text-left p-3 rounded-lg transition-all duration-150 ${selectedChat?.chat_id === conv.chat_id
                                        ? 'bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-700/50 border border-transparent'
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center flex-shrink-0">
                                                <User className="w-4 h-4 text-white" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                                    {conv.user_id.slice(0, 12)}...
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                                    {conv.last_role === 'assistant' ? '🤖 ' : ''}{truncateMsg(conv.last_message)}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end flex-shrink-0">
                                            <span className="text-[10px] text-slate-400">{formatTime(conv.last_time)}</span>
                                            <span className="text-[10px] text-slate-400 mt-1">{conv.message_count}条</span>
                                        </div>
                                    </div>
                                </button>
                            ))
                        )}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-2 px-1">
                            <button
                                onClick={() => loadConversations(currentPage - 1)}
                                disabled={currentPage <= 1}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
                            >
                                <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                            </button>
                            <span className="text-xs text-slate-500">{currentPage} / {totalPages}</span>
                            <button
                                onClick={() => loadConversations(currentPage + 1)}
                                disabled={currentPage >= totalPages}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
                            >
                                <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                            </button>
                        </div>
                    )}
                </div>

                {/* Right: Chat Detail */}
                <div className={`${selectedChat ? 'flex' : 'hidden md:flex'} flex-col flex-1 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 overflow-hidden`}>
                    {selectedChat ? (
                        <>
                            {/* Chat Header */}
                            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
                                        <User className="w-4 h-4 text-white" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                                            买家 {selectedChat.user_id.slice(0, 16)}...
                                        </p>
                                        <p className="text-[10px] text-slate-400">
                                            账号: {selectedChat.cookie_id.slice(0, 12)}... · 商品: {selectedChat.item_id || '未知'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => loadMessages(selectedChat.chat_id)}
                                    disabled={msgLoading}
                                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${msgLoading ? 'animate-spin' : ''}`} />
                                </button>
                            </div>

                            {/* Messages Area */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {msgLoading && messages.length === 0 ? (
                                    <div className="flex items-center justify-center h-full">
                                        <RefreshCw className="w-6 h-6 text-slate-400 animate-spin" />
                                    </div>
                                ) : messages.length === 0 ? (
                                    <div className="flex items-center justify-center h-full text-slate-400 text-sm">
                                        暂无消息
                                    </div>
                                ) : (
                                    messages.map((msg) => (
                                        <div
                                            key={msg.id}
                                            className={`flex gap-2 ${msg.role === 'user' ? 'flex-row' : 'flex-row-reverse'}`}
                                        >
                                            <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'user'
                                                ? 'bg-gradient-to-br from-blue-400 to-blue-600'
                                                : 'bg-gradient-to-br from-green-400 to-emerald-600'
                                                }`}>
                                                {msg.role === 'user'
                                                    ? <User className="w-3.5 h-3.5 text-white" />
                                                    : <Bot className="w-3.5 h-3.5 text-white" />
                                                }
                                            </div>
                                            <div className={`max-w-[75%] ${msg.role === 'user' ? '' : 'text-right'}`}>
                                                <div className={`inline-block px-3 py-2 rounded-2xl text-sm leading-relaxed ${msg.role === 'user'
                                                    ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white rounded-tl-md'
                                                    : 'bg-green-500 text-white rounded-tr-md'
                                                    }`}>
                                                    {msg.image_url ? (
                                                        <a href={msg.image_url} target="_blank" rel="noopener noreferrer">
                                                            <img
                                                                src={msg.image_url}
                                                                alt="图片消息"
                                                                className="max-w-[200px] max-h-[200px] rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                                                                loading="lazy"
                                                            />
                                                        </a>
                                                    ) : (
                                                        msg.content
                                                    )}
                                                </div>
                                                <p className="text-[10px] text-slate-400 mt-1 px-1">
                                                    {formatTime(msg.created_at)}
                                                    {msg.intent && ` · ${msg.intent}`}
                                                </p>
                                            </div>
                                        </div>
                                    ))
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Reply Input */}
                            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                {replyError && (
                                    <p className="text-xs text-red-500 mb-2">{replyError}</p>
                                )}
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        placeholder="输入消息快速回复..."
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendReply()}
                                        disabled={sending}
                                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none disabled:opacity-50"
                                    />
                                    <button
                                        onClick={handleSendReply}
                                        disabled={sending || !replyText.trim()}
                                        className="px-4 py-2 rounded-lg bg-violet-500 hover:bg-violet-600 disabled:bg-slate-300 dark:disabled:bg-slate-600 text-white transition-colors flex items-center gap-1.5 disabled:cursor-not-allowed"
                                    >
                                        <Send className="w-4 h-4" />
                                        <span className="text-sm hidden sm:inline">{sending ? '发送中' : '发送'}</span>
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-slate-400">
                            <MessageSquare className="w-16 h-16 mb-4 opacity-20" />
                            <p className="text-lg font-medium">选择一个会话</p>
                            <p className="text-sm mt-1">点击左侧会话查看消息详情</p>
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    )
}
