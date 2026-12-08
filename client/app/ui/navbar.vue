<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Icon, icons } from '@/shared/ui'

const route = useRoute()
const addTo = computed(() => (route.path.startsWith('/games') ? '/games/search' : '/search'))
</script>

<template>
  <nav class="flex navbar z-1">
    <RouterLink class="nav-link not-link home sm:min-w-40 flex flex-col sm:flex-row sm:gap-3" to="/" replace>
      <div class="icon">
        <Icon :size="32" :icon="icons.home" />
      </div>

      <div class="mt-1">Home</div>
    </RouterLink>

    <RouterLink class="nav-link plus not-link" :to="addTo" aria-label="Add" data-testid="search-button">
      <div class="flex items-center justify-center icon">
        <Icon :size="40" :icon="icons.plus" />
      </div>
    </RouterLink>

    <div class="nav-link sm:hidden"></div>

    <RouterLink class="nav-link not-link flex flex-col sm:flex-row sm:gap-3" to="/games" replace>
      <div class="icon">
        <Icon :size="32" :icon="icons.game" />
      </div>

      <div class="mt-1">Games</div>
    </RouterLink>

    <RouterLink class="nav-link not-link flex flex-col sm:flex-row sm:gap-3" to="/settings" replace>
      <div class="icon">
        <Icon :size="32" :icon="icons.settings" />
      </div>

      <div class="mt-1">Settings</div>
    </RouterLink>
  </nav>
</template>

<style scoped>
.navbar {
  padding: 64px 8px 8px 40px;
  flex-direction: column;
  align-items: start;
  justify-content: start;
  text-align: center;
  gap: 24px;
  color: var(--text-secondary);
  background-color: var(--surface1);
}

#mobile .navbar {
  padding: 8px;
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  flex-direction: row;
  font-size: 14px;
  border-top-left-radius: 16px;
  border-top-right-radius: 16px;
  box-shadow: 0px -8px 8px #0002;
}

.nav-link[aria-current='page'] {
  color: var(--text-primary);
  font-weight: bold;
}

.nav-link.plus .icon {
  color: var(--background);
  background-color: var(--primary1);
  border-radius: 50%;
  height: 64px;
  width: 64px;
  box-shadow: 2px 6px 6px var(--background);
}

#mobile .nav-link.plus {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  bottom: 16px;
}

body:not(#mobile) .nav-link.plus {
  position: fixed;
  right: 1rem;
  bottom: 5rem;
}

#mobile .home {
  flex: 3;
}

#mobile .navbar .nav-link:not(.plus, .home) {
  flex: 1;
}
</style>
