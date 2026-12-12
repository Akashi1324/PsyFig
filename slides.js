// Single-slide export. Coordinates and font sizes use the same 960 × 540 pt
// canvas as the preview. Every drawing primitive is a separate Office object.
(() => {
  'use strict';

  const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    `xmlns:r="${REL}"`;
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const FONTS = '<a:latin typeface="Arial"/><a:ea typeface="Yu Gothic"/><a:cs typeface="Arial"/>';
  const emu = pt => Math.round(pt * 12700);

  function escapeText(value) {
    return value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function fill(color) {
    if (!color || color === 'none') return '<a:noFill/>';
    if (!/^#[\da-f]{6}$/i.test(color)) throw new TypeError('Expected a #rrggbb color.');
    return `<a:solidFill><a:srgbClr val="${color.slice(1).toUpperCase()}"/></a:solidFill>`;
  }

  function stroke({ color, weight, dash }) {
    if (!weight || !color || color === 'none') return '<a:ln><a:noFill/></a:ln>';
    return `<a:ln w="${emu(weight)}" cap="flat">${fill(color)}` +
      `<a:prstDash val="${dash ? 'dash' : 'solid'}"/></a:ln>`;
  }

  function transform(x, y, w, h, attrs = '') {
    if (![x, y, w, h].every(Number.isFinite) || w < 0 || h < 0) {
      throw new RangeError('Invalid shape dimensions.');
    }
    return `<a:xfrm${attrs}><a:off x="${emu(x)}" y="${emu(y)}"/>` +
      `<a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
  }

  function line(s, id) {
    const { x1, y1, x2, y2 } = s;
    // A line starts at the top left of its bounding box. Flips recover
    // the original order of both endpoints, including descending segments.
    const flips = (x2 < x1 ? ' flipH="1"' : '') + (y2 < y1 ? ' flipV="1"' : '');
    const box = transform(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), flips);
    return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Line ${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>` +
      `<p:spPr>${box}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${stroke(s)}</p:spPr></p:cxnSp>`;
  }

  function shape(id, name, box, geometry, paint, body = '') {
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name} ${id}"/>` +
      `<p:cNvSpPr${body ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${box}` +
      `<a:prstGeom prst="${geometry}"><a:avLst/></a:prstGeom>${paint}</p:spPr>${body}</p:sp>`;
  }

  function textBox(s, id, lang) {
    const lines = String(s.text ?? '').split(/\r\n?|\n/);
    const w = s.width;
    const h = s.size * 1.32 * lines.length;
    const align = s.align === 'middle' ? 'ctr' : s.align === 'end' ? 'r' : 'l';
    const offset = align === 'l' ? w / 2 : align === 'r' ? -w / 2 : 0;
    // SVG rotates around the supplied text anchor. PowerPoint rotates around
    // a box's center, so rotate the vector from the anchor to that center.
    const vertical = s.angle === -90;
    const centerX = s.x + (vertical ? 0 : offset);
    const centerY = s.y - (vertical ? offset : 0);
    const box = transform(centerX - w / 2, centerY - h / 2, w, h, vertical ? ' rot="-5400000"' : '');
    const props = `lang="${lang}" sz="${Math.round(100 * s.size)}" b="${s.bold ? 1 : 0}"`;
    const paragraphs = lines.map(value =>
      `<a:p><a:pPr algn="${align}" marL="0" indent="0">` +
      '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr>' +
      `<a:r><a:rPr ${props}>${fill(s.color)}${FONTS}</a:rPr><a:t>${escapeText(value)}</a:t></a:r>` +
      `<a:endParaRPr ${props}/></a:p>`
    ).join('');
    const body = '<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr">' +
      `<a:noAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody>`;
    return shape(id, 'Label', box, 'rect', '<a:noFill/><a:ln><a:noFill/></a:ln>', body);
  }

  function draw(s, id, lang) {
    switch (s.type) {
      case 'text': return textBox(s, id, lang);
      case 'line': return line(s, id);
      case 'rect':
        return shape(id, 'Rectangle', transform(s.x, s.y, s.w, s.h), 'rect', fill(s.fill) + stroke(s));
      case 'circle':
        return shape(id, 'Circle', transform(s.x - s.r, s.y - s.r, 2 * s.r, 2 * s.r),
          'ellipse', fill(s.fill) + stroke(s));
      default: throw new TypeError('Unsupported slide shape.');
    }
  }

  function tree(objects = '') {
    return '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      `<p:grpSpPr/>${objects}</p:spTree>`;
  }

  function relationships(...targets) {
    const items = targets.map(([kind, path], i) =>
      `<Relationship Id="rId${i + 1}" Type="${REL}/${kind}" Target="${path}"/>`
    ).join('');
    return XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
  }

  // A complete, minimal slide master and theme keep the slide editable when
  // opened independently, or copied into another presentation.
  function theme() {
    const colors = {
      dk1: '000000', lt1: 'FFFFFF', dk2: '172436', lt2: 'E7ECF1',
      accent1: '2166AC', accent2: 'B24E37', accent3: '308675', accent4: '6B50A1',
      accent5: 'B07B2C', accent6: '566D84', hlink: '1666BB', folHlink: '784C93'
    };
    const palette = Object.entries(colors).map(([name, value]) =>
      `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`
    ).join('');
    const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const lines = [0.5, 1, 2].map(width =>
      `<a:ln w="${emu(width)}">${solid}<a:prstDash val="solid"/></a:ln>`
    ).join('');
    return XML + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PsyFig">
      <a:themeElements><a:clrScheme name="PsyFig">${palette}</a:clrScheme>
      <a:fontScheme name="PsyFig"><a:majorFont>${FONTS}</a:majorFont><a:minorFont>${FONTS}</a:minorFont></a:fontScheme>
      <a:fmtScheme name="PsyFig"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst>
      <a:lnStyleLst>${lines}</a:lnStyleLst>
      <a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>
      <a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  }

  function makePptx({ shapes, lang }) {
    const locale = lang === 'ja' ? 'ja-JP' : 'en-US';
    const objects = shapes.map((s, i) => draw(s, i + 2, locale)).join('');
    const colorMap = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
    const parts = {
      'ppt/presentation.xml': 'presentation.main',
      'ppt/slideMasters/slideMaster1.xml': 'slideMaster',
      'ppt/slideLayouts/slideLayout1.xml': 'slideLayout',
      'ppt/slides/slide1.xml': 'slide'
    };
    const overrides = Object.entries(parts).map(([path, type]) =>
      `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.${type}+xml"/>`
    ).join('');
    return globalThis.PsyWord.zip({
      '[Content_Types].xml': XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>${overrides}
        <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`,
      '_rels/.rels': relationships(['officeDocument', 'ppt/presentation.xml']),
      'ppt/presentation.xml': XML + `<p:presentation ${NS}>
        <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
        <p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst>
        <p:sldSz cx="${emu(960)}" cy="${emu(540)}"/><p:notesSz cx="${emu(540)}" cy="${emu(720)}"/></p:presentation>`,
      'ppt/_rels/presentation.xml.rels': relationships(
        ['slideMaster', 'slideMasters/slideMaster1.xml'], ['slide', 'slides/slide1.xml']),
      'ppt/slideMasters/slideMaster1.xml': XML + `<p:sldMaster ${NS}>
        <p:cSld><p:bg><p:bgPr>${fill('#ffffff')}<a:effectLst/></p:bgPr></p:bg>${tree()}</p:cSld>
        <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3"
          accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
        <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
        <p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
      'ppt/slideMasters/_rels/slideMaster1.xml.rels': relationships(
        ['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']),
      'ppt/slideLayouts/slideLayout1.xml': XML + `<p:sldLayout ${NS} type="blank" preserve="1">
        <p:cSld name="Blank">${tree()}</p:cSld>${colorMap}</p:sldLayout>`,
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels': relationships(['slideMaster', '../slideMasters/slideMaster1.xml']),
      'ppt/slides/slide1.xml': XML + `<p:sld ${NS}><p:cSld>${tree(objects)}</p:cSld>${colorMap}</p:sld>`,
      'ppt/slides/_rels/slide1.xml.rels': relationships(['slideLayout', '../slideLayouts/slideLayout1.xml']),
      'ppt/theme/theme1.xml': theme()
    }, MIME);
  }

  globalThis.PsySlides = { makePptx };
})();
