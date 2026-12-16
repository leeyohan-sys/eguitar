/** 화면 크기 팝업 창 옵션 (다른 카드 창과 같게) */
function popupFeatures() {
  return [
    `width=${window.screen.availWidth}`,
    `height=${window.screen.availHeight}`,
    'left=0',
    'top=0',
    'menubar=no',
    'toolbar=no',
    'location=yes',
    'status=no',
    'scrollbars=yes',
    'resizable=yes',
  ].join(',')
}

/**
 * YouTube 를 새 탭이 아닌 팝업 창으로 연다. 이미 열려 있으면 그 창을 재사용한다.
 * winRef: 창을 기억할 useRef, name: 창 이름
 */
export function openVideoPopup(url, winRef, name) {
  const existing = winRef.current
  if (existing && !existing.closed) {
    existing.location.href = url
    existing.focus()
    return existing
  }
  const win = window.open(url, name, popupFeatures())
  winRef.current = win
  if (!win) window.alert('팝업이 차단되었습니다. 주소창의 팝업 차단 아이콘에서 이 사이트를 허용해 주세요.')
  return win
}
