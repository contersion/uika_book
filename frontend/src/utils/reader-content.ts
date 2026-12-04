/**
 * 阅读页正文的纯函数工具：章节标题裁剪、正文分块（记录每块在原始章节文本中的起始偏移）、
 * 偏移 ↔ 块的二分定位、本地/云端进度择新。
 *
 * 偏移坐标统一为 BookChapterContent.content 的原始字符下标，与后端 char_offset 语义一致。
 */

export interface ReaderChapterContentView {
  body: string;
  /** body 在原始 content 中的起始下标（被裁掉的标题与空白长度）。 */
  trimmedPrefixLength: number;
}

export interface ReaderParagraphBlock {
  type: "paragraph";
  content: string;
  /** 段落首个可见字符在原始 content 中的下标。 */
  start: number;
}

export interface ReaderImageBlock {
  type: "image";
  src: string;
  alt: string;
  /** <img> 标签在原始 content 中的下标。 */
  start: number;
}

export type ReaderContentBlock = ReaderParagraphBlock | ReaderImageBlock;

const READER_IMAGE_TAG_PATTERN = /<img\b[^>]*>/giu;
const READER_LINE_PATTERN = /[^\r\n]+/gu;
const READER_LEADING_WHITESPACE_PATTERN = /^[\s\u3000]+/u;

function isReaderChapterWhitespace(character: string) {
  return /\s/u.test(character) || character === "\uFEFF";
}

/** 去掉正文开头与章节标题重复的那一行，返回剩余正文及其在原文中的起点。 */
export function buildReaderChapterContentView(content: string, chapterTitle: string): ReaderChapterContentView {
  const normalizedContent = content || "";
  const normalizedTitle = chapterTitle.trim();

  if (!normalizedContent || !normalizedTitle) {
    return { body: normalizedContent, trimmedPrefixLength: 0 };
  }

  let cursor = 0;
  while (cursor < normalizedContent.length && isReaderChapterWhitespace(normalizedContent[cursor])) {
    cursor += 1;
  }

  if (!normalizedContent.startsWith(normalizedTitle, cursor)) {
    return { body: normalizedContent, trimmedPrefixLength: 0 };
  }

  const bodyOffset = cursor + normalizedTitle.length;
  if (bodyOffset < normalizedContent.length && !isReaderChapterWhitespace(normalizedContent[bodyOffset])) {
    return { body: normalizedContent, trimmedPrefixLength: 0 };
  }

  let bodyStart = bodyOffset;
  while (bodyStart < normalizedContent.length && isReaderChapterWhitespace(normalizedContent[bodyStart])) {
    bodyStart += 1;
  }

  return { body: normalizedContent.slice(bodyStart), trimmedPrefixLength: bodyStart };
}

function appendParagraphBlocks(blocks: ReaderContentBlock[], segment: string, baseOffset: number) {
  for (const match of segment.matchAll(READER_LINE_PATTERN)) {
    const rawLine = match[0];
    const leading = rawLine.length - rawLine.replace(READER_LEADING_WHITESPACE_PATTERN, "").length;
    const text = rawLine.slice(leading).trimEnd();
    if (!text) {
      continue;
    }

    blocks.push({
      type: "paragraph",
      content: text,
      start: baseOffset + (match.index ?? 0) + leading,
    });
  }
}

function extractHtmlAttribute(tag: string, attributeName: string) {
  const attributePattern = new RegExp(
    `${attributeName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "iu",
  );
  const match = attributePattern.exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

/**
 * 正文切分为段落/图片块。
 * @param body 已裁掉标题的正文
 * @param baseOffset body 在原始 content 中的起点（trimmedPrefixLength）
 * @param resolveSrc 图片地址归一化（相对路径补全等）
 */
export function buildReaderContentBlocks(
  body: string,
  baseOffset = 0,
  resolveSrc: (src: string) => string = (src) => src,
): ReaderContentBlock[] {
  if (!body) {
    return [];
  }

  const blocks: ReaderContentBlock[] = [];
  let segmentStart = 0;

  for (const match of body.matchAll(READER_IMAGE_TAG_PATTERN)) {
    const imageTag = match[0];
    const imageIndex = match.index ?? -1;
    if (imageIndex < 0) {
      continue;
    }

    appendParagraphBlocks(blocks, body.slice(segmentStart, imageIndex), baseOffset + segmentStart);

    const rawSrc = extractHtmlAttribute(imageTag, "src")?.trim() || "";
    if (rawSrc) {
      blocks.push({
        type: "image",
        src: resolveSrc(rawSrc),
        alt: extractHtmlAttribute(imageTag, "alt")?.trim() || "",
        start: baseOffset + imageIndex,
      });
    } else {
      appendParagraphBlocks(blocks, imageTag, baseOffset + imageIndex);
    }

    segmentStart = imageIndex + imageTag.length;
  }

  appendParagraphBlocks(blocks, body.slice(segmentStart), baseOffset + segmentStart);
  return blocks;
}

/** 块内可定位的字符数（图片块为 0）。 */
export function getBlockCharLength(block: ReaderContentBlock) {
  return block.type === "paragraph" ? block.content.length : 0;
}

/** 二分查找 start <= offset 的最后一个块；offset 位于首块之前时返回 0，空数组返回 -1。 */
export function findBlockIndexForOffset(blocks: readonly ReaderContentBlock[], offset: number) {
  if (blocks.length === 0) {
    return -1;
  }

  let low = 0;
  let high = blocks.length - 1;
  let result = 0;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (blocks[middle].start <= offset) {
      result = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  return result;
}

/** 块内比例 → 原文偏移。 */
export function resolveOffsetInBlock(block: ReaderContentBlock, ratio: number) {
  const safeRatio = Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0;
  return block.start + Math.round(getBlockCharLength(block) * safeRatio);
}

/** 原文偏移 → 块内比例。 */
export function resolveRatioInBlock(block: ReaderContentBlock, offset: number) {
  const length = getBlockCharLength(block);
  if (length <= 0) {
    return 0;
  }
  return Math.min(Math.max((offset - block.start) / length, 0), 1);
}

/**
 * 在若干进度快照中选 updated_at 最新的一个。
 * 后端按 updated_at 做 last-write-wins，前端合并本地备份与云端进度时保持同一语义。
 */
export function pickNewestProgress<T extends { updated_at: string }>(
  ...candidates: Array<T | null | undefined>
): T | null {
  let newest: T | null = null;
  let newestTime = Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const parsed = Date.parse(candidate.updated_at);
    const time = Number.isFinite(parsed) ? parsed : 0;
    if (newest === null || time > newestTime) {
      newest = candidate;
      newestTime = time;
    }
  }

  return newest;
}
