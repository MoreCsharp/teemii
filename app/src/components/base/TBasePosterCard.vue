<template>
  <article class="group relative w-full cursor-pointer" @click="handleClick">
    <TBaseContentPlaceholders v-if="contentLoading" class="w-full">
      <TBaseContentPlaceholdersBox class="aspect-[2/3] w-full" :rounded="true"/>
    </TBaseContentPlaceholders>

    <template v-if="!contentLoading">
      <div
          class="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-main-100 ring-1 ring-black/5 transition-shadow duration-200 group-hover:shadow-md dark:bg-darkMain-700 dark:ring-white/10">

        <router-link v-if="to" :to="to" class="block h-full w-full">
          <img :src="image" :alt="title" :class="blurClass"
               class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"/>
        </router-link>
        <img v-else :src="image" :alt="title" :class="blurClass"
             class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"/>

        <span v-if="state === 1"
              class="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-500/90 dark:bg-darkAccent-500/90">
          <component :is="heroIcons['ArrowPathIcon']" class="h-3 w-3 animate-spin text-white"/>
        </span>

        <span v-if="score"
              class="absolute right-2 top-2 flex items-center gap-0.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white backdrop-blur-sm">
          <component :is="heroIcons['HeartIcon']" class="h-3 w-3 text-accent-300 dark:text-darkAccent-300"/>
          {{ score }}
        </span>

        <span v-if="selected"
              class="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-500 shadow-sm dark:bg-darkAccent-500">
          <component :is="heroIcons['CheckIcon']" class="h-3.5 w-3.5 text-white"/>
        </span>

        <div v-if="progress"
             class="absolute inset-x-0 bottom-0 h-1 bg-black/35">
          <div class="h-full bg-accent-400 dark:bg-darkAccent-400" :style="{ width: progress + '%' }"></div>
        </div>
      </div>

      <div :class="titleClass">
        {{ title }}
      </div>

      <div v-if="tags && tags.length"
           class="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-light-800 dark:text-light-200">
        <span v-for="(tag, index) in tags.slice(0, 2)" :key="index"
              class="truncate rounded bg-main-100 px-1.5 py-0.5 dark:bg-darkMain-600">
          {{ tag }}
        </span>
      </div>
    </template>
  </article>
</template>


<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue'
import * as heroIcons from '@heroicons/vue/24/solid'
import TBaseContentPlaceholdersBox from '@/components/base/TBaseContentPlaceholdersBox.vue'
import TBaseContentPlaceholders from '@/components/base/TBaseContentPlaceholders.vue'

const isLoaded = ref(false)

const props = defineProps({
  title: {
    type: String,
    required: false,
    default: ''
  },
  to: {
    type: Object,
    required: false,
    default: null
  },
  score: {
    type: [String, Number],
    required: false,
    default: ''
  },
  image: {
    type: String,
    required: false,
    default: ''
  },
  progress: {
    type: Number,
    required: false,
    default: null
  },
  tags: {
    type: Array,
    required: false,
    default: () => []
  },
  blurPoster: {
    type: Boolean,
    required: false,
    default: false
  },
  variant: {
    type: String,
    default: 'primary',
    validator: function (value) {
      return (
          [
            'primary',
            'secondary'
          ].indexOf(value) !== -1
      )
    }
  },
  posterClick: {
    type: Function,
    default: null,
    required: false
  },
  state: {
    type: Number,
    default: 0,
    required: false
  },
  contentLoading: {
    type: Boolean,
    default: false,
    required: false
  },
  selected: {
    type: Boolean,
    default: false,
    required: false
  }
})
const imgRef = ref(null)

function handleClick () {
  if (props.posterClick) {
    props.posterClick.call()
  }
}

const blurClass = computed(() => {
  if (props.blurPoster) { return 'blur-lg' } else { return '' }
})

const titleClass = computed(() => {
  return {
    'mt-2 line-clamp-2 text-sm font-medium leading-snug text-main-800 transition-colors group-hover:text-accent-500 dark:group-hover:text-darkAccent-400': true,
    'dark:text-light-100': props.variant === 'primary',
    'dark:text-light-200': props.variant === 'secondary'
  }
})

watch(() => props.state, () => {
  nextTick(() => {
    if (imgRef.value) {
      imgRef.value.src = ''
      imgRef.value.src = imgRef.value.getAttribute('data-src')
    }
  })
})

onMounted(() => {
  isLoaded.value = true
})
</script>
