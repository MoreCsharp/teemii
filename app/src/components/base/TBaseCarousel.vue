<template>
  <div class="overflow-hidden mt-4">
    <div v-if="title" class="mx-1 flex items-center justify-between border-b border-main-200 pb-2 dark:border-darkMain-300/70">
      <h3 class="flex items-center gap-2 text-base font-semibold text-main-800 dark:text-light-100 sm:text-lg">
        {{ title }}
        <span
            class="rounded-md bg-main-100 px-1.5 py-0.5 text-xs font-medium leading-none text-main-500 dark:bg-darkMain-500 dark:text-light-200">
          {{ slides.length }}
        </span>
      </h3>
      <div class="ml-4 hidden items-center gap-1 md:flex">
        <button type="button" @click="slidePrev()"
                class="rounded-md p-1.5 text-main-500 transition-colors hover:bg-main-100 hover:text-accent-600 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-darkAccent-300">
          <ChevronLeftIcon class="h-5 w-5" aria-hidden="true"/>
        </button>
        <button type="button" @click="slideNext()"
                class="rounded-md p-1.5 text-main-500 transition-colors hover:bg-main-100 hover:text-accent-600 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-darkAccent-300">
          <ChevronRightIcon class="h-5 w-5" aria-hidden="true"/>
        </button>
      </div>
    </div>
    <div ref="carRef"
         class="flex gap-x-3 overflow-x-auto pb-4 sm:gap-x-5
         scrollbar-thin scrollbar-track-light-300 scrollbar-thumb-main-300 scrollbar-track-rounded-xl scrollbar-thumb-rounded-xl
         dark:scrollbar-track-darkMain-600 dark:scrollbar-thumb-darkMain-300">
      <TBasePosterCard @click="selectSlide(index)"
                       v-show="!contentLoading" class="w-32 shrink-0 sm:w-44" v-for="(slide, index) in slides"
                       :id="`${uID}-${index}`" :key="slide.id"
                       :to="!selectable ? slide.to : null"
                       :title="slide.title"
                       :image="slide.image"
                       :progress="slide.progress"
                       :tags="slide.tags"
                       :state="slide.state"
                       :variant="slide.variant"
                       :score="slide.score"
                       :selected="selectedSlideIdx === index"
      />

      <TBasePosterCard v-show="contentLoading" class="w-32 shrink-0 sm:w-44" v-for="index in 10" :key="index"
                       :contentLoading="contentLoading"
                       state=0
                       variant="primary"
      />
    </div>
  </div>
</template>
<script setup>
import {
  ChevronRightIcon,
  ChevronLeftIcon
} from '@heroicons/vue/24/solid'
import { onMounted, ref, nextTick, watch } from 'vue'

const emit = defineEmits(['select'])
let slideIdx = 0
const selectedSlideIdx = ref(-1)
let slidesCount = 0
const carRef = ref(null)
const props = defineProps({
  uID: {
    type: String,
    default: 'carousel'
  },
  title: {
    type: [String, Number],
    default: ''
  },
  slides: {
    type: Array,
    default: () => []
  },
  contentLoading: {
    type: Boolean,
    default: false
  },
  selectable: {
    type: Boolean,
    default: false
  }
})

function isInViewport (element) {
  const rect = element.getBoundingClientRect()
  return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
  )
}

function slideNext () {
  // find next invible slide
  for (let i = slideIdx; i < slidesCount; i++) {
    if (!isInViewport(document.getElementById(`${props.uID}-${i}`))) {
      slideIdx = i
      break
    }
  }

  const element = document.getElementById(`${props.uID}-${slideIdx}`)
  if (element) {
    element.scrollIntoView(false)
  }
}

function selectSlide (index) {
  if (!props.selectable) return
  selectedSlideIdx.value = index
  emit('select', index)
}

function slidePrev () {
  for (let i = slideIdx - 1; i >= 0; i--) {
    if (!isInViewport(document.getElementById(`${props.uID}-${i}`))) {
      slideIdx = i
      break
    }
  }

  const element = document.getElementById(`${props.uID}-${slideIdx}`)
  if (element) {
    element.scrollIntoView(false)
  }
}

const observeImages = () => {
  const lazyImages = carRef.value?.querySelectorAll('img[data-src]')
  const observer = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const img = entry.target
        const state = img.getAttribute('data-state')
        if (state === '2') {
          img.src = img.getAttribute('data-src')
          observer.unobserve(img)
        }
        img.onload = function () {
          img.removeAttribute('data-src')
        }
      }
    })
  }, {
    root: null,
    rootMargin: '0px',
    threshold: 0.1
  })

  lazyImages.forEach((img) => {
    observer.observe(img)
  })
}

nextTick(() => {
  observeImages()
})

onMounted(() => {
  slidesCount = props.slides.length
  nextTick(() => {
    observeImages()
  })
})

watch(() => props.contentLoading, (first, second) => {
  if (second) {
    nextTick(() => {
      observeImages()
    })
  }
})
</script>
