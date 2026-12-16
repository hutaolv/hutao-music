// API 基地址：
// - 网页版走相对路径 /api（同源，由 Express/Nginx 转发）
// - 打包成 APK 后 WebView 加载的是本地资源，/api 会指向手机本地，必须改用线上服务器地址
// - 通过 VITE_API_BASE 构建时注入（打包 APK 时由构建命令指定，不写死在代码里）
//   注意 VITE_API_BASE 应指向服务器根地址（不含 /api），下方统一拼接
const API_ORIGIN = import.meta.env.VITE_API_BASE || ''
const API_BASE = `${API_ORIGIN}/api`

// 把后端返回的相对路径（/api/proxy/...）转成绝对地址：
// 网页版保持相对路径（同源），APK 里 WebView origin 是本地，必须补上服务器地址才能加载封面/音频
export function toAbsolute(url) {
  if (!url || typeof url !== 'string') return url
  if (url.startsWith('/') && !url.startsWith('//') && API_ORIGIN) return API_ORIGIN + url
  return url
}

// 读取当前网络类型（浏览器/WebView 的 Connection API）：
// 优先用连接类型（wifi/ethernet/4g...），兜底 effectiveType，尽力给出真实网络状态
function getNetworkType() {
  try {
    const conn = navigator?.connection
    if (!conn) return 'unknown'
    if (conn.type === 'wifi' || conn.type === 'ethernet') return 'wifi'
    if (conn.type === 'none') return 'offline'
    if (conn.effectiveType) {
      const et = String(conn.effectiveType)
      if (et === '4g') return '4G'
      if (et === '3g') return '3G'
      if (et === '2g' || et === 'slow-2g') return '2G'
    }
    return 'unknown'
  } catch { return 'unknown' }
}

// 统一请求封装：自动带上网络类型 header，供服务端访问日志记录真实网络状态。
// 默认 30s 超时（AbortController），防止弱网下接口悬挂导致界面永久卡"加载中"；
// 传 timeout: 0 可关闭超时（当前无调用方需要）
async function apiFetch(url, options) {
  const { timeout = 30000, headers: extraHeaders, ...rest } = options || {}
  const headers = { 'X-Network-Type': getNetworkType(), ...(extraHeaders || {}) }
  if (!timeout) return fetch(url, { ...rest, headers })
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  try {
    return await fetch(url, { ...rest, headers, signal: ctl.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchCharts(platform, page, order, sublist) {
  try {
    let url = `${API_BASE}/charts?platform=${encodeURIComponent(platform)}`
    if (page && page > 1) url += `&page=${page}`
    if (order) url += `&order=${order}`
    if (sublist != null) url += `&sublist=${sublist}`
    const res = await apiFetch(url)
    const json = await res.json()
    if (json.code === 200) {
      // 榜单歌曲封面可能是代理相对路径，APK 里统一转绝对地址
      const data = json.data
      if (Array.isArray(data)) {
        data.forEach(list => {
          if (Array.isArray(list?.songs)) list.songs.forEach(s => { if (s) s.cover = toAbsolute(s.cover) })
        })
      }
      return data
    }
    return null
  } catch (e) {
    console.warn(`Fetch ${platform} charts failed:`, e.message)
    return null
  }
}

// 加载更多：分页榜单（如 HOYO-MiX）
export async function fetchChartsMore(platform, name, page, order) {
  try {
    let url = `${API_BASE}/charts/more?platform=${encodeURIComponent(platform)}&name=${encodeURIComponent(name)}&page=${page || 2}`
    if (order) url += `&order=${order}`
    const res = await apiFetch(url)
    const json = await res.json()
    if (json.code === 200 && json.data) {
      const songs = json.data.songs || []
      songs.forEach(s => { if (s) s.cover = toAbsolute(s.cover) })
      return { songs, hasMore: json.data.hasMore }
    }
    return { songs: [], hasMore: false }
  } catch {
    return { songs: [], hasMore: false }
  }
}

export async function searchAll(keyword, platform, scope, page) {
  let url = `${API_BASE}/search?keyword=${encodeURIComponent(keyword)}`
  if (platform) url += `&platform=${encodeURIComponent(platform)}`
  if (scope) url += `&scope=${encodeURIComponent(scope)}`
  if (page && page > 1) url += `&page=${page}`
  try {
    const res = await apiFetch(url)
    const json = await res.json()
    if (json.code === 200) {
      const data = json.data
      // 搜索结果歌曲/歌手的封面或头像可能是代理相对路径，APK 里统一转绝对地址
      if (Array.isArray(data?.songs)) data.songs.forEach(s => { if (s) s.cover = toAbsolute(s.cover) })
      if (Array.isArray(data?.artists)) data.artists.forEach(a => { if (a) a.avatar = toAbsolute(a.avatar) })
      return data
    }
    return { songs: [], artists: [] }
  } catch (e) {
    console.warn('Search failed:', e.message)
    return { songs: [], artists: [] }
  }
}

export async function searchSongs(keyword) {
  try {
    const res = await apiFetch(`${API_BASE}/search?keyword=${encodeURIComponent(keyword)}&type=song`)
    const json = await res.json()
    if (json.code === 200) return json.data.songs || []
    return []
  } catch (e) {
    console.warn('Song search failed:', e.message)
    return []
  }
}

export async function searchArtists(keyword) {
  try {
    const res = await apiFetch(`${API_BASE}/search?keyword=${encodeURIComponent(keyword)}&type=artist`)
    const json = await res.json()
    if (json.code === 200) return json.data.artists || []
    return []
  } catch (e) {
    console.warn('Artist search failed:', e.message)
    return []
  }
}

// 获取播放地址。quality: standard/high/lossless（音质档位，由播放器选择并持久化）。
// detect=true 时后端同时探测该歌曲可用音质，返回 { url, availableQualities }
// refresh=true 时后端跳过播放地址缓存强制重新解析，用于播放失败后的重试：
// 缓存里可能正是那条已过期的签名中转地址，不跳缓存重试必然再失败一次
export async function getSongUrl(song, quality = 'standard', detect = false, refresh = false) {
  const isThirdParty = song.isThirdParty
  // 第三方歌曲播放用 platformId（官方ID），官方歌曲播放用 platformId 或 id
  const songId = isThirdParty ? (song.platformId || song.id) : (song.platformId || song.id)
  // 胡桃搜歌曲的 platform 是目标平台标签，真实资源来源记录在 realPlatform（如网易云ID），请求播放地址需用它
  const reqPlatform = isThirdParty && song.realPlatform ? song.realPlatform : song.platform
  const params = new URLSearchParams({
    platform: reqPlatform,
    id: songId
  })
  if (isThirdParty) params.set('source', 'thirdparty')
  if (refresh) params.set('refresh', '1')
  if (song.title) params.set('title', song.title)
  if (song.artist) params.set('artist', song.artist)
  if (quality && quality !== 'standard') params.set('quality', quality)
  if (detect) params.set('detect', '1')
  if (song.bvid) params.set('bvid', song.bvid)
  if (song.cid) params.set('cid', song.cid)
  if (song.auid) params.set('auid', song.auid)
  if (song.platformSongMid) params.set('mid', song.platformSongMid)
  if (song.platformMediaMid) params.set('mediaMid', song.platformMediaMid)
  if (song.sourceUrl) params.set('sourceUrl', song.sourceUrl)
  if (song.musicId) params.set('musicId', song.musicId)
  if (song.contentId) params.set('contentId', song.contentId)
  if (song.copyrightId) params.set('copyrightId', song.copyrightId)

  try {
    // 播放地址解析 10 秒超时（与播放器 10 秒转圈上限一致），超时按解析失败处理；
    // 后台音质探测放宽到 15 秒，避免探测被误杀（不阻塞播放）
    const timeout = detect ? 15000 : 10000
    const res = await apiFetch(`${API_BASE}/song/url?${params}`, { timeout })
    const json = await res.json()
    if (json.code === 200 && json.data?.url) {
      // 探测时返回对象（含可用音质列表），否则返回 url 字符串，兼容两种调用方式
      // 播放地址可能是后端代理的相对路径，APK 里需转成绝对地址
      if (detect) return { url: toAbsolute(json.data.url), availableQualities: json.data.availableQualities || ['standard'] }
      return toAbsolute(json.data.url)
    }
  } catch (e) {
    console.warn('Get song URL failed:', e.message)
  }
  // 拿不到真实音频时返回空，由播放器提示"无法获取"并跳下一首，不再回退 demo
  if (detect) return { url: null, availableQualities: ['standard'] }
  return null
}

export async function getLyrics(song) {
  const platform = song.isThirdParty && song.realPlatform ? song.realPlatform : song.platform
  // 下载记录的 id 带 download_ 前缀，歌词查询需还原原始 ID（platformId 缺失时兜底）
  const rawId = String(song.platformId || song.id || '').replace(/^download_/, '')
  const params = new URLSearchParams({ platform, id: rawId })
  if (song.platformSongMid) params.set('mid', song.platformSongMid)
  if (song.lyricUrl) params.set('lyricUrl', song.lyricUrl)
  // 酷狗官方歌词接口需要歌曲时长（毫秒）
  if (platform === '酷狗音乐' && song.durationMs) params.set('timelength', song.durationMs)
  try {
    const res = await apiFetch(`${API_BASE}/song/lyrics?${params}`)
    const json = await res.json()
    if (json.code === 200 && json.data) return json.data
    return { lyrics: '', transLyrics: '' }
  } catch {
    return { lyrics: '', transLyrics: '' }
  }
}

// 本地导入歌模糊匹配歌词：服务端跨平台搜索 + 打分 + 取词一步到位
// opts（P2 纠错用）：mode:'candidates' 回候选列表（不取词）、exclude:'平台|id,...' 换一批、fresh 跳过负缓存
// 返回 { matched, confidence, matchSource, lyrics, transLyrics } 或 { candidates }，失败/离线返回 null
export async function matchLyrics(song, opts = {}) {
  const params = new URLSearchParams({ title: song.title || '' })
  if (song.artist) params.set('artist', song.artist)
  if (song.durationMs) params.set('durationMs', String(song.durationMs))
  if (opts.mode) params.set('mode', opts.mode)
  if (opts.exclude) params.set('exclude', opts.exclude)
  if (opts.fresh) params.set('fresh', '1')
  try {
    const res = await apiFetch(`${API_BASE}/song/match-lyrics?${params}`)
    const json = await res.json()
    if (json.code === 200 && json.data) return json.data
  } catch (e) {
    console.warn('Match lyrics failed:', e.message)
  }
  return null
}

// 获取歌手歌曲。artistName 可选，供 B站/抖音/咪咕等需按歌手名辅助搜索的平台使用；
// page 用于咪咕分页加载。返回 { songs, hasMore }
export async function fetchLatestVersion() {
  try {
    const res = await apiFetch(`${API_ORIGIN}/api/version`)
    const json = await res.json()
    if (json.code === 200 && json.data?.version) {
      return {
        version: String(json.data.version),
        apkUrl: toAbsolute(json.data.apkUrl),
        notes: json.data.notes || ''
      }
    }
  } catch (e) {
    console.warn('Fetch latest version failed:', e.message)
  }
  return null
}

export async function thirdPartySearch(keyword, platform, timeout) {
  let url = `${API_BASE}/search/thirdparty?keyword=${encodeURIComponent(keyword)}`
  if (platform) url += `&platform=${encodeURIComponent(platform)}`
  try {
    // 默认沿用 apiFetch 的 30 秒；VIP 播放匹配传入 10 秒，避免起播转圈过久
    const res = await apiFetch(url, timeout ? { timeout } : undefined)
    const json = await res.json()
    if (json.code === 200) {
      const data = json.data
      if (Array.isArray(data?.songs)) data.songs.forEach(s => { if (s) s.cover = toAbsolute(s.cover) })
      return data
    }
    return { songs: [] }
  } catch (e) {
    console.warn('Third-party search failed:', e.message)
    return { songs: [] }
  }
}

export async function getArtistSongs(platform, artistId, artistName, page = 1) {
  let url = `${API_BASE}/song/artist?platform=${encodeURIComponent(platform)}&artistId=${encodeURIComponent(artistId)}`
  if (artistName) url += `&name=${encodeURIComponent(artistName)}`
  if (page && page > 1) url += `&page=${page}`
  try {
    const res = await apiFetch(url)
    const json = await res.json()
    if (json.code === 200) {
      // 歌手歌曲封面可能是代理相对路径，APK 里统一转绝对地址
      const data = json.data
      if (Array.isArray(data?.songs)) data.songs.forEach(s => { if (s) s.cover = toAbsolute(s.cover) })
      return data
    }
    return { songs: [], hasMore: false }
  } catch (e) {
    console.warn('Get artist songs failed:', e.message)
    return { songs: [], hasMore: false }
  }
}

// 站点点击统计：页脚展示「今日点击 / 总点击」。
// 失败时返回 null，由调用方保持占位，不因为统计接口异常影响页面
export async function fetchClickStats() {
  try {
    const res = await apiFetch(`${API_BASE}/stats/clicks`)
    const json = await res.json()
    if (json.code === 200 && json.data) return json.data
    return null
  } catch (e) {
    console.warn('Fetch click stats failed:', e.message)
    return null
  }
}
