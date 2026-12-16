<template>
  <div v-show="store.currentSong" class="player-bar" @click="onPlayerBarClick">
    <div class="progress-area" ref="progressRef" :class="{ dragging: isDragging }" @click="seekProgress" @mousedown.prevent="startDrag" @touchstart.prevent="startDragTouch">
      <span class="time">{{ formatTime(isDragging ? dragTime : store.currentTime) }}</span>
      <div class="progress-bar">
        <div class="progress-track">
          <div class="progress-fill" :class="{ 'no-transition': isDragging }" :style="{ width: displayPercent + '%' }"></div>
          <div class="progress-thumb" :style="{ left: displayPercent + '%' }"></div>
        </div>
      </div>
      <span class="time">{{ formatTime(durationSec) }}</span>
    </div>
    <div class="player-inner">
      <div class="player-left">
        <div v-if="store.currentSong" class="song-info">
          <div class="cover-wrap" @click="onCoverClick">
            <img :src="store.currentSong.cover || '/icons/qiqi.jpg'" :alt="store.currentSong.title" class="cover" @error="onImgError" />
            <canvas ref="miniSpecRef" class="mini-spectrum"></canvas>
            <div class="cover-expand">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
            </div>
          </div>
          <div class="text">
            <div class="title">{{ store.currentSong.title }}</div>
            <div class="artist" :title="store.currentSong.artist">{{ store.currentSong.artist }}</div>
          </div>
          <button class="fav-btn desktop-only" :class="favClass" @click="toggleFav"><span class="fav-heart"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span></button>
        </div>
        <div v-else class="song-info empty">
          <div class="text">
            <div class="title">未播放</div>
            <div class="artist">选择一首歌曲开始播放</div>
          </div>
        </div>
      </div>

      <div class="player-center">
        <div class="controls" @touchstart.passive="onControlsTouch">
          <button class="ctrl-btn" @click="store.togglePlayMode" :title="playModeText">
            <!-- 顺序播放：列表+播放箭头 -->
            <svg v-if="store.playMode === 'sequence'" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/>
              <polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>
            </svg>
            <!-- 单曲循环：圆形箭头+1 -->
            <svg v-else-if="store.playMode === 'loop'" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/>
              <polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>
              <text x="12" y="15" font-size="8" text-anchor="middle" fill="currentColor" stroke="none" font-weight="bold">1</text>
            </svg>
            <!-- 随机播放：交叉箭头 -->
            <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/>
              <polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/>
              <line x1="4" y1="4" x2="9" y2="9"/>
            </svg>
          </button>
          <button class="ctrl-btn" @click="store.playPrev"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg></button>
          <button class="ctrl-btn play-btn" @click="onPlayClick">
            <!-- 解析中/缓冲中显示旋转圈：转圈是否结束由 playing 事件决定，避免"先变播放态、后出声" -->
            <span v-if="resolving || (buffering && store.isPlaying)" class="loading-spinner"></span>
            <svg v-else-if="store.isPlaying" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
            <svg v-else viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <button class="ctrl-btn" @click="store.playNext"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg></button>
          <button class="ctrl-btn spectrum-btn" :class="{ active: showSpectrum }" @click="toggleSpectrum" title="频谱开关">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <rect x="4" y="14" width="3" height="6" rx="1"/>
              <rect x="9" y="10" width="3" height="10" rx="1"/>
              <rect x="14" y="6" width="3" height="14" rx="1"/>
              <rect x="19" y="2" width="3" height="18" rx="1"/>
            </svg>
          </button>
          <template v-if="showSpectrum">
            <button class="ctrl-btn style-btn" :class="{ active: spectrumStyle === 'waveform' }" @click="setSpectrumStyle('waveform')" title="波形频谱">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M2 12h2l2-6 3 12 3-8 2 4h2l2-2 2 4h2"/>
              </svg>
            </button>
            <button class="ctrl-btn style-btn" :class="{ active: spectrumStyle === 'circle' }" @click="setSpectrumStyle('circle')" title="环形频谱">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="8"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </button>
            <button class="ctrl-btn color-btn" :class="{ active: spectrumColor === 'rainbow' }" @click="setSpectrumColor('rainbow')" title="彩虹色">
              <span class="color-dot rainbow"></span>
            </button>
            <button class="ctrl-btn color-btn" :class="{ active: spectrumColor === 'amber' }" @click="setSpectrumColor('amber')" title="琥珀色">
              <span class="color-dot amber"></span>
            </button>
          </template>
          <button class="ctrl-btn playlist-toggle-btn" @click="store.togglePlaylist" :class="{ active: store.showPlaylist }">&#x2630;</button>
          <button class="fav-btn mobile-only" :class="favClass" @click="toggleFav"><span class="fav-heart"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span></button>
        </div>
      </div>

      <div class="player-right">
        <div class="quality-wrap desktop-only" ref="qualityWrap">
          <button class="ctrl-btn quality-btn" :class="{ boosted: quality !== 'standard' }" @click.stop="toggleQualityMenu" title="音质">{{ qualityLabel }} <span class="quality-caret">&#x25BE;</span></button>
          <transition name="fade">
            <div v-if="showQualityMenu" class="quality-menu">
              <div class="quality-menu-title">音质选择</div>
              <div v-for="o in menuOptions" :key="o.value" class="quality-option" :class="{ active: o.value === quality }" @click="setQuality(o.value)">
                <span class="quality-check">{{ o.value === quality ? '&#x2713;' : '' }}</span>
                {{ o.label }}
              </div>
            </div>
          </transition>
        </div>
        <button class="ctrl-btn lyrics-btn" :class="{ active: store.showLyricsPanel }" @click="store.showLyricsPanel = !store.showLyricsPanel" title="歌词面板">&#x1F3B5;</button>
        <button class="ctrl-btn desktop-lyrics-btn" :class="{ active: store.desktopLyrics }" @click="store.desktopLyrics = !store.desktopLyrics" title="桌面歌词">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M21 2H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h7v2H8v2h8v-2h-2v-2h7c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H3V4h18v12z"/></svg>
        </button>
        <button v-if="downloadUrl && !store.currentSong?.fromDownload" class="ctrl-btn download-btn desktop-only" :class="{ 'dl-active': isDownloading }" :disabled="isDownloading" :title="isDownloading ? dlBtnTitle : '下载歌曲'" @click="downloadSong">
          <svg v-if="!isDownloading" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span v-else-if="store.dlProgress >= 0" class="dl-progress-text">{{ store.dlProgress }}%</span>
          <span v-else-if="store.dlProgress === -2" class="dl-progress-text">{{ dlMbText }}</span>
          <span v-else class="dl-spinner-desktop"></span>
        </button>
        <button v-else-if="store.currentSong?.fromDownload" class="ctrl-btn download-btn desktop-only downloaded" title="本地歌曲">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </button>
        <div class="volume-wrap" ref="volumeWrapRef">
          <button class="ctrl-btn" @click.stop="toggleVolumePopup" @mouseenter="showVolumePopup = true">&#x1F50A;</button>
          <transition name="fade">
            <div v-if="showVolumePopup" class="volume-popup" @mouseenter="showVolumePopup = true" @mouseleave="showVolumePopup = false" @click.stop>
              <div class="volume-popup-track" ref="volumeRef" @mousedown.prevent="startVolumeDrag" @touchstart.prevent="startVolumeDragTouch">
                <div class="volume-popup-fill" :style="{ height: store.volume * 100 + '%' }"></div>
                <div class="volume-popup-thumb" :style="{ bottom: store.volume * 100 + '%' }"></div>
              </div>
            </div>
          </transition>
        </div>
      </div>
    </div>

    <transition name="slide-up">
      <div v-if="store.showLyricsPanel" class="lyrics-panel" :class="{ 'no-lyrics': !parsedLyrics.length }" ref="lyricsRef">
        <div v-if="parsedLyrics.length" class="lyrics-content">
          <div v-for="(line, i) in parsedLyrics" :key="i"
            class="lyric-line"
            :class="{ active: store.currentLyricIndex === i }"
            :ref="el => { if (i === store.currentLyricIndex) lyricActiveEl = el }"
            @click="seekTo(line.time)">
            {{ line.text }}
          </div>
        </div>
        <!-- 无歌词：给一个跳歌词页手动匹配的入口 -->
        <div v-else class="lyrics-empty">
          <span>暂无歌词</span>
          <button class="lyrics-empty-btn" @click.stop="goLyricsMatch">匹配歌词</button>
        </div>
      </div>
    </transition>

    <transition name="slide-up">
      <Playlist v-if="store.showPlaylist" />
    </transition>

    <!-- 频谱可视化：根据样式切换波形或环形 -->
    <transition name="fade">
      <div v-if="store.currentSong && showSpectrum" class="spectrum-overlay" :class="'style-' + spectrumStyle">
        <!-- 波形线条频谱 -->
        <AudioVisualizer
          v-if="spectrumStyle === 'waveform'"
          :is-playing="store.isPlaying"
          spectrum-style="waveform"
          :bar-count="120"
          :colors="COLOR_PRESETS[spectrumColor]"
          :glow="true"
          :line-width="2"
          :taper="0.85"
        />
        <!-- 环形LED频谱 -->
        <AudioVisualizer
          v-else
          :is-playing="store.isPlaying"
          spectrum-style="circle"
          :bar-count="72"
          :colors="COLOR_PRESETS[spectrumColor]"
          :glow="true"
          :mirror="true"
          :segments="10"
          :gap-ratio="0.35"
        />
      </div>
    </transition>

    <transition name="fade">
      <div v-if="playFailedToast" class="vip-toast failed-toast">{{ playFailedText }}</div>
    </transition>
    <transition name="fade">
      <div v-if="vipBlockedToast" class="vip-toast blocked-toast" @click="goHutaoSearch">VIP资源无法播放，点击封面尝试胡桃搜索~~~</div>
    </transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayerStore } from '../stores/player'
import { getFavorites, addFavorite, removeFavorite, getDownloadBlob, updateDownloadLyrics, updateDownloadCover } from '../utils/storage'
import { getSongUrl, getLyrics, matchLyrics, thirdPartySearch } from '../services/api'
import { toAbsolute } from '../services/api'
import { initAudioGraph, enableSpectrumGraph, setGraphVolume, resumeAudio, setSpectrumActive, registerCanvas, isGraphActive } from '../utils/spectrum'
import { downloadSong as saveSong, fetchCoverBlob } from '../utils/download'
import { MediaSession } from '@capgo/capacitor-media-session'
import { Capacitor } from '@capacitor/core'
import Playlist from './Playlist.vue'
import AudioVisualizer from './AudioVisualizer.vue'

const store = usePlayerStore()
const router = useRouter()
const progressRef = ref(null)
const volumeRef = ref(null)
const lyricsRef = ref(null)
const lyricActiveEl = ref(null)
const miniSpecRef = ref(null)
const isFav = ref(false)
const anim = ref('')
// 拖动时的进度百分比（独立于 store.currentTime，避免 timeupdate 覆盖拖动位置）
const dragPercent = ref(0)
// 播放条LED频谱开关，持久化到 localStorage
const showSpectrum = ref(localStorage.getItem('playerSpectrum') === 'on')
// 播放条频谱颜色，持久化到 localStorage
const spectrumColor = ref(localStorage.getItem('playerSpectrumColor') || 'rainbow')
// 播放条频谱样式：waveform=波形线条，circle=环形LED，持久化到 localStorage
const spectrumStyle = ref(localStorage.getItem('playerSpectrumStyle') || 'waveform')
// 颜色配置映射
const COLOR_PRESETS = {
  rainbow: ['#22d3ee', '#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb923c'],
  amber: ['#fbbf24', '#f59e0b', '#d97706', '#b45309', '#f97316', '#fb923c']
}

// 切换并保存播放条频谱开关状态
function toggleSpectrum() {
  showSpectrum.value = !showSpectrum.value
  localStorage.setItem('playerSpectrum', showSpectrum.value ? 'on' : 'off')
  // 开启频谱时若图尚未接入，在此点击手势内尝试激活（手势内创建 AudioContext 才不会被挂起）
  if (showSpectrum.value && !graphEnabled) {
    const graph = enableSpectrumGraph()
    if (graph) {
      graphEnabled = true
      if (audio) audio.volume = 1
      setGraphVolume(store.volume)
    }
  }
}

// 切换并保存播放条频谱颜色
function setSpectrumColor(color) {
  spectrumColor.value = color
  localStorage.setItem('playerSpectrumColor', color)
}

// 切换并保存播放条频谱样式
function setSpectrumStyle(style) {
  spectrumStyle.value = style
  localStorage.setItem('playerSpectrumStyle', style)
}
let animTimer = null
const isDragging = ref(false)

const favClass = computed(() => {
  const c = { favorited: isFav.value }
  if (anim.value) c[anim.value] = true
  return c
})

// 音质档位：统一使用 store 中的偏好（与歌词页共享），不再各自读 localStorage
const quality = computed({
  get: () => store.playQuality,
  set: v => store.setPlayQuality(v)
})
// 当前歌曲实际可用的音质档位（播放时探测得到），用于选择最佳音质
const availableQualities = ref(['standard'])
// 音质选项和菜单状态
const qualityOptions = [
  { value: 'standard', label: '标准' },
  { value: 'high', label: '高音质' },
  { value: 'lossless', label: '无损' }
]
const showQualityMenu = ref(false)
const qualityWrap = ref(null)
const downloadUrl = ref('')
// 下载中状态：防重复点击 + 显示 loading
const isDownloading = ref(false)

const qualityLabel = computed(() => {
  const o = qualityOptions.find(o => o.value === quality.value)
  return o ? o.label : '标准'
})

const menuOptions = computed(() => {
  return qualityOptions.filter(o => availableQualities.value.includes(o.value))
})

function toggleQualityMenu() {
  showQualityMenu.value = !showQualityMenu.value
}

// 音质切换：保存偏好，立即切换当前播放
async function setQuality(q) {
  showQualityMenu.value = false
  if (q === quality.value) return
  quality.value = q
  // 通知 PlayerBar 立即切换音质（store 已负责写 localStorage）
  store.touchQualitySwitch()
}

// 下载进度展示：有总长度显示百分比，无总长度显示已下载 MB；转圈表示原生端/尚未开始
const dlMbText = computed(() => (store.dlProgressLoaded / 1048576).toFixed(1) + 'MB')
const dlBtnTitle = computed(() => {
  if (store.dlProgress >= 0) return `下载中 ${store.dlProgress}%`
  if (store.dlProgress === -2) return `下载中 ${dlMbText.value}`
  return '下载中...'
})

// 下载歌曲：加锁防重复点击，完成后解锁
// 音频抓取 / 入库「我的下载」/ 本地落盘统一封装在 downloadSong 内
async function downloadSong() {
  if (!store.currentSong || isDownloading.value) return
  const url = downloadUrl.value
  if (!url) return
  isDownloading.value = true
  try {
    await saveSong(url, store.currentSong)
  } catch (e) {
    console.error('[下载] 失败:', e)
  } finally {
    setTimeout(() => { isDownloading.value = false }, 1500)
  }
}

// 音量弹出面板
const showVolumePopup = ref(false)
const volumeWrapRef = ref(null)

function toggleVolumePopup() {
  showVolumePopup.value = !showVolumePopup.value
}

// 点击外部时关闭菜单
function onDocClick(e) {
  if (qualityWrap.value && !qualityWrap.value.contains(e.target)) showQualityMenu.value = false
  if (volumeWrapRef.value && !volumeWrapRef.value.contains(e.target)) showVolumePopup.value = false
}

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

// 点击封面：先关闭播放列表，再打开歌词界面
function onCoverClick() {
  // VIP 封锁时点击封面直接跳转胡桃搜页面搜索当前歌曲
  if (vipBlockedToast.value) {
    goHutaoSearch()
    return
  }
  if (store.showPlaylist) {
    store.closePlaylist()
  }
  goLyrics()
}

// 跳转胡桃搜页面，携带当前歌曲名作为关键词
function goHutaoSearch() {
  const song = store.currentSong
  if (!song) return
  vipBlockedToast.value = false
  if (vipBlockedTimer) { clearTimeout(vipBlockedTimer); vipBlockedTimer = null }
  router.push({ path: '/search', query: { q: song.title, thirdparty: '1' } })
}

// 点击播放条区域：如果点击的不是播放列表内部或播放列表按钮，关闭播放列表
function onPlayerBarClick(e) {
  if (!store.showPlaylist) return
  // 检查点击目标是否在播放列表内部
  const playlistEl = document.querySelector('.playlist-panel')
  if (playlistEl && playlistEl.contains(e.target)) return
  // 检查点击目标是否是播放列表按钮（包含 ☰ 图标的按钮）
  if (e.target.closest('.playlist-toggle-btn')) return
  // 点击的是播放列表外部，关闭播放列表
  store.closePlaylist()
}

function goLyrics() {
  if (router.currentRoute.value.path === '/lyrics') {
    router.back()
  } else {
    router.push('/lyrics')
  }
}

// 无歌词时从面板去歌词页匹配：总是跳过去（已在歌词页则只收起面板）
function goLyricsMatch() {
  store.showLyricsPanel = false
  if (router.currentRoute.value.path !== '/lyrics') {
    router.push('/lyrics')
  }
}

// VIP 歌处理方式（写死在源码，仅开发者/作者改这一行切换；不读 localStorage、控制台改不了）：
// true  = 手动模式：弹提示条"VIP资源无法播放，点击封面尝试胡桃搜索~~~"，等用户点封面去胡桃搜
// false = 自动模式：后台第三方搜索可播放源，搜到第一首直接播放
const VIP_MANUAL_SEARCH = false

// VIP 兜底（手动模式，或自动搜索没搜到）：提示条 + 5 秒后自动跳下一首
function showVipBlocked() {
  vipBlockedToast.value = true
  store.isPlaying = false
  store.pendingUserPlay = false
  if (vipBlockedTimer) clearTimeout(vipBlockedTimer)
  vipBlockedTimer = setTimeout(() => {
    vipBlockedToast.value = false
    if (store.currentSong) store.playNext()
  }, 5000)
}

// 自动模式：第三方搜第一首可播放源；搜不到返回 null，超时返回 RESOLVE_TIMED_OUT
// 搜索同样限制 10 秒：超时单独走"解析失败"提示，不再按 VIP 资源缺失处理
async function searchVipPlayable(song) {
  try {
    const data = await resolveWithTimeout(
      thirdPartySearch(song.title, song.platform, RESOLVE_TIMEOUT)
    )
    if (data === RESOLVE_TIMED_OUT) return RESOLVE_TIMED_OUT
    return data?.songs?.[0] || null
  } catch {
    return null
  }
}

function seekTo(time) {
  store.seekTime = time
}

const durationSec = computed(() => {
  if (!store.currentSong) return 0
  const parts = store.currentSong.duration.split(':')
  return parseInt(parts[0]) * 60 + parseInt(parts[1])
})

const progressPercent = computed(() => {
  if (durationSec.value === 0) return 0
  return (store.currentTime / durationSec.value) * 100
})

// 进度条显示值：拖动时用 dragPercent，否则用 progressPercent
const displayPercent = computed(() => isDragging.value ? dragPercent.value : progressPercent.value)
// 拖动期间的播放时间（由 dragPercent 计算，不触发 store 重渲染）
const dragTime = computed(() => (dragPercent.value / 100) * durationSec.value)

const playModeText = computed(() => {
  switch (store.playMode) {
    case 'sequence': return '顺序播放'
    case 'loop': return '单曲循环'
    case 'random': return '随机播放'
    default: return ''
  }
})

// 取不到播放地址时的提示文案：普通失败与解析超时分开措辞
const PLAY_FAILED_TEXT = '胡桃暂时无法获取该歌曲，2秒后自动跳过'
const RESOLVE_FAILED_TEXT = '解析失败，2秒后自动跳过'
const playFailedToast = ref(false)
const playFailedText = ref(PLAY_FAILED_TEXT)
const vipBlockedToast = ref(false)
let playFailedTimer = null
let vipBlockedTimer = null
let audio = null
// 系统打断（其他App抢占音频焦点）导致的暂停标记：回到前台时据此自动恢复播放
let externallyPaused = false
let unregisterMiniSpec = null
// 下载歌曲的 Blob URL（播放时创建，切歌时释放）
let currentBlobUrl = null

// 直链解析进行中标记：点播到开播之间为 true，播放按钮显示旋转圈反馈
const resolving = ref(false)
// 缓冲中标记：已起播但数据没跟上（waiting 事件），用于播放中继续显示转圈
const buffering = ref(false)

// 播放确认看门狗：play() 已发起但迟迟没有 playing 事件时（上游卡住/解码失败），
// 6 秒后解除转圈，交给错误/重试逻辑处理，避免转圈无限转
let playConfirmTimer = null
function armPlayConfirm() {
  clearTimeout(playConfirmTimer)
  const songId = store.currentSong?.id
  playConfirmTimer = setTimeout(() => {
    // 期间已切歌就放过：不能把新歌的加载态清掉
    if (store.currentSong?.id === songId) resolving.value = false
  }, 6000)
}

// 播放地址解析硬超时：10 秒内没拿到地址就按解析失败处理，不再等 apiFetch 的 30 秒上限，
// 也不做二次重试，避免转圈一直拖到二十多秒
const RESOLVE_TIMEOUT = 10000
const RESOLVE_TIMED_OUT = Symbol('resolve-timeout')
function resolveWithTimeout(promise, ms = RESOLVE_TIMEOUT) {
  let timer = null
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => resolve(RESOLVE_TIMED_OUT), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

// P0 兜底：按当前音质解析地址；无损/高音质拿不到时自动改用标准音质再试一次。
// 背景：非标准音质的链路要先走完各平台的"无损不可用"分支才回退标准，
// 经常超过单次 10 秒；前端这时已经判失败，用户只能手动切标准才能继续播。
// 返回 { url, quality, timedOut }：quality 是实际成功的档位，调用方据此把偏好降到可用档位；
// timedOut 表示超时失败（与"上游秒回无地址"区分，决定提示文案）
async function resolveUrlWithStandardFallback(song, q, refresh = false) {
  const result = await resolveWithTimeout(getSongUrl(song, q, false, refresh))
  let url = result === RESOLVE_TIMED_OUT ? null : result
  let actual = q
  let timedOut = result === RESOLVE_TIMED_OUT
  if (!url && q !== 'standard') {
    const fb = await resolveWithTimeout(getSongUrl(song, 'standard', false, refresh))
    if (fb === RESOLVE_TIMED_OUT) timedOut = true
    else if (fb) {
      url = fb
      actual = 'standard'
    }
  }
  return { url, quality: actual, timedOut }
}

// 自动降级：把音质偏好切到实际能播的档位并持久化（store 会同步歌词页与 localStorage）。
// 刻意不调用 touchQualitySwitch()：那会触发重新解析并替换 audio.src，
// 把刚刚拿到的地址又打断一次；这里只更新偏好，下一首开始按新档位解析。
function applyQualityFallback(q) {
  if (!q || q === quality.value) return
  quality.value = q
  // 兜底把实际成功的档位补进菜单，避免探测结果还没回来时菜单里没有当前选中项
  if (!availableQualities.value.includes(q)) {
    availableQualities.value = [...availableQualities.value, q]
  }
}

// 安全播放：包装 audio.play() 的 Promise，失败时自动回退 isPlaying 状态，
// 避免状态显示"播放中"但实际无声的卡死问题。
// 注意：play() 的 Promise 只保证 paused 变 false，不保证已经解码出声；
// 因此这里不直接标记 isPlaying/resolving，真正的"播放中"由 playing 事件落定
async function safePlay() {
  if (!audio || !audio.src) return false
  try {
    await audio.play()
    store.pendingUserPlay = false
    armPlayConfirm()
    return true
  } catch {
    clearTimeout(playConfirmTimer)
    resolving.value = false
    buffering.value = false
    store.isPlaying = false
    store.pendingUserPlay = false
    return false
  }
}

// 用户主动播放意图标记已移至 store.pendingUserPlay，
// playAll/playNext 等直接设置，currentSong watcher 据此决定是否自动播放

// 播放按钮点击：解析期间忽略重复点击，避免对旧音频源误操作
function onPlayClick() {
  if (resolving.value) return
  store.togglePlay()
}

// 手机端触摸按钮后强制清除 :active 卡住状态
// 原理：touchstart 时加 .btn-touch 类用 !important 覆盖 :active 的 transform，
// touchend/touchcancel 后延迟清除类，期间 DOM 更新丢失 touchend 也不影响
function onControlsTouch(e) {
  const btn = e.target.closest('.ctrl-btn')
  if (!btn) return
  btn.classList.add('btn-touch')
  const clear = () => {
    btn.classList.remove('btn-touch')
    btn.removeEventListener('touchend', clear)
    btn.removeEventListener('touchcancel', clear)
  }
  btn.addEventListener('touchend', clear, { once: true })
  btn.addEventListener('touchcancel', clear, { once: true })
  // 兜底：touchend 丢失时 200ms 后强制清除
  setTimeout(clear, 200)
}

// ===== 播放中断自愈 =====
// 各平台 CDN 签发的都是短时效直链（酷狗路径里带分钟级时间戳、酷我地址里编码了签发时刻），
// 长歌播到中途、或 WebView 缓冲耗尽后要再发 Range 请求时，上游可能已经不认这条地址了。
// 服务端音频缓存能覆盖"地址仍有效"的重连续传，覆盖不到"地址已过期"——
// 那种情况只能在前端重新解析一条新地址，seek 回断点接着播，否则就是反复失败的一顿一顿。
const HEAL_MAX_ATTEMPTS = 3        // 单曲最多自愈几次：地址持续失效时不能无限重试打爆服务端
const HEAL_MIN_INTERVAL = 3000     // 两次自愈最短间隔，防止 error/stalled 事件风暴连续触发
const HEAL_STALL_MS = 5000         // 停滞多久才算真卡死；CDN 抖半秒就换地址反而打断播放
let healAttempts = 0
let healLastAt = 0
let healStallTimer = null
let healQueueTimer = null
let healResetTimer = null
let healExhausted = false
// error 事件里先抓一次播放位置：部分 WebView 在报错时会先把 currentTime 归零，
// 等到自愈真正读取时已经拿不到断点了
let healResumeAt = 0
const healing = ref(false)

// 拿不到真实音频时：先重新解析一次，仍失败再跳下一首
let audioRetryCount = 0
function showPlayFailed(reason = '') {
  if (playFailedTimer) clearTimeout(playFailedTimer)
  const song = store.currentSong
  // 解析超时不再重试：已经等满 10 秒，再试一次会把转圈拖到 20 秒以上；
  // 其余失败（上游秒回 null、音频元素报错）仍保留一次快速重试
  // 首次失败：重新调用 getSongUrl 解析（修复胡桃搜歌曲从收藏播放间歇性失败）
  // 旧逻辑只 audio.load() 重试，但 getSongUrl 返回 null 时 audio.src 从未设置，重试无效
  if (reason !== 'timeout' && audioRetryCount < 1 && song) {
    audioRetryCount++
    resolving.value = true
    playFailedTimer = setTimeout(async () => {
      // 切歌守卫：重试期间用户已切歌则放弃本轮
      if (store.currentSong?.id !== song.id) { resolving.value = false; return }
      // 重试必须带 refresh：缓存里那条地址很可能已经过期（第三方中转地址带签名时限），
      // 不跳过缓存就等于拿同一条死链再试一次，必然再失败；
      // helper 同时会在非标准音质失败时补一次标准音质
      const retryResolved = await resolveUrlWithStandardFallback(song, quality.value, true)
      if (store.currentSong?.id !== song.id) { resolving.value = false; return }
      const retryUrl = retryResolved.url
      if (retryUrl) {
        if (retryResolved.quality !== quality.value) applyQualityFallback(retryResolved.quality)
        audio.src = retryUrl
        downloadUrl.value = retryUrl
        // 转圈不在这里解除：由 playing 事件结束（见 initAudio 的 playing 监听）
        const playOk = await safePlay()
        // 拿到地址 ≠ 能播：新地址也可能立刻失效（403/410），
        // 只判断"拿到地址"会停在"有播放态、没声音"的状态，必须看数据是否真的来了
        if (playOk && await waitPlaybackAlive(5000) && store.isPlaying) {
          prefetchNextUrl()
          return
        }
        resolving.value = false
      }
      // 重试仍失败（或新地址同样播不出来），跳下一首
      resolving.value = false
      audioRetryCount = 0
      playFailedText.value = retryResolved.timedOut ? RESOLVE_FAILED_TEXT : PLAY_FAILED_TEXT
      playFailedToast.value = true
      playFailedTimer = setTimeout(() => {
        playFailedToast.value = false
        if (store.currentSong) store.playNext()
      }, 2000)
    }, 1500)
    return
  }
  audioRetryCount = 0
  store.isPlaying = false
  resolving.value = false
  playFailedText.value = reason === 'timeout' ? RESOLVE_FAILED_TEXT : PLAY_FAILED_TEXT
  playFailedToast.value = true
  playFailedTimer = setTimeout(() => {
    playFailedToast.value = false
    if (store.currentSong) store.playNext()
  }, 2000)
}

// 切歌时清空自愈额度：换一首歌就该重新给满机会
function resetHealState() {
  clearTimeout(healStallTimer)
  clearTimeout(healQueueTimer)
  clearTimeout(healResetTimer)
  healStallTimer = null
  healQueueTimer = null
  healResetTimer = null
  healAttempts = 0
  healLastAt = 0
  healExhausted = false
  healResumeAt = 0
  healing.value = false
}

// 自愈成功后给一次"额度恢复"：长歌可能反复跨过地址有效期，需要新的机会；
// 但不能立刻清零，否则"卡顿→自愈→立刻又卡"会变成无限自愈
function scheduleHealReset() {
  clearTimeout(healResetTimer)
  healResetTimer = setTimeout(() => {
    healResetTimer = null
    healAttempts = 0
    healLastAt = 0
  }, 60000)
}

// 换地址后要等元数据就绪才能 seek：HAVE_NOTHING 阶段设 currentTime 会被直接忽略，
// 表现成"自愈成功却回到开头"。往回留 1 秒重叠，避开断点处可能的坏帧
function seekAfterSwap(target) {
  const songId = store.currentSong?.id
  let applied = false
  const apply = () => {
    if (applied) return
    applied = true
    clearTimeout(guard)
    if (audio) audio.removeEventListener('loadedmetadata', apply)
    if (!audio || store.currentSong?.id !== songId) return
    try {
      const safe = Math.max(0, target - 1)
      if (safe > 0 && safe < (audio.duration || Infinity)) audio.currentTime = safe
    } catch { /* seek 失败就从头播，不阻断恢复 */ }
  }
  const guard = setTimeout(apply, 4000)
  if (audio) audio.addEventListener('loadedmetadata', apply)
}

// 排队执行自愈：间隔不够就等一会，避免连续失败把服务端打成连击
function scheduleHeal(trigger) {
  if (!audio || !store.currentSong || !store.isPlaying) return
  if (store.currentSong.fromDownload) return
  // 各入口统一补记断点（error 里已记过、且可能更早更准，这里只补漏）
  if (audio.currentTime > 0) healResumeAt = audio.currentTime
  clearTimeout(healQueueTimer)
  const wait = Math.max(0, HEAL_MIN_INTERVAL - (Date.now() - healLastAt))
  healQueueTimer = setTimeout(() => {
    healQueueTimer = null
    maybeHeal(trigger)
  }, wait)
}

// 换源后确认"数据真的能来"：play() 的 Promise 只代表开始尝试播放，
// 新地址若同样失效（403/410），play() 照样 resolve，只看它会把失败误判成成功，
// 之后 error 又被 healing 守卫吃掉，最终表现为无声卡死
function waitPlaybackAlive(ms) {
  return new Promise(resolve => {
    if (!audio) return resolve(false)
    if (audio.readyState >= 3 && !audio.paused) return resolve(true)
    let settled = false
    const cleanup = () => {
      clearTimeout(timer)
      if (audio) {
        audio.removeEventListener('canplay', onReady)
        audio.removeEventListener('playing', onReady)
        audio.removeEventListener('error', onErr)
      }
    }
    const finish = (v) => { if (settled) return; settled = true; cleanup(); resolve(v) }
    const onReady = () => finish(true)
    const onErr = () => finish(false)
    const timer = setTimeout(() => finish(false), ms)
    audio.addEventListener('canplay', onReady)
    audio.addEventListener('playing', onReady)
    audio.addEventListener('error', onErr)
  })
}

// 真正的自愈：重新解析地址 → 换源 → seek 回断点 → 继续播
// 返回 true 表示新地址确实能出数据（能否出声由 playing 事件落定）
async function maybeHeal(trigger) {
  const song = store.currentSong
  if (!audio || !song) return false
  if (healing.value) return false          // 已有自愈在跑，别叠加
  if (!store.isPlaying) return false       // 用户已暂停/已切歌，不该被"救"回来
  if (resolving.value) return false        // 正在解析地址，让主流程自己完成
  if (song.fromDownload) return false      // 本地 Blob 播放，与地址时效无关
  if (healExhausted) return false
  if (healAttempts >= HEAL_MAX_ATTEMPTS) {
    // 额度用尽：交回原有失败流程（提示 + 2 秒后跳下一首），不能一直卡在无声状态
    healExhausted = true
    healing.value = false
    buffering.value = false
    showPlayFailed()
    return false
  }

  healing.value = true
  healAttempts++
  healLastAt = Date.now()
  const resumeAt = healResumeAt || audio.currentTime || 0
  healResumeAt = 0
  buffering.value = true
  console.log(`[Player] 播放中断自愈 #${healAttempts}（${trigger}）@ ${resumeAt.toFixed(1)}s`)

  let ok = false
  try {
    // 必须带 refresh：缓存里那条地址很可能正是刚失效的那条，不刷新等于拿死链再试一次；
    // helper 在非标准音质失败时补一次标准音质，避免无损地址过期后一直救不回来
    const res = await resolveUrlWithStandardFallback(song, quality.value, true)
    if (store.currentSong?.id !== song.id) return false
    if (!store.isPlaying) return false     // 解析期间用户按了暂停
    const url = res.url
    if (!url) return false
    if (res.quality !== quality.value) applyQualityFallback(res.quality)
    // APK 里代理地址是相对路径，必须转绝对，否则 WebView 无法加载
    const abs = toAbsolute(url)
    audio.src = abs
    downloadUrl.value = abs
    if (resumeAt > 0.5) seekAfterSwap(resumeAt)
    // 这里不用 safePlay：它在失败时会把 store.isPlaying 置 false，
    // 而"自愈失败"不等于"用户不想听了"，状态被篡改后失败分支会误判成用户已暂停，直接静默卡死
    try { await audio.play() } catch { /* 成败交由下面的存活探测判定 */ }
    // 等到真的能出数据才算救回来；只看 play() 结果会把"新地址也失效"当成成功
    ok = (await waitPlaybackAlive(5000)) && store.isPlaying
  } catch {
    ok = false
  } finally {
    healing.value = false
    if (ok) {
      scheduleHealReset()
    } else {
      buffering.value = false
      // 换源过程中触发的 error 会被 healing 守卫吃掉，失败后不会再有事件推动流程，
      // 必须自己安排下一轮：还有额度就隔一会儿重试，额度用尽则交回原流程跳下一首。
      // 少了这段会出现"自愈失败后静默卡住、不重试也不跳歌"（实测暴露的问题）
      if (store.isPlaying && store.currentSong?.id === song.id) {
        if (healAttempts < HEAL_MAX_ATTEMPTS) {
          scheduleHeal('retry')
        } else {
          healExhausted = true
          showPlayFailed()
        }
      }
    }
  }
  return ok
}

// 停滞观察：stalled（网络断供）与 waiting（缓冲欠载）都先等 HEAL_STALL_MS，
// 期间若恢复播放就作废，避免把正常缓冲误判成故障
function watchStall() {
  if (!audio || audio.paused || !store.isPlaying) return
  clearTimeout(healStallTimer)
  healStallTimer = setTimeout(() => {
    healStallTimer = null
    if (!audio || audio.paused || !store.isPlaying) return
    // readyState >= HAVE_FUTURE_DATA 说明数据还够播，只是网络层空闲，不必救
    if (audio.readyState >= 3) return
    scheduleHeal('stall')
  }, HEAL_STALL_MS)
}

function initAudio() {
  audio = new Audio()
  // 显式声明自动预加载：部分浏览器默认策略偏保守（只取元数据），
  // 会导致拿到直链后还要额外往返才能起播，明确 auto 让浏览器提前缓冲
  audio.preload = 'auto'
  // 默认不接管 Web Audio：先按原生 audio 直出（audio.volume 控音量），保证一定有声音。
  // 仅当用户开启频谱且首次手势成功激活图时才切换为 GainNode 控音（见 onFirstGesture / enableSpectrumGraph）
  initAudioGraph(audio)
  audio.volume = store.volume
  setGraphVolume(store.volume)
  setSpectrumActive(store.isPlaying)
  audio.addEventListener('timeupdate', updateLyrics)
  // 定时同步播放进度到原生 MediaSession（锁屏进度条），节流到每秒一次减少 bridge 调用
  let lastPosSync = 0
  audio.addEventListener('timeupdate', () => {
    if (!Capacitor.isNativePlatform() || !audio) return
    const now = Date.now()
    if (now - lastPosSync < 1000) return
    lastPosSync = now
    MediaSession.setPositionState({
      duration: audio.duration || 0,
      position: audio.currentTime || 0,
      playbackRate: audio.playbackRate || 1
    }).catch(() => {})
  })
  audio.addEventListener('ended', onEnded)
  // 外部打断同步：其他App播放声音时系统会直接暂停 audio，不回写 isPlaying 的话
  // 播放条按钮与锁屏/通知栏媒体栏会一直停在"播放中"（两者都读 store.isPlaying）
  audio.addEventListener('pause', () => {
    buffering.value = false
    clearTimeout(healStallTimer)
    healStallTimer = null
    // 延后一拍再判断：换源/主动切歌会先 pause 再 play，这种瞬时状态不纠正
    setTimeout(() => {
      // 自愈换源必然经历一次 paused，不能当成交互打断，否则会把 isPlaying 置 false
      // 导致自愈流程后面那句"用户已暂停就直接放弃"误判（自愈自我中断）
      if (healing.value) return
      if (!audio || audio.ended || !audio.paused || resolving.value) return
      // 用户主动暂停时 isPlaying 已是 false，不会误标成"被打断"
      if (store.isPlaying) {
        store.isPlaying = false
        externallyPaused = true
      }
    }, 200)
  })
  audio.addEventListener('play', () => {
    externallyPaused = false
    store.pendingUserPlay = false
    // 此处不置 isPlaying：play 事件只代表"开始尝试播放"，真正出声要等 playing 事件
  })
  // 真正出声（数据足够 + 解码器就绪）：此刻才确认"播放中"并结束转圈，
  // 避免 play() Promise 提前 resolve 导致的"先变播放态、还要等一段才有声音"
  audio.addEventListener('playing', () => {
    clearTimeout(playConfirmTimer)
    // 真正出声说明停滞已解除：作废挂起的自愈判定，避免晚一步把正在播的音频换掉
    clearTimeout(healStallTimer)
    healStallTimer = null
    externallyPaused = false
    resolving.value = false
    buffering.value = false
    if (!store.isPlaying) store.isPlaying = true
  })
  // 缓冲等待：已在播放但数据没跟上，继续显示转圈，而不是让进度条卡在半路
  audio.addEventListener('waiting', () => {
    if (audio && !audio.paused) buffering.value = true
    watchStall()
  })
  // 网络断供：浏览器尝试取媒体数据却长时间没到。与 waiting 一起纳入停滞观察
  audio.addEventListener('stalled', () => {
    if (audio && !audio.paused) buffering.value = true
    watchStall()
  })
  audio.addEventListener('canplay', () => {
    clearTimeout(healStallTimer)
    healStallTimer = null
    buffering.value = false
  })
  audio.addEventListener('loadedmetadata', () => {
    store.duration = audio.duration
  })
  // 音频加载/解码失败：优先尝试换新地址接续（地址过期是常态），救不回来才放弃
  audio.addEventListener('error', () => {
    if (!store.currentSong) return
    clearTimeout(playConfirmTimer)
    clearTimeout(healStallTimer)
    healStallTimer = null
    // 趁 currentTime 还有效先记下断点，供自愈时 seek 回去
    if (audio && audio.currentTime > 0) healResumeAt = audio.currentTime
    // 自愈流程自己换源时也会触发 error，交给它处理，避免重复触发
    if (healing.value) return
    // 播放中途掉流：缓存里那条地址多半已经过期，先重新解析一条再 seek 回原进度
    if (store.isPlaying && !resolving.value && !store.currentSong.fromDownload && !healExhausted) {
      buffering.value = true
      scheduleHeal('error')
      return
    }
    buffering.value = false
    resolving.value = false
    showPlayFailed()
  })
  // 后台回来时若状态是播放中但音频暂停（如后台切歌被系统打断/拒绝），自动恢复
  document.addEventListener('visibilitychange', onVisibilityChange)
}

// 是否希望显示频谱：播放条频谱开关 或 歌词页环形频谱 任一开启都视为需要频谱
function spectrumWanted() {
  return showSpectrum.value || localStorage.getItem('lyricsSpectrum') !== 'off'
}

// 首次用户手势（click/touchstart 捕获阶段）内同步处理：
// 1) 若用户开启频谱 → 此刻创建 AudioContext 并接入（手势内创建默认为 running，频谱才有数据，不静音）；
// 2) 若创建/恢复失败（部分 Android WebView 不支持）→ 不接管，音频继续原生直出，保证一定有声音
let graphEnabled = false
function onFirstGesture() {
  if (!graphEnabled && spectrumWanted()) {
    const graph = enableSpectrumGraph()
    if (graph) {
      graphEnabled = true
      // 图接管后音量走 GainNode，原生 volume 置 1 避免双重衰减
      if (audio) audio.volume = 1
      setGraphVolume(store.volume)
    }
  }
  resumeAudio()
}

// 注册播放条封面上的迷你频谱画布（封面在 v-if 内，需在歌曲渲染完成后调用）
function registerMiniSpectrum() {
  if (!miniSpecRef.value || unregisterMiniSpec) return
  unregisterMiniSpec = registerCanvas(miniSpecRef.value, {
    bars: 18,
    colors: ['#a5b4fc'],
    mirror: false,
    idleHeight: 0.2,
    glow: true,
    peak: true
  })
  setSpectrumActive(store.isPlaying)
}

function onVisibilityChange() {
  if (document.hidden || !audio) return
  if (store.isPlaying && audio.paused && audio.src) {
    safePlay()
  } else if (externallyPaused && audio.paused && audio.src) {
    // 被系统打断的暂停：状态已纠正为暂停，回到前台仍按"播放中"意图自动恢复
    externallyPaused = false
    store.isPlaying = true
  }
}

function updateLyrics() {
  store.currentTime = audio.currentTime
  if (!parsedLyrics.value.length) return
  const t = audio.currentTime
  let idx = -1
  for (let i = parsedLyrics.value.length - 1; i >= 0; i--) {
    if (t >= parsedLyrics.value[i].time) { idx = i; break }
  }
  if (idx !== store.currentLyricIndex) {
    store.currentLyricIndex = idx
    if (idx >= 0) {
      nextTick(() => {
        lyricActiveEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }
}

function onEnded() {
  if (store.playMode === 'loop') {
    audio.currentTime = 0
    safePlay()
  } else {
    store.playNext()
  }
}

// 预取下一首播放地址：后台切歌时不发起网络请求，直接秒切，规避手机浏览器后台 JS 冻结
// quality 记录这条地址实际解析成功的档位：无损预取失败降到标准时，
// 正式切歌要同步把偏好降到标准，否则界面显示无损、实际播放的是有损标准地址
const nextUrlCache = { id: null, url: '', quality: '' }

function getNextSong() {
  const list = store.playlist
  if (!list.length) return null
  if (store.playMode === 'random') return list[Math.floor(Math.random() * list.length)]
  return list[(store.currentIndex + 1) % list.length]
}

// 正在预取中的歌曲 id：用户快速点下一首时，避免预取与正式解析同时对同一首发起请求
let prefetchingId = null
async function prefetchNextUrl() {
  const next = getNextSong()
  if (!next || next.id === store.currentSong?.id) return
  // 直链歌曲和下载歌曲无需预取，播放时直接可用
  if (next.audioUrl || next.sourceUrl || next.fromDownload) return
  if (nextUrlCache.id === next.id || prefetchingId === next.id) return
  prefetchingId = next.id
  try {
    // 预取同样走标准兜底：无损预取失败时缓存标准地址，避免正式切歌时再空等一次
    const { url, quality: actualQuality } = await resolveUrlWithStandardFallback(next, quality.value)
    if (url) {
      nextUrlCache.id = next.id
      nextUrlCache.quality = actualQuality
    } else {
      nextUrlCache.quality = ''
    }
    nextUrlCache.url = url
  } catch { /* 预取失败不影响正常播放 */ } finally {
    prefetchingId = null
  }
}

// 媒体会话：锁屏/通知栏显示歌曲信息与播放控制，也是 iOS Safari 后台持续播放的必要条件
// 使用 @capgo/capacitor-media-session 插件提供原生 MediaSession 支持
function setupMediaSession() {
  // 元数据更新序号：异步原生调用可能乱序返回，只让最后一次生效，
  // 否则快速切歌时旧歌的 setMetadata 后完成，会把通知栏/锁屏顶回旧歌
  let metaSeq = 0
  // 更新元数据与播放状态
  const update = async () => {
    if (!store.currentSong) return
    const s = store.currentSong
    const seq = ++metaSeq
    // 媒体控制条封面：页内 blob: 地址原生侧加载不了 → 回退原始远程封面，仍没有则用本地默认图，
    // 保证通知栏/锁屏控制条始终有封面（此前无封面时 artwork 传空数组，控制条什么都不显示）
    let cover = s.cover
    if (!cover || String(cover).startsWith('blob:')) cover = s.coverRemote || '/icons/qiqi.jpg'
    const artwork = [{ src: toAbsolute(cover), sizes: '512x512', type: 'image/jpeg' }]
    const state = store.isPlaying ? 'playing' : 'paused'
    if (Capacitor.isNativePlatform()) {
      // Android/iOS：通过 Capacitor 插件设置原生媒体会话
      try {
        if (seq !== metaSeq) return
        await MediaSession.setMetadata({
          title: s.title || '未知歌曲',
          artist: s.artist || '未知歌手',
          album: s.album || '胡桃音悦',
          artwork
        })
        if (seq !== metaSeq) return
        await MediaSession.setPlaybackState({ playbackState: state })
        // 同步播放进度到原生（锁屏进度条显示）
        if (seq === metaSeq && audio) {
          await MediaSession.setPositionState({
            duration: audio.duration || 0,
            position: audio.currentTime || 0,
            playbackRate: audio.playbackRate || 1
          })
        }
      } catch { /* 插件调用失败时静默 */ }
    } else if ('mediaSession' in navigator) {
      // Web：使用浏览器原生 Media Session API
      if (seq !== metaSeq) return
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: s.title || '未知歌曲',
          artist: s.artist || '未知歌手',
          album: s.album || '胡桃音悦',
          artwork
        })
        navigator.mediaSession.playbackState = state
      } catch { /* 忽略 */ }
    }
  }
  // 注册媒体控制回调（上一首/播放暂停/下一首）
  const registerHandlers = async () => {
    const handler = (action) => () => {
      if (action === 'play') store.togglePlay()
      else if (action === 'pause') store.togglePlay()
      else if (action === 'nexttrack') store.playNext()
      else if (action === 'previoustrack') store.playPrev()
    }
    if (Capacitor.isNativePlatform()) {
      try {
        await MediaSession.setActionHandler({ action: 'play' }, handler('play'))
        await MediaSession.setActionHandler({ action: 'pause' }, handler('pause'))
        await MediaSession.setActionHandler({ action: 'nexttrack' }, handler('nexttrack'))
        await MediaSession.setActionHandler({ action: 'previoustrack' }, handler('previoustrack'))
      } catch { /* 个别平台不支持个别 action，忽略 */ }
    } else if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', handler('play'))
        navigator.mediaSession.setActionHandler('pause', handler('pause'))
        navigator.mediaSession.setActionHandler('nexttrack', handler('nexttrack'))
        navigator.mediaSession.setActionHandler('previoustrack', handler('previoustrack'))
      } catch { /* 个别平台不支持个别 action，忽略 */ }
    }
  }
  registerHandlers()
  watch(() => [store.currentSong, store.isPlaying], update)
}

// 歌词加载：下载记录里已存歌词时直接用（秒开、离线可看），否则在线拉（老记录/在线歌兜底）
function loadSongLyrics(song) {
  if (song.lyrics || song.transLyrics) {
    if (store.currentSong?.id === song.id) {
      store.rawLyrics = song.lyrics || ''
      store.rawTransLyrics = song.transLyrics || ''
    }
    return
  }
  // 本地导入的文件没有平台/原始 ID，官方歌词接口必然查不到 → 走模糊匹配：
  // 在线时后台跨平台搜索打分取词，成功即显示并回写记录（下次离线直接有词）；
  // 离线/无候选/低分静默返回，下次播放再试（服务端同 key 30 分钟缓存防刷）
  if (song.platform === '本地导入') {
    matchLyrics(song).then(m => {
      if (!m?.matched || !m.lyrics) return
      song.lyrics = m.lyrics
      song.transLyrics = m.transLyrics || ''
      // confidence 一并落进 matchSource：P2 歌词页徽标按分层展示（旧记录无此字段则只显示"猜测匹配"）
      song.matchSource = m.matchSource ? { ...m.matchSource, confidence: m.confidence } : null
      if (song.fromDownload) {
        updateDownloadLyrics(song.id, song.lyrics, song.transLyrics, song.matchSource)
          .catch(err => console.warn('[歌词回写] 失败:', err && err.message))
      }
      // 切歌守卫：匹配返回晚于切歌时不覆盖新歌歌词
      if (store.currentSong?.id === song.id) {
        store.rawLyrics = song.lyrics
        store.rawTransLyrics = song.transLyrics
      }
    }).catch(err => console.warn('[歌词匹配] 失败:', err && err.message))
    return
  }
  getLyrics(song).then(lrc => {
    if (!lrc) return
    // 下载歌本地无词而在线拉到了 → 顺手回写记录（内存+IDB），下次离线播放直接有词
    if (song.fromDownload && (lrc.lyrics || lrc.transLyrics)) {
      song.lyrics = lrc.lyrics || ''
      song.transLyrics = lrc.transLyrics || ''
      updateDownloadLyrics(song.id, song.lyrics, song.transLyrics)
        .catch(err => console.warn('[歌词回写] 失败:', err && err.message))
    }
    // 切歌守卫：歌词返回晚于切歌时不覆盖新歌歌词
    if (store.currentSong?.id === song.id) {
      store.rawLyrics = lrc.lyrics || ''
      store.rawTransLyrics = lrc.transLyrics || ''
    }
  }).catch(() => {})
}

// 旧下载记录只存了封面 URL 没存图 → 在线播放时顺手抓一次存库，
// 之后离线播放就是真封面；抓不到（离线/CORS）就走本地七七图兜底
function backfillDownloadCover(song) {
  if (!song?.fromDownload || song.coverBlob || !song.cover) return
  if (String(song.cover).startsWith('blob:')) return
  fetchCoverBlob(song.cover).then(blob => {
    if (!blob) return
    song.coverBlob = blob
    song.cover = URL.createObjectURL(blob)
    updateDownloadCover(song.id, blob)
      .catch(err => console.warn('[封面回写] 失败:', err && err.message))
  }).catch(() => {})
}

watch(() => store.currentSong, async (song) => {
  // 切歌瞬间先清空播放进度：新音频加载完成前不会再有 timeupdate 回写，
  // 否则左侧时间与进度条会一直停在上一首的位置，直到新歌真正开始播放才归零
  store.currentTime = 0
  if (!audio) return
  if (playFailedTimer) { clearTimeout(playFailedTimer); playFailedTimer = null }
  if (vipBlockedTimer) { clearTimeout(vipBlockedTimer); vipBlockedTimer = null }
  playFailedToast.value = false
  vipBlockedToast.value = false
  store.showLyricsPanel = false
  store.rawLyrics = ''
  store.rawTransLyrics = ''
  store.currentLyricIndex = -1
  // 切歌时立即暂停旧歌曲，避免新URL加载期间旧歌继续播放
  // 若用户主动触发播放（playAll/playNext等），保留 isPlaying=true 不重置
  audioRetryCount = 0
  // 换歌重置自愈额度与挂起的判定，上一首的失败次数不该带到这一首
  resetHealState()
  if (audio && !audio.paused) {
    audio.pause()
    if (!store.pendingUserPlay) store.isPlaying = false
  }
  if (song) {
    // VIP 歌曲处理：手动模式弹提示条等用户点；自动模式（默认）第三方搜索可播放源直接播
    if (song.vip) {
      if (VIP_MANUAL_SEARCH) {
        showVipBlocked()
        return
      }
      resolving.value = true
      const match = await searchVipPlayable(song)
      // 切歌守卫：搜索期间用户已切歌则放弃本轮
      if (store.currentSong?.id !== song.id) { resolving.value = false; return }
      if (match === RESOLVE_TIMED_OUT) {
        // 搜索超过 10 秒：与普通解析一致，提示"解析失败"并 2 秒后跳过
        resolving.value = false
        showPlayFailed('timeout')
        return
      }
      if (!match) {
        // 搜不到可播源 → 退化回 VIP 提示条兜底（5 秒后跳下一首）
        resolving.value = false
        showVipBlocked()
        return
      }
      // 保留当前歌 id（播放列表与切歌守卫依赖），元数据换成第三方可播放源后继续走正常解析
      Object.assign(song, {
        platform: match.platform || song.platform,
        realPlatform: match.realPlatform || song.realPlatform,
        platformId: match.platformId || song.platformId,
        platformSongMid: match.platformSongMid || song.platformSongMid,
        durationMs: match.durationMs || song.durationMs,
        audioUrl: match.audioUrl || '',
        sourceUrl: match.sourceUrl || '',
        // 必须复制第三方标记：getSongUrl 靠它决定「用 realPlatform 请求」并带上 source=thirdparty。
        // 原来漏了这一项，换源后仍按原平台（如咪咕）发起请求，而 platformId 已经是第三方平台的ID，
        // 结果必然拿不到地址 —— 这就是"VIP 歌换源后照样 2 秒跳过"的直接原因
        isThirdParty: true,
        vip: false
      })
      // 封面优先保留原图（榜单/搜索封面通常更清晰），没有才用第三方结果
      if (!song.cover && match.cover) song.cover = match.cover
      resolving.value = false
    }
    // 收藏状态从 IndexedDB 异步读取（同步读取已不适用）
    getFavorites().then(list => {
      isFav.value = list.some(s => s.id === song.id)
    }).catch(() => {})
    // 封面渲染完成后注册迷你频谱画布（切歌时 v-if 重新挂载 canvas）
    nextTick(() => registerMiniSpectrum())
    // 下载歌曲：从 IndexedDB 取 Blob 直接播放，不走 API 解析
    if (song.fromDownload) {
      try {
        const blob = await getDownloadBlob(song.id)
        // 切歌守卫：IndexedDB 读取是异步的，等待期间用户已切歌时丢弃本轮结果。
        // 缺这个守卫时旧歌 blob 会晚于新歌挂到 audio.src 上 → 控制栏显示新歌、实际在放旧歌
        if (store.currentSong?.id !== song.id) return
        if (blob) {
          // 从 IndexedDB 读出 blob 到真正出声之间也显示转圈
          resolving.value = true
          // 释放旧的 Blob URL 避免内存泄漏
          if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null }
          currentBlobUrl = URL.createObjectURL(blob)
          audio.pause()
          audio.src = currentBlobUrl
          downloadUrl.value = ''
          resumeAudio()
          setSpectrumActive(true)
          await safePlay()
          // 切歌守卫：起播等待期间又切歌则不再改状态，避免顶掉新歌的加载态
          if (store.currentSong?.id !== song.id) return
          // 转圈由 playing 事件解除（真正出声才算起播完成）
          // 歌词：下载时已存本地歌词直接用（离线可看），否则在线拉（老记录兜底）
          loadSongLyrics(song)
          // 旧记录没有封面图：在线顺手补一次（离线/抓失败走七七图兜底）
          backfillDownloadCover(song)
          return
        }
      } catch { /* Blob 读取失败，回退到普通解析 */ }
    }
    let url = song.audioUrl || song.sourceUrl || ''
    // 直链播放地址（如 B站/抖音）可能是代理相对路径，APK 里需转成绝对地址
    url = toAbsolute(url)
    // 命中预取缓存：后台自动切歌时直接复用，跳过网络探测
      if (!url && nextUrlCache.id === song.id && nextUrlCache.url) {
      url = nextUrlCache.url
      // 预取时若已降级（如无损拿不到、缓存的是标准地址），这里同步降低偏好，
      // 保证界面音质与实际播放的地址一致（applyQualityFallback 只改偏好，不换源）
      if (nextUrlCache.quality && nextUrlCache.quality !== quality.value) {
        applyQualityFallback(nextUrlCache.quality)
      }
      nextUrlCache.id = null
      nextUrlCache.url = ''
      nextUrlCache.quality = ''
    }
    // 本轮解析是否因 10 秒超时失败：超时直接提示，不再走重试
    let resolveTimedOut = false
    if (!url) {
      // 进入解析阶段：播放按钮切换为加载态（P2）
      resolving.value = true
      // 先快速获取当前音质的播放地址，不等音质探测；
      // 无损/高音质解析失败时 helper 会自动补一次标准音质，避免必须手动切换才能播
      const startedAt = Date.now()
      const resolved = await resolveUrlWithStandardFallback(song, quality.value)
      // 切歌守卫：等待期间用户已切到其他歌时，丢弃本轮结果，
      // 防止旧地址覆盖新歌的音频源（同时保证加载态状态正确）
      if (store.currentSong?.id !== song.id) return
      // apiFetch 自己 10 秒超时也会返回 null，按耗时一并归为解析超时
      resolveTimedOut = !resolved.url && Date.now() - startedAt >= RESOLVE_TIMEOUT - 300
      url = resolved.url
      // 实际降到了标准音质：写回偏好，下一首不再重复撞无损超时
      if (url && resolved.quality !== quality.value) applyQualityFallback(resolved.quality)
      // 音质探测放后台，不阻塞播放；结果仅更新音质菜单
      // 解析失败/超时就不再探测，省一次无效请求
      if (url) getSongUrl(song, quality.value, true).then(res => {
        // 切歌守卫：探测是异步的，快速切歌时旧歌的结果不能覆盖当前歌的音质菜单
        if (store.currentSong?.id !== song.id) return
        availableQualities.value = res.availableQualities || ['standard']
        // 若当前音质不在探测结果里，只更新菜单/后续选档，绝不在起播后换源：
        // 换 audio.src 会中断正在播放的音频（声音中断、重新缓冲），
        // 而探测本身可能因超时误报，当前地址仍然是能播的
        if (!availableQualities.value.includes(quality.value)) {
          const prefer = ['lossless', 'high', 'standard'].find(q => availableQualities.value.includes(q))
          if (prefer && prefer !== quality.value) quality.value = prefer
        }
      }).catch(() => {})
    }
    if (url) {
      // 切到非下载歌曲时释放旧的 Blob URL，避免内存泄漏
      if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null }
      // 换源到真正出声之间保持转圈
      resolving.value = true
      audio.pause()
      audio.src = url
      downloadUrl.value = url
      resumeAudio()
      setSpectrumActive(true)
      // 安全播放：失败时 safePlay 内部会回退状态；成功后的"播放中"由 playing 事件落定
      await safePlay()
      // 预取下一首 + 加载歌词并行，不阻塞播放
      prefetchNextUrl()
      loadSongLyrics(song)
      backfillDownloadCover(song)
    } else {
      // 拿不到真实音频：10 秒解析超时直接提示解析失败，其余失败先快速重试一次
      showPlayFailed(resolveTimedOut ? 'timeout' : '')
    }
  }
}, { immediate: true })

watch(() => store.isPlaying, (playing) => {
  if (!audio) return
  if (playing) {
    // pendingUserPlay 由 store 的 playNext/playPrev/playAll/playSong 设置，此处不再修改
    // 用户手势触发播放时同步恢复 AudioContext（iOS 自动挂起），频谱才有数据
    resumeAudio()
    setSpectrumActive(true)
    // 切歌期间 URL 正在解析，不调 safePlay()（会用旧 audio.src 导致失败并重置 isPlaying）
    if (audio.src && !resolving.value && audio.paused) {
      safePlay()
    }
  } else {
    setSpectrumActive(false)
    buffering.value = false
    // 用户主动暂停/系统打断：结束加载态，避免转圈一直转到看门狗超时才停
    if (resolving.value) {
      clearTimeout(playConfirmTimer)
      resolving.value = false
    }
    audio.pause()
  }
})

watch(() => store.volume, (v) => {
  // 接入 Web Audio 后音量由 GainNode 控制，audio.volume 保持 1（避免双重衰减）
  if (audio && !isGraphActive()) audio.volume = v
  setGraphVolume(v)
})

watch(() => store.seekTime, (t) => {
  if (t >= 0 && audio && audio.src) {
    audio.currentTime = t
    store.currentTime = t
    store.seekTime = -1
  }
})

// 监听音质切换信号：歌词页切换音质后立即重新获取播放地址并切换
watch(() => store.qualityVersion, async () => {
  const song = store.currentSong
  if (!song || !audio || !audio.src) return
  const q = store.playQuality
  const t = audio.currentTime
  const wasPlaying = store.isPlaying
  // 无损/高音质失败时自动回退标准，避免"切了无损没反应、还得再切回标准"
  const res = await resolveUrlWithStandardFallback(song, q)
  if (!res.url) return
  if (res.quality !== q) applyQualityFallback(res.quality)
  audio.src = res.url
  audio.currentTime = t
  downloadUrl.value = res.url
  if (wasPlaying) audio.play().catch(() => {})
})

// 进度条点击跳转：点击位置转换为播放进度
function seekProgress(e) {
  if (!progressRef.value || !durationSec.value || isDragging.value) return
  const rect = progressRef.value.getBoundingClientRect()
  const pct = (e.clientX - rect.left) / rect.width
  store.currentTime = pct * durationSec.value
  if (audio && audio.src) {
    audio.currentTime = store.currentTime
  }
}

// 进度条拖动：mousedown 时开始拖动，监听全局 mousemove/mouseup
function startDrag(e) {
  if (!progressRef.value || !durationSec.value) return
  isDragging.value = true
  updateDrag(e)
  document.addEventListener('mousemove', onDragMove)
  document.addEventListener('mouseup', stopDrag)
}

// 手机端触摸拖动：touchstart 时开始拖动，监听全局 touchmove/touchend
function startDragTouch(e) {
  if (!progressRef.value || !durationSec.value) return
  isDragging.value = true
  updateDrag(e.touches[0])
  document.addEventListener('touchmove', onDragMoveTouch, { passive: false })
  document.addEventListener('touchend', stopDragTouch)
}

function onDragMove(e) {
  if (!isDragging.value) return
  updateDrag(e)
}

function onDragMoveTouch(e) {
  if (!isDragging.value) return
  e.preventDefault()
  updateDrag(e.touches[0])
}

// 更新拖动位置：将鼠标/触摸位置转换为播放进度（仅更新拖动百分比，不触发 store 响应式）
function updateDrag(e) {
  if (!progressRef.value || !durationSec.value) return
  const rect = progressRef.value.getBoundingClientRect()
  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  dragPercent.value = pct * 100
}

// 停止拖动：同步 store.currentTime 到拖动位置，跳转音频，移除全局事件监听
function stopDrag() {
  isDragging.value = false
  const t = (dragPercent.value / 100) * durationSec.value
  store.currentTime = t
  if (audio && audio.src) {
    audio.currentTime = t
  }
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', stopDrag)
}

function stopDragTouch() {
  isDragging.value = false
  const t = (dragPercent.value / 100) * durationSec.value
  store.currentTime = t
  if (audio && audio.src) {
    audio.currentTime = t
  }
  document.removeEventListener('touchmove', onDragMoveTouch)
  document.removeEventListener('touchend', stopDragTouch)
}

function seekVolume(e) {
  if (!volumeRef.value) return
  const rect = volumeRef.value.getBoundingClientRect()
  // 垂直音量条：从下往上计算（底部0，顶部1）
  const pct = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
  store.setVolume(pct)
}

// 音量条拖动
let isVolumeDragging = false
function onVolumeDrag(e) {
  if (!isVolumeDragging) return
  seekVolume(e)
}
function onVolumeDragEnd() {
  isVolumeDragging = false
  document.removeEventListener('mousemove', onVolumeDrag)
  document.removeEventListener('mouseup', onVolumeDragEnd)
}
function startVolumeDrag(e) {
  isVolumeDragging = true
  seekVolume(e)
  document.addEventListener('mousemove', onVolumeDrag)
  document.addEventListener('mouseup', onVolumeDragEnd)
}
function onVolumeDragTouch(e) {
  if (!isVolumeDragging) return
  e.preventDefault()
  seekVolume(e.touches[0])
}
function onVolumeDragTouchEnd() {
  isVolumeDragging = false
  document.removeEventListener('touchmove', onVolumeDragTouch)
  document.removeEventListener('touchend', onVolumeDragTouchEnd)
}
function startVolumeDragTouch(e) {
  isVolumeDragging = true
  seekVolume(e.touches[0])
  document.addEventListener('touchmove', onVolumeDragTouch, { passive: false })
  document.addEventListener('touchend', onVolumeDragTouchEnd)
}

function toggleMute() {
  store.setVolume(store.volume > 0 ? 0 : 0.7)
}

async function toggleFav() {
  if (!store.currentSong) return
  isFav.value = !isFav.value
  anim.value = isFav.value ? 'fav-anim-love' : 'fav-anim-break'
  clearTimeout(animTimer)
  animTimer = setTimeout(() => { anim.value = '' }, 800)
  try {
    if (isFav.value) {
      await addFavorite(store.currentSong)
    } else {
      await removeFavorite(store.currentSong.id)
    }
    // 通知首页刷新"我的喜欢"列表
    store.touchFavVersion()
  } catch { /* 忽略落盘失败，UI 已即时反馈 */ }
}

function formatTime(t) {
  if (!t || isNaN(t)) return '0:00'
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function onImgError(e) {
  const el = e.target
  // 封面 URL 挂了（离线/防盗链）先回退本地七七图，七七图也失败才显示占位块
  if (el.getAttribute('src') !== '/icons/qiqi.jpg') {
    el.src = '/icons/qiqi.jpg'
    return
  }
  el.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect fill="%23333" width="200" height="200"/><text fill="%23666" font-size="14" text-anchor="middle" x="100" y="105">暂无图片</text></svg>'
}

onMounted(() => {
  initAudio()
  setupMediaSession()
  document.addEventListener('click', onDocClick)
  // 捕获阶段注册一次性手势解锁：确保首次点击/触摸在用户手势栈内恢复 AudioContext
  document.addEventListener('click', onFirstGesture, { capture: true, once: true })
  document.addEventListener('touchstart', onFirstGesture, { capture: true, once: true })
  // 首次进入已有歌曲时（watcher immediate 在 audio 初始化前被跳过），封面渲染后补注册
  nextTick(() => registerMiniSpectrum())
})

onUnmounted(() => {
  if (playFailedTimer) clearTimeout(playFailedTimer)
  resetHealState()
  if (unregisterMiniSpec) unregisterMiniSpec()
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', onDragMoveTouch)
  document.removeEventListener('touchend', stopDragTouch)
  document.removeEventListener('click', onFirstGesture)
  document.removeEventListener('touchstart', onFirstGesture)
  if (audio) {
    audio.pause()
    audio = null
  }
  // 释放下载歌曲的 Blob URL
  if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null }
})
</script>

<style scoped>
.player-bar {
  position: fixed;
  bottom: env(safe-area-inset-bottom, 0px);
  left: 0;
  right: 0;
  height: var(--player-height);
  background: rgba(10, 10, 15, 0.92);
  backdrop-filter: blur(24px) saturate(1.2);
  -webkit-backdrop-filter: blur(24px) saturate(1.2);
  border-top: 1px solid var(--border-subtle);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03), 0 -4px 24px rgba(0, 0, 0, 0.3);
  z-index: 200;
}

/* 播放进度条置于播放条顶部，全宽横条 */
.progress-area {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 32px;
  cursor: pointer;
}
.progress-bar { flex: 1; height: 20px; display: flex; align-items: center; cursor: pointer; }
.progress-track { width: 100%; height: 3px; background: var(--border-color); border-radius: 2px; position: relative; }
.progress-fill { height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent-light)); border-radius: 2px; transition: width 0.1s linear; }
/* 拖动时禁用过渡动画，让进度条线与圆球同步 */
.progress-fill.no-transition { transition: none; }
.progress-thumb { position: absolute; top: 50%; width: 12px; height: 12px; background: var(--accent-light); border-radius: 50%; transform: translate(-50%, -50%); opacity: 0; transition: opacity 0.2s; pointer-events: none; cursor: grab; box-shadow: 0 0 8px rgba(129, 140, 248, 0.4); }
.progress-bar:hover .progress-thumb { opacity: 1; }
.progress-bar:active .progress-thumb { cursor: grabbing; }
.progress-bar:hover .progress-track { height: 5px; }
.progress-bar:hover .progress-fill { height: 5px; }
.progress-area:hover .progress-thumb { opacity: 1; }
/* 手机端拖动时显示进度条圆点和加粗轨道 */
.progress-area.dragging .progress-thumb { opacity: 1; }
.progress-area.dragging .progress-track { height: 5px; }
.progress-area.dragging .progress-fill { height: 5px; }

.player-inner {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 32px;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 24px;
}

.player-left { width: 280px; flex-shrink: 0; }

.song-info { display: flex; align-items: center; gap: 12px; }
.cover-wrap { position: relative; width: 48px; height: 48px; flex-shrink: 0; cursor: pointer; border-radius: 8px; overflow: hidden; }
.cover-wrap:hover .cover-expand { opacity: 1; }
.song-info .cover { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; display: block; }
/* 迷你频谱：覆盖在封面的底部，播放时随节奏跳动 */
.mini-spectrum {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 45%;
  pointer-events: none;
  opacity: 0.85;
}
.cover-expand {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  background: rgba(0,0,0,0.45); opacity: 0; transition: opacity 0.2s;
  border-radius: 8px; color: white;
}
.song-info .text .title { font-size: 14px; font-weight: 600; color: var(--text-primary); max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.song-info .text .artist { font-size: 12px; color: var(--text-secondary); margin-top: 2px; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.song-info.empty .text .title { color: var(--text-muted); }

.fav-btn { font-size: 18px; color: var(--text-muted); transition: color 0.2s, transform 0.2s; margin-left: auto; }
.fav-btn:hover { color: var(--text-secondary); }
.fav-btn.favorited { color: #ef4444; }
.fav-heart { display: inline-flex; align-items: center; justify-content: center; transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
.fav-btn:active .fav-heart { transform: scale(0.8); }
.fav-btn.favorited .fav-heart { transform: scale(1.15); }

.player-center { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.controls { display: flex; align-items: center; gap: 16px; }

.ctrl-btn { font-size: 18px; color: var(--text-secondary); transition: color 0.2s; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 50%; cursor: pointer; background: transparent; -webkit-tap-highlight-color: transparent; }
.ctrl-btn:hover { color: var(--text-primary); background: var(--bg-hover); }
.ctrl-btn:active { transform: scale(0.85); transition: transform 0.08s; }
.ctrl-btn.btn-touch { transform: scale(1) !important; transition: none !important; }
.ctrl-btn.active { color: var(--accent-light); background: transparent; }
.ctrl-btn:disabled { opacity: 0.4; cursor: not-allowed; }

/* 桌面端下载按钮 spinner */
.dl-spinner-desktop {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255,255,255,0.2);
  border-top-color: var(--accent-light);
  border-radius: 50%;
  animation: dl-spin-pb 0.7s linear infinite;
}
@keyframes dl-spin-pb { to { transform: rotate(360deg); } }

/* 下载中：按钮由圆形图标变为胶囊，显示进度百分比 */
.download-btn.dl-active { width: auto; min-width: 32px; padding: 0 8px; border-radius: 16px; }
.dl-progress-text { font-size: 11px; font-weight: 600; color: var(--accent-light); font-variant-numeric: tabular-nums; letter-spacing: -0.2px; white-space: nowrap; }

/* 已下载按钮样式 */
.download-btn.downloaded {
  color: #10b981;
  cursor: default;
}

/* 颜色选择按钮 */
.color-btn { padding: 0; }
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

/* 频谱样式选择按钮 */
.style-btn {
  width: 28px !important;
  height: 28px;
}
.style-btn.active {
  color: var(--accent-light);
}

.play-btn { width: 40px; height: 40px; color: var(--text-primary); font-size: 16px; background: transparent; }
.play-btn:hover { color: var(--text-primary); background: var(--bg-hover); }
.play-btn:active { background: transparent; }

/* 解析加载态旋转圈：点播后等待直链返回期间替代播放图标，避免误以为卡死 */
.loading-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid rgba(255, 255, 255, 0.25);
  border-top-color: var(--accent-light);
  border-radius: 50%;
  display: inline-block;
  animation: btn-spin 0.8s linear infinite;
}
@keyframes btn-spin { to { transform: rotate(360deg); } }

/* 音质选择：按钮 + 上浮菜单 */
.quality-wrap { position: relative; }
.quality-btn {
  font-size: 12px;
  width: auto;
  min-width: 52px;
  height: 28px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.2s;
}
.quality-btn:hover { border-color: var(--accent); color: var(--text-primary); }
.quality-btn.boosted { border-color: var(--accent); color: var(--accent-light); }
.quality-caret { font-size: 9px; opacity: 0.75; }

.quality-menu {
  position: absolute;
  bottom: 44px;
  right: -8px;
  background: rgba(18, 18, 30, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  padding: 6px;
  min-width: 124px;
  z-index: 100;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.04);
}
.quality-menu::before {
  content: '';
  position: absolute;
  top: -5px;
  right: 20px;
  width: 10px;
  height: 10px;
  background: rgba(18, 18, 30, 0.85);
  border-top: 1px solid var(--glass-border);
  border-left: 1px solid var(--glass-border);
  transform: rotate(45deg);
}
.quality-menu-title {
  font-size: 11px;
  color: var(--text-muted);
  padding: 4px 10px 6px;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 4px;
}
.quality-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 13px;
  color: var(--text-secondary);
  cursor: pointer;
  border-radius: 6px;
  white-space: nowrap;
  transition: all 0.2s;
}
.quality-check {
  display: inline-block;
  width: 14px;
  text-align: center;
  font-weight: 700;
}
.quality-option:hover { background: rgba(99, 102, 241, 0.15); color: var(--text-primary); }
.quality-option.active { color: var(--accent-light); font-weight: 600; }

.progress-area { width: 100%; cursor: pointer; }
.time { font-size: 11px; color: var(--text-muted); min-width: 35px; text-align: center; font-variant-numeric: tabular-nums; }

.player-right { width: 200px; flex-shrink: 0; display: flex; align-items: center; gap: 12px; justify-content: flex-end; }

.mobile-only { display: none; }
.desktop-only { display: flex; }

.volume-wrap { position: relative; }
.volume-popup {
  position: absolute;
  bottom: 44px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(18, 18, 30, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  padding: 16px 10px;
  z-index: 100;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.04);
}
.volume-popup::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 10px;
  height: 10px;
  background: rgba(18, 18, 30, 0.85);
  border-right: 1px solid var(--glass-border);
  border-bottom: 1px solid var(--glass-border);
}
.volume-popup-track { width: 6px; height: 100px; background: rgba(255,255,255,0.15); border-radius: 3px; position: relative; cursor: pointer; }
.volume-popup-fill { width: 100%; background: white; border-radius: 3px; position: absolute; bottom: 0; }
.volume-popup-thumb { position: absolute; left: 50%; width: 14px; height: 14px; background: white; border-radius: 50%; transform: translate(-50%, 50%); box-shadow: 0 1px 4px rgba(0,0,0,0.4); pointer-events: none; }

.lyrics-panel {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  width: 90%;
  max-width: 600px;
  max-height: 300px;
  overflow: hidden;
  background: rgba(10, 10, 15, 0.88);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid var(--glass-border);
  border-bottom: none;
  border-radius: var(--radius) var(--radius) 0 0;
  padding: 20px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03), 0 -8px 32px rgba(0, 0, 0, 0.4);
}

.lyrics-content {
  height: 100%;
  max-height: 260px;
  overflow-y: auto;
  scroll-behavior: smooth;
}

/* 无歌词面板：居中显示"暂无歌词"+匹配入口 */
.lyrics-panel.no-lyrics {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 110px;
}

.lyrics-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.lyrics-empty span {
  font-size: 13px;
  color: var(--text-muted);
}

.lyrics-empty-btn {
  padding: 6px 16px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s;
}

.lyrics-empty-btn:hover {
  color: var(--accent-light, #7ec8ff);
  border-color: var(--accent-light, #7ec8ff);
}

.lyric-line {
  font-size: 14px;
  line-height: 2;
  color: var(--text-muted);
  text-align: center;
  transition: color 0.3s, font-size 0.3s;
  padding: 4px 0;
  cursor: pointer;
}

.lyric-line.active {
  color: var(--accent-light);
  font-size: 16px;
  font-weight: 600;
}

.lyrics-content::-webkit-scrollbar { width: 4px; }
.lyrics-content::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 2px; }

.slide-up-enter-active, .slide-up-leave-active { transition: transform 0.3s, opacity 0.3s; }
.slide-up-enter-from, .slide-up-leave-to { transform: translateY(20px); opacity: 0; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.vip-toast {
  position: absolute;
  top: -48px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(239, 68, 68, 0.92);
  color: white;
  padding: 10px 20px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  z-index: 300;
  pointer-events: none;
}

/* 拿不到真实音频时的提示样式 */
.failed-toast { background: rgba(249, 115, 22, 0.92); }
/* VIP 歌曲拦截提示：可点击跳转胡桃搜 */
.blocked-toast { background: rgba(139, 92, 246, 0.92); pointer-events: auto; cursor: pointer; }

/* 频谱覆盖层：置于播放条上方 */
.spectrum-overlay {
  position: absolute;
  bottom: 100%;
  left: 0;
  right: 0;
  background: transparent;
  pointer-events: none;
  z-index: -1;
  transition: height 0.3s ease;
}
/* 波形样式：水平展开 */
.spectrum-overlay.style-waveform {
  height: 120px;
}
/* 环形样式：居中圆形 */
.spectrum-overlay.style-circle {
  height: 320px;
  left: 50%;
  right: auto;
  transform: translateX(-50%);
  width: 320px;
}

@media (max-width: 767px) {
  /* 手机端取消频谱设置：隐藏开关/颜色按钮（与样式按钮一起）与整块频谱覆盖层，
     仅保留封面上的迷你频谱，保持播放条简洁 */
  .spectrum-btn, .style-btn, .color-btn {
    display: none;
  }
  .spectrum-overlay {
    display: none;
  }
}
.fade-enter-active, .fade-leave-active { transition: opacity 0.3s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* 手机端（≤767px）：播放条改双行布局——第一行歌曲信息，第二行控制按钮+音质+下载+收藏 */
@media (max-width: 767px) {
  .player-bar {
    bottom: 12px;
  }

  .player-inner {
    flex-wrap: wrap;
    align-content: center;
    gap: 2px 0;
    padding: 22px 12px 0;
  }

  /* 第一行：歌曲信息占满整行 */
  .player-left {
    width: 100%;
  }

  /* 第二行：控制按钮+右侧控件 */
  .player-center {
    width: auto;
    flex: 1;
    gap: 2px;
  }

  /* 手机上显示右侧音质、下载、收藏按钮，隐藏歌词/音量 */
  .player-right {
    width: auto;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .controls {
    gap: 10px;
    flex-wrap: nowrap;
    justify-content: center;
  }

  .ctrl-btn {
    width: 34px;
    height: 34px;
    font-size: 17px;
  }

  .play-btn {
    width: 41px;
    height: 41px;
    font-size: 19px;
    background: transparent;
  }
  .play-btn:active { background: transparent; }

  /* 手机端加载圈随按钮尺寸同步缩小 */
  .play-btn .loading-spinner {
    width: 18px;
    height: 18px;
  }

  .style-btn {
    display: none;
  }

  .progress-area {
    padding: 0 12px;
  }

  /* 手机端播放条隐藏：桌面收藏（右侧另有 mobile-only 收藏）、
     音质与下载（均已内置在歌词页「播放器设置」面板中） */
  .desktop-only {
    display: none;
  }

  .volume-wrap,
  .lyrics-btn,
  .desktop-lyrics-btn {
    display: none;
  }

  .fav-btn {
    font-size: 22px;
    margin-left: 8px;
  }

  .mobile-only {
    display: block;
  }
}
</style>
