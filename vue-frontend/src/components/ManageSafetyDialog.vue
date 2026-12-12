<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'
import apiClient from '../api/axios'
import { useToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

// Every block and mute must be reversible from somewhere, or the two-tap safety menu would
// be a one-way door. This is that "somewhere": opened from the header's shield button.
const props = defineProps({
  open: { type: Boolean, default: false }
})

const emit = defineEmits(['close'])
const { show: showToast } = useToast()

const blocked = ref([])
const muted = ref([])
const settings = ref(null)
const isLoading = ref(false)
const errorMessage = ref('')
const busyId = ref(null)
const savingSetting = ref(null)
const closeButton = ref(null)
let returnFocusTo = null

async function load() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const [blockedResponse, mutedResponse, settingsResponse] = await Promise.all([
      apiClient.get('/blocks'),
      apiClient.get('/mutes'),
      apiClient.get('/settings/privacy')
    ])
    blocked.value = blockedResponse.data
    muted.value = mutedResponse.data
    settings.value = settingsResponse.data
  } catch {
    errorMessage.value = 'Your privacy settings could not be loaded.'
  } finally {
    isLoading.value = false
  }
}

// Flips one setting right away, then saves both - and reverts on failure, so the switch
// never shows something the server didn't actually accept.
async function toggleSetting(key) {
  const previous = settings.value[key]
  settings.value[key] = !previous
  savingSetting.value = key

  try {
    await apiClient.put('/settings/privacy', {
      allowComments: settings.value.allowComments,
      guestbookVisible: settings.value.guestbookVisible
    })
  } catch {
    settings.value[key] = previous
    showToast('Could not save this setting. Please try again.')
  } finally {
    savingSetting.value = null
  }
}

async function unblock(entry) {
  busyId.value = entry.userId
  try {
    await apiClient.delete(`/blocks/${entry.userId}`)
    blocked.value = blocked.value.filter((e) => e.userId !== entry.userId)
    showToast(`${entry.displayName} is unblocked.`)
  } catch {
    showToast('Could not unblock. Please try again.')
  } finally {
    busyId.value = null
  }
}

async function unmute(entry) {
  busyId.value = entry.userId
  try {
    await apiClient.delete(`/mutes/${entry.userId}`)
    muted.value = muted.value.filter((e) => e.userId !== entry.userId)
    showToast(`${entry.displayName} is unmuted.`)
  } catch {
    showToast('Could not unmute. Please try again.')
  } finally {
    busyId.value = null
  }
}

function onKeydown(event) {
  if (event.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      returnFocusTo = document.activeElement
      window.addEventListener('keydown', onKeydown)
      load()
      await nextTick()
      closeButton.value?.focus()
    } else {
      window.removeEventListener('keydown', onKeydown)
      returnFocusTo?.focus?.()
    }
  }
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="backdrop" @click.self="emit('close')">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="safety-title">
        <div class="head">
          <h2 id="safety-title">Privacy &amp; safety</h2>
          <button ref="closeButton" type="button" class="btn btn-ghost btn-icon" aria-label="Close" @click="emit('close')">
            <AppIcon name="close" />
          </button>
        </div>

        <div v-if="errorMessage" class="alert" role="alert">
          <AppIcon name="alert" />
          <span>{{ errorMessage }}</span>
        </div>

        <div v-else-if="isLoading" class="skeleton-list">
          <span v-for="n in 2" :key="n" class="skeleton row-skeleton" />
        </div>

        <template v-else>
          <section>
            <h3>Privacy</h3>
            <div class="setting-row">
              <div class="setting-text">
                <span class="setting-label">Allow comments</span>
                <span class="setting-hint">Everyone you haven't blocked can comment on your posts.</span>
              </div>
              <button
                type="button"
                class="switch"
                role="switch"
                :aria-checked="settings.allowComments"
                aria-label="Allow comments"
                :disabled="savingSetting === 'allowComments'"
                @click="toggleSetting('allowComments')"
              />
            </div>
            <div class="setting-row">
              <div class="setting-text">
                <span class="setting-label">Guestbook visible to everyone</span>
                <span class="setting-hint">Turn this off to make your guestbook entries visible only to you.</span>
              </div>
              <button
                type="button"
                class="switch"
                role="switch"
                :aria-checked="settings.guestbookVisible"
                aria-label="Guestbook visible to everyone"
                :disabled="savingSetting === 'guestbookVisible'"
                @click="toggleSetting('guestbookVisible')"
              />
            </div>
          </section>

          <section>
            <h3>Blocked <span class="count">{{ blocked.length }}</span></h3>
            <p v-if="blocked.length === 0" class="empty">Nobody is blocked.</p>
            <ul v-else class="list">
              <li v-for="entry in blocked" :key="entry.userId" class="row">
                <span class="avatar" aria-hidden="true">{{ entry.displayName.charAt(0).toUpperCase() }}</span>
                <span class="name">{{ entry.displayName }}</span>
                <button type="button" class="btn btn-secondary" :disabled="busyId === entry.userId" @click="unblock(entry)">
                  Unblock
                </button>
              </li>
            </ul>
          </section>

          <section>
            <h3>Muted <span class="count">{{ muted.length }}</span></h3>
            <p v-if="muted.length === 0" class="empty">Nobody is muted.</p>
            <ul v-else class="list">
              <li v-for="entry in muted" :key="entry.userId" class="row">
                <span class="avatar" aria-hidden="true">{{ entry.displayName.charAt(0).toUpperCase() }}</span>
                <span class="name">{{ entry.displayName }}</span>
                <button type="button" class="btn btn-secondary" :disabled="busyId === entry.userId" @click="unmute(entry)">
                  Unmute
                </button>
              </li>
            </ul>
          </section>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 1500;
  display: grid;
  place-items: center;
  padding: var(--space-4);
  background: var(--overlay);
}

.dialog {
  width: min(440px, 100%);
  max-height: min(600px, 90vh);
  overflow-y: auto;
  display: grid;
  gap: var(--space-5);
  padding: var(--space-5);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

h2 {
  margin: 0;
  font-size: var(--text-lg);
}

h3 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-3);
  font-size: var(--text-md);
}

.count {
  min-width: 20px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-sunken);
  color: var(--text-secondary);
  font-size: var(--text-xs);
  font-weight: 600;
  text-align: center;
}

.empty {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--text-sm);
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface-sunken);
}

.name {
  flex: 1;
  min-width: 0;
  font-size: var(--text-sm);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skeleton-list {
  display: grid;
  gap: var(--space-2);
}

.row-skeleton {
  height: 48px;
  border-radius: var(--radius-md);
}

.setting-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-3) 0;
}

.setting-row + .setting-row {
  border-top: 1px solid var(--border);
}

.setting-text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.setting-label {
  font-size: var(--text-sm);
  font-weight: 600;
}

.setting-hint {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}

.switch {
  flex: none;
  width: 40px;
  height: 24px;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  background: var(--border-strong);
  cursor: pointer;
  transition: background var(--motion);
}

.switch[aria-checked='true'] {
  background: var(--accent);
}

.switch:disabled {
  opacity: 0.6;
  cursor: default;
}

.switch::after {
  content: '';
  display: block;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--text-on-accent);
  transition: transform var(--motion);
}

.switch[aria-checked='true']::after {
  transform: translateX(16px);
}
</style>
