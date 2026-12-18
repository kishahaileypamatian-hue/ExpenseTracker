
<script setup>
import { useRouter } from 'vue-router'
import { useAuth } from '../../composables/useAuth'

const router = useRouter()

const {
  signOut,
} = useAuth()

async function handleLogout() {
  try {
    await signOut()

    router.replace({
      name: 'login',
    })
  } catch (error) {
    console.error('Logout failed:', error)
  }
}
</script>

<template>
  <nav class="bottom-nav">
    <RouterLink
      class="nav-item"
      :to="{ name: 'home' }"
    >
      <span class="nav-icon">
        ⌂
      </span>

      <span>
        Home
      </span>
    </RouterLink>

    <RouterLink
      class="nav-item"
      :to="{ name: 'transactions' }"
    >
      <span class="nav-icon">
        ≡
      </span>

      <span>
        Transactions
      </span>
    </RouterLink>

    <RouterLink
      class="nav-item"
      :to="{ name: 'analytics' }"
    >
      <span class="nav-icon">
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M4 19V13"/>
          <path d="M9 19V5"/>
          <path d="M14 19V10"/>
          <path d="M19 19V3"/>
        </svg>
      </span>

      <span>Analytics</span>
    </RouterLink>

    <RouterLink
      class="nav-item"
      :to="{ name: 'manage' }"
    >
      <span class="nav-icon">
        ◫
      </span>

      <span>
        Manage
      </span>
    </RouterLink>

    <button
      class="nav-item logout-button"
      type="button"
      @click="handleLogout"
    >
      <span class="nav-icon">
        ↪
      </span>

      <span>
        Logout
      </span>
    </button>
  </nav>
</template>