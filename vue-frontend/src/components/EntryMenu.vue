<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import AppIcon from './AppIcon.vue'

// The "⋮" menu on someone else's comment or guestbook entry: report, mute or block them,
// each reachable in exactly two taps (open the menu, choose the action).
//
// Teleported to <body> and positioned from the trigger's own coordinates: comments and
// guestbook entries sit in a scrolling list, and a plain `position: absolute` dropdown would
// get clipped by that list's `overflow-y: auto` instead of floating above everything.
const emit = defineEmits(['report', 'mute', 'block'])

const open = ref(false)
const trigger = ref(null)
const menu = ref(null)
const position = ref({ top: 0, left: 0 })

function toggle() {
  if (open.value) {
    close()
    return
  }

  const rect = trigger.value.getBoundingClientRect()
  const menuWidth = 168
  const menuHeight = 128 // three items - only used to decide whether to flip above the trigger

  position.value = {
    top: rect.bottom + menuHeight > window.innerHeight ? rect.top - menuHeight - 4 : rect.bottom + 4,
    left: Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)
  }
  open.value = true
}

function close() {
  open.value = false
}

function choose(action) {
  close()
  emit(action)
}

function onDocumentClick(event) {
  if (!open.value) return
  if (trigger.value?.contains(event.target) || menu.value?.contains(event.target)) return
  close()
}

function onKeydown(event) {
  if (event.key === 'Escape') close()
}

// A scroll anywhere (the comment list, the page, a resize) invalidates the menu's position -
// closing it is simpler and just as expected as a live-repositioning dropdown.
watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('click', onDocumentClick)
    document.addEventListener('keydown', onKeydown)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
  } else {
    document.removeEventListener('click', onDocumentClick)
    document.removeEventListener('keydown', onKeydown)
    window.removeEventListener('scroll', close, true)
    window.removeEventListener('resize', close)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
})
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="btn btn-ghost btn-icon trigger"
    :aria-expanded="open"
    aria-haspopup="menu"
    aria-label="More options"
    @click.stop="toggle"
  >
    <AppIcon name="more" />
  </button>

  <Teleport to="body">
    <ul
      v-if="open"
      ref="menu"
      class="menu"
      role="menu"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
    >
      <li role="none">
        <button type="button" role="menuitem" class="menu-item" @click="choose('report')">
          <AppIcon name="flag" />
          Report
        </button>
      </li>
      <li role="none">
        <button type="button" role="menuitem" class="menu-item" @click="choose('mute')">
          <AppIcon name="mute" />
          Mute
        </button>
      </li>
      <li role="none">
        <button type="button" role="menuitem" class="menu-item danger" @click="choose('block')">
          <AppIcon name="block" />
          Block
        </button>
      </li>
    </ul>
  </Teleport>
</template>

<style scoped>
.trigger {
  width: 32px;
  height: 32px;
  flex: none;
}
</style>

<style>
/* Teleported to <body>, so this can't be a scoped style - the class name is specific
   enough (and the component unique enough) that a clash elsewhere is very unlikely. */
.entry-menu-list.menu,
ul.menu {
  position: fixed;
  z-index: 1200;
  min-width: 168px;
  margin: 0;
  padding: 6px;
  list-style: none;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow);
}

ul.menu .menu-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--text);
  font-size: var(--text-sm);
  text-align: left;
  cursor: pointer;
}

ul.menu .menu-item:hover {
  background: var(--surface-sunken);
}

ul.menu .menu-item.danger {
  color: var(--danger);
}
</style>
