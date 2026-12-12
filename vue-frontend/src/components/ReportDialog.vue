<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'

// The report flow: a reason, an explanation of what happens next, and - once the parent
// confirms the request succeeded - feedback that the report was received (Toast elsewhere).
const props = defineProps({
  open: { type: Boolean, default: false },
  busy: { type: Boolean, default: false }
})

const emit = defineEmits(['submit', 'cancel'])

const REASONS = ['Harassment or bullying', 'Spam or advertising', 'Inappropriate content', 'Other']
const reason = ref(REASONS[0])
const firstRadio = ref(null)
let returnFocusTo = null

function onKeydown(event) {
  if (event.key === 'Escape' && !props.busy) emit('cancel')
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      reason.value = REASONS[0]
      returnFocusTo = document.activeElement
      window.addEventListener('keydown', onKeydown)
      await nextTick()
      firstRadio.value?.focus()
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
    <div v-if="open" class="backdrop" @click.self="!busy && emit('cancel')">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="report-title">
        <h2 id="report-title">Why are you reporting this?</h2>

        <div class="reasons" role="radiogroup" aria-labelledby="report-title">
          <label v-for="(option, index) in REASONS" :key="option" class="reason-row">
            <input
              :ref="(el) => { if (index === 0) firstRadio = el }"
              v-model="reason"
              type="radio"
              name="report-reason"
              :value="option"
            />
            {{ option }}
          </label>
        </div>

        <p class="hint">We review every report. The reported person is never told who reported them.</p>

        <div class="actions">
          <button type="button" class="btn btn-secondary" :disabled="busy" @click="emit('cancel')">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="emit('submit', reason)">
            {{ busy ? 'Sending…' : 'Send report' }}
          </button>
        </div>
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
  width: min(420px, 100%);
  display: grid;
  gap: var(--space-4);
  padding: var(--space-5);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow);
}

h2 {
  margin: 0;
  font-size: var(--text-lg);
}

.reasons {
  display: grid;
  gap: var(--space-2);
}

.reason-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  cursor: pointer;
}

.reason-row:hover {
  background: var(--surface-sunken);
}

.reason-row input {
  accent-color: var(--accent);
}

.hint {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--text-xs);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
