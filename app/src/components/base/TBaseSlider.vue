<template>
  <vueper-slides class="no-shadow" bullets-outside :arrows="false" fixed-height="300px" :visible-slides="1" :gap="3"
                 :slide-ratio="1 / 2" :dragging-distance="70">
    <vueper-slide v-for="(slide, index) in props.slides" :key="index" v-bind="slide"
                  class="overflow-hidden rounded-xl">
      <template #content>
        <router-link :to="slide.route">
          <div
              class="flex h-full flex-col justify-end space-y-2 bg-gradient-to-t from-main-900/85 via-main-900/40 to-transparent px-4 pb-6 pt-16 text-white md:space-y-4 md:px-8 md:pb-10">
            <h1 class="text-xl font-bold leading-tight drop-shadow-sm md:text-2xl lg:text-4xl">{{ slide.title }}</h1>
            <p class="line-clamp-4 max-h-32 max-w-xs text-sm leading-relaxed text-white/85 md:max-w-lg md:text-base lg:max-w-2xl">
              {{ slide.description }}</p>
          </div>
        </router-link>
      </template>
    </vueper-slide>
  </vueper-slides>
</template>

<script setup>
import { VueperSlides, VueperSlide } from 'vueperslides'
import 'vueperslides/dist/vueperslides.css'

const props = defineProps({
  slides: {
    type: Array,
    default: () => []
  }
})
</script>
<style>
.vueperslides__bullet .default {
  background-color: #c7cdd8;
  border: none;
  box-shadow: none;
  transition: all 0.3s ease-in-out;
  width: 10px;
  height: 10px;
  transform-origin: center;
}

.vueperslides__bullet--active .default {
  background-color: #0f766e;
  width: 20px;
}

.dark .vueperslides__bullet .default {
  background-color: #353a47;
}

.dark .vueperslides__bullet--active .default {
  background-color: #2dd4bf;
}

.vueperslides__bullet span {
  display: block;
  color: #fff;
  font-size: 10px;
  opacity: 0.8;
}

@media (prefers-reduced-motion: reduce) {
  .vueperslides__bullet .default {
    transition: none;
  }
}
</style>
