/** Verify browser_type's focus marker path: focus an element, read its center via
 *  the same activeElement logic as lib/index.js focusPoint(), overlay the marker,
 *  and confirm the marked screenshot differs from clean and the overlay removes.
 *  node tests/focus.mjs
 */
import { BrowserHost } from '../lib/cdp.js';
import { clickAt, evaluate, navigate, screenshot } from '../lib/page.js';

const host = new BrowserHost({ port: 9475, headless: true, width: 640, height: 420 });
const MARK_ID = 'dsh-bg-vi-probe';

try {
  const conn = await host.page();
  await navigate(conn, 'https://example.com/', { timeoutMs: 20000 });
  await new Promise((r) => setTimeout(r, 300));
  // put a focusable input at a known spot, focus it
  await evaluate(conn, `(() => {
    document.body.innerHTML = '<input id="i" style="position:fixed;left:160px;top:120px;width:260px;height:34px;font-size:18px">';
    document.getElementById('i').focus();
    return !!document.activeElement && document.activeElement.id === 'i';
  })()`);

  // mirror lib/index.js focusPoint(): read activeElement center
  const fp = await evaluate(conn, `(() => {
    const el = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r || r.width < 1 || r.height < 1) return null;
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  console.log('focusPoint ->', JSON.stringify(fp));
  // input is left:160 top:120 w:260 h:34 (+ default browser border ~+2 each side).
  // assert fp lands inside the element's actual bounding box, not the hardcoded content center
  const right = fp && fp.x >= 156 && fp.x <= 424 && fp.y >= 116 && fp.y <= 160;
  console.log('center lies inside focused element box:', right);

  // clean shot, then marked shot, then remove, then restored
  const clean = await screenshot(conn);
  await evaluate(conn, `(() => {
    const x=${fp.x}, y=${fp.y}, r=16;
    document.getElementById('${MARK_ID}')?.remove();
    const h=document.createElement('div'); h.id='${MARK_ID}'; const s=h.style;
    s.position='fixed'; s.left='0'; s.top='0'; s.width='0'; s.height='0'; s.zIndex='2147483647'; s.pointerEvents='none';
    const ring=document.createElement('div');
    Object.assign(ring.style,{position:'fixed',left:(x-r)+'px',top:(y-r)+'px',width:(r*2)+'px',height:(r*2)+'px',borderRadius:'50%',boxSizing:'border-box',border:'3px solid rgba(255,80,60,0.95)',boxShadow:'0 0 0 2px rgba(255,255,255,0.9)',background:'rgba(255,80,60,0.10)',pointerEvents:'none'});
    h.append(ring); document.documentElement.appendChild(h); return 1;
  })()`);
  const marked = await screenshot(conn);
  const differs = marked.length !== clean.length || !marked.equals(clean);
  await evaluate(conn, `(() => { document.getElementById('${MARK_ID}')?.remove(); return 1; })()`);
  const after = await screenshot(conn);
  const restored = after.length === clean.length;

  console.log('clean bytes:', clean.length);
  console.log('marked bytes:', marked.length, 'differs:', differs);
  console.log('removed then restored:', restored);
  const pass = right === true && differs === true && restored === true;
  console.log(pass ? '\nRESULT: PASS' : '\nRESULT: FAIL');
  process.exitCode = pass ? 0 : 1;
} catch (error) {
  console.log(`ERROR ${error?.message ?? error}`);
  process.exitCode = 1;
} finally {
  await host.shutdown().catch(() => {});
}
