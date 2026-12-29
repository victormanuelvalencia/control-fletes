<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'

const props = defineProps({
  text: {
    type: String,
    required: true,
  },
})

const triggerRef = ref(null)
const tooltipRef = ref(null)
const visible = ref(false)
const coords = ref({ top: 0, left: 0, placement: 'top' })

function updatePosition() {
  const triggerEl = triggerRef.value
  if (!triggerEl) return

  const rect = triggerEl.getBoundingClientRect()
  const tooltipEl = tooltipRef.value
  const tooltipWidth = tooltipEl?.offsetWidth || 0
  const tooltipHeight = tooltipEl?.offsetHeight || 28
  const gap = 8
  const viewportPadding = 8

  const placeBelow = rect.top < tooltipHeight + gap + viewportPadding
  const top = placeBelow ? rect.bottom + gap : rect.top - tooltipHeight - gap

  let left = rect.left + rect.width / 2 - tooltipWidth / 2
  const maxLeft = Math.max(viewportPadding, window.innerWidth - tooltipWidth - viewportPadding)
  left = Math.min(Math.max(viewportPadding, left), maxLeft)

  coords.value = {
    top,
    left,
    placement: placeBelow ? 'bottom' : 'top',
  }
}

async function show() {
  if (!props.text) return
  visible.value = true
  await nextTick()
  updatePosition()
}

function hide() {
  visible.value = false
}

function handleWindowChange() {
  if (visible.value) {
    hide()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', handleWindowChange, true)
  window.addEventListener('resize', handleWindowChange)
}

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', handleWindowChange, true)
    window.removeEventListener('resize', handleWindowChange)
  }
})
</script>

<template>
  <span
    ref="triggerRef"
    class="inline-flex"
    @mouseenter="show"
    @mouseleave="hide"
    @focusin="show"
    @focusout="hide"
    @click="hide"
  >
    <slot />
  </span>

  <Teleport to="body">
    <div
      v-if="visible && text"
      ref="tooltipRef"
      role="tooltip"
      :style="{ top: `${coords.top}px`, left: `${coords.left}px` }"
      class="pointer-events-none fixed z-[100] whitespace-nowrap rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white shadow-md dark:bg-zinc-100 dark:text-zinc-900"
    >
      {{ text }}
    </div>
  </Teleport>
</template>
