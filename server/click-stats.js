// 站点点击统计：记录「今日点击」与「总点击」，供页脚展示。
//
// 统计口径与 access-log 保持一致：access-log 每记录一次真实请求就调用 recordClick() 加 1
// （静态资源、健康检查、统计接口本身已在 access-log 里过滤，不会把页面自刷出来的请求算进去）。
//
// 持久化策略：
// - 内存计数，每 FLUSH_INTERVAL 毫秒落盘一次，避免每个请求都写磁盘；
// - 先写临时文件再 rename，保证 clicks.json 任何时刻都是完整 JSON；
// - 进程退出（含 SIGTERM 后的 process.exit）时同步落盘，尽量不丢最后一小段计数；
// - 跨天时只把「今日」清零，「总点击」持续累加。
import { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'fs'
import { writeFile, rename } from 'fs/promises'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
// 与 access-log 共用 server/log 目录，运维查看时集中在同一处
const LOG_DIR = resolve(__dirname, 'log')
const CLICK_FILE = resolve(LOG_DIR, 'clicks.json')
// 落盘间隔：15 秒足够把实时性做好，又能显著减少 IO（访问高峰每秒几十次请求）
const FLUSH_INTERVAL = 15000

mkdirSync(LOG_DIR, { recursive: true })

// 本地时区日期字符串（YYYY-MM-DD）：与 access-log 一致，避免 UTC 导致东八区日期提前一天
function localDateStr(d) {
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 内存状态：date 表示 daily 属于哪一天，total 为历史累计（不随日期清零）
const state = {
  date: localDateStr(new Date()),
  daily: 0,
  total: 0
}

// 启动时恢复上次的计数：当天数据接着累计；跨天则今日归零、总量保留
function loadFromDisk() {
  if (!existsSync(CLICK_FILE)) return
  try {
    const parsed = JSON.parse(readFileSync(CLICK_FILE, 'utf8').replace(/^\uFEFF/, '') || '{}')
    const total = Number(parsed?.total)
    const daily = Number(parsed?.daily)
    // 只接受非负整数，防止文件被人工改坏后把 NaN 带进展示
    if (Number.isFinite(total) && total >= 0) state.total = Math.floor(total)
    if (parsed?.date === state.date && Number.isFinite(daily) && daily >= 0) {
      state.daily = Math.floor(daily)
    }
  } catch {
    // 文件损坏就从头计数：统计不是核心业务，不能因为它导致服务启动失败
    console.warn('点击统计文件损坏，已从 0 开始重新计数')
  }
}

loadFromDisk()

// 脏标记与写入锁：无变更不写盘；上一轮未写完时跳过本轮，避免并发写同一文件
let dirty = false
let writing = false

function serialize() {
  return JSON.stringify({ date: state.date, daily: state.daily, total: state.total }, null, 2)
}

// 异步落盘（定时调用）：失败保留脏标记，下一轮继续重试
async function flush() {
  if (writing || !dirty) return
  writing = true
  dirty = false
  try {
    const tmp = `${CLICK_FILE}.tmp`
    await writeFile(tmp, serialize(), 'utf8')
    await rename(tmp, CLICK_FILE)
  } catch (e) {
    dirty = true
    console.warn('点击统计写入失败:', e.message)
  } finally {
    writing = false
  }
}

// 退出时的同步落盘：process.exit() 后异步写不再执行，必须用同步 API 兜住最后一批计数。
// 用独立的临时文件名，避免和正在进行中的异步写入抢同一个 .tmp 文件
function flushSync() {
  try {
    const tmp = `${CLICK_FILE}.exit.tmp`
    writeFileSync(tmp, serialize(), 'utf8')
    renameSync(tmp, CLICK_FILE)
  } catch { /* 退出阶段写失败不影响进程结束 */ }
}

// 跨天检查：由每次读/写触发，避免依赖定时器（进程休眠或时钟跳变时定时器可能错过零点）
function ensureToday() {
  const today = localDateStr(new Date())
  if (state.date !== today) {
    state.date = today
    state.daily = 0
  }
}

// 记录一次点击：仅供 access-log 的 record() 调用，保证两套统计的口径完全一致
export function recordClick() {
  ensureToday()
  state.daily++
  state.total++
  dirty = true
}

// 读取当前统计：返回副本，调用方无法直接改内存状态
export function getClickStats() {
  ensureToday()
  return { date: state.date, daily: state.daily, total: state.total }
}

setInterval(flush, FLUSH_INTERVAL)
process.on('exit', flushSync)
