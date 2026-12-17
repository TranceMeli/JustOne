import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError } from 'axios'
import apiClient from '../../src/api/axios'
import { useAuthStore } from '../../src/stores/auth'

// The real Axios client with its real interceptors - only the network is replaced by an adapter
// that records every request and answers with whatever the test queued up.
let sent
let answers

function respond(status, data = {}) {
  return (config) => {
    const response = { status, data, headers: {}, config, statusText: String(status) }
    if (status < 400) return Promise.resolve(response)
    return Promise.reject(new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response))
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  sent = []
  answers = []
  apiClient.defaults.adapter = (config) => {
    sent.push(config)
    return (answers.shift() ?? respond(200))(config)
  }
})

describe('Axios client', () => {
  it('sends the access token and the time zone with every request', async () => {
    useAuthStore().accessToken = 'access-1'

    await apiClient.get('/posts/calendar')

    expect(sent[0].headers.Authorization).toBe('Bearer access-1')
    expect(sent[0].headers['X-Timezone']).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })

  it('sends no Authorization header when nobody is logged in', async () => {
    await apiClient.post('/auth/login', {})

    expect(sent[0].headers.Authorization).toBeUndefined()
  })

  it('refreshes the token once on a 401 and repeats the request with the new token', async () => {
    const store = useAuthStore()
    store.accessToken = 'old'
    store.refreshToken = 'refresh-1'
    const refresh = vi.spyOn(store, 'refresh').mockImplementation(async () => {
      store.accessToken = 'new'
    })
    answers = [respond(401), respond(200, { ok: true })]

    const response = await apiClient.get('/posts/calendar')

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(2)
    expect(sent[1].headers.Authorization).toBe('Bearer new')
    expect(response.data).toEqual({ ok: true })
  })

  it('logs out when the refresh fails', async () => {
    const store = useAuthStore()
    store.accessToken = 'old'
    store.refreshToken = 'broken'
    vi.spyOn(store, 'refresh').mockRejectedValue(new Error('refresh token expired'))
    const logout = vi.spyOn(store, 'logout').mockResolvedValue()
    answers = [respond(401)]

    await expect(apiClient.get('/posts/calendar')).rejects.toMatchObject({ response: { status: 401 } })

    expect(logout).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(1)
  })

  it('does not loop when the repeated request is rejected again', async () => {
    const store = useAuthStore()
    store.accessToken = 'old'
    store.refreshToken = 'refresh-1'
    const refresh = vi.spyOn(store, 'refresh').mockResolvedValue()
    const logout = vi.spyOn(store, 'logout').mockResolvedValue()
    answers = [respond(401), respond(401)]

    await expect(apiClient.get('/posts/calendar')).rejects.toMatchObject({ response: { status: 401 } })

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(2)
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('logs out on a 401 when there is no refresh token to try', async () => {
    const store = useAuthStore()
    store.accessToken = 'old'
    const refresh = vi.spyOn(store, 'refresh')
    const logout = vi.spyOn(store, 'logout').mockResolvedValue()
    answers = [respond(401)]

    await expect(apiClient.get('/posts/calendar')).rejects.toBeTruthy()

    expect(refresh).not.toHaveBeenCalled()
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('passes other errors through without touching the session', async () => {
    const store = useAuthStore()
    store.accessToken = 'old'
    store.refreshToken = 'refresh-1'
    const refresh = vi.spyOn(store, 'refresh')
    const logout = vi.spyOn(store, 'logout')
    answers = [respond(409, 'You have already posted today.')]

    await expect(apiClient.post('/posts')).rejects.toMatchObject({ response: { status: 409 } })

    expect(refresh).not.toHaveBeenCalled()
    expect(logout).not.toHaveBeenCalled()
  })
})
