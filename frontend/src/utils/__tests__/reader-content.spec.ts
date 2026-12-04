import { describe, expect, it } from "vitest";

import {
  buildReaderChapterContentView,
  buildReaderContentBlocks,
  findBlockIndexForOffset,
  pickNewestProgress,
  resolveOffsetInBlock,
  resolveRatioInBlock,
} from "../reader-content";
import type { ReaderContentBlock } from "../reader-content";

function paragraphTexts(blocks: ReaderContentBlock[]) {
  return blocks.map((block) => (block.type === "paragraph" ? block.content : `[img:${block.src}]`));
}

describe("buildReaderChapterContentView", () => {
  it("裁掉与标题重复的首行并记录原文起点", () => {
    const content = "\n第一章 开端\r\n\u3000\u3000正文第一段";
    const view = buildReaderChapterContentView(content, "第一章 开端");
    expect(view.body).toBe("正文第一段");
    expect(content.slice(view.trimmedPrefixLength)).toBe("正文第一段");
  });

  it("标题只是正文前缀的一部分时不裁剪", () => {
    const view = buildReaderChapterContentView("第一章开端之后", "第一章");
    expect(view).toEqual({ body: "第一章开端之后", trimmedPrefixLength: 0 });
  });
});

describe("buildReaderContentBlocks", () => {
  it("每个段落的 start 指向原文中首个可见字符", () => {
    const content = "标题\n\u3000\u3000第一段\r\n\r\n  第二段  \n第三段";
    const view = buildReaderChapterContentView(content, "标题");
    const blocks = buildReaderContentBlocks(view.body, view.trimmedPrefixLength);

    expect(paragraphTexts(blocks)).toEqual(["第一段", "第二段", "第三段"]);
    for (const block of blocks) {
      if (block.type === "paragraph") {
        expect(content.slice(block.start, block.start + block.content.length)).toBe(block.content);
      }
    }
  });

  it("图片块记录标签在原文中的位置，并忽略图片间的空白行", () => {
    const body = "前文\n<img src=\"a.png\" alt=\"插图\">\n\n<img src='b.png'>\n后文";
    const blocks = buildReaderContentBlocks(body, 10, (src) => `/media/${src}`);

    expect(paragraphTexts(blocks)).toEqual(["前文", "[img:/media/a.png]", "[img:/media/b.png]", "后文"]);
    expect(blocks[1]).toMatchObject({ type: "image", alt: "插图", start: 10 + body.indexOf("<img") });
    expect(blocks[3].start).toBe(10 + body.indexOf("后文"));
  });

  it("没有 src 的 img 标签按文本段落处理", () => {
    const blocks = buildReaderContentBlocks("<img alt=x>");
    expect(blocks).toEqual([{ type: "paragraph", content: "<img alt=x>", start: 0 }]);
  });

  it("空正文返回空数组", () => {
    expect(buildReaderContentBlocks("")).toEqual([]);
  });
});

describe("findBlockIndexForOffset / 块内比例", () => {
  const blocks = buildReaderContentBlocks("aaaa\nbbbbbb\n<img src=x>\ncc");

  it("二分定位 start <= offset 的最后一个块", () => {
    expect(findBlockIndexForOffset(blocks, 0)).toBe(0);
    expect(findBlockIndexForOffset(blocks, 3)).toBe(0);
    expect(findBlockIndexForOffset(blocks, 5)).toBe(1);
    expect(findBlockIndexForOffset(blocks, 10)).toBe(1);
    expect(findBlockIndexForOffset(blocks, blocks[2].start)).toBe(2);
    expect(findBlockIndexForOffset(blocks, 9999)).toBe(3);
    expect(findBlockIndexForOffset([], 5)).toBe(-1);
  });

  it("测量与定位互为逆运算", () => {
    const block = blocks[1];
    for (const offset of [block.start, block.start + 2, block.start + 6]) {
      expect(resolveOffsetInBlock(block, resolveRatioInBlock(block, offset))).toBe(offset);
    }
    expect(resolveOffsetInBlock(blocks[2], 0.7)).toBe(blocks[2].start);
    expect(resolveOffsetInBlock(block, Number.NaN)).toBe(block.start);
    expect(resolveOffsetInBlock(block, 5)).toBe(block.start + 6);
  });
});

describe("pickNewestProgress", () => {
  const older = { chapter_index: 1, updated_at: "2026-12-01T00:00:00+00:00" };
  const newer = { chapter_index: 2, updated_at: "2026-12-01T00:00:01Z" };

  it("按 updated_at 取最新，忽略空值", () => {
    expect(pickNewestProgress(older, newer)).toBe(newer);
    expect(pickNewestProgress(newer, older)).toBe(newer);
    expect(pickNewestProgress(null, older, undefined)).toBe(older);
    expect(pickNewestProgress(null, undefined)).toBeNull();
  });

  it("无法解析的时间视为最旧", () => {
    expect(pickNewestProgress<{ updated_at: string }>({ updated_at: "bad" }, older)).toBe(older);
  });
});
