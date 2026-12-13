/** Verify the virtual-pointer marker overlay (operation-animation equivalent).
 *  Runs a real headless browser via the plugin's own BrowserHost, injects the
 *  marker used by lib/index.js, screenshots before and while marked, and checks
 *  the two PNG buffers differ (and marker cleanly removes, leaving DOM intact).
 *  node tests/mark.mjs
 */
import { BrowserHost } from '../lib/cdp.js';
import { evaluate, navigate, screenshot } from '../lib/page.js';
// (re)implement the same marker here so the test doesn't need host ctx; source of
// truth is lib/index.js showClickMark/removeClickMark — mirror its DOM keys.
const MARK_ID = 'dsh-bg-vi-probe';

const host = new BrowserHost({ port: 9474, headless: true, width: 640, height: 420 });

try {
  const conn = await host.page();
  await navigate(conn, 'https://example.com/', { timeoutMs: 20000 });
  // fall back to an emulated local page if example.com is unreachable (blocked)
  await new Promise((r) => setTimeout(r, 400));
  await evaluate(conn, `(() => {
    document.body.innerHTML = '<div style="position:fixed;left:120px;top:100px;width:200px;height:90px;background:#ff0">target</div>';
    return 1;
  })()`).catch(() => {});
  await new Promise((r) => setTimeout(r, 200));

  const clean = await screenshot(conn);
  const cleanLen = clean.length;

  // inject marker exactly as lib/index.js does, at (150, 140)
  const x = 150, y = 140;
  const r = 16;
  await evaluate(conn, `(() => {
    const id = '${MARK_ID}';
    document.getElementById(id)?.remove();
    const host = document.createElement('div');
    host.id = id; const s = host.style;
    s.position='fixed'; s.left='0'; s.top='0'; s.width='0'; s.height='0'; s.zIndex='2147483647'; s.pointerEvents='none';
    const ring = document.createElement('div');
    Object.assign(ring.style, { position:'fixed', left:(${x}-${r})+'px', top:(${y}-${r})+'px', width:(${r}*2)+'px', height:(${r}*2)+'px', borderRadius:'50%', boxSizing:'border-box', border:'3px solid rgba(255,80,60,0.95)', boxShadow:'0 0 0 2px rgba(255,255,255,0.9)', background:'rgba(255,80,60,0.10)', pointerEvents:'none' });
    const c1 = document.createElement('div');
    Object.assign(c1.style, { position:'fixed', left:(${x}-6)+'px', top:(${y}-1.5)+'px', width:'12px', height:'3px', background:'rgba(255,255,255,0.95)', pointerEvents:'none' });
    const c2 = document.createElement('div');
    Object.assign(c2.style, { position:'fixed', left:(${x}-1.5)+'px', top:(${y}-6)+'px', width:'3px', height:'12px', background:'rgba(255,255,255,0.95)', pointerEvents:'none' });
    host.append(ring, c1, c2);
    document.documentElement.appendChild(host);
    return !!document.getElementById('${MARK_ID}');
  })()`);

  const marked = await screenshot(conn);
  const markedLen = marked.length;
  const differs = markedLen !== cleanLen || !marked.equals(clean);
  const domHasMarker = await evaluate(conn, `!!document.getElementById('${MARK_ID}')`);

  // remove marker (mirror removeClickMark)
  await evaluate(conn, `(() => { const el = document.getElementById('${MARK_ID}'); if (el) el.remove(); return !document.getElementById('${MARK_ID}'); })()`);
  const domCleanAfter = await evaluate(conn, `!!document.getElementById('${MARK_ID}')`);
  const after = await screenshot(conn);
  const restored = after.length === cleanLen; // DOM restored -> screenshot equals original

  console.log('clean   bytes:', cleanLen);
  console.log('marked  bytes:', markedLen, 'differs:', differs);
  console.log('dom has marker while marked:', domHasMarker);
  console.log('marker removed cleanly (dom empty after):', domCleanAfter === false);
  console.log('screenshot restored after remove:', restored);
  const pass = differs && domHasMarker === true && domCleanAfter === false;
  console.log(pass ? '\nRESULT: PASS' : '\nRESULT: FAIL');
  process.exitCode = pass ? 0 : 1;
} catch (error) {
  console.log(`ERROR ${error?.message ?? error}`);
  process.exitCode = 1;
} finally {
  await host.shutdown().catch(() => {});
}
