import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const isSidebarOpen = ref(false)
  const isChangePasswordModalOpen = ref(false)

  function openSidebar() {
    isSidebarOpen.value = true
  }

  function closeSidebar() {
    isSidebarOpen.value = false
  }

  function toggleSidebar() {
    isSidebarOpen.value = !isSidebarOpen.value
  }

  function openChangePasswordModal() {
    isChangePasswordModalOpen.value = true
  }

  function closeChangePasswordModal() {
    isChangePasswordModalOpen.value = false
  }

  return {
    isSidebarOpen,
    isChangePasswordModalOpen,
    openSidebar,
    closeSidebar,
    toggleSidebar,
    openChangePasswordModal,
    closeChangePasswordModal,
  }
})
