import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import apiClient from '../../src/api/axios'
import EntryMenu from '../../src/components/EntryMenu.vue'
import ReportDialog from '../../src/components/ReportDialog.vue'
import ManageSafetyDialog from '../../src/components/ManageSafetyDialog.vue'
import Comments from '../../src/components/Comments.vue'
import Guestbook from '../../src/components/Guestbook.vue'
import { useToast } from '../../src/composables/useToast'

vi.mock('../../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

describe('EntryMenu', () => {
  it('opens on click and emits the chosen action', async () => {
    const wrapper = mount(EntryMenu, { attachTo: document.body, global: { stubs: { teleport: true } } })

    expect(wrapper.find('.menu').exists()).toBe(false)
    await wrapper.find('.trigger').trigger('click')
    expect(wrapper.find('.menu').exists()).toBe(true)

    await wrapper.findAll('.menu-item').find((b) => b.text() === 'Block').trigger('click')

    expect(wrapper.emitted('block')).toHaveLength(1)
    expect(wrapper.find('.menu').exists()).toBe(false) // choosing an action closes the menu
    wrapper.unmount()
  })

  it('closes when clicking outside', async () => {
    const wrapper = mount(EntryMenu, { attachTo: document.body, global: { stubs: { teleport: true } } })
    await wrapper.find('.trigger').trigger('click')

    document.body.click()
    await flushPromises()

    expect(wrapper.find('.menu').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('ReportDialog', () => {
  it('defaults to the first reason and submits it', async () => {
    const wrapper = mount(ReportDialog, { props: { open: true }, global: { stubs: { teleport: true } } })

    await wrapper.find('.btn-primary').trigger('click')

    expect(wrapper.emitted('submit')[0][0]).toBe('Harassment or bullying')
  })

  it('submits a different chosen reason', async () => {
    const wrapper = mount(ReportDialog, { props: { open: true }, global: { stubs: { teleport: true } } })

    await wrapper.findAll('input[type="radio"]')[1].setValue(true)
    await wrapper.find('.btn-primary').trigger('click')

    expect(wrapper.emitted('submit')[0][0]).toBe('Spam or advertising')
  })

  it('cancels without submitting', async () => {
    const wrapper = mount(ReportDialog, { props: { open: true }, global: { stubs: { teleport: true } } })

    await wrapper.find('.btn-secondary').trigger('click')

    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

const foreignComment = { id: 1, message: 'hi', createdAt: '2026-12-12T10:00:00Z', authorId: 'u2', authorName: 'Tom K.', isOwn: false }
const ownComment = { id: 2, message: 'mine', createdAt: '2026-12-12T10:05:00Z', authorId: 'u1', authorName: 'Anna B.', isOwn: true }

describe('Comments – safety menu', () => {
  beforeEach(() => {
    apiClient.get.mockReset()
    apiClient.post.mockReset()
  })

  it('shows the menu on others’ comments but not on your own', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignComment, ownComment] })
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    expect(wrapper.findAll('.comment')).toHaveLength(2)
    const menus = wrapper.findAllComponents(EntryMenu)
    expect(menus).toHaveLength(1)
  })

  it('blocking removes every comment from that author', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignComment, ownComment] })
    apiClient.post.mockResolvedValue({})
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.findComponent(EntryMenu).vm.$emit('block')
    await flushPromises()

    expect(apiClient.post).toHaveBeenCalledWith('/blocks', { userId: 'u2' })
    expect(wrapper.findAll('.comment')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('Tom K.')
  })

  it('muting removes the author’s comments too', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignComment, ownComment] })
    apiClient.post.mockResolvedValue({})
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.findComponent(EntryMenu).vm.$emit('mute')
    await flushPromises()

    expect(apiClient.post).toHaveBeenCalledWith('/mutes', { userId: 'u2' })
    expect(wrapper.findAll('.comment')).toHaveLength(1)
  })

  it('reporting opens the dialog and sends the chosen reason for that comment', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignComment] })
    apiClient.post.mockResolvedValue({})
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.findComponent(EntryMenu).vm.$emit('report')
    await flushPromises()
    const dialog = wrapper.findComponent(ReportDialog)
    expect(dialog.props('open')).toBe(true)

    await dialog.vm.$emit('submit', 'Spam or advertising')
    await flushPromises()

    expect(apiClient.post).toHaveBeenCalledWith('/reports', { targetType: 'comment', targetId: 1, reason: 'Spam or advertising' })
    expect(wrapper.findComponent(ReportDialog).props('open')).toBe(false)
  })

  it('explains that a blocked user can no longer comment', async () => {
    apiClient.get.mockResolvedValue({ data: [] })
    apiClient.post.mockRejectedValue({ response: { status: 403 } })
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.find('textarea').setValue('let me comment')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('blocked you')
  })

  it('explains when the post owner has turned comments off', async () => {
    apiClient.get.mockResolvedValue({ data: [] })
    apiClient.post.mockRejectedValue({ response: { status: 403, data: { reason: 'commentsDisabled' } } })
    const wrapper = mount(Comments, { props: { postId: 1 }, global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.find('textarea').setValue('let me comment')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('turned off comments')
  })
})

const foreignEntry = { id: 5, message: 'hi all', createdAt: '2026-12-12T08:00:00Z', authorId: 'u3', authorName: 'Ricky99', isOwn: false }

describe('Guestbook – safety menu', () => {
  beforeEach(() => {
    apiClient.get.mockReset()
    apiClient.post.mockReset()
  })

  it('blocking removes the entry and calls the API with the author id', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignEntry] })
    apiClient.post.mockResolvedValue({})
    const wrapper = mount(Guestbook, { global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.findComponent(EntryMenu).vm.$emit('block')
    await flushPromises()

    expect(apiClient.post).toHaveBeenCalledWith('/blocks', { userId: 'u3' })
    expect(wrapper.findAll('.entry')).toHaveLength(0)
  })

  it('reports an entry with the guestbookEntry target type', async () => {
    apiClient.get.mockResolvedValue({ data: [foreignEntry] })
    apiClient.post.mockResolvedValue({})
    const wrapper = mount(Guestbook, { global: { stubs: { teleport: true } } })
    await flushPromises()

    await wrapper.findComponent(EntryMenu).vm.$emit('report')
    await wrapper.findComponent(ReportDialog).vm.$emit('submit', 'Inappropriate content')
    await flushPromises()

    expect(apiClient.post).toHaveBeenCalledWith('/reports', { targetType: 'guestbookEntry', targetId: 5, reason: 'Inappropriate content' })
  })
})

describe('ManageSafetyDialog', () => {
  function mockLists({ blocked = [], muted = [], settings = { allowComments: true, guestbookVisible: true } } = {}) {
    apiClient.get.mockImplementation((url) => {
      if (url === '/blocks') return Promise.resolve({ data: blocked })
      if (url === '/mutes') return Promise.resolve({ data: muted })
      return Promise.resolve({ data: settings })
    })
  }

  beforeEach(() => {
    apiClient.get.mockReset()
    apiClient.put.mockReset()
    apiClient.delete.mockReset()
  })

  it('loads and lists blocked and muted accounts when opened', async () => {
    mockLists({ blocked: [{ userId: 'u2', displayName: 'Tom K.' }], muted: [{ userId: 'u3', displayName: 'Ricky99' }] })
    // Starts closed, like in AppHeader - opening is the change that triggers the load.
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    expect(wrapper.text()).toContain('Tom K.')
    expect(wrapper.text()).toContain('Ricky99')
  })

  it('unblocks an account', async () => {
    mockLists({ blocked: [{ userId: 'u2', displayName: 'Tom K.' }] })
    apiClient.delete.mockResolvedValue({})
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    await wrapper.findAll('.row button').find((b) => b.text() === 'Unblock').trigger('click')
    await flushPromises()

    expect(apiClient.delete).toHaveBeenCalledWith('/blocks/u2')
    expect(wrapper.text()).toContain('Nobody is blocked.')
  })

  it('shows empty states with nothing blocked or muted', async () => {
    mockLists()
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    expect(wrapper.text()).toContain('Nobody is blocked.')
    expect(wrapper.text()).toContain('Nobody is muted.')
  })

  it('loads the privacy settings and reflects them on the switches', async () => {
    mockLists({ settings: { allowComments: false, guestbookVisible: true } })
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const switches = wrapper.findAll('.switch')
    expect(switches[0].attributes('aria-checked')).toBe('false')
    expect(switches[1].attributes('aria-checked')).toBe('true')
  })

  it('toggling a setting saves both settings and flips the switch', async () => {
    mockLists()
    apiClient.put.mockResolvedValue({})
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    await wrapper.findAll('.switch')[0].trigger('click')
    await flushPromises()

    expect(apiClient.put).toHaveBeenCalledWith('/settings/privacy', { allowComments: false, guestbookVisible: true })
    expect(wrapper.findAll('.switch')[0].attributes('aria-checked')).toBe('false')
  })

  it('reverts the switch when saving a setting fails', async () => {
    mockLists()
    apiClient.put.mockRejectedValue(new Error('network error'))
    const wrapper = mount(ManageSafetyDialog, { props: { open: false }, global: { stubs: { teleport: true } } })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const { toasts } = useToast()
    await wrapper.findAll('.switch')[1].trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.switch')[1].attributes('aria-checked')).toBe('true')
    expect(toasts.value.some((t) => t.message.includes('Could not save this setting'))).toBe(true)
  })
})
