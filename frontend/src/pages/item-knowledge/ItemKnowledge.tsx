import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { BookOpen, RefreshCw, Edit2, Zap, ChevronDown, ChevronUp } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '@/utils/api'
import { PageLoading } from '@/components/common/Loading'
import { useAuthStore } from '@/store/authStore'

interface KnowledgeItem {
    item_id: string
    item_title: string
    summary: string
    faq_json: string
    conversation_count: number
    message_count: number
    last_generated: string
    updated_at: string
}

interface FAQ {
    q: string
    a: string
}

interface Account {
    cookie_id: string
    account_name: string
}

export function ItemKnowledge() {
    const [items, setItems] = useState<KnowledgeItem[]>([])
    const [accounts, setAccounts] = useState<Account[]>([])
    const [selectedAccount, setSelectedAccount] = useState('')
    const [loading, setLoading] = useState(false)
    const [generating, setGenerating] = useState<string | null>(null)
    const [batchGenerating, setBatchGenerating] = useState(false)
    const [expandedItem, setExpandedItem] = useState<string | null>(null)
    const [editingItem, setEditingItem] = useState<string | null>(null)
    const [editSummary, setEditSummary] = useState('')
    const [editFaq, setEditFaq] = useState<FAQ[]>([])
    const { token } = useAuthStore()

    useEffect(() => {
        loadAccounts()
    }, [])

    useEffect(() => {
        if (selectedAccount) {
            loadKnowledge()
        }
    }, [selectedAccount])

    const loadAccounts = async () => {
        try {
            const response = await api.get('/api/accounts', {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (response.data) {
                const accs = Array.isArray(response.data) ? response.data : response.data.accounts || []
                setAccounts(accs)
                if (accs.length > 0 && !selectedAccount) {
                    setSelectedAccount(accs[0].cookie_id)
                }
            }
        } catch (error) {
            console.error('加载账号失败:', error)
        }
    }

    const loadKnowledge = async () => {
        if (!selectedAccount) return
        setLoading(true)
        try {
            const response = await api.get(`/api/item-knowledge?cookie_id=${selectedAccount}`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (response.data?.success) {
                setItems(response.data.items || [])
            }
        } catch (error) {
            console.error('加载知识摘要失败:', error)
            toast.error('加载知识摘要失败')
        } finally {
            setLoading(false)
        }
    }

    const handleGenerate = async (itemId: string) => {
        setGenerating(itemId)
        try {
            const response = await api.post(
                `/api/item-knowledge/${itemId}/generate?cookie_id=${selectedAccount}`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
            )
            if (response.data?.success) {
                toast.success('知识摘要生成成功')
                loadKnowledge()
            } else {
                toast.error(response.data?.message || '生成失败')
            }
        } catch (error) {
            toast.error('生成失败，请检查AI配置')
        } finally {
            setGenerating(null)
        }
    }

    const handleBatchGenerate = async () => {
        setBatchGenerating(true)
        try {
            const response = await api.post(
                '/api/item-knowledge/batch-generate',
                { cookie_id: selectedAccount },
                { headers: { Authorization: `Bearer ${token}` } }
            )
            if (response.data?.success) {
                toast.success(`批量生成完成: 共${response.data.total}个, 成功${response.data.success_count || response.data.success}个`)
                loadKnowledge()
            } else {
                toast.error(response.data?.message || '批量生成失败')
            }
        } catch (error) {
            toast.error('批量生成失败')
        } finally {
            setBatchGenerating(false)
        }
    }

    const handleEdit = (item: KnowledgeItem) => {
        setEditingItem(item.item_id)
        setEditSummary(item.summary)
        try {
            setEditFaq(JSON.parse(item.faq_json || '[]'))
        } catch {
            setEditFaq([])
        }
    }

    const handleSaveEdit = async (itemId: string) => {
        try {
            const response = await api.put(
                `/api/item-knowledge/${itemId}`,
                {
                    cookie_id: selectedAccount,
                    summary: editSummary,
                    faq_json: editFaq
                },
                { headers: { Authorization: `Bearer ${token}` } }
            )
            if (response.data?.success) {
                toast.success('保存成功')
                setEditingItem(null)
                loadKnowledge()
            }
        } catch (error) {
            toast.error('保存失败')
        }
    }

    const parseFaq = (faqJson: string): FAQ[] => {
        try {
            return JSON.parse(faqJson || '[]')
        } catch {
            return []
        }
    }

    const formatTime = (timeStr: string) => {
        if (!timeStr) return '-'
        const date = new Date(timeStr + 'Z')
        return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    }

    if (loading && items.length === 0) {
        return <PageLoading />
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="bg-gradient-to-r from-purple-500/20 to-blue-500/20 p-3 rounded-xl">
                        <BookOpen className="w-6 h-6 text-purple-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-white">商品知识库</h1>
                        <p className="text-slate-400 text-sm">基于历史聊天数据，AI自动提取商品FAQ和知识摘要</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {/* Account selector */}
                    <select
                        value={selectedAccount}
                        onChange={(e) => setSelectedAccount(e.target.value)}
                        className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200"
                    >
                        {accounts.map((acc) => (
                            <option key={acc.cookie_id} value={acc.cookie_id}>
                                {acc.account_name || acc.cookie_id.slice(0, 12) + '...'}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={handleBatchGenerate}
                        disabled={batchGenerating || !selectedAccount}
                        className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                    >
                        <Zap className={`w-4 h-4 ${batchGenerating ? 'animate-pulse' : ''}`} />
                        {batchGenerating ? '生成中...' : '批量生成'}
                    </button>
                    <button
                        onClick={loadKnowledge}
                        disabled={loading}
                        className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        刷新
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
                    <div className="text-slate-400 text-sm">知识摘要数</div>
                    <div className="text-2xl font-bold text-white mt-1">{items.length}</div>
                </div>
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
                    <div className="text-slate-400 text-sm">覆盖对话数</div>
                    <div className="text-2xl font-bold text-white mt-1">
                        {items.reduce((sum, i) => sum + (i.conversation_count || 0), 0)}
                    </div>
                </div>
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
                    <div className="text-slate-400 text-sm">分析消息数</div>
                    <div className="text-2xl font-bold text-white mt-1">
                        {items.reduce((sum, i) => sum + (i.message_count || 0), 0)}
                    </div>
                </div>
            </div>

            {/* Items list */}
            {items.length === 0 ? (
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-12 text-center">
                    <BookOpen className="w-12 h-12 text-slate-600 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-slate-300 mb-2">暂无知识摘要</h3>
                    <p className="text-slate-500 text-sm">当有足够的聊天记录后，可点击"批量生成"来创建知识摘要</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item) => {
                        const faqList = parseFaq(item.faq_json)
                        const isExpanded = expandedItem === item.item_id
                        const isEditing = editingItem === item.item_id

                        return (
                            <motion.div
                                key={item.item_id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-slate-800/50 border border-slate-700/50 rounded-xl overflow-hidden"
                            >
                                {/* Item header */}
                                <div
                                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-700/30 transition-colors"
                                    onClick={() => setExpandedItem(isExpanded ? null : item.item_id)}
                                >
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-white font-medium truncate">
                                                {item.item_title || item.item_id}
                                            </h3>
                                            <span className="text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full">
                                                {faqList.length} FAQ
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-4 mt-1 text-xs text-slate-400">
                                            <span>{item.conversation_count} 个会话</span>
                                            <span>{item.message_count} 条消息</span>
                                            <span>更新: {formatTime(item.updated_at)}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 ml-4">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleGenerate(item.item_id) }}
                                            disabled={generating === item.item_id}
                                            className="p-2 text-slate-400 hover:text-purple-400 transition-colors"
                                            title="重新生成"
                                        >
                                            <RefreshCw className={`w-4 h-4 ${generating === item.item_id ? 'animate-spin' : ''}`} />
                                        </button>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleEdit(item) }}
                                            className="p-2 text-slate-400 hover:text-blue-400 transition-colors"
                                            title="编辑"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        {isExpanded ? (
                                            <ChevronUp className="w-5 h-5 text-slate-400" />
                                        ) : (
                                            <ChevronDown className="w-5 h-5 text-slate-400" />
                                        )}
                                    </div>
                                </div>

                                {/* Expanded content */}
                                {isExpanded && (
                                    <div className="border-t border-slate-700/50 p-4 space-y-4">
                                        {isEditing ? (
                                            /* Edit mode */
                                            <div className="space-y-4">
                                                <div>
                                                    <label className="text-sm text-slate-400 mb-1 block">摘要</label>
                                                    <textarea
                                                        value={editSummary}
                                                        onChange={(e) => setEditSummary(e.target.value)}
                                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg p-3 text-slate-200 text-sm resize-y"
                                                        rows={3}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-sm text-slate-400 mb-2 block">FAQ列表</label>
                                                    {editFaq.map((faq, idx) => (
                                                        <div key={idx} className="bg-slate-900/50 rounded-lg p-3 mb-2">
                                                            <input
                                                                value={faq.q}
                                                                onChange={(e) => {
                                                                    const updated = [...editFaq]
                                                                    updated[idx] = { ...faq, q: e.target.value }
                                                                    setEditFaq(updated)
                                                                }}
                                                                className="w-full bg-transparent border-b border-slate-700 pb-1 mb-2 text-slate-200 text-sm focus:outline-none focus:border-purple-500"
                                                                placeholder="问题"
                                                            />
                                                            <input
                                                                value={faq.a}
                                                                onChange={(e) => {
                                                                    const updated = [...editFaq]
                                                                    updated[idx] = { ...faq, a: e.target.value }
                                                                    setEditFaq(updated)
                                                                }}
                                                                className="w-full bg-transparent text-slate-300 text-sm focus:outline-none"
                                                                placeholder="答案"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="flex gap-2 justify-end">
                                                    <button
                                                        onClick={() => setEditingItem(null)}
                                                        className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors"
                                                    >
                                                        取消
                                                    </button>
                                                    <button
                                                        onClick={() => handleSaveEdit(item.item_id)}
                                                        className="px-4 py-2 text-sm bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
                                                    >
                                                        保存
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            /* View mode */
                                            <>
                                                <div>
                                                    <h4 className="text-sm text-slate-400 mb-1">摘要</h4>
                                                    <p className="text-slate-200 text-sm">{item.summary || '暂无摘要'}</p>
                                                </div>
                                                {faqList.length > 0 && (
                                                    <div>
                                                        <h4 className="text-sm text-slate-400 mb-2">常见问答</h4>
                                                        <div className="space-y-2">
                                                            {faqList.map((faq, idx) => (
                                                                <div key={idx} className="bg-slate-900/50 rounded-lg p-3">
                                                                    <div className="text-purple-300 text-sm font-medium">Q: {faq.q}</div>
                                                                    <div className="text-slate-300 text-sm mt-1">A: {faq.a}</div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                )}
                            </motion.div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
