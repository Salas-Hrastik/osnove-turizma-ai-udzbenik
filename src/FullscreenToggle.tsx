import { useCallback, useEffect, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'

let fullscreenAttempted = false;
let wasPlatformFullscreen = false;
const fullscreenSessionKey = "platform-fullscreen-opt-out";
function rememberFullscreenExit() {
  fullscreenAttempted = true;
  try { sessionStorage.setItem(fullscreenSessionKey, "1"); } catch {}
}
function allowAutomaticFullscreen(event: MouseEvent) {
  if (fullscreenAttempted || document.fullscreenElement || !document.fullscreenEnabled ||
      !document.documentElement.requestFullscreen || !event.isTrusted ||
      event.button !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey ||
      event.altKey || event.shiftKey) return false;
  const target = event.target;
  if (!(target instanceof Element) || target.closest('input,textarea,select,label,[role="dialog"],dialog,.modal,.modal-pozadina,.modal-backdrop,audio,video,iframe,[contenteditable]')) return false;
  const safeNavigation = target.closest(".cover-open-button,.chapter-link");
  if (!safeNavigation && target.closest('button,[role="button"]')) return false;
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (link && (link.hasAttribute("download") || (link.target && link.target !== "_self") ||
      new URL(link.href, location.href).origin !== location.origin ||
      /autorska-prava|manifest-razvoja|odjava|login|aktivacija/.test(link.href))) return false;
  return !!safeNavigation || !!link || !!target.closest("main,header");
}
function readFullscreenPreference() {
  try { if (sessionStorage.getItem(fullscreenSessionKey) === "1") fullscreenAttempted = true; } catch {}
}
function observeFullscreen(setActive: (active: boolean) => void) {
  readFullscreenPreference();
  const onChange = () => {
    const current = document.fullscreenElement === document.documentElement;
    if (wasPlatformFullscreen && !current) rememberFullscreenExit();
    wasPlatformFullscreen = current;
    setActive(current);
  };
  const autoEnter = (event: MouseEvent) => {
    if (!allowAutomaticFullscreen(event)) return;
    fullscreenAttempted = true;
    void document.documentElement.requestFullscreen().catch(() => {});
  };
  document.addEventListener("fullscreenchange", onChange);
  document.addEventListener("click", autoEnter, true);
  onChange();
  return () => {
    document.removeEventListener("fullscreenchange", onChange);
    document.removeEventListener("click", autoEnter, true);
  };
}
async function togglePlatformFullscreen() {
  fullscreenAttempted = true;
  if (document.fullscreenElement === document.documentElement) {
    rememberFullscreenExit();
    await document.exitFullscreen();
  } else if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    await document.documentElement.requestFullscreen();
  }
}

/**
 * Gumb za proširenje sadržaja preko cijelog zaslona (Fullscreen API), s
 * mogućnošću smanjenja natrag. Esc i izlazak iz punog zaslona preglednikom
 * (npr. F11) automatski vraćaju ikonu/natpis u uobičajeno stanje, jer oboje
 * okida isti 'fullscreenchange' događaj.
 */
export function FullscreenToggle() {
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => observeFullscreen(setFullscreen), [])
  const toggle = useCallback(() => {
    void togglePlatformFullscreen().catch(() => {})
  }, [])

  return (
    <button
      type="button"
      className="icon-button fullscreen-badge"
      onClick={toggle}
      aria-pressed={fullscreen}
      aria-label={fullscreen ? 'Smanji na uobičajeni prikaz' : 'Proširi preko cijelog zaslona'}
      title={fullscreen ? 'Smanji zaslon (Esc)' : 'Cijeli zaslon'}
    >
      {fullscreen ? <Minimize2 /> : <Maximize2 />}
    </button>
  )
}
