<template>
  <img v-show="lazyLoad" src="/assets/images/404.png" :data-src="source" alt="page" :class="classDesc" :id="index"
       :loading="loading" v-bind="$attrs">
  <img v-show="!lazyLoad" :src="source" alt="page" :class="classDesc" :id="index"
       :loading="loading" v-bind="$attrs">
</template>

<script>

export default {
  name: 'page',
  inheritAttrs: false,
  props: {
    id: {
      type: String
    },
    index: {
      type: Number
    },
    source: {
      type: String
    },
    classDesc: {
      type: String
    },
    lazyLoad: {
      type: Boolean,
      default: false
    },
    loading: {
      type: String,
      default: 'lazy'
    }
  }
}

</script>
