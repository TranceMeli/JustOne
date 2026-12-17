import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import apiClient from '../../src/api/axios'
import { useAuthStore } from '../../src/stores/auth'
import { useToast } from '../../src/composables/useToast'
import AppHeader from '../../src/components/AppHeader.vue'
import AppFooter from '../../src/components/AppFooter.vue'
import ToastHost from '../../src/components/ToastHost.vue'
import App from '../../src/App.vue'

vi.mock('../../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const session = {
  userId: 'u1',
  email: 'anna@justone.com',
  firstName: 'Anna',
  roles: ['User'],
  accessToken: 'access-1',
  accessExpiresAt: '2026-11-15T12:00:00Z',
  refreshToken: 'refresh-1',
  refreshTokenExpiresAt: '2026-11-22T12:00:00Z'
}

beforeEach(() => setActivePinia(createPinia()))

describe('AppHeader', () => {
  it('shows only the brand and the theme button when logged out', () => {
    const wrapper = mount(AppHeader, { global: { stubs: { ManageSafetyDialog: true } } })

    expect(wrapper.find('.brand').text()).toContain('JustOne')
    expect(wrapper.find('[aria-label="Privacy and safety settings"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Log out')
  })

  it('cycles the theme system → light → dark and labels each step', async () => {
    const wrapper = mount(AppHeader, { global: { stubs: { ManageSafetyDialog: true } } })
    const button = () => wrapper.find('[aria-label$="(click to change)"]')
    const start = button().attributes('aria-label')

    await button().trigger('click')
    const second = button().attributes('aria-label')
    await button().trigger('click')
    const third = button().attributes('aria-label')
    await button().trigger('click')

    expect(new Set([start, second, third]).size).toBe(3)
    expect(button().attributes('aria-label')).toBe(start)
    expect(document.documentElement.dataset.theme).toMatch(/light|dark/)
  })

  it('shows the user, opens the privacy dialog and logs out', async () => {
    const store = useAuthStore()
    store.setSession(session)
    const logout = vi.spyOn(store, 'logout').mockResolvedValue()
    const wrapper = mount(AppHeader, { global: { stubs: { ManageSafetyDialog: true } } })

    expect(wrapper.find('.avatar').text()).toBe('A')
    expect(wrapper.find('.user-chip').text()).toContain('Anna')
    expect(wrapper.findComponent({ name: 'ManageSafetyDialog' }).props('open')).toBe(false)

    await wrapper.find('[aria-label="Privacy and safety settings"]').trigger('click')
    expect(wrapper.findComponent({ name: 'ManageSafetyDialog' }).props('open')).toBe(true)

    await wrapper.findAll('button').find((b) => b.text().includes('Log out')).trigger('click')
    expect(logout).toHaveBeenCalled()
  })
})

describe('AppFooter', () => {
  it('shows company and contact details, and legal pages as plain text until they exist', () => {
    const wrapper = mount(AppFooter)

    expect(wrapper.find('a[href="mailto:hello@justone.example"]').exists()).toBe(true)
    expect(wrapper.find('a[href^="tel:"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(String(new Date().getFullYear()))
    expect(wrapper.findAll('.muted li').map((li) => li.text())).toEqual([
      'Imprint (coming soon)',
      'Privacy (coming soon)',
      'Terms (coming soon)'
    ])
    expect(wrapper.findAll('.muted a')).toHaveLength(0)
  })
})

describe('ToastHost', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    const { toasts, dismiss } = useToast()
    toasts.value.map((t) => t.id).forEach(dismiss)
  })
  afterEach(() => vi.useRealTimers())

  it('is a polite live region that shows every message', async () => {
    const wrapper = mount(ToastHost)
    const { show } = useToast()

    show('Photo posted')
    show('Entry added')
    await wrapper.vm.$nextTick()

    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.attributes('aria-live')).toBe('polite')
    expect(wrapper.findAll('.toast').map((t) => t.text())).toEqual(['Photo posted', 'Entry added'])
  })

  it('removes a message with its dismiss button', async () => {
    const wrapper = mount(ToastHost)
    useToast().show('Photo posted')
    await wrapper.vm.$nextTick()

    await wrapper.find('[aria-label="Dismiss"]').trigger('click')

    expect(wrapper.findAll('.toast')).toHaveLength(0)
  })

  it('removes a message by itself after its duration', async () => {
    const wrapper = mount(ToastHost)
    useToast().show('Gone soon', { duration: 3000 })
    await wrapper.vm.$nextTick()

    vi.advanceTimersByTime(2999)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.toast')).toHaveLength(1)

    vi.advanceTimersByTime(1)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.toast')).toHaveLength(0)
  })
})

describe('App', () => {
  const stubs = {
    AppHeader: true,
    AppFooter: true,
    ToastHost: true,
    PostCalendar: true,
    TodayCard: true,
    Guestbook: true,
    ImageModal: true
  }

  beforeEach(() => {
    apiClient.get.mockResolvedValue({ data: { year: 2026, month: 11, days: [] } })
  })

  it('shows the login form first and can switch to registration and back', async () => {
    const wrapper = mount(App, { global: { stubs } })

    expect(wrapper.findComponent({ name: 'Login' }).exists()).toBe(true)

    wrapper.findComponent({ name: 'Login' }).vm.$emit('switch-to-register')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'Register' }).exists()).toBe(true)

    wrapper.findComponent({ name: 'Register' }).vm.$emit('switch-to-login')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'Login' }).exists()).toBe(true)
  })

  it('greets a logged-in user and shows the calendar, today card and guestbook', async () => {
    useAuthStore().setSession(session)
    const wrapper = mount(App, { global: { stubs } })
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('Hi Anna')
    expect(wrapper.findComponent({ name: 'PostCalendar' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'TodayCard' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'Guestbook' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'Login' }).exists()).toBe(false)
  })

  it('returns to the login form (not the register form) after logging out', async () => {
    const store = useAuthStore()
    store.setSession(session)
    const wrapper = mount(App, { global: { stubs } })
    await flushPromises()

    await store.logout()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'Login' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'Register' }).exists()).toBe(false)
  })

  it('tells the user whether today is still open', async () => {
    useAuthStore().setSession(session)
    const wrapper = mount(App, { global: { stubs } })
    await flushPromises()

    expect(wrapper.find('.page-title p').text()).toBe('You haven’t posted today yet.')
  })
})
