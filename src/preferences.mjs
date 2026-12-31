// Keep only this toggle. No FIT contents, coordinates or viewport are persisted.
const key='rideline.onlineMap.v1'
export function prefersOnline(){
 try { return globalThis.localStorage.getItem(key)!=='off' }
 catch { return true }
}
export function rememberOnline(enabled){
 try { globalThis.localStorage.setItem(key,enabled?'on':'off');return true }
 catch { return false }
}
