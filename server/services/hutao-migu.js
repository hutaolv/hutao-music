// 公共请求头
const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'
}

import axios from 'axios'

// ==================== 咪咕音乐第三方 API ====================
export const miguThirdPartyApis = [
  /* ===== 2026-12-16 实测停用：music-api.gdstudio.xyz 返回 503 Service Temporarily Unavailable，
     standard 两轮均 4xx/5xx，lossless 两轮均 5 秒超时。
     注意：该域名同时被 gdstudio-qq / gdstudio（网易云）使用，三处一起停用了 =====
  // gdstudio-migu：固定 br=999 获取最高音质
  {
    name: 'gdstudio-migu',
    fetch: async (id, quality) => {
      const { data } = await axios.get(`https://music-api.gdstudio.xyz/api.php`, {
        params: { types: 'url', id, source: 'migu', br: 999 },
        headers, timeout: 3000
      })
      return { url: data?.url }
    }
  }
  */
]
