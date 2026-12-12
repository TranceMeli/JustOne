<script setup>
import { ref, computed, onMounted } from 'vue'
import apiClient from '../api/axios'
import { useToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'
import EntryMenu from './EntryMenu.vue'
import ReportDialog from './ReportDialog.vue'

// Must match the [StringLength] on CreateGuestbookEntryRequest in the backend.
const MAX_LENGTH = 2000

const { show: showToast } = useToast()

const entries = ref([])
const newMessage = ref('')
const isLoading = ref(false)
const isSubmitting = ref(false)
const errorMessage = ref('')

const reportTarget = ref(null)
const isReporting = ref(false)

const canPost = computed(() => newMessage.value.trim().length > 0 && !isSubmitting.value)

async function fetchEntries() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const response = await apiClient.get('/guestbook')
    entries.value = response.data
  } catch {
    errorMessage.value = 'The guestbook could not be loaded. Reload the page to try again.'
  } finally {
    isLoading.value = false
  }
}

async function submitEntry() {
  if (!canPost.value) return

  isSubmitting.value = true
  errorMessage.value = ''

  try {
    const response = await apiClient.post('/guestbook', { message: newMessage.value.trim() })
    entries.value.unshift(response.data)
    newMessage.value = ''
    showToast('Entry added to the guestbook.')
  } catch {
    errorMessage.value = 'Your entry could not be saved. Your text is still here – please try again.'
  } finally {
    isSubmitting.value = false
  }
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Removes every entry by this author right away - used after a mute or a block, so the
// person doesn't keep showing up without a refresh.
function removeEntriesBy(authorId) {
  entries.value = entries.value.filter((e) => e.authorId !== authorId)
}

function openReport(entry) {
  reportTarget.value = entry
}

async function submitReport(reason) {
  if (!reportTarget.value) return

  isReporting.value = true
  try {
    await apiClient.post('/reports', {
      targetType: 'guestbookEntry',
      targetId: reportTarget.value.id,
      reason
    })
    reportTarget.value = null
    showToast('Thanks, we received your report.')
  } catch {
    showToast('The report could not be sent. Please try again.')
  } finally {
    isReporting.value = false
  }
}

async function muteAuthor(entry) {
  try {
    await apiClient.post('/mutes', { userId: entry.authorId })
    removeEntriesBy(entry.authorId)
    showToast(`You won't see ${entry.authorName}'s entries anymore.`)
  } catch {
    showToast('Could not mute this person. Please try again.')
  }
}

async function blockAuthor(entry) {
  try {
    await apiClient.post('/blocks', { userId: entry.authorId })
    removeEntriesBy(entry.authorId)
    showToast(`${entry.authorName} is blocked.`)
  } catch {
    showToast('Could not block this person. Please try again.')
  }
}

onMounted(fetchEntries)
</script>

<template>
  <section class="card" aria-labelledby="guestbook-title">
    <div class="card-head">
      <h2 id="guestbook-title">Guestbook</h2>
      <span class="meta private">Visible to everyone</span>
    </div>

    <div class="card-body">
      <form class="field" @submit.prevent="submitEntry">
        <label for="guestbook-message">New entry</label>
        <textarea
          id="guestbook-message"
          v-model="newMessage"
          class="input"
          :maxlength="MAX_LENGTH"
          placeholder="Say hi to the community…"
          aria-describedby="guestbook-help"
          rows="3"
        />
        <span id="guestbook-help" class="field-help">Everyone who uses JustOne can read the guestbook.</span>
        <div class="form-row">
          <span class="field-help">{{ newMessage.length }} / {{ MAX_LENGTH }}</span>
          <button type="submit" class="btn btn-secondary" :disabled="!canPost">
            {{ isSubmitting ? 'Saving…' : 'Post entry' }}
          </button>
        </div>
      </form>

      <div v-if="errorMessage" class="alert" role="alert">
        <AppIcon name="alert" />
        <span>{{ errorMessage }}</span>
      </div>

      <div v-if="isLoading" class="entries" aria-label="Loading entries">
        <span v-for="n in 2" :key="n" class="skeleton entry-skeleton" />
      </div>

      <p v-else-if="entries.length === 0 && !errorMessage" class="empty">
        No entries yet – be the first to say hello.
      </p>

      <ul v-else class="entries">
        <li v-for="entry in entries" :key="entry.id" class="entry" :class="{ own: entry.isOwn }">
          <span class="avatar" aria-hidden="true">{{ entry.authorName.charAt(0).toUpperCase() }}</span>
          <div class="body">
            <div class="who">
              <strong>{{ entry.authorName }}</strong>
              <span v-if="entry.isOwn" class="you">You</span>
              <time class="meta" :datetime="entry.createdAt">{{ formatDate(entry.createdAt) }}</time>
            </div>
            <p>{{ entry.message }}</p>
          </div>
          <EntryMenu
            v-if="!entry.isOwn"
            @report="openReport(entry)"
            @mute="muteAuthor(entry)"
            @block="blockAuthor(entry)"
          />
        </li>
      </ul>
    </div>

    <ReportDialog
      :open="!!reportTarget"
      :busy="isReporting"
      @submit="submitReport"
      @cancel="reportTarget = null"
    />
  </section>
</template>

<style scoped>
.private {
  margin-left: auto;
}

.card-body {
  display: grid;
  gap: var(--space-4);
}

.form-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.entries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}

.entry {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface-sunken);
}

.entry .body {
  flex: 1;
  min-width: 0;
}

.entry.own {
  border-color: var(--accent-soft);
  box-shadow: inset 3px 0 0 var(--accent);
}

.who {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2);
  font-size: var(--text-sm);
}

.who strong {
  font-weight: 600;
}

.you {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: var(--text-xs);
  font-weight: 600;
}

.entry p {
  margin: 2px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.entry-skeleton {
  height: 64px;
}

.empty {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--text-sm);
}
</style>
