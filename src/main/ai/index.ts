import { readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { extname, join } from 'path'
import { randomUUID } from 'crypto'
import type {
  AiChangelogSummaryResult,
  AiDraftCard,
  AiOrganizeInput,
  AiOrganizeResult,
  AiProviderType,
  Attachment,
  CardPriority,
  ConnectionTestResult,
  SourceConfig,
  TestAiConnectionInput
} from '@shared/types'
import { getResolvedLocalConfig } from '../config'
import {
  getCardDetail,
  getImageAttachmentFilePath,
  listSources,
  updateAttachmentOcrText
} from '../db'
import { recognizeImageText } from '../ocr'

export interface AiImagePart {
  mimeType: string
  base64Data: string
}

export interface AiRequestOptions {
  provider?: AiProviderType
  model?: string
  baseUrl?: string
  apiKey?: string
  systemPrompt?: string
  userPrompt: string
  images?: AiImagePart[]
  jsonMode?: boolean
  maxTokens?: number
  timeoutMs?: number
}

const VALID_PRIORITIES = new Set<CardPriority>(['P0', 'P1', 'P2', 'P3', 'P4', 'P5'])

function buildDeepseekEndpoint(rawBaseUrl: string): string {
  const base = (rawBaseUrl.trim() || 'https://api.deepseek.com').replace(/\/+$/, '')
  if (base.endsWith('/chat/completions')) return base
  return `${base}/chat/completions`
}

function buildGeminiEndpoint(rawBaseUrl: string, model: string): string {
  const base = (rawBaseUrl.trim() || 'https://generativelanguage.googleapis.com').replace(
    /\/+$/,
    ''
  )
  const encodedModel = encodeURIComponent(model.trim() || 'gemini-2.5-flash')
  if (base.endsWith('/v1beta')) {
    return `${base}/models/${encodedModel}:generateContent`
  }
  return `${base}/v1beta/models/${encodedModel}:generateContent`
}

function formatHttpError(status: number, providerLabel: string, detailText: string): string {
  const cleanDetail = detailText.replace(/\s+/g, ' ').trim().slice(0, 140)
  if (status === 401 || status === 403) {
    return `${providerLabel} API Key 无效或无访问权限 (HTTP ${status})`
  }
  if (status === 402) {
    return `${providerLabel} 账户余额不足，请检查后台额度 (HTTP 402)`
  }
  if (status === 404) {
    return `${providerLabel} 模型名称不存在或 Base URL 路径有误 (HTTP 404)`
  }
  if (status === 429) {
    return `${providerLabel} 请求过于频繁或触发限流，请稍后再试 (HTTP 429)`
  }
  return `${providerLabel} 请求失败 (HTTP ${status})${cleanDetail ? `：${cleanDetail}` : ''}`
}

function parseDataUrl(dataUrl: string): { mimeType: string; ext: string; base64Data: string } | null {
  const match = /^data:(image\/([a-zA-Z0-9+.-]+));base64,(.+)$/.exec(dataUrl)
  if (!match) return null
  const subtype = match[2].toLowerCase()
  const ext = subtype === 'jpeg' ? 'jpg' : subtype === 'webp' ? 'webp' : subtype === 'gif' ? 'gif' : 'png'
  return {
    mimeType: match[1],
    ext,
    base64Data: match[3]
  }
}

function filePathToImagePart(filePath: string): AiImagePart {
  const ext = extname(filePath).replace('.', '').toLowerCase()
  const mimeType =
    ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'gif'
          ? 'image/gif'
          : 'image/png'
  const buf = readFileSync(filePath)
  return {
    mimeType,
    base64Data: buf.toString('base64')
  }
}

function extractJsonObject<T>(rawText: string): T {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    return JSON.parse(stripped) as T
  } catch {
    const start = stripped.indexOf('{')
    const end = stripped.lastIndexOf('}')
    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1)) as T
    }
    throw new Error('AI 返回的数据格式无法解析，请重试一次')
  }
}

export async function requestAiCompletion(options: AiRequestOptions): Promise<string> {
  const cfg = getResolvedLocalConfig()
  const provider = options.provider ?? cfg.aiProvider
  const timeoutMs = options.timeoutMs ?? 60000

  if (provider === 'deepseek') {
    const apiKey = options.apiKey?.trim() || cfg.deepseekApiKey
    if (!apiKey) {
      throw new Error('尚未配置 DeepSeek API Key，请先打开「设置 → AI 私人助理」填写')
    }
    const model = options.model?.trim() || cfg.deepseekModel || 'deepseek-chat'
    const endpoint = buildDeepseekEndpoint(options.baseUrl ?? cfg.deepseekBaseUrl)

    const messages: Array<{ role: 'system' | 'user'; content: string }> = []
    if (options.systemPrompt?.trim()) {
      messages.push({ role: 'system', content: options.systemPrompt.trim() })
    }
    messages.push({ role: 'user', content: options.userPrompt })

    const body: Record<string, unknown> = {
      model,
      messages,
      max_tokens: options.maxTokens ?? 4096
    }
    if (options.jsonMode && !model.includes('reasoner')) {
      body.response_format = { type: 'json_object' }
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })

    if (!res.ok) {
      const errBody = await res.text().catch(() => '')
      throw new Error(formatHttpError(res.status, 'DeepSeek', errBody))
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = data.choices?.[0]?.message?.content?.trim() ?? ''
    if (!content) {
      throw new Error('DeepSeek 返回了空内容')
    }
    return content
  }

  // Google Gemini
  const apiKey = options.apiKey?.trim() || cfg.geminiApiKey
  if (!apiKey) {
    throw new Error('尚未配置 Google Gemini API Key，请先打开「设置 → AI 私人助理」填写')
  }
  const model = options.model?.trim() || cfg.geminiModel || 'gemini-2.5-flash'
  const endpoint = buildGeminiEndpoint(options.baseUrl ?? cfg.geminiBaseUrl, model)

  const parts: Array<Record<string, unknown>> = [{ text: options.userPrompt }]
  if (options.images && options.images.length > 0) {
    for (const img of options.images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data
        }
      })
    }
  }

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: options.maxTokens ?? 4096
  }
  if (options.jsonMode) {
    generationConfig.responseMimeType = 'application/json'
  }

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig
  }
  if (options.systemPrompt?.trim()) {
    body.systemInstruction = {
      parts: [{ text: options.systemPrompt.trim() }]
    }
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  })

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(formatHttpError(res.status, 'Gemini', errBody))
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> }
    }>
  }
  const textParts =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? ''

  if (!textParts) {
    throw new Error('Gemini 返回了空内容')
  }
  return textParts
}

export async function testAiConnection(
  input: TestAiConnectionInput
): Promise<ConnectionTestResult> {
  const startedAt = Date.now()
  const cfg = getResolvedLocalConfig()
  const model =
    input.provider === 'deepseek'
      ? input.model?.trim() || cfg.deepseekModel || 'deepseek-chat'
      : input.model?.trim() || cfg.geminiModel || 'gemini-2.5-flash'

  try {
    await requestAiCompletion({
      provider: input.provider,
      model,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey,
      userPrompt: '请仅回复 OK',
      maxTokens: 32,
      timeoutMs: 15000
    })
    const elapsed = Date.now() - startedAt
    return {
      ok: true,
      message: `连接成功 ✓ · ${model} 响应正常 (${elapsed}ms)`
    }
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return {
        ok: false,
        message: '连接超时（15s），请检查当前网络环境或自定义 Base URL 是否可达'
      }
    }
    const rawMsg = err instanceof Error ? err.message : '连接测试失败'
    if (/fetch failed/i.test(rawMsg)) {
      return {
        ok: false,
        message:
          input.provider === 'gemini'
            ? '网络请求失败，国内直连 Gemini 可能需要开启代理或配置自定义反代 Base URL'
            : '网络请求失败，请检查网络连接或 Base URL 地址是否正确'
      }
    }
    return { ok: false, message: rawMsg }
  }
}

function normalizeMatchedSource(raw: unknown, sources: SourceConfig[]): string {
  const fallback = sources[0]?.id ?? 'planner'
  if (typeof raw !== 'string' || !raw.trim()) return fallback
  const val = raw.trim()
  const byId = sources.find((s) => s.id.toLowerCase() === val.toLowerCase())
  if (byId) return byId.id
  const byName = sources.find((s) => s.name.toLowerCase() === val.toLowerCase())
  if (byName) return byName.id
  return fallback
}

function normalizePriority(raw: unknown): CardPriority {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase() as CardPriority
    if (VALID_PRIORITIES.has(upper)) return upper
  }
  return 'P2'
}

// ==================== 1. 图文混贴 → 结构化候选卡片 ====================

export async function aiOrganizeRequirements(
  input: AiOrganizeInput
): Promise<AiOrganizeResult> {
  const cfg = getResolvedLocalConfig()
  const provider = cfg.aiProvider
  const model = provider === 'deepseek' ? cfg.deepseekModel : cfg.geminiModel
  const sources = listSources()
  const imageUrls = input.imageDataUrls ?? []

  if (!input.rawText.trim() && imageUrls.length === 0) {
    throw new Error('请至少输入需求文本或粘贴一张截图')
  }

  const imagesForGemini: AiImagePart[] = []
  const ocrSnippets: string[] = []
  let usedLocalOcr = false

  if (imageUrls.length > 0) {
    if (provider === 'gemini') {
      for (const url of imageUrls) {
        const parsed = parseDataUrl(url)
        if (parsed) {
          imagesForGemini.push({
            mimeType: parsed.mimeType,
            base64Data: parsed.base64Data
          })
        }
      }
    } else {
      // DeepSeek 纯文本模式：自动使用本地离线 Vision OCR 抽取图片文字
      usedLocalOcr = true
      for (let i = 0; i < imageUrls.length; i++) {
        const parsed = parseDataUrl(imageUrls[i])
        if (!parsed) continue
        const tmpFile = join(tmpdir(), `scrumnova-ai-ocr-${randomUUID()}.${parsed.ext}`)
        try {
          writeFileSync(tmpFile, Buffer.from(parsed.base64Data, 'base64'))
          const text = (await recognizeImageText(tmpFile)).trim()
          if (text) {
            ocrSnippets.push(`【附图 ${i + 1} 识别文字】\n${text}`)
          }
        } finally {
          rmSync(tmpFile, { force: true })
        }
      }
    }
  }

  if (!input.rawText.trim() && provider === 'deepseek' && ocrSnippets.length === 0) {
    throw new Error('未在截图中识别到有效文字，请补充几句说明或切换至 Gemini 视觉模型直接看图')
  }

  const sourcesDesc = sources.map((s) => `- "${s.id}"（显示名：${s.name}）`).join('\n')
  const roleContext = cfg.aiRolePrompt
    ? `开发者的工作背景：${cfg.aiRolePrompt}`
    : '开发者是一名独立敏捷开发者。'

  const systemPrompt = `你是敏捷开发看板助理。请将用户粘贴的群聊记录、策划文档或截图内容提炼拆解为 1 到 6 张结构清晰、可直接执行的开发任务卡片。
${roleContext}

可选的需求来源（source 字段必须严格填写下列双引号中的 ID）：
${sourcesDesc}

优先级定义：
- P0：紧急阻断 / 线上严重 Bug / 今日必完
- P1：核心主线需求 / 本周重点
- P2：常规功能迭代
- P3：次要体验优化
- P4：低优重构或打磨
- P5：备忘想法

请严格只输出一个 JSON 对象，格式如下：
{
  "cards": [
    {
      "title": "简明扼要的任务标题（不超过 32 字）",
      "source": "来源 ID",
      "priority": "P1",
      "isUrgentInsert": false,
      "estimateHours": 4,
      "nextStep": "建议开工的第一步动作（一句话）",
      "description": "提炼后的需求规则、数值要点与边界条件（保留关键细节，分条清晰说明）",
      "subtasks": ["步骤1", "步骤2", "步骤3"]
    }
  ]
}
注意：
1. 若整段内容属于同一件事，只拆成 1 张卡片即可，不要强行拆碎；若包含多个独立需求或 Bug，则拆成多张卡片。
2. subtasks 控制在 2~6 条具体可打勾执行的开发动作。
3. estimateHours 为预估小时数（如 0.5, 1, 2, 4, 6, 8），无法判断时填 null。`

  const combinedUserPrompt = [
    input.epicContext
      ? `【所属大需求 / 项目背景】\n大需求名称：${input.epicContext.title}${
          input.epicContext.description.trim()
            ? `\n大需求说明：${input.epicContext.description.trim()}`
            : ''
        }\n（请将该大需求拆分为多张独立推进的小需求卡片，放入看板执行）`
      : '',
    input.rawText.trim() ? `【原始输入内容】\n${input.rawText.trim()}` : '',
    ocrSnippets.length > 0 ? ocrSnippets.join('\n\n') : '',
    imagesForGemini.length > 0
      ? `（已附带 ${imagesForGemini.length} 张截图，请结合画面中的表格、标注和文字一并提炼）`
      : ''
  ]
    .filter(Boolean)
    .join('\n\n')

  const rawResponse = await requestAiCompletion({
    provider,
    systemPrompt,
    userPrompt: combinedUserPrompt,
    images: imagesForGemini,
    jsonMode: true
  })

  const parsed = extractJsonObject<{ cards?: Array<Record<string, unknown>> }>(rawResponse)
  const rawList = Array.isArray(parsed.cards) ? parsed.cards : []
  if (rawList.length === 0) {
    throw new Error('AI 未能从输入内容中提炼出有效任务卡片，请补充更多上下文')
  }

  const cards: AiDraftCard[] = rawList.slice(0, 8).map((item) => {
    const rawEst = Number(item.estimateHours)
    const estimateHours =
      item.estimateHours !== null &&
      item.estimateHours !== undefined &&
      Number.isFinite(rawEst) &&
      rawEst > 0
        ? Math.round(rawEst * 2) / 2
        : null

    const rawSubs = Array.isArray(item.subtasks) ? item.subtasks : []
    const subtasks = rawSubs
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean)
      .slice(0, 8)

    return {
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : '未命名整理需求',
      source: normalizeMatchedSource(item.source, sources),
      priority: normalizePriority(item.priority),
      isUrgentInsert: Boolean(item.isUrgentInsert),
      estimateHours,
      nextStep: typeof item.nextStep === 'string' ? item.nextStep.trim() : '',
      description: typeof item.description === 'string' ? item.description.trim() : '',
      subtasks
    }
  })

  return {
    provider,
    model,
    usedLocalOcr,
    cards
  }
}

// ==================== 2. 卡片详情页：一键拆解子步骤 ====================

export async function aiBreakdownCardSubtasks(cardId: string): Promise<string[]> {
  const cfg = getResolvedLocalConfig()
  const provider = cfg.aiProvider
  const detail = getCardDetail(cardId)
  const { card, subtasks, attachments } = detail

  const imageAttachments = attachments.filter((a) => a.type === 'image')
  const imagesForGemini: AiImagePart[] = []
  const ocrTexts: string[] = []

  for (const att of imageAttachments.slice(0, 4)) {
    if (provider === 'gemini') {
      try {
        const filePath = getImageAttachmentFilePath(att.id)
        imagesForGemini.push(filePathToImagePart(filePath))
      } catch {
        if (att.ocrText.trim()) ocrTexts.push(`【${att.name}】\n${att.ocrText.trim()}`)
      }
    } else {
      let text = att.ocrText.trim()
      if (!text) {
        try {
          const filePath = getImageAttachmentFilePath(att.id)
          const extracted = (await recognizeImageText(filePath)).trim()
          if (extracted) {
            updateAttachmentOcrText(att.id, extracted)
            text = extracted
          }
        } catch {
          // 忽略单张 OCR 失败
        }
      }
      if (text) {
        ocrTexts.push(`【截图 ${att.name} 文字】\n${text}`)
      }
    }
  }

  const existingTitles = subtasks.map((s) => s.title)
  const roleContext = cfg.aiRolePrompt
    ? `开发者的工作背景：${cfg.aiRolePrompt}`
    : '开发者是一名独立软件开发者。'

  const systemPrompt = `你是务实的开发任务拆解助手。请根据当前需求卡片的信息，生成 3 到 7 条具体、可逐项打勾执行的开发子步骤。
${roleContext}

要求：
1. 步骤必须贴合开发实战落地顺序（不要写“理解需求”“上线总结”之类空话）。
2. 若卡片已有部分子任务，请只补充尚未覆盖的后续步骤，绝不要重复已有子任务。
3. 每条步骤控制在 28 字以内，简洁明确。
4. 严格只输出 JSON：{"subtasks": ["步骤1", "步骤2", ...]}`

  const userPrompt = [
    `卡片标题：${card.title}`,
    card.nextStep.trim() ? `当前进度/下一步：${card.nextStep.trim()}` : '',
    card.description.trim() ? `需求详情：\n${card.description.trim()}` : '',
    existingTitles.length > 0
      ? `已有子任务（请勿重复）：\n${existingTitles.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
      : '',
    ocrTexts.length > 0 ? ocrTexts.join('\n\n') : ''
  ]
    .filter(Boolean)
    .join('\n\n')

  const rawResponse = await requestAiCompletion({
    provider,
    systemPrompt,
    userPrompt,
    images: imagesForGemini,
    jsonMode: true
  })

  const parsed = extractJsonObject<{ subtasks?: unknown[] }>(rawResponse)
  const list = (Array.isArray(parsed.subtasks) ? parsed.subtasks : [])
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean)
    .slice(0, 8)

  if (list.length === 0) {
    throw new Error('AI 未生成新的子步骤，请尝试补充一点需求详情后再试')
  }
  return list
}

// ==================== 3. 截图附件：AI 读图提炼结构化要点 ====================

export async function aiSummarizeAttachmentImage(attachmentId: string): Promise<Attachment> {
  const cfg = getResolvedLocalConfig()
  const filePath = getImageAttachmentFilePath(attachmentId)

  // 若当前选 Gemini 或仅配了 Gemini Key，直接走多模态原图理解；否则用本地离线 OCR + DeepSeek 整理结构
  const useGeminiVision =
    cfg.aiProvider === 'gemini' || (!cfg.deepseekApiKey && Boolean(cfg.geminiApiKey))

  const roleContext = cfg.aiRolePrompt ? `开发者背景：${cfg.aiRolePrompt}` : ''

  if (useGeminiVision) {
    const imgPart = filePathToImagePart(filePath)
    const summary = await requestAiCompletion({
      provider: 'gemini',
      systemPrompt: `你是研发需求截图解读助手。${roleContext}
请直接阅读这张截图（可能是策划配置表、蓝湖/UI标注图、流程图或聊天记录截图），提炼出结构清晰、无遗漏的核心要点（如关键规则、字段数值、状态逻辑或交互细节）。直接输出纯文本分条要点，不要多余寒暄。`,
      userPrompt: '请提炼这张截图中的关键需求信息与数值/交互要点：',
      images: [imgPart]
    })
    return updateAttachmentOcrText(attachmentId, summary.trim())
  }

  // DeepSeek 模式：先调用本地离线 OCR 抽取原始文字，再整理成结构化要点
  const rawOcr = (await recognizeImageText(filePath)).trim()
  if (!rawOcr) {
    throw new Error('截图中未检测到可识别文字；如需解读纯图形设计稿，可在设置中切换为 Gemini 视觉模型')
  }

  const organized = await requestAiCompletion({
    provider: 'deepseek',
    systemPrompt: `你是研发需求截图整理助手。${roleContext}
用户通过 OCR 从截图中提取出了原始碎片化文字（可能来自表格、UI 标注图或流程图，存在换行打乱）。请你还原其逻辑，整理成条理清晰的分点要点，保留全部关键数值、字段名与规则，不要遗漏数据，不要输出客套话。`,
    userPrompt: `以下是截图的原始 OCR 识别内容，请整理为清晰的结构化要点：\n\n${rawOcr}`
  })

  return updateAttachmentOcrText(attachmentId, organized.trim())
}

// ==================== 4. 变更小记：群聊补充/改口一键浓缩 ====================

export async function aiSummarizeCardChangelog(
  cardId: string,
  rawText: string
): Promise<AiChangelogSummaryResult> {
  const trimmed = rawText.trim()
  if (!trimmed) {
    throw new Error('请先粘贴或输入需要提炼的群聊/变更内容')
  }

  const cfg = getResolvedLocalConfig()
  const detail = getCardDetail(cardId)
  const { card } = detail

  const systemPrompt = `你是敏捷研发防扯皮记录助手。用户正在开发一张需求卡片，中途收到了策划或同事发来的补充/变更消息。
请将其浓缩为：
1. "logSummary"：一句话清晰、准确、留得住证据的变更小记（例如："策划确认：活动结束后保留入口 24 小时仅作补领，不再弹红点"，控制在 60 字内）。
2. "suggestedNextStep"：如果这次变更影响了接下来的开发动作，给出一句更新后的「下一步」现场备注（控制在 45 字内）；若不影响下一步则填空字符串 ""。

严格只输出 JSON：{"logSummary": "...", "suggestedNextStep": "..."}`

  const userPrompt = [
    `当前卡片标题：${card.title}`,
    card.nextStep ? `原下一步备注：${card.nextStep}` : '',
    `新收到的群聊/变更原文：\n${trimmed}`
  ]
    .filter(Boolean)
    .join('\n\n')

  const rawResponse = await requestAiCompletion({
    provider: cfg.aiProvider,
    systemPrompt,
    userPrompt,
    jsonMode: true
  })

  const parsed = extractJsonObject<{ logSummary?: unknown; suggestedNextStep?: unknown }>(
    rawResponse
  )
  const logSummary =
    typeof parsed.logSummary === 'string' && parsed.logSummary.trim()
      ? parsed.logSummary.trim()
      : trimmed

  const suggestedNextStep =
    typeof parsed.suggestedNextStep === 'string' ? parsed.suggestedNextStep.trim() : ''

  return {
    logSummary,
    suggestedNextStep
  }
}
