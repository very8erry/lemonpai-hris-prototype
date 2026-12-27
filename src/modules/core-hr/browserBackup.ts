import { ATS_STORAGE_KEY, defaultEnterpriseAtsState, type EnterpriseAtsState } from '../recruiting/enterpriseAtsData'
import { TRACKER_STORAGE_KEY, defaultTrackerState, type TrackerState } from '../operations/regulatoryTracker'

export type BrowserBackup = {
  version: 1
  enterpriseAts: EnterpriseAtsState
  tracker: Omit<TrackerState,'config'> & {
    config: Pick<TrackerState['config'],'enabledSiteIds'|'lastCheckedAt'>
  }
}

function invalid():never {
  throw Error('채용·업무 변동 추적 백업 형식이 올바르지 않습니다. 원본을 확인하세요.')
}

function strings(value:unknown):value is string[] {
  return Array.isArray(value) && value.every(v=>typeof v==='string')
}

function checkRows(rows:unknown,fields:string[]) {
  if (!Array.isArray(rows)) invalid()
  const ids=new Set<string>()
  for (const row of rows) {
    if (!row || typeof row.id!=='string' || !row.id || ids.has(row.id) ||
      fields.some(k=>typeof row[k]!=='string')) invalid()
    ids.add(row.id)
  }
}

// Only the two application records are portable. The bridge URL and device settings stay local.
function portable(value:BrowserBackup):BrowserBackup {
  if (value?.version!==1 || !value.enterpriseAts || !value.tracker?.config) invalid()
  const {channels,jobs,candidates,automations,talentPool}=value.enterpriseAts
  checkRows(channels,['name','category'])
  checkRows(jobs,['title','team'])
  checkRows(candidates,['name','jobId','stage','source'])
  checkRows(automations,['name','trigger','action'])
  checkRows(talentPool,['name','role'])
  if (jobs.some(j=>!strings(j.publishedChannels)) ||
    candidates.some(c=>!strings(c.tags)||!Array.isArray(c.scorecards)||
      c.scorecards.some(card=>!card?.scores))) invalid()
  const {notices,keywords,config}=value.tracker
  checkRows(notices,['title','summary','siteName','siteId','status','publishedAt','sourceUrl'])
  checkRows(keywords,['keyword','siteId'])
  if (!strings(config.enabledSiteIds) || (config.lastCheckedAt!==null && typeof config.lastCheckedAt!=='string') ||
    notices.some(n=>!strings(n.actionChecklist)||!strings(n.impactModules))) invalid()
  return {
    version:1,
    enterpriseAts:{channels,jobs,candidates,automations,talentPool},
    tracker:{notices,keywords,config:{enabledSiteIds:config.enabledSiteIds,lastCheckedAt:config.lastCheckedAt}},
  }
}

export function captureBrowserBackup(storage:Storage):BrowserBackup {
  const ats=storage.getItem(ATS_STORAGE_KEY)
  const tracker=storage.getItem(TRACKER_STORAGE_KEY)
  return portable({
    version:1,
    enterpriseAts:ats===null ? defaultEnterpriseAtsState() : JSON.parse(ats),
    tracker:tracker===null ? defaultTrackerState() : JSON.parse(tracker),
  })
}

export async function restoreBrowserBackup(storage:Storage, payload:BrowserBackup, restoreDb:()=>Promise<void>) {
  const {enterpriseAts,tracker}=portable(payload)
  const restored:TrackerState={...tracker,config:{
    ...tracker.config,mode:'LOCAL_ONLY',bridgeUrl:'',lastCheckMessage:'백업에서 복원 · 로컬 모드',
  }}
  const changes=[
    [ATS_STORAGE_KEY,JSON.stringify(enterpriseAts)],
    [TRACKER_STORAGE_KEY,JSON.stringify(restored)],
  ]
  const previous=changes.map(([key])=>storage.getItem(key))
  let written=0
  try {
    for (const [key,data] of changes) {
      storage.setItem(key,data)
      written++
    }
    await restoreDb()
  } catch (err) {
    // Write failures (including quota) precede any DB import. Undo only this operation's writes.
    for (let i=written-1;i>=0;i--) {
      const [key,data]=changes[i], old=previous[i]
      if (storage.getItem(key)!==data) continue
      if (old===null) storage.removeItem(key)
      else storage.setItem(key,old)
    }
    throw err
  }
}
