import type { Guide } from './model.ts'
import { recent } from './data/recent.ts'
import { middle } from './data/middle.ts'
import { early } from './data/early.ts'
import { extra } from './data/extra.ts'

// #400 的十一套按原文排序。其余补充玩法可查，避免将开服阵容当作新版强度榜。
export const featured = [773,783,775,780,779,765,754,781,400,748,774]
const priority = [...featured,782,39713,777,776,757,755,771,760,759,763,766,756,768,770]
function order(id: number) {
  const n = priority.indexOf(id)
  return n < 0 ? priority.length : n
}
export const guides: Guide[] = [...recent, ...middle, ...early, ...extra].sort((a,b) => order(a.id) - order(b.id))
export function citation(g: Guide) {
  if (g.id < 0) return '自建阵容'
  const article = g.id > 10000 ? Math.floor(g.id/100) : g.id
  return '林小北  ·  S19  ·  ' + (featured.includes(g.id) ? '19.2D 推荐' : '补充玩法') + '  ·  #' + article
}
