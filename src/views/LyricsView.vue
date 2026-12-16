<template>
  <div class="lyrics-view" v-if="store.currentSong">
    <div class="lyrics-bg" :style="{ backgroundImage: store.currentSong.cover ? `url(${store.currentSong.cover})` : 'none' }"></div>
    <div class="lyrics-overlay"></div>
    <div class="lyrics-container" :class="playerStyle" @touchstart="onTouchStart" @touchmove="onTouchMove" @touchend="onTouchEnd" @mousedown="onMouseDown" @wheel="onWheel">
      <!-- 滑动时的相邻歌曲卡片：从对面滑入覆盖当前内容 -->
      <div v-if="adjacentSong" class="card-incoming" :class="playerStyle" :style="cardStyle">
        <div v-if="playerStyle === 'disc' || playerStyle === 'vinyl'" class="side-panel">
          <div class="album-art-wrap" :class="{ 'with-spectrum': showSpectrum }">
            <img :src="adjacentSong.cover || '/icons/qiqi.jpg'" alt="" class="album-art" />
          </div>
          <div class="song-meta">
            <div class="song-title">{{ adjacentSong.title }}</div>
            <div class="song-artist">{{ adjacentSong.artist }}</div>
          </div>
        </div>
        <div v-else class="song-info">
          <img :src="adjacentSong.cover || '/icons/qiqi.jpg'" alt="" class="song-info-art" />
          <div class="song-meta-h">
            <div class="song-title">{{ adjacentSong.title }}</div>
            <div class="song-artist">{{ adjacentSong.artist }}</div>
          </div>
        </div>
      </div>
      <!-- 旋转/黑胶样式 -->
      <div v-if="playerStyle === 'disc' || playerStyle === 'vinyl'" class="side-panel" :style="currentParallaxStyle">
        <div class="album-art-wrap" :class="{ 'with-spectrum': showSpectrum }">
          <canvas v-if="showSpectrum" ref="ringSpecRef" class="ring-spectrum" :class="{ spinning: store.isPlaying }"></canvas>
          <img v-if="playerStyle === 'disc' && !coverBroken" :src="store.currentSong.cover || '/icons/qiqi.jpg'" alt="" class="album-art" :class="{ spinning: store.isPlaying }" @error="onImgError" />
          <div v-else class="album-art vinyl-disc" :class="{ spinning: store.isPlaying }" v-html="vinylSvg"></div>
        </div>
        <div class="song-meta">
          <div class="song-title">{{ store.currentSong.title }}</div>
          <div class="song-artist">{{ store.currentSong.artist }}</div>
          <div v-if="matchBadge" class="match-badge" :class="matchBadge.tier" @click.stop="onBadgeClick">{{ matchBadge.label }}</div>
        </div>
      </div>
      <!-- 经典样式 -->
      <div v-else class="song-info" :style="currentParallaxStyle">
        <img v-if="!coverBroken" :src="store.currentSong.cover || '/icons/qiqi.jpg'" alt="" class="song-info-art" @error="onImgError" />
        <div v-else class="song-info-art vinyl-disc small" :class="{ spinning: store.isPlaying }" v-html="vinylSvg"></div>
        <div class="song-meta-h">
          <div class="song-title">{{ store.currentSong.title }}</div>
          <div class="song-artist">{{ store.currentSong.artist }}</div>
          <div v-if="matchBadge" class="match-badge" :class="matchBadge.tier" @click.stop="onBadgeClick">{{ matchBadge.label }}</div>
        </div>
      </div>
      <div class="lyrics-scroll" ref="lyricsRef" :style="currentLyricsStyle">
        <!-- 上下占位：让第一句和最后一句也能停在歌词区正中间 -->
        <div v-if="parsedLyrics.length" class="lyric-spacer" aria-hidden="true"></div>
        <div v-if="!parsedLyrics.length" class="no-lyrics">
          暂无歌词
          <button v-if="canManualFind" class="rematch-link" @click.stop="openRematch(true)">匹配歌词</button>
        </div>
        <div v-for="(line, i) in parsedLyrics" :key="i"
          class="lyric-line"
          :class="{ active: store.currentLyricIndex === i }"
                :style="store.currentLyricIndex === i ? { color: store.lyricColor } : {}"
                @click="seekTo(line.time)">
          {{ line.text }}
        </div>
        <div v-if="parsedLyrics.length" class="lyric-spacer" aria-hidden="true"></div>
      </div>
    </div>
    <button class="desktop-btn" @click="toggleDesktop" :class="{ active: store.desktopLyrics }" title="桌面歌词">
      <span class="desktop-lyric-icon">词</span>
    </button>
    <button class="close-btn" @click="goBack" title="返回">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
    </button>
    <!-- P2 歌词纠错面板：候选列表手动挑选，换一批走 exclude，取词复用 /song/lyrics -->
    <transition name="fade">
      <div v-if="rematchOpen" class="rematch-mask" @click="closeRematch">
        <div class="rematch-panel" @click.stop>
          <div class="rm-header">
            <span class="rm-header-title">歌词来源</span>
            <button class="rm-close" @click="closeRematch" title="关闭">&#x2715;</button>
          </div>
          <div v-if="matchSourceInfo" class="rm-current">{{ matchSourceInfo }}</div>
          <div v-if="candidates && candidates.length" class="rm-list">
            <div v-for="c in candidates" :key="c.key" class="rm-item"
                 :class="{ active: isCurrentCandidate(c), pending: pendingKey === c.key }"
                 @click="applyCandidate(c)">
              <div class="rm-item-main">
                <div class="rm-item-title">{{ c.title }}</div>
                <div class="rm-item-sub">{{ c.artist }}<span v-if="c.durationMs"> · {{ fmtDur(c.durationMs) }}</span></div>
              </div>
              <!-- 平台标签绝对定位到行中部，混排候选时一眼区分出处 -->
              <span class="rm-plat-tag">{{ c.platform }}</span>
              <span class="rm-item-score" :class="{ low: c.score < 0.7 }">{{ Math.round(c.score * 100) }}%</span>
              <span v-if="pendingKey === c.key" class="rm-item-spin" aria-label="加载中"></span>
            </div>
          </div>
          <div v-else-if="candidates" class="rm-empty">没有更多候选了</div>
          <div v-else class="rm-loading">搜索候选中…</div>
          <div class="rm-footer">
            <span class="rm-err" v-if="rematchErr">{{ rematchErr }}</span>
            <button class="rm-more" :disabled="rematchLoading || !!pendingKey" @click="reloadCandidates">换一批</button>
          </div>
        </div>
      </div>
    </transition>
    <!-- 播放器样式切换：旋转 / 黑胶 / 经典 + 频谱开关 + 颜色选择 + 下载（桌面/平板横排展示） -->
    <div class="style-switch">
      <button :class="{ active: playerStyle === 'disc' }" @click="setStyle('disc')">旋转</button>
      <button :class="{ active: playerStyle === 'vinyl' }" @click="setStyle('vinyl')">复古</button>
      <button :class="{ active: playerStyle === 'plain' }" @click="setStyle('plain')">经典</button>
      <span class="switch-sep"></span>
      <button class="spectrum-toggle" :class="{ active: showSpectrum }" @click="toggleSpectrum" title="频谱开关">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
          <rect x="4" y="14" width="3" height="6" rx="1"/>
          <rect x="9" y="10" width="3" height="10" rx="1"/>
          <rect x="14" y="6" width="3" height="14" rx="1"/>
          <rect x="19" y="2" width="3" height="18" rx="1"/>
        </svg>
      </button>
      <template v-if="showSpectrum">
        <span class="switch-sep"></span>
        <button class="color-btn" :class="{ active: spectrumColor === 'rainbow' }" @click="setSpectrumColor('rainbow')" title="彩虹色">
          <span class="color-dot rainbow"></span>
        </button>
        <button class="color-btn" :class="{ active: spectrumColor === 'amber' }" @click="setSpectrumColor('amber')" title="琥珀色">
          <span class="color-dot amber"></span>
        </button>
      </template>
    </div>
    <!-- 手机端播放器设置按钮（齿轮）：点击弹出设置面板调整样式/频谱/颜色，仅手机端显示 -->
    <button class="mobile-settings-btn" @click="mobileSettingsOpen = true" title="播放器设置">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.03.64.08.94L2.83 14.52a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.04.24.23.41.47.41h3.84c.24 0 .43-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>
      </svg>
    </button>
    <!-- 手机端播放器设置面板：底部弹出，含样式/频谱开关/颜色三项 -->
    <transition name="fade">
      <div v-if="mobileSettingsOpen" class="mobile-settings-mask" @click="mobileSettingsOpen = false">
        <div class="mobile-settings-panel" @click.stop>
          <div class="ms-header">
            <span class="ms-title">播放器设置</span>
            <button class="ms-close" @click="mobileSettingsOpen = false" title="关闭">&#x2715;</button>
          </div>
          <!-- 播放器样式：分段控制器 -->
          <div class="ms-group">
            <div class="ms-row">
              <span class="ms-label">播放器样式</span>
              <div class="ms-segment">
                <button class="ms-seg-btn" :class="{ active: playerStyle === 'disc' }" @click="setStyle('disc')">旋转</button>
                <button class="ms-seg-btn" :class="{ active: playerStyle === 'vinyl' }" @click="setStyle('vinyl')">复古</button>
                <button class="ms-seg-btn" :class="{ active: playerStyle === 'plain' }" @click="setStyle('plain')">经典</button>
              </div>
            </div>
          </div>
          <!-- 封面频谱：iOS 风格开关 -->
          <div class="ms-group">
            <div class="ms-row">
              <span class="ms-label">封面频谱</span>
              <button class="ms-toggle" :class="{ active: showSpectrum }" @click="toggleSpectrum">
                <span class="ms-toggle-thumb"></span>
              </button>
            </div>
          </div>
          <!-- 频谱颜色：紧凑带图标胶囊（仅频谱开启时显示） -->
          <div v-if="showSpectrum" class="ms-group">
            <div class="ms-row">
              <span class="ms-label">频谱颜色</span>
              <div class="ms-pills">
                <button class="ms-pill" :class="{ active: spectrumColor === 'rainbow' }" @click="setSpectrumColor('rainbow')">
                  <span class="ms-dot rainbow"></span>彩虹
                </button>
                <button class="ms-pill" :class="{ active: spectrumColor === 'amber' }" @click="setSpectrumColor('amber')">
                  <span class="ms-dot amber"></span>琥珀
                </button>
              </div>
            </div>
          </div>
          <!-- 音质选择：紧凑胶囊组 -->
          <div class="ms-group">
            <div class="ms-row">
              <span class="ms-label">音质选择</span>
              <div class="ms-pills">
                <button v-for="o in menuOptions" :key="o.value"
                  class="ms-pill" :class="{ active: o.value === quality }"
                  @click="setQuality(o.value)">
                  {{ o.label }}
                </button>
              </div>
            </div>
          </div>
          <!-- 下载歌曲：列表项样式 + 右侧箭头 -->
          <div class="ms-divider"></div>
          <button class="ms-download-row" :disabled="!downloadUrl || isDownloading" @click="downloadSong">
            <span v-if="isDownloading" class="dl-spinner"></span>
            <svg v-else class="ms-download-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <span class="ms-download-label">{{ downloadLabel }}</span>
            <svg class="ms-arrow" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
        </div>
      </div>
    </transition>
  </div>
  <div v-else class="lyrics-view empty">
    <div class="empty-text">请先播放一首歌曲</div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, onActivated, onDeactivated } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayerStore } from '../stores/player'
import { getSongUrl, getLyrics, matchLyrics } from '../services/api'
import { registerCanvas, setSpectrumActive } from '../utils/spectrum'
import { downloadSong as saveSong } from '../utils/download'
import { updateDownloadLyrics } from '../utils/storage'

const store = usePlayerStore()
const router = useRouter()
const lyricsRef = ref(null)
const ringSpecRef = ref(null)
let unregisterRingSpec = null
// 播放器样式：disc=旋转圆盘（默认），vinyl=复古黑胶唱片，plain=经典无旋转，选择持久化到本地
const playerStyle = ref(localStorage.getItem('lyricsPlayerStyle') || 'disc')
// 封面图加载失败标记，用于回退显示黑胶唱片
const coverBroken = ref(false)
// LED环形频谱开关，持久化到本地
const showSpectrum = ref(localStorage.getItem('lyricsSpectrum') !== 'off')
// 手机端播放器设置面板展开状态（仅手机端通过齿轮按钮打开）
const mobileSettingsOpen = ref(false)
// 卡片滑动偏移量（跟手）
const swipeOffset = ref(0)
// 切换锁，防止连切
const isSwitching = ref(false)
const windowH = ref(window.innerHeight)

// ===== P2 歌词纠错：来源徽标 + 候选面板 =====
const rematchOpen = ref(false)
const candidates = ref(null) // null=加载中，[]=无候选
const pendingKey = ref('')   // 正在取词的候选 key，防连点
const rematchErr = ref('')
const rematchLoading = ref(false)
const seenKeys = ref([])     // 本会话已见过的候选 key，"换一批"时拼 exclude

// 来源徽标：本地导入歌内嵌=灰、≥90%=平台来源、55~90%=黄色"猜测匹配"；在线歌仅手动匹配过（有 matchSource）才显示
const matchBadge = computed(() => {
  const s = store.currentSong
  if (!s || !s.lyrics) return null
  const ms = s.matchSource
  // 在线歌没手动匹配过就不挂徽标（官方取的词不是"匹配"来的）
  if (s.platform !== '本地导入' && !ms) return null
  if (!ms) return { tier: 'embedded', label: '内嵌歌词', clickable: false }
  const conf = typeof ms.confidence === 'number' ? Math.round(ms.confidence * 100) : null
  if (conf != null && conf >= 90) return { tier: 'high', label: `${ms.platform} · ${conf}%`, clickable: true }
  return { tier: 'mid', label: conf != null ? `猜测匹配 · ${conf}%` : '猜测匹配', clickable: true }
})

// 没有歌词时的"匹配歌词"入口：不区分来源，在线歌官方接口取不到词也能手动匹配
const canManualFind = computed(() => !!store.currentSong && !parsedLyrics.value.length)

// 面板头部分行：当前来源（老记录无 confidence 则只显示平台）
const matchSourceInfo = computed(() => {
  const s = store.currentSong
  if (!s) return ''
  const ms = s.matchSource
  if (!ms) return s.platform === '本地导入' && s.lyrics ? '当前：内嵌歌词' : ''
  const conf = typeof ms.confidence === 'number' ? ` · ${Math.round(ms.confidence * 100)}%` : ''
  return `当前：${ms.platform}${conf}`
})

function fmtDur(ms) {
  const total = Math.round(Number(ms) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function onBadgeClick() {
  if (matchBadge.value?.clickable) openRematch(false)
}

async function openRematch(fresh) {
  rematchOpen.value = true
  seenKeys.value = []
  await loadCandidates(!!fresh)
}

function closeRematch() {
  rematchOpen.value = false
  pendingKey.value = ''
  rematchErr.value = ''
}

async function loadCandidates(fresh) {
  const s = store.currentSong
  if (!s) return
  rematchLoading.value = true
  rematchErr.value = ''
  candidates.value = null
  const data = await matchLyrics(s, { mode: 'candidates', exclude: seenKeys.value.join(','), fresh })
  rematchLoading.value = false
  if (!data) { rematchErr.value = '网络异常，请稍后再试'; candidates.value = []; return }
  candidates.value = Array.isArray(data.candidates) ? data.candidates : []
  data.candidates?.forEach(c => { if (!seenKeys.value.includes(c.key)) seenKeys.value.push(c.key) })
}

// 换一批：exclude 里带上全部已见 key（服务端对带 exclude 的请求绕过缓存）
function reloadCandidates() { loadCandidates(false) }

function isCurrentCandidate(c) {
  const ms = store.currentSong?.matchSource
  return !!ms && ms.platform === c.platform && String(ms.id) === String(c.id)
}

async function applyCandidate(c) {
  if (pendingKey.value || isCurrentCandidate(c)) return
  const s = store.currentSong
  if (!s) return
  pendingKey.value = c.key
  rematchErr.value = ''
  try {
    // 取词复用官方歌词接口：候选带 platformId/mid/durationMs，咪咕 platformId 即 contentId
    const lrc = await getLyrics({ platform: c.platform, platformId: c.id, platformSongMid: c.mid, durationMs: c.durationMs })
    if (!lrc || !lrc.lyrics) { rematchErr.value = '该候选没有歌词，换一个试试'; return }
    s.lyrics = lrc.lyrics
    s.transLyrics = lrc.transLyrics || ''
    s.matchSource = { platform: c.platform, id: c.id, title: c.title, artist: c.artist, durationMs: c.durationMs, confidence: c.score }
    if (s.fromDownload) {
      updateDownloadLyrics(s.id, s.lyrics, s.transLyrics, s.matchSource)
        .catch(err => console.warn('[歌词回写] 失败:', err && err.message))
    }
    // 切歌守卫：取词慢于切歌则不覆盖新歌
    if (store.currentSong?.id === s.id) {
      store.rawLyrics = s.lyrics
      store.rawTransLyrics = s.transLyrics
    }
    closeRematch()
  } catch (e) {
    rematchErr.value = '取词失败，换一个试试'
  } finally {
    pendingKey.value = ''
  }
}

// 卡片滑动：相邻歌曲 + 方向
const adjacentSong = computed(() => {
  if (!swipeOffset.value) return null
  const list = store.playlist
  const idx = store.currentIndex
  if (!list.length || idx === -1) return null
  return swipeOffset.value > 0
    ? list[(idx - 1 + list.length) % list.length]
    : list[(idx + 1) % list.length]
})

// 交接帧位置严丝合缝所需的视差因子：交接时相邻卡片在 ±(windowH - h)，当前内容在 ±f·h，
// 令两者相等 → f = (windowH - h) / h = 1/CARD_HEIGHT_RATIO - 1，两侧内容在交接帧零跳变
const currentParallaxStyle = computed(() => {
  const o = swipeOffset.value
  if (!o) return {}
  const k = Math.min(Math.abs(o) / (windowH.value || 1), 1)
  const f = 1 / CARD_HEIGHT_RATIO - 1
  return {
    transform: `translateY(${(o * f).toFixed(1)}px)`,
    opacity: (1 - k * 0.5).toFixed(3)
  }
})

// 歌词区只淡出不位移：交接帧没有卡片承接歌词内容，位移会在交接瞬间跳变
const currentLyricsStyle = computed(() => {
  const o = swipeOffset.value
  if (!o) return {}
  const k = Math.min(Math.abs(o) / (windowH.value || 1), 1)
  return { opacity: (1 - k * 0.5).toFixed(3) }
})

// 相邻卡片：透明背景滑入，透明度与当前内容同曲线，交接帧两侧连续无亮度跳变
const cardStyle = computed(() => {
  const o = swipeOffset.value
  if (!o) return {}
  const k = Math.min(Math.abs(o) / (windowH.value || 1), 1)
  return {
    transform: `translateY(${o > 0 ? o - windowH.value : o + windowH.value}px)`,
    opacity: (1 - k * 0.5).toFixed(3)
  }
})

// 窗口尺寸变化时同步视口高度（相邻卡片定位依赖 windowH）
function onWinResize() {
  windowH.value = window.innerHeight
}

// 音质选择：standard=标准 high=高音质 lossless=无损（本地持久化）
const qualityOptions = [
  { value: 'standard', label: '标准' },
  { value: 'high', label: '高音质' },
  { value: 'lossless', label: '无损' }
]
// 音质档位：统一使用 store 中的偏好，与播放条共享（自动降级时两处同步）
const quality = computed({
  get: () => store.playQuality,
  set: v => store.setPlayQuality(v)
})
const availableQualities = ref(['standard'])

const qualityLabel = computed(() => {
  const o = qualityOptions.find(o => o.value === quality.value)
  return o ? o.label : '标准'
})

// 当前歌曲实际可用的音质菜单
const menuOptions = computed(() => {
  return qualityOptions.filter(o => availableQualities.value.includes(o.value))
})

// 下载地址
const downloadUrl = ref('')
// 下载中状态：防重复点击 + 显示 loading 反馈
const isDownloading = ref(false)
// 下载成功后的短暂完成反馈（避免按钮立即弹回「点击下载」）
const downloadFinished = ref(false)
// 下载行文案：下载中显示实时进度（有总长度显示百分比，否则显示已下载 MB）
const downloadLabel = computed(() => {
  if (!isDownloading.value) {
    return downloadFinished.value ? '已保存到我的下载' : (downloadUrl.value ? '点击下载' : '加载中...')
  }
  if (store.dlProgress >= 0) return `下载中 ${store.dlProgress}%`
  if (store.dlProgress === -2) return `下载中 ${(store.dlProgressLoaded / 1048576).toFixed(1)}MB`
  return '下载中...'
})

// 切换并保存歌词界面播放器样式
function setStyle(style) {
  playerStyle.value = style
  localStorage.setItem('lyricsPlayerStyle', style)
}

// 切换并保存频谱开关状态
function toggleSpectrum() {
  showSpectrum.value = !showSpectrum.value
  localStorage.setItem('lyricsSpectrum', showSpectrum.value ? 'on' : 'off')
  if (showSpectrum.value) {
    nextTick(() => registerRingSpec())
  } else if (unregisterRingSpec) {
    unregisterRingSpec()
    unregisterRingSpec = null
  }
}

// 切换音质：保存偏好，立即切换当前播放
async function setQuality(q) {
  if (q === quality.value) return
  quality.value = q
  // store 已负责写 localStorage，这里只需通知播放条重新解析地址
  store.touchQualitySwitch()
}

// 下载歌曲：加锁防重复点击，完成后给短暂的「已保存」反馈再解锁
async function downloadSong() {
  if (!store.currentSong || isDownloading.value) return
  const url = downloadUrl.value
  if (!url) return
  isDownloading.value = true
  downloadFinished.value = false
  try {
    const ok = await saveSong(url, store.currentSong)
    downloadFinished.value = !!ok
  } catch (e) {
    console.error('[下载] 失败:', e)
  } finally {
    setTimeout(() => {
      isDownloading.value = false
      downloadFinished.value = false
    }, downloadFinished.value ? 2500 : 1500)
  }
}

// 监听歌曲变化，探测可用音质并更新下载地址
watch(() => store.currentSong, async (song) => {
  if (!song) return
  downloadUrl.value = ''
  availableQualities.value = ['standard']
  const res = await getSongUrl(song, quality.value, true)
  // 切歌守卫：探测期间用户已切歌时，旧歌的音质结果不能写进当前歌的菜单
  if (store.currentSong?.id !== song.id) return
  if (res?.availableQualities) {
    availableQualities.value = res.availableQualities
  }
  if (res?.url) {
    downloadUrl.value = res.url
  }
}, { immediate: true })

// 监听音质变化（PlayerBar 或其他地方切换），更新下载地址
watch(() => store.qualityVersion, async () => {
  const song = store.currentSong
  if (!song) return
  const q = store.playQuality
  quality.value = q
  const url = await getSongUrl(song, q, false)
  if (url) downloadUrl.value = url
})

// 封面加载失败：先回退本地七七图（离线可用）；七七图也失败（极罕见）才隐藏
let coverErrorTimer = null
function onImgError(e) {
  const el = e.target
  if (el.getAttribute('src') !== '/icons/qiqi.jpg') {
    el.src = '/icons/qiqi.jpg'
    return
  }
  clearTimeout(coverErrorTimer)
  coverErrorTimer = setTimeout(() => { coverBroken.value = true }, 2000)
}

// 换歌时立即重置（清除定时器 + 重置标记），确保新歌有加载封面的机会
watch(() => store.currentSong?.id, () => {
  clearTimeout(coverErrorTimer)
  coverBroken.value = false
})

// 同一封面URL重新应用时（如重播）也重置，给图片重试的机会
watch(() => store.currentSong?.cover, () => {
  clearTimeout(coverErrorTimer)
  coverBroken.value = false
})

// 歌词页内歌曲被清空（如清空播放列表）时，当前歌词页失去意义，直接返回首页
watch(() => store.currentSong, (song) => {
  if (!song && router.currentRoute.value.path === '/lyrics') {
    router.replace('/')
  }
})

// 复古黑胶唱片：黑色胶盘 + 同心纹路 + 琥珀中心贴纸
const vinylSvg = `<svg viewBox="0 0 200 200" width="100%" height="100%">
  <circle cx="100" cy="100" r="100" fill="#101014"/>
  <circle cx="100" cy="100" r="96" fill="none" stroke="#1c1c22" stroke-width="0.8"/>
  <circle cx="100" cy="100" r="90" fill="none" stroke="#1c1c22" stroke-width="0.6"/>
  <circle cx="100" cy="100" r="84" fill="none" stroke="#1c1c22" stroke-width="0.6"/>
  <circle cx="100" cy="100" r="78" fill="none" stroke="#1c1c22" stroke-width="0.6"/>
  <circle cx="100" cy="100" r="72" fill="none" stroke="#1c1c22" stroke-width="0.6"/>
  <path d="M20 118 A92 92 0 0 1 92 24" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="16" stroke-linecap="round"/>
  <path d="M122 148 A72 72 0 0 1 148 122" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="10" stroke-linecap="round"/>
  <circle cx="100" cy="100" r="40" fill="#f59e0b"/>
  <circle cx="100" cy="100" r="34" fill="none" stroke="#d97706" stroke-width="1.2"/>
  <text x="100" y="107" font-size="10" font-weight="700" fill="#7c2d12" text-anchor="middle" font-family="Arial, sans-serif">HUTAO&nbsp;&nbsp;&nbsp;MUSIC</text>
  <circle cx="100" cy="100" r="5" fill="#000"/>
</svg>`

const parsedLyrics = computed(() => {
  const lines = store.rawLyrics.split('\n')
  const result = []
  for (const line of lines) {
    const match = line.match(/\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/)
    if (match) {
      const m = parseInt(match[1])
      const s = parseInt(match[2])
      const ms = parseInt(match[3].padEnd(3, '0'))
      result.push({ time: m * 60 + s + ms / 1000, text: match[4].trim() })
    }
  }
  return result.sort((a, b) => a.time - b.time)
})

// 自定义平滑滚动：ease-out cubic 缓动，比原生 behavior: 'smooth' 更丝滑
// 歌词行会频繁切换：新动画开始前必须取消上一帧循环，否则两个循环同时写 scrollTop，
// 最终停在哪取决于哪个先结束，当前句可能停在半路没居中
let scrollRaf = 0
let recenterTimer = null
function smoothScrollTo(container, target, duration = 320) {
  if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = 0 }
  const containerRect = container.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const offset = targetRect.top - containerRect.top + container.scrollTop
  const end = offset - (container.clientHeight / 2) + (target.clientHeight / 2)
  const start = container.scrollTop
  const distance = end - start
  if (Math.abs(distance) < 1) return
  const startTime = performance.now()
  function step(now) {
    const elapsed = now - startTime
    const progress = Math.min(elapsed / duration, 1)
    const ease = 1 - Math.pow(1 - progress, 3)
    container.scrollTop = start + distance * ease
    if (progress < 1) {
      scrollRaf = requestAnimationFrame(step)
    } else {
      scrollRaf = 0
    }
  }
  scrollRaf = requestAnimationFrame(step)
}

// 把当前播放句滚到歌词区正中间；字号/行高有 0.4s 过渡，
// 等过渡结束按最终行高再校正一次，避免当前句长期偏上/偏下半行
function centerActiveLyric() {
  const container = lyricsRef.value
  if (!container) return
  const activeEl = container.querySelector('.lyric-line.active')
  if (!activeEl) return
  smoothScrollTo(container, activeEl)
  if (recenterTimer) clearTimeout(recenterTimer)
  recenterTimer = setTimeout(() => {
    recenterTimer = null
    const c = lyricsRef.value
    const el = c?.querySelector('.lyric-line.active')
    if (c && el) smoothScrollTo(c, el, 120)
  }, 420)
}

watch(() => store.currentLyricIndex, () => {
  nextTick(centerActiveLyric)
})

// 重新匹配/首次载入歌词时行数会变，但当前句索引可能不变 → 也补一次居中
watch(() => parsedLyrics.value.length, () => {
  nextTick(centerActiveLyric)
})

function toggleDesktop() {
  store.desktopLyrics = !store.desktopLyrics
}

function seekTo(time) {
  store.seekTime = time
}

function goBack() {
  router.back()
}

// 翻页动画：手势排队（动画中到达的滑动只记方向，动画结束立即消费，连滑不被吞）
const SWIPE_THRESHOLD = 40
const CARD_HEIGHT_RATIO = 0.85
// 滚轮会话间隔：同一手势（含惯性）的事件间隔都小于此，只认会话首事件；
// 间隔 ≥ 此值才视为新的一次主动滚动，防止惯性尾巴连切几首
const WHEEL_SESSION_MS = 200
let pendingDir = null
let wheelQueueDir = null
let lastWheelAt = 0

function requestSwitch(direction, source) {
  if (isSwitching.value) {
    if (source === 'wheel') wheelQueueDir = direction
    else pendingDir = direction
    return
  }
  pageTransition(direction)
}

function pageTransition(direction) {
  if (isSwitching.value) { pendingDir = direction; return }
  isSwitching.value = true
  pendingDir = null
  wheelQueueDir = null
  const h = window.innerHeight * CARD_HEIGHT_RATIO
  const exitTarget = direction === 'down' ? -h : h
  animateTo(exitTarget, 300, () => {
    if (direction === 'down') store.playNext()
    else store.playPrev()
    swipeOffset.value = -exitTarget
    nextTick(() => {
      animateTo(0, 300, () => {
        isSwitching.value = false
        consumePending()
      })
    })
  })
}

// 动画结束消费队列：触摸/拖拽手势离散，排队即意图；滚轮队列只可能来自会话新起点
function consumePending() {
  const dir = pendingDir || wheelQueueDir
  pendingDir = null
  wheelQueueDir = null
  if (dir) pageTransition(dir)
}

let animRafId = null
function animateTo(target, duration, onDone) {
  if (animRafId) cancelAnimationFrame(animRafId)
  const start = swipeOffset.value
  const dist = target - start
  const startTime = performance.now()
  function step(now) {
    const t = Math.min((now - startTime) / duration, 1)
    const ease = 1 - Math.pow(1 - t, 3)
    swipeOffset.value = start + dist * ease
    if (t < 1) animRafId = requestAnimationFrame(step)
    else {
      animRafId = null
      if (onDone) onDone()
    }
  }
  animRafId = requestAnimationFrame(step)
}

// 手机端触摸：只认起始手指（identifier），防止双指先后抬起被当成两次切换
let touchStartY = 0
let touchStartId = null
let touchStartTarget = null
// 触摸起点落在可交互 UI（歌词滚动区/按钮/来源徽标/弹层）时不接管手势。
// 关键原因：touchstart 里 preventDefault 会吞掉浏览器随后合成的 click，
// 徽标"猜测匹配"是打开"歌词来源"匹配面板的唯一入口，被吞后手机上点了永远没反应
// （PC 用鼠标 click 不经过触摸事件流，所以 PC 正常）——歌词滚动区本身要原生滚动和点击行跳转
const TAP_UI = '.lyrics-scroll, button, a, input, label, .match-badge, .rematch-mask, .mobile-settings-mask, .style-switch'
function touchOnUi() {
  return !!(touchStartTarget && touchStartTarget.closest(TAP_UI))
}
function onTouchStart(e) {
  // 起始手指仍在触摸中则保持不变（第二根手指落下不覆盖起点）
  if (touchStartId === null || !Array.from(e.touches).some(t => t.identifier === touchStartId)) {
    const t = e.touches[0]
    touchStartId = t.identifier
    touchStartY = t.clientY
    touchStartTarget = e.target
  }
  if (touchOnUi()) return
  e.preventDefault()
}
function onTouchMove(e) {
  if (isSwitching.value) return
  const t = Array.from(e.touches).find(t => t.identifier === touchStartId)
  if (!t) return
  if (touchOnUi()) return
  e.preventDefault()
  swipeOffset.value = t.clientY - touchStartY
}
function onTouchEnd(e) {
  const t = Array.from(e.changedTouches).find(t => t.identifier === touchStartId)
  if (!t) return
  touchStartId = null
  if (touchOnUi()) return
  const dy = t.clientY - touchStartY
  if (Math.abs(dy) < SWIPE_THRESHOLD) {
    if (!isSwitching.value) animateTo(0, 200)
    return
  }
  requestSwitch(dy < 0 ? 'down' : 'up', 'gesture')
}

// 电脑端滚轮切歌：会话内（含惯性）只认首事件，间隔 ≥200ms 才算新的一次滚动
function onWheel(e) {
  if (e.target.closest('.lyrics-scroll')) return
  e.preventDefault()
  const now = Date.now()
  const gap = now - lastWheelAt
  lastWheelAt = now
  if (gap < WHEEL_SESSION_MS) return
  requestSwitch(e.deltaY > 0 ? 'down' : 'up', 'wheel')
}

// 电脑端鼠标拖拽切歌
let mouseStartY = 0
let mouseStartTarget = null
let mouseRafId = null
let mouseLastY = 0
function onMouseDown(e) {
  if (e.target.closest('.lyrics-scroll')) return
  // 阻止原生图片拖拽/文本选择：否则拖动封面会触发 HTML5 拖放，后续 mousemove 被吞
  e.preventDefault()
  mouseStartY = e.clientY
  mouseStartTarget = e.target
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('mouseup', onMouseUp)
}
function onMouseMove(e) {
  if (isSwitching.value) return
  // 记录最新位置，由下一帧统一取值：闭包捕获旧事件会丢掉快速拖拽的后续移动
  mouseLastY = e.clientY
  if (mouseRafId) return
  mouseRafId = requestAnimationFrame(() => {
    mouseRafId = null
    if (mouseStartTarget && mouseStartTarget.closest('.lyrics-scroll')) return
    swipeOffset.value = mouseLastY - mouseStartY
  })
}
function onMouseUp(e) {
  if (mouseRafId) { cancelAnimationFrame(mouseRafId); mouseRafId = null }
  document.removeEventListener('mousemove', onMouseMove)
  document.removeEventListener('mouseup', onMouseUp)
  if (mouseStartTarget && mouseStartTarget.closest('.lyrics-scroll')) return
  const dy = e.clientY - mouseStartY
  if (Math.abs(dy) < SWIPE_THRESHOLD) {
    if (!isSwitching.value) animateTo(0, 200)
    return
  }
  requestSwitch(dy > 0 ? 'up' : 'down', 'gesture')
}

onMounted(() => {
  if (showSpectrum.value) {
    registerRingSpec()
  }
  window.addEventListener('resize', onWinResize)
  // 中途进入歌词页时 currentLyricIndex 不会变化，这里主动把当前句居中
  nextTick(centerActiveLyric)
})

onUnmounted(() => {
  if (unregisterRingSpec) unregisterRingSpec()
  document.removeEventListener('mousemove', onMouseMove)
  document.removeEventListener('mouseup', onMouseUp)
  window.removeEventListener('resize', onWinResize)
  if (animRafId) cancelAnimationFrame(animRafId)
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (recenterTimer) clearTimeout(recenterTimer)
})

// 本页被 keep-alive 缓存，切走时只会触发 deactivated 而不是 unmounted，
// 频谱的 requestAnimationFrame 循环会继续在后台逐帧绘制看不见的 canvas，
// 白白占用主线程，表现为「从歌词页切走后其他页面滚动/切换都变卡」。
// 这里在失活时注销频谱与手势动画，回到本页时再重新注册。
onDeactivated(() => {
  if (unregisterRingSpec) {
    unregisterRingSpec()
    unregisterRingSpec = null
  }
  if (animRafId) {
    cancelAnimationFrame(animRafId)
    animRafId = null
  }
  if (mouseRafId) {
    cancelAnimationFrame(mouseRafId)
    mouseRafId = null
  }
  // 页面被缓存时停掉歌词居中动画/校正，回到本页再重新居中
  if (scrollRaf) {
    cancelAnimationFrame(scrollRaf)
    scrollRaf = 0
  }
  if (recenterTimer) {
    clearTimeout(recenterTimer)
    recenterTimer = null
  }
})

onActivated(() => {
  // canvas 由 v-if 控制，激活后 DOM 已存在，nextTick 只是确保在同批更新之后再注册
  if (showSpectrum.value) nextTick(() => registerRingSpec())
  // 缓存期间歌可能已经播到新的一句，回来时重新居中
  nextTick(centerActiveLyric)
})

// 彩虹配色：青→蓝→紫→粉→橙
const RAINBOW_COLORS = ['#22d3ee', '#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb923c']
// 琥珀配色：暖橙/金色，复古风格
const AMBER_COLORS = ['#fbbf24', '#f59e0b', '#d97706', '#b45309', '#f97316', '#fb923c']
// 颜色配置映射
const COLOR_PRESETS = { rainbow: RAINBOW_COLORS, amber: AMBER_COLORS }
// 当前频谱颜色，持久化到本地
const spectrumColor = ref(localStorage.getItem('lyricsSpectrumColor') || 'rainbow')

// 切换并保存频谱颜色
function setSpectrumColor(color) {
  spectrumColor.value = color
  localStorage.setItem('lyricsSpectrumColor', color)
  // 重新注册频谱以应用新颜色
  if (unregisterRingSpec) {
    unregisterRingSpec()
    unregisterRingSpec = null
  }
  if (showSpectrum.value) {
    nextTick(() => registerRingSpec())
  }
}

// 注册LED环形频谱：包围封面图片，随节奏跳动
// innerRadiusRatio=0.35 确保内环半径大于封面半径，频谱不遮挡封面
// maxBarLenRatio=0.12 控制柱子长度，确保不超出画布边界
function registerRingSpec() {
  if (unregisterRingSpec || !ringSpecRef.value) return
  unregisterRingSpec = registerCanvas(ringSpecRef.value, {
    style: 'circle',
    bars: 72,
    colors: COLOR_PRESETS[spectrumColor.value] || RAINBOW_COLORS,
    glow: true,
    mirror: true,
    region: 0.95,
    segments: 10,
    gapRatio: 0.35,
    innerRadiusRatio: 0.35,
    maxBarLenRatio: 0.12
  })
  setSpectrumActive(store.isPlaying)
}

// 监听播放状态，同步频谱动画
watch(() => store.isPlaying, (v) => {
  setSpectrumActive(v)
})

// 监听频谱开关变化时重新注册canvas
watch(ringSpecRef, (el) => {
  if (el && showSpectrum.value) {
    nextTick(() => registerRingSpec())
  }
})
</script>

<style scoped>
.lyrics-view {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-primary);
}
.lyrics-view.empty {
  display: flex;
  align-items: center;
  justify-content: center;
}
.empty-text { color: var(--text-muted); font-size: 18px; }
.lyrics-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  filter: blur(60px) saturate(1.5);
  opacity: 0.3;
  transform: scale(1.2);
}
.lyrics-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(10,10,15,0.6) 0%, rgba(10,10,15,0.9) 100%);
}
.lyrics-container {
  position: relative;
  display: flex;
  width: 100%;
  max-height: 80vh;
  padding: 40px 32px;
  z-index: 2;
}

/* 旋转/黑胶样式：横向布局，左图盘右歌词 */
.lyrics-container.disc,
.lyrics-container.vinyl {
  flex-direction: row;
  align-items: center;
  gap: 56px;
  max-width: 1000px;
}

/* 经典样式：纵向布局，歌词占满宽度 */
.lyrics-container.plain {
  flex-direction: column;
  align-items: center;
  gap: 36px;
  max-width: 700px;
}
.side-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  flex-shrink: 0;
  width: 360px;
}
/* 封面容器：相对定位，圆形，用于放置LED环形频谱 */
.album-art-wrap {
  position: relative;
  width: 320px;
  height: 320px;
  border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.08);
  transition: width 0.4s ease, height 0.4s ease;
}
/* 开启频谱时容器缩小，给频谱留出空间 */
.album-art-wrap.with-spectrum {
  width: 220px;
  height: 220px;
}
.album-art {
  width: 320px;
  height: 320px;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: 0 12px 48px rgba(0,0,0,0.6);
  border: 4px solid rgba(255,255,255,0.12);
  position: relative;
  z-index: 1;
  transition: width 0.4s ease, height 0.4s ease;
}
/* 开启频谱时封面图片缩小 */
.album-art-wrap.with-spectrum .album-art {
  width: 220px;
  height: 220px;
}

/* LED环形频谱：绝对定位在封面外围，不遮挡封面，尺寸足够完整显示柱子 */
.ring-spectrum {
  position: absolute;
  top: -120px;
  left: -120px;
  width: calc(100% + 240px);
  height: calc(100% + 240px);
  pointer-events: none;
  z-index: 2;
}

/* 播放时频谱跟随封面一起旋转 */
.ring-spectrum.spinning {
  animation: album-spin 30s linear infinite;
}

/* 播放时封面旋转动画 */
.album-art.spinning,
.vinyl-disc.spinning {
  animation: album-spin 30s linear infinite;
}

/* 复古黑胶唱片容器：圆形裁切，旋转时随专辑盘动画 */
.vinyl-disc {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 12px 48px rgba(0,0,0,0.6);
  position: relative;
  z-index: 1;
}
.vinyl-disc.small {
  box-shadow: 0 8px 32px rgba(0,0,0,0.5);
}

@keyframes album-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.song-meta {
  text-align: center;
}
/* 经典样式：顶部横排歌曲信息（小方形封面，不旋转） */
.song-info {
  display: flex;
  align-items: center;
  gap: 20px;
}
.song-info-art {
  width: 100px;
  height: 100px;
  border-radius: 16px;
  object-fit: cover;
  box-shadow: 0 8px 32px rgba(0,0,0,0.5);
}
.song-meta-h { text-align: left; }
.song-meta-h .song-title,
.song-meta .song-title {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
}
.song-meta-h .song-artist,
.song-meta .song-artist {
  font-size: 14px;
  color: var(--text-secondary);
  margin-top: 6px;
}
.lyrics-scroll {
  flex: 1;
  min-width: 0;
  width: 100%;
  max-height: 68vh;
  overflow-y: auto;
  padding: 20px 0;
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 10%, #000 90%, transparent 100%);
}
.no-lyrics {
  text-align: center;
  color: var(--text-muted);
  font-size: 16px;
  padding: 60px 0;
}
.lyric-line {
  font-size: 18px;
  line-height: 2.2;
  color: var(--text-muted);
  text-align: center;
  transition: color 0.4s, font-size 0.4s, font-weight 0.4s;
  padding: 6px 0;
  cursor: pointer;
}
/* 上下各留半屏高度：首句/末句也能滚到正中间，不再贴顶/贴底 */
.lyric-spacer {
  height: 34vh;
}
.lyric-line.active {
  color: var(--text-primary);
  font-size: 24px;
  font-weight: 700;
}
.desktop-btn {
  position: fixed;
  bottom: 130px;
  left: 50%;
  transform: translateX(-50%);
  color: var(--text-muted);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--border-color);
  background: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  z-index: 2;
}
.desktop-btn:hover { color: var(--text-primary); border-color: var(--text-muted); }
.desktop-btn.active { color: var(--accent-light); border-color: var(--accent-light); }
.desktop-lyric-icon {
  font-size: 22px;
  font-weight: 900;
  font-family: "STKaiti", "KaiTi", "楷体", serif;
  letter-spacing: -1px;
  line-height: 1;
}
.close-btn {
  position: fixed;
  top: 24px;
  left: 24px;
  color: var(--text-secondary);
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s;
  z-index: 2;
}
.close-btn:hover { background: var(--bg-hover); color: var(--text-primary); }

/* 频谱：紧贴播放条上沿的顶层窄条，浮于歌词之上跳动，不遮文字 */
.lyrics-spectrum {
  position: fixed;
  left: 0;
  right: 0;
  bottom: var(--player-height);
  width: 100%;
  height: 90px;
  pointer-events: none;
  z-index: 3;
}

/* 播放器样式切换 + 频谱开关 */
.style-switch {
  position: fixed;
  top: 24px;
  right: 24px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  z-index: 2;
}

.style-switch button {
  font-size: 12px;
  padding: 6px 16px;
  border-radius: 999px;
  color: var(--text-muted);
  transition: all 0.2s;
}

.style-switch button.active { color: var(--text-primary); background: rgba(255,255,255,0.12); }

/* 频谱开关按钮分隔线 */
.switch-sep {
  width: 1px;
  height: 16px;
  background: var(--border-color);
  margin: 0 2px;
}

/* 频谱开关按钮：小图标样式 */
.spectrum-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px !important;
  height: 28px;
  padding: 0 !important;
  border-radius: 50% !important;
}
.spectrum-toggle.active {
  color: #fff;
  background: var(--accent);
}
.spectrum-toggle:not(.active) {
  color: var(--text-muted);
  background: transparent;
}
.spectrum-toggle:hover:not(.active) {
  color: var(--text-primary);
  background: var(--bg-hover);
}

/* 颜色选择按钮 */
.color-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px !important;
  height: 28px;
  padding: 0 !important;
  border-radius: 50% !important;
}
.color-btn.active {
  background: var(--bg-hover);
}
.color-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid rgba(255,255,255,0.3);
}
.color-dot.rainbow {
  background: linear-gradient(135deg, #22d3ee, #818cf8, #f472b6);
}
.color-dot.amber {
  background: linear-gradient(135deg, #fbbf24, #f59e0b, #d97706);
}
.color-btn.active .color-dot {
  border-color: #fff;
  box-shadow: 0 0 6px rgba(255,255,255,0.4);
}

/* 桌面下载按钮：与 style-switch 内其他按钮同风格 */
.dl-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px !important;
  height: 28px;
  padding: 0 !important;
  border-radius: 50% !important;
  color: var(--text-muted);
  transition: all 0.2s;
}
.dl-btn:hover:not(:disabled) { color: var(--text-primary); background: var(--bg-hover); }
.dl-btn:disabled { opacity: 0.35; cursor: not-allowed; }

/* 通用 spinner 旋转动画：桌面 + 手机端共用 */
.dl-spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255,255,255,0.2);
  border-top-color: var(--accent-light);
  border-radius: 50%;
  animation: dl-spin 0.7s linear infinite;
}
@keyframes dl-spin { to { transform: rotate(360deg); } }
.lyrics-scroll::-webkit-scrollbar { width: 4px; }
.lyrics-scroll::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 2px; }

/* 滑动切歌：相邻歌曲卡片 */
.card-incoming {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 56px;
  padding: 40px 32px;
  box-sizing: border-box;
  z-index: 3;
}
.card-incoming.plain {
  flex-direction: column;
  align-items: center;
  gap: 36px;
  max-width: 700px;
  margin: 0 auto;
}
.card-incoming.disc,
.card-incoming.vinyl {
  max-width: 1000px;
  margin: 0 auto;
}

/* 手机端播放器设置按钮（齿轮）：固定右上角，仅手机端显示 */
.mobile-settings-btn {
  display: none;
}

/* 手机端设置面板：半透明遮罩 + 底部弹出，避免遮挡歌词阅读区 */
.mobile-settings-mask {
  display: none;
}

/* 窄屏改为上下布局，圆盘缩小 */
@media (max-width: 768px) {
  .lyrics-container {
    flex-direction: column;
    gap: 24px;
    padding: 24px 16px;
  }
  .side-panel { width: 100%; }
  /* 卡片内边距与容器一致，交接帧内容位置对齐 */
  .card-incoming { padding: 24px 16px; }
  .album-art-wrap { width: 180px; height: 180px; border-radius: 50%; }
  .album-art-wrap.with-spectrum { width: 150px; height: 150px; }
  .album-art { width: 180px; height: 180px; }
  .album-art-wrap.with-spectrum .album-art { width: 150px; height: 150px; }
  .ring-spectrum {
    top: -60px;
    left: -60px;
    width: calc(100% + 120px);
    height: calc(100% + 120px);
  }
  .song-info-art { width: 80px; height: 80px; }
  .lyrics-scroll { max-height: 40vh; }
  .lyric-spacer { height: 20vh; }
}

/* 手机端（≤767px，避开 iPad 768px）：隐藏横排样式切换，改为齿轮设置按钮 + 底部弹出面板 */
@media (max-width: 767px) {
  .style-switch {
    display: none;
  }
  .mobile-settings-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    position: fixed;
    top: 12px;
    right: 12px;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    color: var(--text-secondary);
    z-index: 5;
  }
  .mobile-settings-mask {
    display: flex;
    align-items: center;
    justify-content: center;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    z-index: 300;
  }
  /* 手机端设置面板：毛玻璃质感 + 多层内阴影 + 顶部微光描边 */
  .mobile-settings-panel {
    width: min(340px, calc(100vw - 32px));
    padding: 16px;
    background: rgba(18, 18, 30, 0.82);
    backdrop-filter: blur(20px) saturate(1.3);
    -webkit-backdrop-filter: blur(20px) saturate(1.3);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-top-color: rgba(255, 255, 255, 0.14);
    border-radius: 16px;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.08),
      inset 0 0 0 0.5px rgba(255, 255, 255, 0.04),
      0 16px 48px rgba(0, 0, 0, 0.6);
    max-height: 80vh;
    overflow-y: auto;
  }
  .ms-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  .ms-title { font-size: 15px; font-weight: 600; color: var(--text-primary); }
  .ms-close {
    font-size: 13px;
    color: var(--text-muted);
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ms-close:hover { color: var(--text-primary); background: var(--bg-hover); }
  /* 设置项行：标签左对齐 + 控件右对齐 */
  .ms-group { margin-bottom: 14px; }
  .ms-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .ms-label {
    font-size: 12px;
    color: var(--text-muted);
    opacity: 0.7;
    flex-shrink: 0;
    letter-spacing: 0.02em;
  }
  /* 分段控制器：播放器样式 */
  .ms-segment {
    display: flex;
    gap: 0;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 10px;
    padding: 2px;
  }
  .ms-seg-btn {
    font-size: 12px;
    padding: 5px 14px;
    border-radius: 8px;
    color: var(--text-muted);
    transition: all 0.2s;
    line-height: 1.3;
  }
  .ms-seg-btn.active {
    color: var(--text-primary);
    background: linear-gradient(180deg, rgba(99, 102, 241, 0.32) 0%, rgba(99, 102, 241, 0.18) 100%);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.12),
      0 0 8px rgba(99, 102, 241, 0.15);
  }
  /* iOS 风格开关：封面频谱 */
  .ms-toggle {
    width: 44px;
    height: 26px;
    border-radius: 13px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.08);
    position: relative;
    flex-shrink: 0;
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .ms-toggle-thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--text-muted);
    position: absolute;
    top: 2px;
    left: 2px;
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  }
  .ms-toggle.active {
    background: var(--accent);
    border-color: var(--accent-light);
    box-shadow: 0 0 12px rgba(99, 102, 241, 0.4), 0 0 24px rgba(99, 102, 241, 0.15);
  }
  .ms-toggle.active .ms-toggle-thumb {
    transform: translateX(18px);
    background: #fff;
    box-shadow: 0 0 6px rgba(255, 255, 255, 0.3);
  }
  /* 紧凑胶囊组：频谱颜色 + 音质选择 */
  .ms-pills {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .ms-pill {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    padding: 4px 12px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.04);
    color: var(--text-muted);
    border: 1px solid rgba(255, 255, 255, 0.06);
    transition: all 0.2s;
    line-height: 1.3;
  }
  .ms-pill.active {
    color: var(--text-primary);
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.06) 100%);
    border-color: rgba(255, 255, 255, 0.15);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }
  .ms-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1.5px solid rgba(255, 255, 255, 0.25);
    flex-shrink: 0;
  }
  .ms-dot.rainbow { background: linear-gradient(135deg, #22d3ee, #818cf8, #f472b6); }
  .ms-dot.amber { background: linear-gradient(135deg, #fbbf24, #f59e0b, #d97706); }
  /* 分隔线 */
  .ms-divider {
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.08), transparent);
    margin: 4px 0 14px;
  }
  /* 下载：列表项样式 */
  .ms-download-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 4px 0;
    font-size: 13px;
    color: var(--text-secondary);
    transition: color 0.2s;
  }
  .ms-download-row:hover:not(:disabled) { color: var(--text-primary); }
  .ms-download-row:disabled { opacity: 0.4; cursor: not-allowed; }
  .ms-download-icon { flex-shrink: 0; opacity: 0.6; }
  .ms-download-label { flex: 1; }
  .ms-arrow {
    flex-shrink: 0;
    opacity: 0.35;
    transition: opacity 0.2s, transform 0.2s;
  }
  .ms-download-row:hover:not(:disabled) .ms-arrow {
    opacity: 0.6;
    transform: translateX(2px);
  }
  /* 面板淡入淡出 + 缩放弹出 */
  .fade-enter-active { transition: opacity 0.2s; }
  .fade-leave-active { transition: opacity 0.15s; }
  .fade-enter-from, .fade-leave-to { opacity: 0; }
  .fade-enter-active .mobile-settings-panel { animation: ms-pop-in 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
  .fade-leave-active .mobile-settings-panel { animation: ms-pop-out 0.15s ease-in; }
  @keyframes ms-pop-in {
    from { opacity: 0; transform: scale(0.95) translateY(8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  @keyframes ms-pop-out {
    from { opacity: 1; transform: scale(1); }
    to { opacity: 0; transform: scale(0.97); }
  }
}

/* ===== P2 歌词来源徽标 ===== */
.match-badge {
  display: inline-block;
  margin-top: 6px;
  padding: 2px 9px;
  border-radius: 10px;
  font-size: 11px;
  line-height: 1.5;
  letter-spacing: 0.2px;
}
.match-badge.embedded {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-muted);
}
.match-badge.high {
  background: rgba(255, 255, 255, 0.12);
  color: var(--text-secondary);
  cursor: pointer;
}
.match-badge.high:hover { background: rgba(255, 255, 255, 0.18); }
.match-badge.mid {
  background: rgba(255, 196, 0, 0.16);
  color: #ffc400;
  cursor: pointer;
}
.match-badge.mid:hover { background: rgba(255, 196, 0, 0.26); }

.no-lyrics .rematch-link {
  display: block;
  margin: 12px auto 0;
  padding: 6px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid var(--border-color);
  border-radius: 16px;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}
.no-lyrics .rematch-link:hover { background: rgba(255, 255, 255, 0.16); color: var(--text-primary); }

/* ===== P2 纠错面板 ===== */
.rematch-mask {
  position: fixed;
  inset: 0;
  z-index: 70;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
}
.rematch-panel {
  width: min(460px, 92vw);
  max-height: min(66vh, 560px);
  display: flex;
  flex-direction: column;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 14px 16px 12px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.4);
}
.rm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.rm-header-title { font-size: 15px; font-weight: 600; color: var(--text-primary); }
.rm-close {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 14px;
  cursor: pointer;
  padding: 4px 6px;
}
.rm-close:hover { color: var(--text-primary); }
.rm-current {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 8px;
  padding: 6px 10px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
}
.rm-list { overflow-y: auto; flex: 1; margin: 0 -6px; }
.rm-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 10px;
  cursor: pointer;
  position: relative; /* 平台标签绝对定位居中的定位参照 */
}
.rm-item:hover { background: rgba(255, 255, 255, 0.07); }
.rm-item.active { background: rgba(255, 255, 255, 0.09); outline: 1px solid var(--border-color); }
.rm-item.pending { opacity: 0.6; pointer-events: none; }
.rm-item-main { flex: 1; min-width: 0; }
.rm-item-title {
  font-size: 14px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rm-item-sub {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 候选行平台标签：绝对定位到行水平中心（不参与 flex 排布，左右留白对称），纯文字无底色 */
.rm-plat-tag {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  color: var(--text-muted);
  font-size: 10px;
  pointer-events: none; /* 不挡整行点击 */
}
.rm-item-score {
  font-size: 12px;
  color: var(--accent-light, #7ec8ff);
  flex-shrink: 0;
}
.rm-item-score.low { color: var(--text-muted); }
.rm-item-spin {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border: 2px solid rgba(255, 255, 255, 0.25);
  border-top-color: var(--text-primary);
  border-radius: 50%;
  animation: rm-spin 0.8s linear infinite;
}
@keyframes rm-spin { to { transform: rotate(360deg); } }
.rm-empty, .rm-loading {
  padding: 22px 0;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}
.rm-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border-color);
}
.rm-err { font-size: 12px; color: #ff7b7b; }
.rm-more {
  margin-left: auto;
  padding: 6px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}
.rm-more:hover:not(:disabled) { background: rgba(255, 255, 255, 0.16); color: var(--text-primary); }
.rm-more:disabled { opacity: 0.5; cursor: default; }
</style>
