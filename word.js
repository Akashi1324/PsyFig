// Offline Word export. All user text is encoded as ordinary editable Word runs.
(() => {
  'use strict';

  const MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const encoder = new TextEncoder();

  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  // Small deterministic ZIP with stored (uncompressed) entries. Both record
  // types share the same flags, timestamp, checksum, sizes and filename length.
  function zip(files, mime = 'application/zip') {
    const records = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    for (const [path, content] of Object.entries(files)) {
      const name = encoder.encode(path);
      const data = typeof content === 'string' ? encoder.encode(content) : content;
      if (!(data instanceof Uint8Array)) throw new TypeError('ZIP entries must be strings or Uint8Array values.');
      if (name.length > 65535 || offset + 30 + name.length + data.length > 0xffffffff) {
        throw new RangeError('ZIP64 is not supported.');
      }
      let crc = 0xffffffff;
      for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];

      const file = new DataView(new ArrayBuffer(30));
      file.setUint32(0, 0x04034b50, true);
      file.setUint16(4, 20, true);      // ZIP 2.0
      file.setUint16(6, 0x0800, true);  // UTF-8
      file.setUint16(12, 33, true);     // 1980-01-01
      file.setUint32(14, ~crc, true);
      file.setUint32(18, data.length, true);
      file.setUint32(22, data.length, true);
      file.setUint16(26, name.length, true);

      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(file.buffer, 4));
      entry.setUint32(42, offset, true);

      records.push(file, name, data);
      directory.push(entry, name);
      offset += file.byteLength + name.length + data.length;
      directorySize += entry.byteLength + name.length;
    }

    if (directory.length / 2 >= 65535 || offset + directorySize > 0xffffffff) {
      throw new RangeError('ZIP64 is not supported.');
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length / 2, true);
    end.setUint16(10, directory.length / 2, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...records, ...directory, end], { type: mime });
  }

  function text(value) {
    // Replace invalid XML characters (including lone surrogates), retaining
    // supplementary-plane characters, tabs, repeated spaces and manual breaks.
    const safe = String(value ?? '')
      .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">')
      .replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">');
    return '<w:t xml:space="preserve">' + safe + '</w:t>';
  }

  // Approximate Latin and full-width glyphs in half-em units. Cap the
  // influence of long labels, so one paragraph cannot squeeze out other cells.
  function columnWidths(headers, rows, available) {
    const weights = headers.map((header, column) => {
      const cap = column === 0 ? 24 : 20;
      let length = column === 0 ? 12 : 6;
      function measure(value) {
        let line = 0;
        for (const char of String(value ?? '')) {
          if (char === '\n' || char === '\r') line = 0;
          else line += char.codePointAt(0) >= 0x2e80 ? 2 : 1;
          length = Math.max(length, line);
          if (length >= cap) break;
        }
      }
      measure(header);
      for (const row of rows) {
        if (length >= cap) break;
        measure(row[column]);
      }
      return Math.min(length, cap) + 2;
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const widths = weights.map(weight => Math.floor(available * weight / total));
    widths[0] += available - widths.reduce((sum, width) => sum + width, 0);
    return widths;
  }

  function makeDocx({ number = '', title = '', headers, rows, note = '', lang = 'en' }) {
    if (!Array.isArray(headers) || headers.length < 1 || headers.length > 7) {
      throw new RangeError('Expected 1–7 column headers.');
    }
    if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row) || row.length !== headers.length)) {
      throw new TypeError('Each row must have one value per column.');
    }

    const ja = lang === 'ja';
    const [pageWidth, pageHeight] = ja ? [11906, 16838] : [12240, 15840];
    const available = pageWidth - 2 * 1440; // one-inch margins, in twips
    const widths = columnWidths(headers, rows, available);
    const font = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Yu Mincho"/>';
    const language = `<w:lang w:val="${ja ? 'ja-JP' : 'en-US'}" w:eastAsia="ja-JP"/>`;
    function run(value, style = '', size = 22) {
      return `<w:r><w:rPr>${font}${style}<w:sz w:val="${size}"/>${language}</w:rPr>${text(value)}</w:r>`;
    }
    function paragraph(content, { keep = false, align = 'left', before = 0, after = 0 } = {}) {
      return '<w:p><w:pPr>' + (keep ? '<w:keepNext/>' : '') +
        `<w:spacing w:before="${before}" w:after="${after}" w:line="264" w:lineRule="auto"/>` +
        `<w:jc w:val="${align}"/></w:pPr>${content}</w:p>`;
    }

    const rule = 'w:val="single" w:sz="8" w:color="000000"';
    function rowXml(values, header = false) {
      const properties = '<w:trPr><w:cantSplit/>' + (header ? '<w:tblHeader/>' : '') + '</w:trPr>';
      const cells = widths.map((width, i) => {
        const separator = header ? '<w:tcBorders><w:bottom w:val="single" w:sz="4" w:color="000000"/></w:tcBorders>' : '';
        const cell = paragraph(run(values[i]), {
          keep: header,
          align: header || i > 0 ? 'center' : 'left'
        });
        return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${separator}` +
          `<w:vAlign w:val="center"/></w:tcPr>${cell}</w:tc>`;
      }).join('');
      return `<w:tr>${properties}${cells}</w:tr>`;
    }

    const grid = widths.map(w => `<w:gridCol w:w="${w}"/>`).join('');
    const table = `<w:tbl><w:tblPr><w:tblW w:w="${available}" w:type="dxa"/><w:jc w:val="center"/>
      <w:tblBorders><w:top ${rule}/><w:left w:val="nil"/><w:bottom ${rule}/><w:right w:val="nil"/>
      <w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>
      <w:tblLayout w:type="fixed"/>
      <w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="60" w:type="dxa"/>
      <w:bottom w:w="70" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>
      </w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowXml(headers, true)}${rows.map(row => rowXml(row)).join('')}</w:tbl>`;

    const label = /^(?:Notes?\.|注[.．。]?)/u.exec(note)?.[0] || '';
    const noteRuns = (label ? run(label, '<w:i/>', 20) : '') + run(note.slice(label.length), '', 20);
    const documentXml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
      ${number ? paragraph(run(number, '<w:b/>', 24), { keep: true, after: 100 }) : ''}
      ${title ? paragraph(run(title, '<w:i/>', 24), { keep: true, after: 160 }) : ''}
      ${table}
      ${note ? paragraph(noteRuns, { before: 120 }) : '<w:p/>'}
      <w:sectPr><w:pgSz w:w="${pageWidth}" w:h="${pageHeight}"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
      </w:sectPr></w:body></w:document>`;

    return zip({
      '[Content_Types].xml': XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Override PartName="/word/document.xml" ContentType="${MIME}.main+xml"/></Types>`,
      '_rels/.rels': XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
      'word/document.xml': XML + documentXml
    }, MIME);
  }

  globalThis.PsyWord = { makeDocx, zip };
})();
