<template>
  <button :type="type"
          :disabled="disabled"
          class="inline-flex items-center justify-center gap-1.5 whitespace-nowrap border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-darkMain-800 disabled:cursor-not-allowed disabled:opacity-50"
          :class="[defaultClass, roundedClass, sizeClass, variantClass]">

    <svg v-if="contentLoading" class="h-4 w-4 shrink-0 animate-spin" xmlns="http://www.w3.org/2000/svg"
         fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>

    <component v-else-if="isLoaded && icon" :is="heroIcons[icon]" :class="iconClass"/>

    <slot/>
  </button>
</template>


<script setup>
import { computed, ref, onMounted } from 'vue'
import * as heroIcons from '@heroicons/vue/24/solid'

const isLoaded = ref(false)

const props = defineProps({
  defaultClass: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    default: 'button'
  },
  contentLoading: {
    type: Boolean,
    default: false
  },
  disabled: {
    type: Boolean,
    default: false
  },
  rounded: {
    type: Boolean,
    default: false
  },
  size: {
    type: String,
    default: 'md',
    validator: function (value) {
      return ['xs', 'sm', 'md', 'lg', 'xl'].indexOf(value) !== -1
    }
  },
  variant: {
    type: String,
    default: 'primary',
    validator: function (value) {
      return ['primary', 'secondary', 'danger'].indexOf(value) !== -1
    }
  },
  icon: {
    type: String,
    default: '',
    required: false
  }
})

const iconClass = computed(() => {
  return {
    'h-3.5 w-3.5 shrink-0': props.size === 'xs' || props.size === 'sm',
    'h-4 w-4 shrink-0': props.size === 'md' || props.size === 'lg',
    'h-5 w-5 shrink-0': props.size === 'xl'
  }
})

const variantClass = computed(() => {
  if (props.variant === 'danger') {
    return 'border-transparent bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500 dark:bg-red-600 dark:hover:bg-red-500 dark:focus-visible:ring-red-400'
  }
  if (props.variant === 'secondary') {
    return 'border-main-200 bg-white text-main-700 hover:bg-main-100 hover:text-main-900 focus-visible:ring-accent-500 dark:border-darkMain-300 dark:bg-darkMain-500 dark:text-light-100 dark:hover:bg-darkMain-300 dark:hover:text-white dark:focus-visible:ring-darkAccent-400'
  }
  return 'border-transparent bg-accent-500 text-white hover:bg-accent-600 focus-visible:ring-accent-500 dark:bg-darkAccent-500 dark:text-white dark:hover:bg-darkAccent-600 dark:focus-visible:ring-darkAccent-400'
})

const sizeClass = computed(() => {
  return {
    'h-7 rounded px-2.5 text-xs': props.size === 'xs',
    'h-8 rounded-md px-3 text-xs': props.size === 'sm',
    'h-9 rounded-md px-4 text-sm': props.size === 'md',
    'h-10 rounded-lg px-5 text-sm': props.size === 'lg',
    'h-11 rounded-lg px-6 text-base': props.size === 'xl'
  }
})

const roundedClass = computed(() => {
  return props.rounded ? '!rounded-md' : ''
})

onMounted(() => {
  isLoaded.value = true
})
</script>
