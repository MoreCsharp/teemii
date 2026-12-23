<template>
  <div class="mx-auto flex-col w-fit">
    <div class="mb-2 block overflow-hidden w-[140px] sm:w-[200px]">
      <div v-show="progression > 1" class="mb-1.5 flex h-0.5 w-full rounded-full bg-light-600/80">
        <div class="bg-accent-600/50 dark:bg-darkAccent-500/60" :style="{ width: progression + '%' }"></div>
      </div>
      <div class="flex justify-between">
        <span
            class="line-clamp-1 truncate text-left text-xs font-medium uppercase tracking-widest text-main-700 dark:text-light-500">
          <TBaseLoadingIcon v-if="contentLoading" :loading="loading" :error="error"/>
          {{ headerText }}
        </span>
        <TBaseRating v-if="score > 0 && progression > 1" :disabled="true" v-model="starScore" colorClass="bg-orange-400"
                     sizeClass="rating-xs"/>
      </div>
      <p v-if="title" class="self-start text-xs tracking-tight text-main-400 line-clamp-1 dark:text-light-400">
        {{ title || ' - ' }}
      </p>
    </div>
    <div class="group/item block transition-all duration-1000 ease-in-out">
      <div class="relative h-[80px] sm:h-[120px] w-[140px] sm:w-[200px] overflow-hidden rounded-md border border-light-600/60 dark:border-darkLight-500">
        <router-link v-if="to && to.name" :to="to"
                     class="block h-full w-full">
          <div class="h-full w-full bg-cover bg-center bg-no-repeat"
               :style="{ backgroundImage: `url(${image})` }">
          </div>
        </router-link>
        <div v-else
             class="relative h-full w-full bg-cover bg-center bg-no-repeat"
             :style="{ backgroundImage: `url(${image})` }">
          <TBaseLoadingIcon v-if="contentLoading" class="absolute inset-0 m-auto" :loading="loading" :error="error"/>
        </div>
        <div v-if="to && to.name && contentLoading"
             class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40">
          <TBaseLoadingIcon :loading="loading" :error="error"/>
        </div>
        <div v-show="state === 3 && progression < 2"
             class="pointer-events-none absolute -right-8 -top-8 z-10 flex h-12 w-12 rotate-45 bg-yellow-500/90"></div>
      </div>
    </div>
    <div class="mt-0.5 flex w-[140px] sm:w-[200px] items-center justify-between gap-1">
      <span class="line-clamp-1 truncate text-[11px] font-medium text-main-500 dark:text-light-500">
        {{ progressCaption ? progressCaption : '\u00A0' }}
      </span>
      <component :is="heroIcons['CheckCircleIcon']" v-if="state === 3 && progression >= 100"
                 class="h-3.5 w-3.5 shrink-0 text-accent-600 dark:text-darkAccent-400"/>
    </div>
  </div>
</template>
<script setup>
import { ref, reactive } from 'vue'
import * as heroIcons from '@heroicons/vue/24/solid'
import TBaseLoadingIcon from '@/components/base/TBaseLoadingIcon.vue'

const props = defineProps({
  to: {
    type: Object,
    required: false,
    default: null
  },
  headerText: {
    type: String,
    required: false,
    default: ''
  },
  title: {
    type: String,
    required: false,
    default: ''
  },
  progressCaption: {
    type: String,
    required: false,
    default: ''
  },
  progression: {
    type: Number,
    required: false,
    default: 0
  },
  active: {
    type: Boolean,
    required: false,
    default: false
  },
  image: {
    type: String,
    required: false,
    default: ''
  },
  loading: {
    type: Number,
    required: false,
    default: 0
  },
  index: {
    type: Number,
    default: null
  },
  isSelected: {
    type: Boolean,
    required: false,
    default: false
  },
  contentLoading: {
    type: Boolean,
    required: false,
    default: false
  },
  iconContentLoading: {
    type: String,
    required: false,
    default: 'DownloadIcon'
  },
  actions: {
    type: Array,
    default: null,
    required: false
  },
  score: {
    type: Number,
    default: 0
  },
  state: {
    type: Number,
    default: 0
  },
  error: {
    type: String,
    default: ''
  }
})

const starScore = ref(props.score)
const emit = defineEmits(['update:isSelected'])
const selected = reactive({})
selected.isSelected = props.isSelected

function emitValue (e) {
  selected.isSelected = !selected.isSelected
  emit('update:isSelected', selected.isSelected)
}

function handleClick (tag) {
  if (props.actions) {
    props.actions[tag]?.call()
  }
}
</script>

<style scoped>
.text-shadow {
  text-shadow: 1px 1px 2px #6a6472, 0 0 0.4em #e2d3e6, 0 0 0.4em #6a6472;
}
</style>
