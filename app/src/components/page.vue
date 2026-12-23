<template>
  <img :src="source" alt="page" :class="classDesc" :id="index"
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
    // kept for backwards compatibility with existing call sites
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
