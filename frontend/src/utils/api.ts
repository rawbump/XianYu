import request from '@/utils/request'

// Axios-compatible api wrapper
export const api = {
    get: async (url: string, config?: { headers?: Record<string, string> }) => {
        const data = await request.get(url, config)
        return { data }
    },
    post: async (url: string, body?: unknown, config?: { headers?: Record<string, string> }) => {
        const data = await request.post(url, body, config)
        return { data }
    },
    put: async (url: string, body?: unknown, config?: { headers?: Record<string, string> }) => {
        const data = await request.put(url, body, config)
        return { data }
    },
}
