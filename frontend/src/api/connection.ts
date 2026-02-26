import { get, post } from '@/utils/request'

export interface ConnectionStatus {
    cookie_id: string
    remark: string
    connected: boolean
    status: string  // '已连接' | '未启动' | '连接断开'
    enabled: boolean
    task_running: boolean
    cookie_value: string
    cookie_length: number
    cookie_valid: boolean
    cookie_status: string  // 'verified' | 'api_ok' | 'pending' | 'expired' | 'unverified' | 'missing'
    user_id: string | null
    current_token: string | null
    last_token_refresh: number | null
    token_refresh_interval: number | null
    token_valid: boolean
    token_status: string  // 'active' | 'pending' | 'captcha_blocked' | 'expired' | 'unused' | 'unverified' | 'missing' | 'inactive'
}

export const getConnectionStatusList = async (): Promise<ConnectionStatus[]> => {
    return await get<ConnectionStatus[]>('/api/connection/status')
}

export const getConnectionStatusDetail = async (cookieId: string): Promise<ConnectionStatus> => {
    return await get<ConnectionStatus>(`/api/connection/status/${cookieId}`)
}

export const startConnection = async (cookieId: string): Promise<{ success: boolean; message: string }> => {
    return await post<{ success: boolean; message: string }>(`/api/connection/start/${cookieId}`, {})
}

export const stopConnection = async (cookieId: string): Promise<{ success: boolean; message: string }> => {
    return await post<{ success: boolean; message: string }>(`/api/connection/stop/${cookieId}`, {})
}

export const updateToken = async (cookieId: string, token: string): Promise<{ success: boolean; message: string }> => {
    return await post<{ success: boolean; message: string }>(`/api/connection/update-token/${cookieId}`, { token })
}

export const updateCookie = async (cookieId: string, cookie: string): Promise<{ success: boolean; message: string }> => {
    return await post<{ success: boolean; message: string }>(`/api/connection/update-cookie/${cookieId}`, { cookie })
}
