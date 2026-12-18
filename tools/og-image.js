// Draws src/og.png, the 1200x630 link-preview image. Run on a Mac: osascript -l JavaScript tools/og-image.js "$PWD/src/og.png"
ObjC.import('AppKit');
function run(argv) {
  const out = argv[0];
  const W = 1200, H = 630, M = 72;
  const rgb = (r, g, b) => $.NSColor.colorWithSRGBRedGreenBlueAlpha(r / 255, g / 255, b / 255, 1);
  const ink = rgb(10, 10, 10), green = rgb(0, 168, 107), greenText = rgb(0, 112, 74), mut = rgb(74, 74, 74), soft = rgb(241, 241, 238);

  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, W, H, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  rep.setSize($.NSMakeSize(W, H));
  const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  $.NSGraphicsContext.saveGraphicsState;
  $.NSGraphicsContext.setCurrentContext(ctx);

  const fill = (c, x, y, w, h) => { c.setFill; $.NSBezierPath.fillRect($.NSMakeRect(x, y, w, h)); };
  const font = (size, bold) => bold ? $.NSFont.boldSystemFontOfSize(size) : $.NSFont.systemFontOfSize(size);
  const text = (str, f, color, x, yTop, w, h, lineH) => {
    const para = $.NSMutableParagraphStyle.alloc.init;
    if (lineH) { para.minimumLineHeight = lineH; para.maximumLineHeight = lineH; }
    const attrs = $.NSMutableDictionary.alloc.init;
    attrs.setObjectForKey(f, $('NSFont'));
    attrs.setObjectForKey(color, $('NSColor'));
    attrs.setObjectForKey(para, $('NSParagraphStyle'));
    // AppKit's origin is bottom-left, so convert from a top-based y.
    $(str).drawInRectWithAttributes($.NSMakeRect(x, H - yTop - h, w, h), attrs);
  };

  // Background, left panel echoing the site's question list, and the heavy rules the site uses.
  fill($.NSColor.whiteColor, 0, 0, W, H);
  fill(soft, 0, 0, 300, H);
  fill(ink, 300, 0, 4, H);
  fill(ink, 0, H - 4, W, 4);
  fill(ink, 0, 0, W, 4);

  // Left panel: five small bars like the site's per-question charts, one green.
  const bars = [[0.35, 0.8, 0.55, 0.25, 0.15], [0.2, 0.45, 0.3, 0.9, 0.5], [0.6, 0.3, 0.75, 0.4, 0.2], [0.15, 0.25, 0.5, 0.7, 0.95]];
  const mine = [1, 3, 2, 4];
  bars.forEach((row, r) => {
    const baseY = 120 + r * 120; // from top
    row.forEach((v, i) => {
      const bh = Math.round(64 * v);
      fill(i === mine[r] ? green : ink, 60 + i * 38, H - baseY - 64, 30, bh);
    });
    fill(ink, 56, H - baseY - 66, 194, 3);
  });

  // Right: label, headline, line.
  const x = 300 + M, w = W - x - M;
  text('AI SAFETY’S OPEN QUESTIONS', font(26, true), greenText, x, 150, w, 36);
  text('Where people stand on AI safety’s open questions', font(64, true), ink, x, 208, w, 160, 74);
  text('My current leaning on each question, where everyone else stands, and a place to work out why we disagree.', font(28, false), mut, x, 386, w, 110, 38);

  $.NSGraphicsContext.restoreGraphicsState;
  const data = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSMutableDictionary.alloc.init);
  if (!data.writeToFileAtomically(out, true)) throw new Error('could not write ' + out);
  return 'wrote ' + out;
}
