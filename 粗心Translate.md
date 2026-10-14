# 产品需求文档：粗心 Translate (Careless Translate) v1.0

**核心理念**：基于“代码混淆（Code-mixing）”理论的沉浸式英语学习工具。在不打断中文母语阅读流的前提下，通过高频、低阻力的单词替换，实现“无痛记单词”。

---

## 1. 项目背景与价值分析 (Macro Analysis)

### 1.1 痛点分析

- **传统翻译插件**：侧重于“读不懂英语”时的辅助，属于**被动接收**。
- **背单词软件**：场景割裂，背完就忘，缺乏**真实语境（Context）**。
- **用户诉求**：希望在日常浏览新闻、技术博客、摸鱼时，顺便巩固英语词汇，但不能显著降低阅读速度。

### 1.2 核心价值（红利点）

- **语境红利**：利用用户已知的中文语境去推导未知的英文单词，记忆留存率远高于死记硬背。
- **碎片化红利**：将学习成本分摊到每一次网页浏览中，降低心理负担。

---

## 2. 用户画像 (User Persona)

- **典型用户**：上班族、大学生、程序员。
- **场景特征**：每天有大量时间面对浏览器（知乎、掘金、公众号文章、新闻门户）。
- **能力现状**：有基础语法能力，但词汇量匮乏或需要进阶（如雅思、专业术语）。

---

## 3. 功能需求详述 (Core Features)

### 3.1 核心机制：智能替换 (The Replacement Engine)

**原文条款**：调用 LLM API 实现词语替换，将网页内容中的词语替换为同义英语单词。

**深度解读与执行逻辑**：

- **逻辑**：插件不能“重写”整个网页（会导致 DOM 结构崩坏、样式错乱），而是应该**精准定位文本节点**，仅修改文字内容。
- **流程**：
  1.  提取网页可视区域的纯文本段落（Paragraphs）。
  2.  发送给 LLM，要求返回需替换的 `Key-Value` 对（JSON 格式）。
  3.  前端遍历 DOM，将匹配的中文词语替换为英文。

### 3.2 难度分级控制 (Difficulty Settings)

**原文条款**：设置替换词难度（中小学、四六级、雅思托福）。

**参数配置建议**：
在 Prompt 中注入 `Target Level` 参数：

- **Level 1 (基础/小学)**：替换生活高频词（e.g., 苹果 -> Apple, 书 -> Book）。
- **Level 2 (进阶/四六级)**：替换抽象名词、常用动词（e.g., 建议 -> Suggestion, 认为 -> Consider）。
- **Level 3 (高阶/雅思托福)**：替换学术词汇、高级形容词（e.g., 普遍的 -> Ubiquitous, 极其 -> Exceedingly）。
- **Level 4 (黑客/程序员)**：专有领域词汇（e.g., 漏洞 -> Vulnerability, 递归 -> Recursion）。

### 3.3 替换密度与范围 (Scope & Density)

**原文条款**：设置替换范围，部分或所有。

**功能细化**：

- **密度滑块 (Density Slider)**：`0% - 100%`。
  - _低密度 (10-20%)_：每段只替换 1-2 个关键词，保持阅读流畅。
  - _高密度 (50%+)_：类似“中英夹杂”风格，适合高阶学习者。
- **黑白名单**：
  - _黑名单域名_：代码仓库（GitHub）、政府官网、银行支付页（防止误操作）自动禁用。
  - _HTML 标签过滤_：`<code>`, `<pre>`, `<input>`, `<textarea>` 标签内的内容**严禁替换**，防止破坏代码或输入框。

### 3.4 交互与复习 (Interaction & Review)

**新增核心建议（防御性设计）**：
用户可能会遇到“看不懂替换后的单词”的情况，必须提供回退机制。

- **Tooltip 悬浮窗**：
  - 鼠标悬停在替换后的英文单词上。
  - 显示：`[原中文词]` + `[音标]` + `[发音按钮]`。
- **一键还原**：提供悬浮球，点击可一键切换回纯中文模式。

---

## 4. 技术实现指南 (Technical Strategy)

### 4.1 LLM Prompt 设计 (核心资产)

为了降低 Token 消耗并保证准确性，建议使用 `JSON Mode`。

**System Prompt 示例**：

```text
You are an English vocabulary tutor.
Role: Identify specific Chinese words in the user's text that are suitable for replacement with English synonyms based on the user's level.
User Level: {{Level_Variable}} (e.g., IELTS, CET-6)
Density: {{Density_Variable}} (e.g., 20% of nouns and adjectives)

Output Format: JSON only.
{
  "replacements": [
    {"cn": "原本的中文词", "en": "English_Word", "pos": "noun"},
    ...
  ]
}

Constraint:
1. Only replace words where the English meaning fits the context perfectly.
2. Do not change the sentence structure.
3. If the user level is high, use more sophisticated synonyms (e.g., "use" -> "utilize").
```

### 4.2 成本与性能优化 (Cost & Performance)

- **API 选择建议**：推荐支持 OpenAI 格式的**低成本模型**（如 GPT-4o-mini, DeepSeek, 或 Groq Llama 3），因为单纯的单词替换不需要极高的推理能力，速度和便宜更重要。
- **缓存机制 (Caching)**：
  - 利用 `localStorage` 或 `IndexedDB`。
  - 如果用户多次访问同一个词（如“人工智能”），无需重复请求 LLM，直接本地映射。
- **防抖与批量处理**：
  - 不要每加载一行字就请求一次。
  - 等待页面加载完毕或滚动停止后，提取当前视口（Viewport）内的文本，打包发送一次请求。

---

## 5. 风险预警与防御 (Risk Management)

### 5.1 页面结构破坏风险

- **风险**：直接 `innerHTML` 替换会破坏网页绑定的 JS 事件（比如点击按钮没反应）。
- **防御**：必须使用 **TextNode 遍历**。只修改最底层的文本节点，严禁触碰 HTML 标签。

### 5.2 幻觉风险 (Hallucinations)

- **风险**：LLM 可能会胡乱翻译，或者将人名、地名错误替换。
- **防御**：在 Prompt 中增加限制：“Do not translate proper nouns (names, places) unless they are common knowledge.”（除非是常识，否则不替换专有名词）。

### 5.3 隐私泄漏风险

- **风险**：将用户的浏览内容发送给第三方 LLM。
- **防御**：
  - 插件设置页必须允许用户输入**自己的 API Key**。
  - 明确提示：敏感页面（邮件、后台、内网）请手动关闭插件。

---

## 6. 行动指南：开发路线图 (Roadmap)

1.  **MVP 阶段 (最小可行性产品)**：

    - 界面：仅提供 API Key 输入框和简单的“开启/关闭”按钮。
    - 逻辑：硬编码难度为 CET-6，密度 20%。
    - 验证：在简单的博客页面（如知乎文章）跑通流程，确保 TextNode 替换不报错。

2.  **v1.1 迭代**：

    - 增加悬浮 Tooltip（显示原词）。
    - 增加难度选择（Prompt 动态化）。

3.  **v1.2 迭代**：
    - 增加本地缓存（省钱）。
    - 增加单词本功能（点击生词加入“复习列表”）。

---

**总结**：
这款插件的核心壁垒不在于“翻译”，而在于**“无感融入”**。请务必在开发时重点调试**DOM 操作的稳定性**，避免为了学英语而导致网页无法正常使用，这是用户留存的关键底线。
