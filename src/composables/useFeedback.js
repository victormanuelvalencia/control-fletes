import { onBeforeUnmount, ref } from 'vue'

export function useFeedback(durationMs = 3000) {
  const feedback = ref(null)
  let timerId = null

  function clearFeedback() {
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
    feedback.value = null
  }

  function setFeedback(type, message) {
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
    feedback.value = { type, message }
    if (durationMs > 0) {
      timerId = setTimeout(() => {
        feedback.value = null
        timerId = null
      }, durationMs)
    }
  }

  onBeforeUnmount(() => {
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
  })

  return {
    feedback,
    setFeedback,
    clearFeedback,
  }
}
