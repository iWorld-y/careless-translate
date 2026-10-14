# Proposal

## Why

Alt+A 选区换词存在两个可复现缺陷：其一，`selection-trigger` 解析选区容器时取文本节点的直接父元素而非段落容器，替换后该元素是 token span 的父级，`regionHasReplacement` 查不到祖先节点上的 fragment 标记，导致还原分支不可达、区域记忆被污染，句子无法还原；其二，中文原文相邻命中的替换 token 直接拼接输出，产生 `sciencehistory`、`presspublish` 这类粘连词，可读性差。同时用户期望的交互语义是：换词后反复按 Alt+A，句子在「还原 → 换词 → 还原」之间切换，而当前"新框选必先还原再重换"的实现阻止了纯还原路径。

## What Changes

- **BREAKING** 交互语义调整：Alt+A 统一为状态翻转键——无论是否有新框选，只要解析出段落容器组，已替换则整组还原，未替换则整组换词；移除"新框选先还原后立即重换"的隐藏行为。
- 修复选区容器解析：`selection-trigger` 复用段落容器解析逻辑（`closest("p, li, blockquote, h1~h6") ?? parentElement`），记忆区域永远是段落容器，还原判定可命中。
- 修复相邻替换词粘连：`replacement-engine` 构建替换片段时，在相邻 token span 之间插入空格文本节点（如「科学历史」→ `science history`）；还原仍按 `ORIGINAL_TEXT_ATTRIBUTE` 整体恢复原文，空格随之消失。
- 依据《标点符号用法》（GB/T 15834—2011）的西文与汉字间距惯例，替换 token 与紧邻的中日韩汉字之间同样插入空格（如「学点科学吧」→ `学点 science 吧`），西文单词/数字与汉字之间保持一个空格，增强可读性；标点与空白边界不插。
- 补充测试覆盖：替换后重新框选再按 Alt+A 应纯还原；还原 ⇄ 换词完整循环；相邻 token、token 与汉字之间的空格插入。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `selection-replacement`：重写「框选区域内的还原换词切换」与「重新框选覆盖记忆区域」两条 requirement——还原/换词切换不再限定"期间无新框选"，重新框选已替换区域触发还原而非还原后重换；新增「相邻替换词以空格分隔」要求（含 token 与汉字之间按 GB/T 15834—2011 加空格）；保留「无选区时快捷键不生效」「框选后按键对选区段落换词」两条 requirement 不变。

## Impact

- `src/content/selection-trigger.ts`：容器解析与触发状态机。
- `src/content/replacement-engine.ts`：`createReplacementFragment` 相邻 token 插空格。
- `tests/unit/selection-trigger.test.ts`、`tests/unit/replacement-engine.test.ts`：新增/调整用例。
- 不改动消息契约（`src/shared/message.ts`）、领域类型（`src/domain/types.ts`）、background 与 LLM 层；还原路径依赖现有缓存，无新增网络行为。
