"""Regression check: no feed card content may be wider than its card, with long real-world text, at phone widths.
Run after `npm run build`:  npx vite preview --port 4173 &  python3 scripts/overflow-check.py"""
from playwright.sync_api import sync_playwright
LONG_SUB = "K.Cousins pass short left to T.Hockenson to MIN 16 for 3 yards (D.Barnes). Averyveryverylongunbrokenwordthatkeepsgoing · MIN · Q4 1:44 · 52m"
LONG_LEAGUE = "The Absolutely Enormous Dynasty Superflex Keeper League ($250)"
JS = """([sub, league]) => {
  const bad = [];
  document.querySelectorAll('.fe').forEach(card => {
    card.querySelectorAll('.fe-sub').forEach(e => e.textContent = sub);
    card.querySelectorAll('.lc i').forEach(e => e.textContent = league);
  });
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) bad.push('page scrolls sideways: ' + doc.scrollWidth + ' > ' + doc.clientWidth);
  document.querySelectorAll('.fe').forEach((card, i) => {
    const r = card.getBoundingClientRect();
    card.querySelectorAll('*').forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push('card ' + i + ' child ' + el.className + ' sticks out by ' + Math.round(Math.max(b.right - r.right, r.left - b.left)) + 'px');
    });
  });
  return bad.slice(0, 8);
}"""
failed = False
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (360, 390, 430):
        for view in ('Feed', 'Split'):
            pg = b.new_page(viewport={'width': w, 'height': 844})
            pg.goto('http://localhost:4173/?mock=1#/feed'); pg.wait_for_timeout(1200)
            pg.get_by_text(view, exact=True).first.click(); pg.wait_for_timeout(300)
            bad = pg.evaluate(JS, [LONG_SUB, LONG_LEAGUE])
            print(f'{w}px {view}:', 'OK' if not bad else bad)
            failed |= bool(bad)
    # Bracket screen: long team names must stay inside their cards; only the tree box may scroll sideways.
    for w in (360, 390, 430, 1280):
        pg = b.new_page(viewport={'width': w, 'height': 844})
        pg.goto('http://localhost:4173/?mock=1#/'); pg.wait_for_timeout(1200)
        pg.locator('a.cardlink').first.click(); pg.get_by_text('View playoff bracket').click(); pg.wait_for_timeout(800)
        bad = pg.evaluate("""() => {
          const bad = [], doc = document.documentElement;
          document.querySelectorAll('.bname').forEach(e => e.textContent = 'The Extraordinarily Long Team Name Appreciation Society / Another One');
          if (doc.scrollWidth > doc.clientWidth + 1) bad.push('page scrolls sideways: ' + doc.scrollWidth);
          document.querySelectorAll('.bgame,.tcard').forEach(card => {
            const r = card.getBoundingClientRect();
            card.querySelectorAll('*').forEach(el => { const x = el.getBoundingClientRect(); if (x.width && x.right > r.right + 6) bad.push(el.className + ' sticks out'); });
          });
          return bad.slice(0, 6);
        }""")
        print(f'{w}px Bracket:', 'OK' if not bad else bad)
        failed |= bool(bad)
    b.close()
raise SystemExit(1 if failed else 0)
