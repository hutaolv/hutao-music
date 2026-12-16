import axios from 'axios'

const BASE = 'https://u.y.qq.com/cgi-bin/musicu.fcg'

const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.1 Safari/537.36',
  'Referer': 'https://y.qq.com/',
  'Origin': 'https://y.qq.com'
}

const QQ_TOP_IDS = [26, 27, 4, 62, 28, 60, 17, 72]

// QQ 音乐付费标记统一判定。
// 三个接口返回的字段命名与覆盖范围都不一样：
//   musicu（榜单）用下划线 pay_play / pay_download，且 songInfoList 里 track.pay 可能直接是数字；
//   client_search_cp（搜索）用驼峰 payplay / paydownload；
//   歌手页又是下划线。原来三处各写一套，歌手页漏了 pay_download、搜索漏了 vip 标记，
//   导致同一首歌在不同页面 vip 结论不同 —— 漏判时前端不触发换源，直接"无法获取 2 秒跳过"。
// 统一为：任一付费信号命中即视为需换源，参数 track 为接口返回的歌曲原始对象。
function isVipTrack(track) {
  const p = track?.pay
  if (p === 1 || p === '1') return true              // 少数接口 pay 字段直接给数字
  if (!p || typeof p !== 'object') return false
  const isOne = v => v === 1 || v === '1'
  return isOne(p.pay_play) || isOne(p.payplay)
    || isOne(p.pay_status)
    || isOne(p.pay_download) || isOne(p.paydownload)
    || isOne(p.vip)
}

// 获取榜单元数据（名称+封面），只调1次API，不拉歌曲
async function getToplistMeta(order) {
  const { data } = await axios.get(BASE, {
    headers,
    params: {
      format: 'json',
      data: JSON.stringify({
        comm: { ct: 24, cv: 0 },
        toplist: {
          module: 'musicToplist.ToplistInfoServer',
          method: 'GetAll',
          param: {}
        }
      })
    }
  })
  if (!data?.toplist?.data?.group) return null
  const allToplists = []
  for (const group of data.toplist.data.group) {
    for (const t of group.toplist || []) {
      allToplists.push(t)
    }
  }
  const targets = QQ_TOP_IDS.map(id => allToplists.find(t => t.topId === id)).filter(Boolean)
  const meta = targets.map(t => ({
    name: t.title,
    cover: t.headPicUrl || t.frontPicUrl,
    topId: t.topId,
    songs: []
  }))
  // HOYO-MiX 固定追加
  meta.push({ name: 'HOYO-MiX', cover: 'https://y.gtimg.cn/music/photo_new/T002R300x300M000003uz8tl04tdL8.jpg', topId: 'hoyo', songs: [] })
  return meta
}

// 按索引拉取单个子榜单的歌曲
async function getToplistSongs(metaItem, index, order) {
  if (metaItem.topId === 'hoyo') {
    const r = await getArtistSongs('001uz8tl04tdL8', 'HOYO-MiX', 1, order || 2).catch(() => null)
    return { songs: r?.songs || [], hasMore: r?.hasMore || false }
  }
  const songs = await getToplistDetail(metaItem.topId)
  return { songs: songs || [], hasMore: false }
}

export async function getToplist(order, sublistIndex) {
  try {
    const meta = await getToplistMeta(order)
    if (!meta?.length) return null

    // 无 sublistIndex：只返回元数据，不拉任何歌曲
    if (sublistIndex == null) {
      return meta
    }

    // 有 sublistIndex：只拉该子榜单的歌曲
    const idx = Math.min(sublistIndex, meta.length - 1)
    const detail = await getToplistSongs(meta[idx], idx, order)
    meta[idx].songs = detail.songs
    meta[idx].hasMore = detail.hasMore
    return meta
  } catch (e) {
    console.error('QQ toplist error:', e.message)
    return null
  }
}

async function getToplistDetail(topId) {
  try {
    const { data } = await axios.get(BASE, {
      headers,
      params: {
        format: 'json',
        data: JSON.stringify({
          comm: { ct: 24, cv: 0 },
          detail: {
            module: 'musicToplist.ToplistInfoServer',
            method: 'GetDetail',
            param: { topId, offset: 0, num: 100 }
          }
        })
      }
    })
    const songList = data?.detail?.data?.songInfoList || []
    return songList.map((track, i) => {
      const isVip = isVipTrack(track)
      return {
        id: `qqmusic_${track.id || track.mid}`,
        platformId: String(track.mid || track.id),
        title: track.title || track.name,
        artist: (track.singer || []).map(s => s.name).join(' / '),
        artistId: track.singer?.[0]?.mid ? `qqmusic_artist_${track.singer[0].mid}` : '',
        album: track.album?.name || track.album?.title || '',
        cover: `https://y.gtimg.cn/music/photo_new/T002R300x300M000${track.album?.mid || ''}.jpg`,
        duration: formatDuration(track.interval),
        durationMs: (track.interval || 0) * 1000,
        platform: 'QQ音乐',
        audioUrl: '',
        vip: isVip,
        platformSongMid: track.mid || track.id,
        platformMediaMid: track.file?.media_mid || track.mid
      }
    })
  } catch (e) {
    return null
  }
}

export async function searchSongs(keyword, limit = 50) {
  try {
    const { data } = await axios.get('https://c.y.qq.com/soso/fcgi-bin/client_search_cp', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.1 Safari/537.36',
        'Referer': 'https://y.qq.com/'
      },
      params: {
        w: keyword,
        t: 0,
        p: 1,
        n: limit,
        format: 'json',
        ct: 24,
        cv: 0,
        lossless: 1
      }
    })
    const songs = data?.data?.song?.list || []
    return songs.map(track => {
      // client_search_cp 返回字段是 songmid/songid/media_mid/pay.payplay（与 musicu 接口的 mid 不同），这里统一解析
      const songMid = track.songmid || track.mid
      const songId = track.songid || track.id
      return {
        id: `qqmusic_${songId || songMid}`,
        platformId: String(songMid),
        title: track.title || track.name || track.songname || '',
        artist: (track.singer || []).map(s => s.name).join(' / '),
        artistId: track.singer?.[0]?.mid ? `qqmusic_artist_${track.singer[0].mid}` : '',
        album: track.album?.name || track.albumname || '',
        cover: track.album?.mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${track.album.mid}.jpg` : (track.albummid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${track.albummid}.jpg` : ''),
        duration: formatDuration(track.interval),
        durationMs: (track.interval || 0) * 1000,
        platform: 'QQ音乐',
        audioUrl: '',
        // 付费标记统一走 isVipTrack：client_search_cp 用驼峰 payplay/pay_status
        vip: isVipTrack(track),
        platformSongMid: songMid,
        platformMediaMid: track.media_mid || track.file?.media_mid || songMid
      }
    })
  } catch (e) {
    console.error('QQ search error:', e.message)
    return []
  }
}

// 搜索歌手。QQ 音乐的歌手专用接口（search_type=2）近期经常被风控限制返回空，
// 所以优先从歌曲搜索结果中提取歌手（接口稳定），提取不到时才退回歌手搜索接口。
export async function searchArtists(keyword, limit = 20) {
  // 方案一：从歌曲搜索结果的 artistId 去重提取歌手
  try {
    const songs = await searchSongs(keyword, 50)
    const map = new Map()
    for (const s of songs) {
      if (!s.artist || !s.artistId) continue
      if (!map.has(s.artistId)) {
        map.set(s.artistId, {
          id: s.artistId,
          platformId: s.artistId.replace('qqmusic_artist_', ''),
          name: s.artist.split(' / ')[0],
          avatar: s.cover,
          region: '未知',
          genre: '未知',
          fans: 0,
          songCount: 0,
          platform: 'QQ音乐'
        })
      }
    }
    const derived = Array.from(map.values()).slice(0, limit)
    if (derived.length) return derived
  } catch (e) {
    console.error('QQ derive artists error:', e.message)
  }
  // 方案二（兜底）：调用音乐库歌手搜索接口
  try {
    const { data } = await axios.get(BASE, {
      headers,
      params: {
        format: 'json',
        data: JSON.stringify({
          comm: { ct: 24, cv: 0 },
          search: {
            module: 'music.search.SearchCgiService',
            method: 'DoSearchForQQMusicDesktop',
            param: { num_per_page: 20, page_num: 1, query: keyword, search_type: 2 }
          }
        })
      }
    })
    const artists = data?.search?.data?.body?.singer?.list || []
    return artists.slice(0, limit).map(a => ({
      id: `qqmusic_artist_${a.mid || a.id}`,
      platformId: a.mid || a.id,
      name: a.name,
      avatar: `https://y.gtimg.cn/music/photo_new/T001R300x300M000${a.mid || ''}.jpg`,
      region: a.country || '未知',
      genre: '流行',
      fans: 0,
      songCount: 0,
      platform: 'QQ音乐'
    }))
  } catch (e) {
    console.error('QQ artist search error:', e.message)
    return []
  }
}

// 获取歌手的热门歌曲。原 fcg_v8_singer_track_cp.fcg 接口已失效（返回 404），
// 改用 musichall.song_list_server 模块的 GetSingerSongList 接口。
// 获取 QQ音乐歌手歌曲：GetSingerSongList 支持 begin 偏移分页，每页 50 首，
// order: 1=最热, 2=最新（QQ 接口默认1=最热）
export async function getArtistSongs(artistMid, artistName, page = 1, order = 1) {
  try {
    const begin = (page - 1) * 50
    const { data } = await axios.get(BASE, {
      headers,
      params: {
        format: 'json',
        data: JSON.stringify({
          comm: { ct: 24, cv: 0 },
          singerTrack: {
            module: 'musichall.song_list_server',
            method: 'GetSingerSongList',
            param: { singerMid: artistMid, begin, num: 50, order }
          }
        })
      }
    })
    const st = data?.singerTrack?.data || {}
    const songs = (st.songList || []).map(item => {
      const track = item.songInfo || item
      return {
        id: `qqmusic_${track.id || track.mid}`,
        platformId: String(track.mid || track.id),
        title: track.title || track.name || track.songname || '',
        artist: (track.singer || []).map(s => s.name).join(' / '),
        artistId: `qqmusic_artist_${track.singer?.[0]?.mid || ''}`,
        album: track.album?.name || track.album?.title || '',
        cover: track.album?.mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${track.album.mid}.jpg` : '',
        duration: formatDuration(track.interval),
        durationMs: (track.interval || 0) * 1000,
        platform: 'QQ音乐',
        audioUrl: '',
        vip: isVipTrack(track),
        platformSongMid: track.mid || track.id,
        platformMediaMid: track.file?.media_mid || track.mid
      }
    })
    // 已加载数量小于总数说明还有下一页（接口返回的字段名为 totalNum）
    const total = st.totalNum || st.total || 0
    return { songs, hasMore: begin + songs.length < total }
  } catch (e) {
    console.error('QQ artist songs error:', e.message)
    return { songs: [], hasMore: false }
  }
}

// QQ 音质文件名前缀映射：M500=标准 M800=高音质 F000=无损（高音质/无损一般需会员，失败时由路由回退）
const QUALITY_FILENAME = { standard: ['M500', 'mp3'], high: ['M800', 'mp3'], lossless: ['F000', 'flac'] }

export async function getSongUrl(mid, mediaMid, quality = 'standard') {
  const guid = String(Math.floor(Math.random() * 10000000000))
  const useMid = mediaMid || mid

  // 1. 先尝试官方 API
  try {
    const [tag, ext] = QUALITY_FILENAME[quality] || QUALITY_FILENAME.standard
    const fileName = `${tag}${useMid}.${ext}`
    const { data } = await axios.get('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.1 Safari/537.36',
        'Referer': 'https://y.qq.com/'
      },
      params: {
        format: 'json',
        data: JSON.stringify({
          comm: { ct: 24, cv: 0 },
          url: {
            module: 'vkey.GetVkeyServer',
            method: 'CgiGetVkey',
            param: {
              guid,
              songmid: [useMid],
              filename: [fileName],
              songtype: [0],
              uin: '0',
              loginflag: 1,
              platform: '20'
            }
          }
        })
      },
      // 官方取地址实测 200~500ms；原 8 秒在接口挂起时会白占竞速窗口（P1 压缩到 5 秒）
      timeout: 5000
    })
    const urlData = data?.url?.data
    const urlInfo = urlData?.midurlinfo?.[0]
    if (urlInfo?.purl) {
      const sip = (urlData?.sip?.[0] || 'https://dl.stream.qqmusic.qq.com/').replace(/^http:\/\//, 'https://').replace(/\/$/, '')
      return `${sip}${urlInfo.purl.startsWith('/') ? '' : '/'}${urlInfo.purl}`
    }
    console.log(`[QQ] Official API no purl for ${mid}, response:`, JSON.stringify({ purl: urlInfo?.purl, ret: urlInfo?.ret, sip: urlData?.sip?.[0] }))
  } catch (e) {
    console.error('QQ official API error:', e.message)
  }

  // 官方 API 失败时回退到酷我第三方 API 搜索+播放
  console.log(`[QQ] Official API failed for ${mid}, trying kuwo fallback`)
  return null
}

// 探测歌曲可用音质：按各音质文件名请求，能拿到 purl 才算该音质可用
export async function detectQualities(mid, mediaMid) {
  const useMid = mediaMid || mid
  const result = []
  try {
    const probes = [
      { q: 'lossless', tag: 'F000', ext: 'flac' },
      { q: 'high', tag: 'M800', ext: 'mp3' },
      { q: 'standard', tag: 'M500', ext: 'mp3' }
    ]
    for (const p of probes) {
      const fileName = `${p.tag}${useMid}.${p.ext}`
      const { data } = await axios.get('https://u.y.qq.com/cgi-bin/musicu.fcg', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.1 Safari/537.36',
          'Referer': 'https://y.qq.com/'
        },
        params: {
          format: 'json',
          data: JSON.stringify({
            comm: { ct: 24, cv: 0 },
            url: {
              module: 'vkey.GetVkeyServer',
              method: 'CgiGetVkey',
              param: { guid: String(Math.floor(Math.random() * 10000000000)), songmid: [useMid], filename: [fileName], songtype: [0], uin: '0', loginflag: 1, platform: '20' }
            }
          })
        },
        // 探测与取地址共用同一个官方接口，超时同步压到 5 秒（三档串行，原 8 秒最坏 24 秒）
        timeout: 5000
      })
      const info = data?.url?.data?.midurlinfo?.[0]
      if (info?.purl) result.push(p.q)
    }
  } catch (e) {
    console.error('QQ detect qualities error:', e.message)
  }
  // 官方 API 探测结果不足时，不再自动降级第三方 API
  return result.length ? result : ['standard']
}

export async function getLyrics(mid) {
  try {
    const { data } = await axios.get(BASE, {
      headers,
      params: {
        format: 'json',
        data: JSON.stringify({
          comm: { ct: 24, cv: 0 },
          lyric: {
            module: 'music.musichallSong.PlayLyricInfo',
            method: 'GetPlayLyricInfo',
            param: { songmid: mid }
          }
        })
      }
    })
    if (data?.lyric?.code === 0 && data?.lyric?.data?.lyric) {
      const lyrics = Buffer.from(data.lyric.data.lyric, 'base64').toString('utf-8')
      let transLyrics = ''
      if (data.lyric.data.trans) {
        transLyrics = Buffer.from(data.lyric.data.trans, 'base64').toString('utf-8')
      }
      return { lyrics, transLyrics }
    }
    return null
  } catch (e) {
    console.error('QQ lyrics error:', e.message)
    return null
  }
}

function formatDuration(s) {
  if (!s) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}
