<template>
  <div
    class="book-cover"
    :class="{ 'book-cover--filled': !!resolvedCoverUrl, 'book-cover--generated': !resolvedCoverUrl }"
    :style="resolvedCoverUrl ? undefined : { '--cover-hue': String(coverHue) }"
    aria-hidden="true"
  >
    <span class="book-cover__spine" />
    <img
      v-if="resolvedCoverUrl"
      class="book-cover__image"
      :src="resolvedCoverUrl"
      :alt="`${title} 封面`"
      loading="lazy"
    />
    <div v-else class="book-cover__placeholder">
      <span class="book-cover__star book-cover__star--tl">✦</span>
      <span class="book-cover__star book-cover__star--br">✦</span>
      <strong class="book-cover__letter">{{ coverLetter }}</strong>
      <span class="book-cover__name">{{ displayTitle }}</span>
      <span v-if="fallbackText" class="book-cover__text">{{ fallbackText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

import { resolveApiAssetUrl } from "@/api/client";

const props = withDefaults(
  defineProps<{
    title: string;
    coverUrl?: string | null;
    /** 无封面时在底部显示的提示文字（如"点击上传封面"），传空字符串则不显示 */
    fallbackText?: string;
  }>(),
  {
    coverUrl: null,
    fallbackText: "",
  },
);

// 书名开头的【标签】/[标签]/（标签）/《》等前缀不参与封面展示，否则大量封面会只剩一个括号。
const TITLE_PREFIX_PATTERN = /^\s*(?:[【\[（(《<〔「『][^】\]）)》>〕」』]*[】\]）)》>〕」』]\s*)+/u;

const resolvedCoverUrl = computed(() => resolveApiAssetUrl(props.coverUrl ?? null));

const displayTitle = computed(() => {
  const trimmed = props.title.trim();
  return trimmed.replace(TITLE_PREFIX_PATTERN, "").replace(/\.txt$/iu, "").trim() || trimmed;
});

const coverLetter = computed(() => {
  const letter = displayTitle.value.match(/[\p{L}\p{N}]/u)?.[0];
  return letter ? letter.toUpperCase() : "书";
});

// 按书名生成稳定色相，让无封面的书在书架上也能一眼区分。
const coverHue = computed(() => {
  let hash = 0;
  for (const character of displayTitle.value) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % 360;
});
</script>

<style scoped>
.book-cover {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  container-type: inline-size;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--surface-cover-bg);
  color: var(--text-secondary);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 8px 20px rgba(96, 68, 198, 0.12);
}

.book-cover--filled {
  background: var(--surface-cover-fill-bg);
}

/* 无封面：按书名色相生成的渐变底 */
.book-cover--generated {
  border-color: hsl(var(--cover-hue) 40% 50% / 0.35);
  background:
    radial-gradient(circle at 78% 18%, hsl(calc(var(--cover-hue) + 40) 80% 80% / 0.45), transparent 46%),
    linear-gradient(155deg, hsl(var(--cover-hue) 52% 64%) 0%, hsl(calc(var(--cover-hue) + 28) 46% 44%) 100%);
}

/* 仿真轻小说左侧书脊压痕光效 */
.book-cover__spine {
  position: absolute;
  inset: 0 auto 0 0;
  width: 10px;
  z-index: 2;
  pointer-events: none;
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.32) 0%,
    rgba(19, 15, 33, 0.14) 48%,
    rgba(255, 255, 255, 0.22) 72%,
    transparent 100%
  );
}

.book-cover__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.book-cover__placeholder {
  position: relative;
  width: calc(100% - 14px);
  height: calc(100% - 14px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 10px;
  border: 1px dashed rgba(255, 255, 255, 0.35);
  border-radius: calc(var(--radius-md) - 5px);
  color: #fff;
  text-align: center;
}

.book-cover__star {
  position: absolute;
  font-size: 11px;
  line-height: 1;
  color: rgba(255, 244, 214, 0.9);
}

.book-cover__star--tl {
  top: 6px;
  left: 8px;
}

.book-cover__star--br {
  right: 8px;
  bottom: 6px;
}

.book-cover__letter {
  font-family: var(--font-display);
  font-size: clamp(30px, 32cqw, 48px);
  font-weight: 800;
  line-height: 1.05;
  color: #fff;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.25);
}

.book-cover__name {
  display: -webkit-box;
  max-width: 100%;
  overflow: hidden;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.92);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  word-break: break-all;
}

.book-cover__text {
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.78);
}

/* 小尺寸封面（列表缩略图、移动端详情）只保留首字，避免文字挤压 */
@container (max-width: 110px) {
  .book-cover__name,
  .book-cover__text,
  .book-cover__star {
    display: none;
  }

  .book-cover__placeholder {
    padding: 6px;
  }
}
</style>

<style>
/* 深色主题下降低生成封面的亮度（非 scoped：需要匹配 body 上的主题类） */
body.app-theme--dark .book-cover--generated {
  background:
    radial-gradient(circle at 78% 18%, hsl(calc(var(--cover-hue) + 40) 70% 60% / 0.28), transparent 46%),
    linear-gradient(155deg, hsl(var(--cover-hue) 42% 34%) 0%, hsl(calc(var(--cover-hue) + 28) 40% 20%) 100%);
}
</style>
