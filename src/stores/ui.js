import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const isSidebarOpen = ref(false)
  const isChangePasswordModalOpen = ref(false)
  const isEditProfileModalOpen = ref(false)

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

  function openEditProfileModal() {
    isEditProfileModalOpen.value = true
  }

  function closeEditProfileModal() {
    isEditProfileModalOpen.value = false
  }

  return {
    isSidebarOpen,
    isChangePasswordModalOpen,
    isEditProfileModalOpen,
    openSidebar,
    closeSidebar,
    toggleSidebar,
    openChangePasswordModal,
    closeChangePasswordModal,
    openEditProfileModal,
    closeEditProfileModal,
  }
})
