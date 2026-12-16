import axios from 'axios'
import { miguThirdPartyApis } from './hutao-migu.js'
import { fetchWithFallback } from './thirdPartyApis.js'

const BASE = 'https://app.c.nf.migu.cn'
const SEARCH_BASE = 'http://app.c.nf.migu.cn'

const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Referer': 'https://music.migu.cn/',
  'Origin': 'https://music.migu.cn',
  'Channel': '014X031'
}

const RANK_IDS = [
  { id: '27186466', name: '热歌榜' },
  { id: '27553319', name: '新歌榜' },
  { id: '27553408', name: '原创榜' }
]

// 咪咕 VIP/付费标记统一判定。
// 三条数据来源（榜单 contents、搜索 items、歌手页 songItem）字段口径不一致：
//   榜单外层给 item.vip === '1'，搜索/歌手页给 song.restrictType === 1，
//   showTags 里的 'vip' 标签只在部分接口出现且不总是准确。
// 原来三处各写一套，导致榜单能判出的 VIP 歌在歌手页漏判；一旦漏判，
// 前端 song.vip 为 false 就不会触发"换平台播放"，直接掉进"无法获取、2 秒跳过"。
// 这里统一为：任一信号命中即视为 VIP（宁可多判一次换源，也不漏判导致播放失败）。
// 参数 s 是歌曲对象本体，outer 是榜单/列表中包在歌曲外层的原始项（可选）。
function isVipSong(s, outer) {
  const a = s || {}
  const b = outer || {}
  // 数字 1 与字符串 '1' 都算命中：不同接口的类型不一致
  const isOne = v => v === 1 || v === '1' || v === true
  return isOne(a.restrictType) || isOne(b.restrictType)
    || isOne(a.vip) || isOne(b.vip)
    || !!a.showTags?.includes?.('vip') || !!b.showTags?.includes?.('vip')
    || !!a.showTagsStr?.includes?.('vip') || !!b.showTagsStr?.includes?.('vip')
}

function mapSong(item) {
  const s = item.songData ? (typeof item.songData === 'string' ? JSON.parse(item.songData) : item.songData) : item
  return {
    id: `migu_${item.contentId || item.resId || s.contentId || s.songId}`,
    platformId: item.contentId || item.resId || s.contentId || '',
    title: item.txt || item.songName || s.songName || '',
    artist: item.txt2 || s.singerList?.map(si => si.name).join(' / ') || '',
    artistId: s.singerList?.[0]?.id ? `migu_artist_${s.singerList[0].id}` : '',
    album: item.txt3 || s.album || '',
    cover: item.img?.startsWith('http') ? item.img : (s.img1?.startsWith('http') ? s.img1 : `https://d.musicapp.migu.cn${item.img || s.img1 || ''}`),
    duration: formatDuration((s.duration || 0)),
    durationMs: (s.duration || 0) * 1000,
    platform: '咪咕音乐',
    audioUrl: '',
    vip: isVipSong(s, item),
    contentId: item.contentId || item.resId || s.contentId || '',
    copyrightId: item.copyrightId || s.copyrightId || ''
  }
}

export async function getToplist(order, sublistIndex) {
  // 无 sublistIndex：只返回元数据
  if (sublistIndex == null) {
    return RANK_IDS.map(r => ({ name: r.name, cover: '', songs: [] }))
  }

  // 有 sublistIndex：只拉该榜单的歌曲
  const idx = Math.min(sublistIndex, RANK_IDS.length - 1)
  const rank = RANK_IDS[idx]
  const result = RANK_IDS.map(r => ({ name: r.name, cover: '', songs: [] }))

  try {
    const { data } = await axios.get(`${SEARCH_BASE}/bmw/rank/rank-info/v1.0`, {
      headers, params: { pageNo: 1, rankId: rank.id, pageSize: 50 }, timeout: 10000
    })
    if (data?.code === '000000' && data?.data?.contents?.length) {
      const songs = data.data.contents.map(mapSong)
      result[idx].songs = songs
      result[idx].cover = data.data.contents[0]?.img || songs[0]?.cover || ''
    }
  } catch (e) {
    console.error(`MiGu rank ${rank.name} error:`, e.message)
  }
  return result
}

export async function searchSongs(keyword, limit = 50) {
  try {
    const { data } = await axios.get(`${SEARCH_BASE}/bmw/search/song/v1.0`, {
      headers,
      params: { pageNo: 1, text: keyword },
      timeout: 8000
    })
    const items = data?.data?.items || []
    return items.slice(0, limit).map(item => {
      const s = item.song || item
      return {
        id: `migu_${s.contentId || s.songId}`,
        platformId: s.contentId || '',
        title: s.songName || s.txt || '',
        artist: s.singerList?.map(si => si.name).join(' / ') || s.txt2 || '',
        artistId: s.singerList?.[0]?.id ? `migu_artist_${s.singerList[0].id}` : '',
        album: s.album || s.txt3 || '',
        cover: s.img1?.startsWith('http') ? s.img1 : `https://d.musicapp.migu.cn${s.img1 || ''}`,
        duration: formatDuration(s.duration || 0),
        durationMs: (s.duration || 0) * 1000,
        platform: '咪咕音乐',
        audioUrl: '',
        vip: isVipSong(s, item),
        contentId: s.contentId || '',
        copyrightId: s.copyrightId || ''
      }
    })
  } catch (e) {
    console.error('MiGu search error:', e.message)
    return []
  }
}

// 搜索咪咕歌手：用全能搜索接口(search_all.do)一次拿到歌手列表 + 最佳歌手完整信息，
// 其中 bestShowResultData.songCount 才是准确的单曲数（singer/info 的 txt5 是含伴奏/翻唱等全部资源，数字偏大）
export async function searchArtists(keyword, limit = 20) {
  try {
    const { data } = await axios.get('https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do', {
      headers,
      params: {
        text: keyword,
        pageNo: 1,
        pageSize: 20,
        // 只搜歌手并返回最佳匹配（bestShow），减少无关数据
        searchSwitch: JSON.stringify({ song: 0, album: 0, singer: 1, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 1 })
      },
      timeout: 8000
    })
    const list = data?.singerResultData?.result || []
    const best = data?.bestShowResultData?.result?.[0]
    // 歌手搜索结果无粉丝数，逐个歌手并行请求 singer/info 详情补充（txt4=粉丝数）
    const stats = await Promise.allSettled(list.map(a =>
      axios.get('https://app.c.nf.migu.cn/pc/bmw/singer/info/v1.1', {
        headers,
        params: { singerId: a.id },
        timeout: 8000
      }).then(r => {
        const contents = r.data?.data?.contents || []
        for (const c of contents) {
          if (c.view === 'ZJ-SingerDetail-Scroll') {
            return { fans: c.contents?.[0]?.txt4 || '' }
          }
        }
        return {}
      })
    ))
    return list.slice(0, limit).map((a, i) => {
      const st = stats[i]?.status === 'fulfilled' ? stats[i].value : {}
      // 只有最佳歌手（bestShow）有准确的单曲数/头像/地区，其余歌手取不到则留空
      const isBest = best && String(best.id) === String(a.id)
      return {
        id: `migu_artist_${a.id}`,
        platformId: a.id,
        name: a.name || best?.singerName || '',
        avatar: isBest ? best.singerPicUrl?.[0]?.img || '' : '',
        region: isBest ? best.singerArea || '未知' : '未知',
        genre: '未知',
        fans: Number(st.fans) || 0,
        songCount: isBest ? Number(best.songCount) || 0 : 0,
        platform: '咪咕音乐'
      }
    })
  } catch (e) {
    console.error('MiGu artist search error:', e.message)
    return []
  }
}

// 获取咪咕歌手歌曲：使用咪咕官方歌手歌曲接口（app.c.nf.migu.cn），
// 支持分页（pageNo），每页 50 首；hasMore 依据接口返回的 nextPageUrl 判断
export async function getArtistSongs(singerId, artistName, pageNo = 1) {
  if (!singerId) return { songs: [], hasMore: false }
  try {
    const { data } = await axios.get('https://app.c.nf.migu.cn/pc/bmw/singer/song/v1.0', {
      headers,
      params: { pageNo, singerId, type: 1 },
      timeout: 8000
    })
    const contents = data?.data?.contents || []
    let items = []
    for (const c of contents) {
      if (c.view === 'ZJ-Singer-Song-Scroll') {
        items = (c.contents || []).filter(x => x.view === 'ZJ-Singer-Song-Item')
        break
      }
    }
    const songs = items.map(item => {
      const s = item.songItem || item
      return {
        id: `migu_${s.contentId || item.resId}`,
        platformId: s.contentId || item.resId || '',
        title: s.songName || item.txt || '',
        artist: s.singerList?.map(si => si.name).join(' / ') || item.txt2 || '',
        artistId: s.singerList?.[0]?.id ? `migu_artist_${s.singerList[0].id}` : '',
        album: s.album || item.txt3 || '',
        cover: (s.img1?.startsWith('http') ? s.img1 : `https://d.musicapp.migu.cn${s.img1 || item.img || ''}`),
        duration: formatDuration(s.duration || 0),
        durationMs: (s.duration || 0) * 1000,
        platform: '咪咕音乐',
        audioUrl: '',
        vip: isVipSong(s, item),
        contentId: s.contentId || '',
        copyrightId: s.copyrightId || ''
      }
    })
    // 存在 nextPageUrl 说明还有下一页
    return { songs, hasMore: !!data?.data?.header?.nextPageUrl }
  } catch (e) {
    console.error('MiGu artist songs error:', e.message)
    return { songs: [], hasMore: false }
  }
}

// 咪咕音质档位映射：PQ=标准 HQ=高音质 SQ=无损（HQ/SQ 一般需要会员，获取失败时由路由回退标准）
const TONE_MAP = { standard: 'PQ', high: 'HQ', lossless: 'SQ' }

// 取播放地址。
// officialOnly=true 时只走官方接口，拿不到立即返回 null，不在函数内部再串第三方。
// 这是给路由层双路竞速用的：路由那边已经并行挂了"酷我搜索→第三方解析"的兜底，
// 若这里也串一层第三方，两条兜底链会重复跑，而且官方这条要等第三方源全部超时
// （实测 3 秒以上）才算失败，直接把竞速窗口浪费掉 —— VIP 歌的总耗时就是这么被拖长的。
export async function getSongUrl(contentId, copyrightId, quality = 'standard', officialOnly = false) {
  // 1. 先尝试官方 API
  try {
    const { data } = await axios.get(`${BASE}/MIGUM3.0/strategy/pc/listen/v1.0`, {
      headers,
      params: { contentId, copyrightId, resourceType: '2', toneFlag: TONE_MAP[quality] || 'PQ' },
      // 官方接口正常约 370ms 返回；原 10 秒超时会在官方挂起时拖垮整条兜底链（P1 压缩到 5 秒）
      timeout: 5000
    })
    if (data?.code === '000000' && data?.data?.url) {
      return data.data.url
    }
  } catch (e) {
    console.error('MiGu official API error:', e.message)
  }

  if (officialOnly) return null

  // 2. 官方 API 失败时，使用第三方 API（歌词/独立调用等不走竞速的场景仍保留这条兜底）
  // 注意：2026-12-16 源清理后 miguThirdPartyApis 已为空（唯一的 gdstudio-migu 返回 503/超时），
  // 这里会直接返回 null —— 咪咕目前完全依赖官方接口。补到新源后无需改这里的代码
  console.log(`[MiGu] Official API failed for ${contentId}, trying third-party APIs...`)
  const result = await fetchWithFallback(miguThirdPartyApis, contentId, quality)
  return result?.url || null
}

// 探测歌曲可用音质：接口返回 dialogInfo（如"会员专属音质，请先登录"）视为该音质不可用
export async function detectQualities(contentId, copyrightId) {
  const result = []
  try {
    const probes = [
      { q: 'lossless', tone: 'SQ' },
      { q: 'high', tone: 'HQ' },
      { q: 'standard', tone: 'PQ' }
    ]
    for (const p of probes) {
      const { data } = await axios.get(`${BASE}/MIGUM3.0/strategy/pc/listen/v1.0`, {
        headers,
        params: { contentId, copyrightId, resourceType: '2', toneFlag: p.tone },
        // 三档探测是串行的，单档 10 秒会让探测最坏拖到 30 秒（P1 压缩到 5 秒）
        timeout: 5000
      })
      const d = data?.data
      if (data?.code === '000000' && d && !d.dialogInfo) {
        result.push(p.q)
      }
    }
  } catch (e) {
    console.error('MiGu detect qualities error:', e.message)
  }
  return result.length ? result : ['standard']
}

export async function getLyrics(contentId) {
  try {
    const { data } = await axios.get(`${BASE}/resource/song/by-contentids/v2.0`, {
      headers,
      params: { contentId },
      timeout: 8000
    })
    if (data?.code === '000000' && data?.data?.[0]?.lrcUrl) {
      const lrcUrl = data.data[0].lrcUrl
      const { data: lrcContent } = await axios.get(lrcUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 8000
      })
      return { lyrics: lrcContent, transLyrics: '' }
    }
    return null
  } catch (e) {
    console.error('MiGu lyrics error:', e.message)
    return null
  }
}

function formatDuration(s) {
  if (!s) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}
