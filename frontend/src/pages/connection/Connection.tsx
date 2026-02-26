import { useState, useEffect, useRef, useCallback } from 'react'
import {
    getConnectionStatusList,
    getConnectionStatusDetail,
    startConnection,
    stopConnection,
    updateToken,
    updateCookie,
    type ConnectionStatus
} from '@/api/connection'
import './Connection.css'

// Cookie 状态中文映射
const cookieStatusLabel: Record<string, string> = {
    verified: '已验证',
    api_ok: 'API有效',
    pending: '待确认',
    expired: '已过期',
    unverified: '未验证',
    missing: '未设置',
    unknown: '未知',
}

// Token 状态中文映射
const tokenStatusLabel: Record<string, string> = {
    active: '使用中',
    pending: '连接中',
    captcha_blocked: '被风控',
    expired: '已过期',
    unused: '未使用',
    unverified: '未验证',
    missing: '未获取',
    inactive: '未启动',
    unknown: '未知',
}

// 状态 → tag 样式
const statusToTagClass = (valid: boolean, status: string): string => {
    if (valid) return 'tag-ok'
    if (['pending', 'unverified', 'inactive'].includes(status)) return 'tag-warn'
    return 'tag-err'
}

interface LogEntry {
    time: string
    message: string
    isError?: boolean
}

export function Connection() {
    const [statusList, setStatusList] = useState<ConnectionStatus[]>([])
    const [selectedCookieId, setSelectedCookieId] = useState<string | null>(null)
    const [selectedStatus, setSelectedStatus] = useState<ConnectionStatus | null>(null)
    const [loading, setLoading] = useState(false)
    const [actionLoading, setActionLoading] = useState(false)
    const [logs, setLogs] = useState<LogEntry[]>([])
    const [showTokenModal, setShowTokenModal] = useState(false)
    const [newToken, setNewToken] = useState('')
    const [tokenUpdating, setTokenUpdating] = useState(false)
    const [showCookieModal, setShowCookieModal] = useState(false)
    const [newCookie, setNewCookie] = useState('')
    const [cookieUpdating, setCookieUpdating] = useState(false)
    const refreshInterval = useRef<ReturnType<typeof setInterval> | null>(null)
    const logsEndRef = useRef<HTMLDivElement>(null)

    const addLog = useCallback((message: string, isError = false) => {
        const time = new Date().toLocaleTimeString('zh-CN')
        setLogs(prev => {
            const newLogs = [...prev, { time, message, isError }]
            return newLogs.length > 50 ? newLogs.slice(-50) : newLogs
        })
    }, [])

    // 加载所有账号的连接状态
    const loadAllStatus = useCallback(async (silent = false) => {
        if (!silent) setLoading(true)
        try {
            const statusData = await getConnectionStatusList()
            setStatusList(statusData)
        } catch {
            if (!silent) addLog('加载连接状态失败', true)
        } finally {
            setLoading(false)
        }
    }, [addLog])

    // 加载单个账号详情
    const loadDetail = useCallback(async (cookieId: string, silent = false) => {
        try {
            const detail = await getConnectionStatusDetail(cookieId)
            setSelectedStatus(detail)
            if (!silent) addLog('状态已更新')
        } catch {
            if (!silent) addLog('获取详细状态失败', true)
        }
    }, [addLog])

    // 选择账号
    const selectAccount = useCallback((cookieId: string) => {
        setSelectedCookieId(cookieId)
        loadDetail(cookieId)

        if (refreshInterval.current) clearInterval(refreshInterval.current)
        refreshInterval.current = setInterval(() => {
            loadDetail(cookieId, true)
        }, 5000)
    }, [loadDetail])

    // 启动连接
    const handleStart = async () => {
        if (!selectedCookieId) return
        setActionLoading(true)
        addLog('正在启动连接...')
        try {
            const result = await startConnection(selectedCookieId)
            if (result.success) {
                addLog('✅ 连接启动成功')
                await loadDetail(selectedCookieId)
                await loadAllStatus(true)
            } else {
                addLog(`❌ ${result.message}`, true)
            }
        } catch {
            addLog('启动连接失败', true)
        } finally {
            setActionLoading(false)
        }
    }

    // 停止连接
    const handleStop = async () => {
        if (!selectedCookieId) return
        if (!window.confirm('确定要断开连接吗？断开后将无法接收消息和执行自动化流程。')) return

        setActionLoading(true)
        addLog('正在断开连接...')
        try {
            const result = await stopConnection(selectedCookieId)
            if (result.success) {
                addLog('✅ 连接已断开')
                await loadDetail(selectedCookieId)
                await loadAllStatus(true)
            } else {
                addLog(`❌ ${result.message}`, true)
            }
        } catch {
            addLog('断开连接失败', true)
        } finally {
            setActionLoading(false)
        }
    }

    // 手动更新Token
    const handleUpdateToken = async () => {
        if (!selectedCookieId || !newToken.trim()) return
        setTokenUpdating(true)
        addLog('正在更新Token...')
        try {
            const result = await updateToken(selectedCookieId, newToken.trim())
            if (result.success) {
                addLog('✅ Token更新成功，WebSocket将使用新Token重新连接')
                setShowTokenModal(false)
                setNewToken('')
                await loadDetail(selectedCookieId)
            } else {
                addLog(`❌ ${result.message}`, true)
            }
        } catch {
            addLog('Token更新失败', true)
        } finally {
            setTokenUpdating(false)
        }
    }

    // 手动更新Cookie
    const handleUpdateCookie = async () => {
        if (!selectedCookieId || !newCookie.trim()) return
        setCookieUpdating(true)
        addLog('正在更新Cookie...')
        try {
            const result = await updateCookie(selectedCookieId, newCookie.trim())
            if (result.success) {
                addLog('✅ Cookie更新成功，将使用新Cookie重新获取Token')
                setShowCookieModal(false)
                setNewCookie('')
                await loadDetail(selectedCookieId)
            } else {
                addLog(`❌ ${result.message}`, true)
            }
        } catch {
            addLog('Cookie更新失败', true)
        } finally {
            setCookieUpdating(false)
        }
    }

    const getAccountName = (cookieId: string) => {
        const status = statusList.find(s => s.cookie_id === cookieId)
        if (status?.remark) return status.remark
        return `账号_${cookieId.slice(-6)}`
    }

    useEffect(() => {
        loadAllStatus()
        return () => {
            if (refreshInterval.current) clearInterval(refreshInterval.current)
        }
    }, [loadAllStatus])

    useEffect(() => {
        logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [logs])

    // 默认选择第一个
    useEffect(() => {
        if (statusList.length > 0 && !selectedCookieId) {
            selectAccount(statusList[0].cookie_id)
        }
    }, [statusList, selectedCookieId, selectAccount])

    const formatTimestamp = (ts: number | null) => {
        if (!ts) return '未知'
        const d = new Date(ts * 1000)
        return d.toLocaleString('zh-CN')
    }

    return (
        <div className="conn-page">
            <div className="conn-header">
                <h1 className="conn-title">连接管理</h1>
            </div>

            <div className="conn-container">
                {/* 左侧账号列表 */}
                <div className="conn-panel conn-accounts-panel">
                    <div className="panel-head">
                        <span className="panel-head-title">闲鱼账号</span>
                        <button className="btn-icon" onClick={() => loadAllStatus()} title="刷新">↻</button>
                    </div>
                    <div className="account-list">
                        {loading && <div className="loading-text">加载中...</div>}
                        {!loading && statusList.length === 0 && (
                            <div className="empty-text">暂无账号数据</div>
                        )}
                        {statusList.map(s => (
                            <div
                                key={s.cookie_id}
                                className={`account-item ${selectedCookieId === s.cookie_id ? 'active' : ''}`}
                                onClick={() => selectAccount(s.cookie_id)}
                            >
                                <div className={`account-avatar ${s.connected ? 'avatar-online' : ''}`}>
                                    {getAccountName(s.cookie_id).charAt(0)}
                                </div>
                                <div className="account-info">
                                    <div className="account-name">{getAccountName(s.cookie_id)}</div>
                                    <div className="account-id">ID: {s.cookie_id.slice(-8)}</div>
                                </div>
                                <div className={`status-dot ${s.connected ? 'dot-online' : s.task_running ? 'dot-pending' : 'dot-offline'}`} />
                            </div>
                        ))}
                    </div>
                </div>

                {/* 右侧连接状态 */}
                <div className="conn-panel conn-status-panel">
                    <div className="panel-head">
                        <span className="panel-head-title">连接状态</span>
                        {selectedCookieId && (
                            <button className="btn-icon" onClick={() => loadDetail(selectedCookieId)} title="刷新">↻</button>
                        )}
                    </div>

                    {!selectedCookieId ? (
                        <div className="empty-state">
                            <div className="empty-icon">🔗</div>
                            <p>请选择一个账号查看连接状态</p>
                        </div>
                    ) : selectedStatus ? (
                        <div className="status-content">
                            {/* 连接状态主卡片 */}
                            <div className="main-card">
                                <div className="main-card-header">
                                    <div className="header-left">
                                        <div className={`icon-wrapper ${selectedStatus.connected ? 'icon-success' : 'icon-danger'}`}>
                                            {selectedStatus.connected ? '✓' : '✕'}
                                        </div>
                                        <div className="header-info">
                                            <h2>连接状态</h2>
                                            <p className="subtitle">
                                                账号: {getAccountName(selectedCookieId)} · {selectedStatus.status}
                                            </p>
                                            <p className={`note ${selectedStatus.connected ? 'note-ok' : 'note-err'}`}>
                                                {selectedStatus.connected
                                                    ? '已连接到闲鱼服务器，消息收发正常'
                                                    : '当前未连接到闲鱼服务器，无法监听消息以及执行自动化流程'}
                                            </p>
                                        </div>
                                    </div>
                                    <span className={`status-badge ${selectedStatus.connected ? 'badge-ok' : 'badge-err'}`}>
                                        {selectedStatus.connected ? '● 已连接' : '● 未连接'}
                                    </span>
                                </div>

                                {/* Cookie + Token 详情 */}
                                <div className="details-grid">
                                    <div className="detail-section">
                                        <div className="section-head">
                                            <span className="section-icon">🍪</span>
                                            <div>
                                                <h3>Cookie 凭证</h3>
                                                <p className="section-note">用于识别账号，如果过期将无法使用任何功能</p>
                                            </div>
                                            <span className={`tag ${statusToTagClass(selectedStatus.cookie_valid, selectedStatus.cookie_status)}`}>
                                                {cookieStatusLabel[selectedStatus.cookie_status] || '未知'}
                                            </span>
                                        </div>
                                        <div className="info-box">
                                            <div className="info-label">Cookie 内容</div>
                                            <div className="info-value cookie-val">
                                                {selectedStatus.cookie_value || '未获取到Cookie'}
                                            </div>
                                            {selectedStatus.cookie_length > 0 && (
                                                <div className="info-meta">长度: {selectedStatus.cookie_length} 字符</div>
                                            )}
                                        </div>
                                        <div className="token-actions">
                                            <button
                                                className="btn btn-token-update"
                                                onClick={() => {
                                                    setNewCookie(selectedStatus.cookie_value || '')
                                                    setShowCookieModal(true)
                                                }}
                                            >
                                                ✏ 手动更新
                                            </button>
                                        </div>
                                    </div>

                                    <div className="detail-section">
                                        <div className="section-head">
                                            <span className="section-icon">🔑</span>
                                            <div>
                                                <h3>WebSocket Token</h3>
                                                <p className="section-note">收取消息的凭证，如果异常可能是账号被锁定验证</p>
                                            </div>
                                            <span className={`tag ${statusToTagClass(selectedStatus.token_valid, selectedStatus.token_status)}`}>
                                                {tokenStatusLabel[selectedStatus.token_status] || '未知'}
                                            </span>
                                        </div>
                                        {selectedStatus.last_token_refresh && (
                                            <div className="info-box">
                                                <div className="info-label">⏰ 上次刷新时间</div>
                                                <div className="info-value">{formatTimestamp(selectedStatus.last_token_refresh)}</div>
                                            </div>
                                        )}
                                        <div className="info-box">
                                            <div className="info-label">Token 内容</div>
                                            <div className="info-value token-val">
                                                {selectedStatus.current_token || '未获取到Token'}
                                            </div>
                                            {selectedStatus.current_token && (
                                                <div className="info-meta">长度: {selectedStatus.current_token.length} 字符</div>
                                            )}
                                        </div>
                                        <div className="token-actions">
                                            <button
                                                className="btn btn-token-update"
                                                onClick={() => {
                                                    setNewToken(selectedStatus.current_token || '')
                                                    setShowTokenModal(true)
                                                }}
                                            >
                                                ✏ 手动更新
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 操作按钮 */}
                                <div className="main-actions">
                                    {selectedStatus.connected || selectedStatus.task_running ? (
                                        <button
                                            className="btn btn-danger btn-lg"
                                            onClick={handleStop}
                                            disabled={actionLoading}
                                        >
                                            {actionLoading ? '处理中...' : '⏸ 断开连接'}
                                        </button>
                                    ) : (
                                        <button
                                            className="btn btn-success btn-lg"
                                            onClick={handleStart}
                                            disabled={actionLoading}
                                        >
                                            {actionLoading ? '处理中...' : '▶ 启动连接'}
                                        </button>
                                    )}
                                    <p className="action-tip">
                                        ⚠️ 请勿频繁启用和断开连接，否则容易触发滑动窗口人机校验，导致账号暂时不可用
                                    </p>
                                </div>
                            </div>

                            {/* 操作日志 */}
                            <div className="logs-section">
                                <div className="logs-header">操作日志</div>
                                <div className="logs-container">
                                    {logs.length === 0 && <div className="log-empty">暂无日志记录</div>}
                                    {logs.map((log, i) => (
                                        <div key={i} className={`log-entry ${log.isError ? 'log-error' : ''}`}>
                                            <span className="log-time">[{log.time}]</span>
                                            <span className="log-msg">{log.message}</span>
                                        </div>
                                    ))}
                                    <div ref={logsEndRef} />
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="loading-text">加载中...</div>
                    )}
                </div>
            </div>

            {/* Token更新弹窗 */}
            {showTokenModal && (
                <div className="modal-overlay" onClick={() => setShowTokenModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>手动更新 WebSocket Token</h3>
                            <button className="modal-close" onClick={() => setShowTokenModal(false)}>✕</button>
                        </div>
                        <div className="modal-divider" />
                        <div className="modal-body">
                            <div className="modal-tip">
                                <div className="tip-title">💡 提示</div>
                                <p>WebSocket Token用于WebSocket连接认证，有效期约20小时。</p>
                                <p>当自动获取Token触发风控时，可手动从浏览器获取Token后粘贴到此处。</p>
                            </div>
                            <div className="modal-field">
                                <label>账号ID</label>
                                <input type="text" value={selectedCookieId || ''} disabled />
                            </div>
                            <div className="modal-field">
                                <label>当前Token</label>
                                <textarea
                                    value={selectedStatus?.current_token || '暂无Token'}
                                    disabled
                                    rows={3}
                                />
                            </div>
                            <div className="modal-field">
                                <label>新Token</label>
                                <textarea
                                    value={newToken}
                                    onChange={e => setNewToken(e.target.value)}
                                    placeholder="请粘贴新的Token内容..."
                                    rows={3}
                                />
                                <span className="field-hint">请确保Token格式正确，错误的Token会导致WebSocket连接失败</span>
                            </div>
                        </div>
                        <div className="modal-divider" />
                        <div className="modal-footer">
                            <button className="btn btn-cancel" onClick={() => setShowTokenModal(false)}>取消</button>
                            <button
                                className="btn btn-confirm"
                                onClick={handleUpdateToken}
                                disabled={tokenUpdating || !newToken.trim()}
                            >
                                {tokenUpdating ? '更新中...' : '确定更新'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cookie更新弹窗 */}
            {showCookieModal && (
                <div className="modal-overlay" onClick={() => setShowCookieModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>手动更新 Cookie</h3>
                            <button className="modal-close" onClick={() => setShowCookieModal(false)}>✕</button>
                        </div>
                        <div className="modal-divider" />
                        <div className="modal-body">
                            <div className="modal-tip">
                                <div className="tip-title">💡 获取Cookie的方法</div>
                                <p>1. 打开浏览器，访问 <b>goofish.com</b> 并登录闲鱼账号</p>
                                <p>2. 按 F12 打开开发者工具 → Application → Cookies</p>
                                <p>3. 复制所有 Cookie（格式：key=value; key2=value2）</p>
                            </div>
                            <div className="modal-field">
                                <label>账号ID</label>
                                <input type="text" value={selectedCookieId || ''} disabled />
                            </div>
                            <div className="modal-field">
                                <label>当前Cookie</label>
                                <textarea
                                    value={selectedStatus?.cookie_value || '暂无Cookie'}
                                    disabled
                                    rows={3}
                                />
                            </div>
                            <div className="modal-field">
                                <label>新Cookie</label>
                                <textarea
                                    value={newCookie}
                                    onChange={e => setNewCookie(e.target.value)}
                                    placeholder="请粘贴新的Cookie内容（key=value; key2=value2 格式）..."
                                    rows={4}
                                />
                                <span className="field-hint">更新Cookie后，系统将自动使用新Cookie重新获取Token并建立连接</span>
                            </div>
                        </div>
                        <div className="modal-divider" />
                        <div className="modal-footer">
                            <button className="btn btn-cancel" onClick={() => setShowCookieModal(false)}>取消</button>
                            <button
                                className="btn btn-confirm"
                                onClick={handleUpdateCookie}
                                disabled={cookieUpdating || !newCookie.trim()}
                            >
                                {cookieUpdating ? '更新中...' : '确定更新'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
