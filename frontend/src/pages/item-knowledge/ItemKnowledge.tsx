import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { BookOpen, RefreshCw, Edit2, Zap, ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { get, post, put } from '@/utils/request'
import { getAccountDetails } from '@/api/accounts'
import { PageLoading } from '@/components/common/Loading'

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
    // 手动添加知识库状态
    const [showAddModal, setShowAddModal] = useState(false)
    const [addItemId, setAddItemId] = useState('')
    const [addItemTitle, setAddItemTitle] = useState('')
    const [addSummary, setAddSummary] = useState('')
    const [addFaq, setAddFaq] = useState<FAQ[]>([{ q: '', a: '' }])
    const [addSubmitting, setAddSubmitting] = useState(false)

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
            const accs = await getAccountDetails()
            const accountList = accs.map(a => ({ cookie_id: a.id, account_name: a.note || a.id }))
            setAccounts(accountList)
            if (accountList.length > 0 && !selectedAccount) {
                setSelectedAccount(accountList[0].cookie_id)
            }
        } catch (error) {
            console.error('加载账号失败:', error)
        }
    }

    const loadKnowledge = async () => {
        if (!selectedAccount) return
        setLoading(true)
        try {
            const data = await get<{ success: boolean; items: KnowledgeItem[] }>(`/api/item-knowledge?cookie_id=${selectedAccount}`)
            if (data?.success) {
                setItems(data.items || [])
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
            const data = await post<{ success: boolean; message?: string }>(
                `/api/item-knowledge/${itemId}/generate?cookie_id=${selectedAccount}`,
                {}
            )
            if (data?.success) {
                toast.success('知识摘要生成成功')
                loadKnowledge()
            } else {
                toast.error(data?.message || '生成失败')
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
            const data = await post<{ success: boolean; total?: number; success_count?: number; message?: string }>(
                '/api/item-knowledge/batch-generate',
                { cookie_id: selectedAccount }
            )
            if (data?.success) {
                toast.success(`批量生成完成: 共${data.total}个, 成功${data.success_count || 0}个`)
                loadKnowledge()
            } else {
                toast.error(data?.message || '批量生成失败')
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
            const data = await put<{ success: boolean }>(
                `/api/item-knowledge/${itemId}`,
                {
                    cookie_id: selectedAccount,
                    summary: editSummary,
                    faq_json: editFaq
                }
            )
            if (data?.success) {
                toast.success('保存成功')
                setEditingItem(null)
                loadKnowledge()
            }
        } catch (error) {
            toast.error('保存失败')
        }
    }

    // 手动添加知识库
    const handleAddKnowledge = async () => {
        if (!addItemId.trim()) {
            toast.error('请输入商品ID')
            return
        }
        if (!addSummary.trim() && addFaq.every(f => !f.q.trim() && !f.a.trim())) {
            toast.error('请至少填写摘要或一条FAQ')
            return
        }
        setAddSubmitting(true)
        try {
            const filteredFaq = addFaq.filter(f => f.q.trim() || f.a.trim())
            const data = await post<{ success: boolean; message?: string }>(
                '/api/item-knowledge',
                {
                    item_id: addItemId.trim(),
                    cookie_id: selectedAccount,
                    item_title: addItemTitle.trim(),
                    summary: addSummary.trim(),
                    faq_json: filteredFaq
                }
            )
            if (data?.success) {
                toast.success('知识条目添加成功')
                setShowAddModal(false)
                resetAddForm()
                loadKnowledge()
            } else {
                toast.error(data?.message || '添加失败')
            }
        } catch (error) {
            toast.error('添加失败')
        } finally {
            setAddSubmitting(false)
        }
    }

    const resetAddForm = () => {
        setAddItemId('')
        setAddItemTitle('')
        setAddSummary('')
        setAddFaq([{ q: '', a: '' }])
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
            <div className="page-header flex-between">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/20">
                        <BookOpen className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="page-title">商品知识库</h1>
                        <p className="page-description">基于历史聊天数据，AI自动提取商品FAQ和知识摘要</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <select
                        value={selectedAccount}
                        onChange={(e) => setSelectedAccount(e.target.value)}
                        className="input-ios w-auto"
                    >
                        {accounts.map((acc) => (
                            <option key={acc.cookie_id} value={acc.cookie_id}>
                                {acc.account_name !== acc.cookie_id
                                    ? `${acc.account_name} (${acc.cookie_id.slice(0, 8)}...)`
                                    : acc.cookie_id}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={() => setShowAddModal(true)}
                        disabled={!selectedAccount}
                        className="btn-ios-success"
                        title="手动添加知识"
                    >
                        <Plus className="w-4 h-4" />
                        添加
                    </button>
                    <button
                        onClick={handleBatchGenerate}
                        disabled={batchGenerating || !selectedAccount}
                        className="btn-ios-primary"
                    >
                        <Zap className={`w-4 h-4 ${batchGenerating ? 'animate-pulse' : ''}`} />
                        {batchGenerating ? '生成中...' : '批量生成'}
                    </button>
                    <button
                        onClick={loadKnowledge}
                        disabled={loading}
                        className="btn-ios-secondary"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        刷新
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4">
                <div className="stat-card">
                    <div className="stat-icon-primary">
                        <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="stat-label">知识摘要数</div>
                        <div className="stat-value">{items.length}</div>
                    </div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon-success">
                        <Zap className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="stat-label">覆盖对话数</div>
                        <div className="stat-value">
                            {items.reduce((sum, i) => sum + (i.conversation_count || 0), 0)}
                        </div>
                    </div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon-info">
                        <Edit2 className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="stat-label">分析消息数</div>
                        <div className="stat-value">
                            {items.reduce((sum, i) => sum + (i.message_count || 0), 0)}
                        </div>
                    </div>
                </div>
            </div>

            {/* Items list */}
            {items.length === 0 ? (
                <div className="vben-card p-12 text-center">
                    <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-slate-800 dark:text-slate-200 mb-2">暂无知识摘要</h3>
                    <p className="text-slate-500 dark:text-slate-400 text-sm mb-4">当有足够的聊天记录后，可点击"批量生成"来创建知识摘要</p>
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="btn-ios-success"
                    >
                        <Plus className="w-4 h-4" />
                        手动添加知识
                    </button>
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
                                className="vben-card overflow-hidden"
                            >
                                {/* Item header */}
                                <div
                                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
                                    onClick={() => setExpandedItem(isExpanded ? null : item.item_id)}
                                >
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-slate-900 dark:text-slate-100 font-medium truncate">
                                                {item.item_title || item.item_id}
                                            </h3>
                                            <span className="badge-info">
                                                {faqList.length} FAQ
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-4 mt-1 text-xs text-slate-500 dark:text-slate-400">
                                            <span>{item.conversation_count} 个会话</span>
                                            <span>{item.message_count} 条消息</span>
                                            <span>更新: {formatTime(item.updated_at)}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 ml-4">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleGenerate(item.item_id) }}
                                            disabled={generating === item.item_id}
                                            className="table-action-btn"
                                            title="重新生成"
                                        >
                                            <RefreshCw className={`w-4 h-4 ${generating === item.item_id ? 'animate-spin' : ''}`} />
                                        </button>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleEdit(item) }}
                                            className="table-action-btn"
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
                                    <div className="border-t border-slate-200 dark:border-slate-700 p-4 space-y-4">
                                        {isEditing ? (
                                            /* Edit mode */
                                            <div className="space-y-4">
                                                <div className="input-group">
                                                    <label className="input-label">摘要</label>
                                                    <textarea
                                                        value={editSummary}
                                                        onChange={(e) => setEditSummary(e.target.value)}
                                                        className="input-ios resize-y"
                                                        rows={3}
                                                    />
                                                </div>
                                                <div className="input-group">
                                                    <label className="input-label">FAQ列表</label>
                                                    {editFaq.map((faq, idx) => (
                                                        <div key={idx} className="bg-slate-50 dark:bg-slate-700/50 rounded-lg p-3 mb-2">
                                                            <input
                                                                value={faq.q}
                                                                onChange={(e) => {
                                                                    const updated = [...editFaq]
                                                                    updated[idx] = { ...faq, q: e.target.value }
                                                                    setEditFaq(updated)
                                                                }}
                                                                className="input-ios mb-2"
                                                                placeholder="问题"
                                                            />
                                                            <input
                                                                value={faq.a}
                                                                onChange={(e) => {
                                                                    const updated = [...editFaq]
                                                                    updated[idx] = { ...faq, a: e.target.value }
                                                                    setEditFaq(updated)
                                                                }}
                                                                className="input-ios"
                                                                placeholder="答案"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="flex gap-2 justify-end">
                                                    <button
                                                        onClick={() => setEditingItem(null)}
                                                        className="btn-ios-secondary"
                                                    >
                                                        取消
                                                    </button>
                                                    <button
                                                        onClick={() => handleSaveEdit(item.item_id)}
                                                        className="btn-ios-primary"
                                                    >
                                                        保存
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            /* View mode */
                                            <>
                                                <div>
                                                    <h4 className="text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">摘要</h4>
                                                    <p className="text-slate-800 dark:text-slate-200 text-sm leading-relaxed">{item.summary || '暂无摘要'}</p>
                                                </div>
                                                {faqList.length > 0 && (
                                                    <div>
                                                        <h4 className="text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">常见问答</h4>
                                                        <div className="space-y-2">
                                                            {faqList.map((faq, idx) => (
                                                                <div key={idx} className="bg-slate-50 dark:bg-slate-700/50 rounded-lg p-3">
                                                                    <div className="text-blue-600 dark:text-blue-400 text-sm font-medium">Q: {faq.q}</div>
                                                                    <div className="text-slate-700 dark:text-slate-300 text-sm mt-1">A: {faq.a}</div>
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

            {/* 手动添加知识库 Modal */}
            {showAddModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setShowAddModal(false); resetAddForm() } }}>
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="modal-content max-w-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal header */}
                        <div className="modal-header">
                            <h2 className="modal-title flex items-center gap-2">
                                <Plus className="w-5 h-5 text-green-500" />
                                手动添加商品知识
                            </h2>
                            <button
                                onClick={() => { setShowAddModal(false); resetAddForm() }}
                                className="modal-close"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal body */}
                        <div className="modal-body space-y-4">
                            {/* 商品ID */}
                            <div className="input-group">
                                <label className="input-label">
                                    商品ID <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={addItemId}
                                    onChange={(e) => setAddItemId(e.target.value)}
                                    className="input-ios"
                                    placeholder="输入闲鱼商品ID"
                                />
                            </div>

                            {/* 商品标题 */}
                            <div className="input-group">
                                <label className="input-label">商品标题</label>
                                <input
                                    type="text"
                                    value={addItemTitle}
                                    onChange={(e) => setAddItemTitle(e.target.value)}
                                    className="input-ios"
                                    placeholder="输入商品标题（可选，方便识别）"
                                />
                            </div>

                            {/* 知识摘要 */}
                            <div className="input-group">
                                <label className="input-label">知识摘要</label>
                                <textarea
                                    value={addSummary}
                                    onChange={(e) => setAddSummary(e.target.value)}
                                    className="input-ios resize-y"
                                    rows={3}
                                    placeholder="输入商品的知识摘要，例如：商品特点、使用说明、注意事项等"
                                />
                            </div>

                            {/* FAQ 列表 */}
                            <div className="input-group">
                                <div className="flex items-center justify-between">
                                    <label className="input-label">常见问答 (FAQ)</label>
                                    <button
                                        onClick={() => setAddFaq([...addFaq, { q: '', a: '' }])}
                                        className="btn-ios-link text-xs"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        添加问答
                                    </button>
                                </div>
                                <div className="space-y-3 mt-1.5">
                                    {addFaq.map((faq, idx) => (
                                        <div key={idx} className="bg-slate-50 dark:bg-slate-700/30 border border-slate-200 dark:border-slate-600 rounded-lg p-3 relative group">
                                            {addFaq.length > 1 && (
                                                <button
                                                    onClick={() => setAddFaq(addFaq.filter((_, i) => i !== idx))}
                                                    className="absolute top-2 right-2 p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                                    title="删除此条"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            <input
                                                value={faq.q}
                                                onChange={(e) => {
                                                    const updated = [...addFaq]
                                                    updated[idx] = { ...faq, q: e.target.value }
                                                    setAddFaq(updated)
                                                }}
                                                className="input-ios mb-2"
                                                placeholder={`问题 ${idx + 1}`}
                                            />
                                            <input
                                                value={faq.a}
                                                onChange={(e) => {
                                                    const updated = [...addFaq]
                                                    updated[idx] = { ...faq, a: e.target.value }
                                                    setAddFaq(updated)
                                                }}
                                                className="input-ios"
                                                placeholder="答案"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Modal footer */}
                        <div className="modal-footer">
                            <button
                                onClick={() => { setShowAddModal(false); resetAddForm() }}
                                className="btn-ios-secondary"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleAddKnowledge}
                                disabled={addSubmitting || !addItemId.trim()}
                                className="btn-ios-success"
                            >
                                {addSubmitting ? (
                                    <>
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                        提交中...
                                    </>
                                ) : (
                                    <>
                                        <Plus className="w-4 h-4" />
                                        添加知识
                                    </>
                                )}
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    )
}
