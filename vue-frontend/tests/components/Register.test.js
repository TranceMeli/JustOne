import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../../src/stores/auth'
import Register from '../../src/components/Register.vue'

describe('Register', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('has visible labels for every field', () => {
    const wrapper = mount(Register)

    expect(wrapper.find('label[for="reg-first"]').text()).toBe('First name')
    expect(wrapper.find('label[for="reg-last"]').text()).toBe('Last name')
    expect(wrapper.find('label[for="reg-email"]').text()).toBe('Email')
    expect(wrapper.find('label[for="reg-password"]').text()).toBe('Password')
  })

  it('registers with the entered data', async () => {
    const store = useAuthStore()
    const register = vi.spyOn(store, 'register').mockResolvedValue()
    const wrapper = mount(Register)

    await wrapper.find('#reg-first').setValue('Erika')
    await wrapper.find('#reg-last').setValue('Tester')
    await wrapper.find('#reg-email').setValue('erika@test.local')
    await wrapper.find('#reg-password').setValue('E2e-Test1!')
    await wrapper.find('form').trigger('submit')

    expect(register).toHaveBeenCalledWith('Erika', 'Tester', 'erika@test.local', 'E2e-Test1!')
  })

  it('lists the reasons Identity rejected the password or email', async () => {
    const store = useAuthStore()
    vi.spyOn(store, 'register').mockRejectedValue({
      response: { status: 400, data: ['Passwords must have at least one digit.', 'Email already taken.'] }
    })
    const wrapper = mount(Register)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.find('[role="alert"]')
    expect(alert.text()).toContain('Passwords must have at least one digit.')
    expect(alert.text()).toContain('Email already taken.')
    expect(wrapper.find('#reg-password').attributes('aria-invalid')).toBe('true')
  })

  it('shows a connection error when the server does not respond', async () => {
    const store = useAuthStore()
    vi.spyOn(store, 'register').mockRejectedValue(new Error('network error'))
    const wrapper = mount(Register)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('not responding')
  })

  it('switches to the login form', async () => {
    const wrapper = mount(Register)

    await wrapper.find('a').trigger('click')

    expect(wrapper.emitted('switch-to-login')).toHaveLength(1)
  })
})
