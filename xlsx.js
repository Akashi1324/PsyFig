// Local, values-only XLSX reader. Only the workbook, its relationships, shared
// strings and worksheets are unpacked. Never execute formulas or fetch links.
(() => {
  'use strict';

  const MiB = 1024 * 1024;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const damaged = 'This workbook is incomplete or malformed. Save a new .xlsx copy in Excel.';
  const tooLarge = 'The workbook is too large. Keep only the data needed for the figure or save individual sheets as CSV files.';
  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    return value;
  });
  function check(condition, message = damaged) {
    if (!condition) throw new Error(message);
  }

  async function inflate(bytes, size) {
    let stream;
    try {
      stream = new DecompressionStream('deflate-raw');
    } catch {
      throw new Error('This browser cannot decompress Excel files. Update the browser or import a CSV file.');
    }
    // Enforce the bound on the actual stream as well as on the ZIP metadata.
    const data = new Uint8Array(size);
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    let offset = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > size) {
          await reader.cancel();
          throw new Error(damaged);
        }
        data.set(value, offset);
        offset += value.length;
      }
    } catch {
      throw new Error(damaged);
    }
    check(offset === size);
    return data;
  }

  // Use the central directory so streamed archives with data descriptors work.
  function archive(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const u16 = p => view.getUint16(p, true);
    const u32 = p => view.getUint32(p, true);
    let end = bytes.length - 22;
    const first = Math.max(0, end - 65535);
    while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
    check(end >= first, 'Cannot read this file. Choose an unencrypted .xlsx workbook.');
    const count = u16(end + 10);
    const start = u32(end + 16);
    check(!u32(end + 4) && count === u16(end + 8) && start + u32(end + 12) === end);
    check(count <= 2048, tooLarge);
    const entries = new Map();
    let p = start;
    for (let i = 0; i < count; i++) {
      check(p + 46 <= end && u32(p) === 0x02014b50);
      const length = u16(p + 28);
      const next = p + 46 + length + u16(p + 30) + u16(p + 32);
      check(next <= end && length <= 1024);
      const path = decoder.decode(bytes.subarray(p + 46, p + 46 + length));
      check(!entries.has(path));
      entries.set(path, p);
      p = next;
    }
    check(p === end);

    let remaining = 32 * MiB;
    const loaded = new Set();
    return async function xml(path, root, optional = false) {
      const entry = entries.get(path);
      if (optional && entry === undefined) return null;
      check(entry !== undefined, 'The workbook is missing a required component. Save a new .xlsx copy.');
      check(!loaded.has(path));
      loaded.add(path);
      const local = u32(entry + 42);
      const method = u16(entry + 10);
      const packed = u32(entry + 20);
      const size = u32(entry + 24);
      check(!(u16(entry + 8) & 1), 'Remove the password before importing an encrypted workbook.');
      check(method === 0 || method === 8, 'Unsupported compression method. Save a new .xlsx copy.');
      check(local + 30 <= start && u32(local) === 0x04034b50 && u16(local + 8) === method);
      const offset = local + 30 + u16(local + 26) + u16(local + 28);
      check(offset + packed <= start && (method !== 0 || packed === size));
      check(size <= 12 * MiB && size <= remaining, tooLarge);
      remaining -= size;
      const part = bytes.subarray(offset, offset + packed);
      const data = method === 8 ? await inflate(part, size) : part;
      let crc = 0xffffffff;
      for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
      check((~crc >>> 0) === u32(entry + 16));
      const source = decoder.decode(data);
      check(!/<!DOCTYPE|<!ENTITY/i.test(source), 'Workbooks containing custom XML entities are unsupported.');
      const doc = new DOMParser().parseFromString(source, 'application/xml');
      check(doc.documentElement?.localName === root && !doc.getElementsByTagNameNS('*', 'parsererror').length);
      return doc.documentElement;
    };
  }

  // Match local names to support both default and explicit OOXML prefixes.
  function* children(node, name) {
    for (let child = node?.firstElementChild; child; child = child.nextElementSibling) {
      if (child.localName === name) yield child;
    }
  }
  const child = (node, name) => children(node, name).next().value;
  const enabled = value => value === '1' || value === 'true';
  const unescapeText = text => text.replace(/_x([0-9a-f]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

  function richText(node) {
    const plain = child(node, 't');
    if (plain) return unescapeText(plain.textContent);
    // Japanese phonetic guides (rPh) are annotations, not cell contents.
    let value = '';
    for (const run of children(node, 'r')) value += child(run, 't')?.textContent ?? '';
    return unescapeText(value);
  }

  function cellValue(cell, strings, where) {
    const type = cell.getAttribute('t') || 'n';
    check(!child(cell, 'f'), where + ' contains a formula whose cached value may be stale. Recalculate in Excel and paste the results as values before importing.');
    check(type !== 'e', where + ' contains an Excel error. Check this cell before importing.');
    if (type === 'inlineStr') return richText(child(cell, 'is'));
    const raw = child(cell, 'v')?.textContent ?? '';
    if (!raw) return '';
    if (type === 'str') return unescapeText(raw);
    if (type === 'd') return raw;
    const value = raw.trim();
    if (type === 's') {
      check(/^\d+$/.test(value) && Number(value) < strings.length, where + ' has an invalid shared string index.');
      return strings[Number(value)];
    }
    if (type === 'b') {
      check(/^(0|1|true|false)$/.test(value));
      return enabled(value) ? 'TRUE' : 'FALSE';
    }
    check(type === 'n' && value && Number.isFinite(Number(value)), where + ' contains an unrecognized value.');
    return value;
  }

  function worksheet(root, sheet, strings, budget) {
    const name = sheet.getAttribute('name');
    const rows = [];
    const warnings = [];
    let hidden = enabled(child(root, 'sheetFormatPr')?.getAttribute('zeroHeight'));
    let width = 0;
    let rowNumber = 0;
    for (const row of children(child(root, 'sheetData'), 'row')) {
      const r = Number(row.getAttribute('r') ?? rowNumber + 1);
      check(Number.isInteger(r) && r > rowNumber && r <= 1048576);
      rowNumber = r;
      if (enabled(row.getAttribute('hidden'))) hidden = true;
      let column = 0;
      for (const cell of children(row, 'c')) {
        const ref = cell.getAttribute('r');
        if (ref) {
          const match = /^([A-Z]{1,3})([1-9]\d*)$/.exec(ref);
          check(match && Number(match[2]) === r);
          let index = 0;
          for (const letter of match[1]) index = index * 26 + letter.charCodeAt(0) - 64;
          check(index > column && index <= 16384);
          column = index;
        } else column++;
        const value = cellValue(cell, strings, 'Sheet “' + name + '”, ' + (ref || 'row ' + r));
        if (value === '') continue;
        // Size the output from real values, not stale Excel dimensions or formatting.
        width = Math.max(width, column);
        budget.chars -= value.length;
        check(r <= 100001 && width <= 1024 && r * width <= budget.cells && budget.chars >= 0, tooLarge);
        rows[r - 1] ??= [];
        rows[r - 1][column - 1] = value;
      }
    }
    if (!rows.length) return null;
    budget.cells -= rows.length * width;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] ??= [];
      for (let j = 0; j < width; j++) row[j] ??= '';
    }
    if (['hidden', 'veryHidden'].includes(sheet.getAttribute('state'))) warnings.push('This sheet is hidden in Excel.');
    if (hidden) warnings.push('Hidden rows, including filtered rows, were imported. Check the sample.');
    for (const col of children(child(root, 'cols'), 'col')) {
      if (enabled(col.getAttribute('hidden'))) {
        warnings.push('The imported data include columns hidden in Excel.');
        break;
      }
    }
    if (child(root, 'mergeCells')) warnings.push('Only the top-left value of each merged range is retained. The other cells are blank.');
    return { name, rows, warnings };
  }

  function target(rel) {
    const path = rel.getAttribute('Target');
    check(path && rel.getAttribute('TargetMode') !== 'External' && !/[:\\?#]/.test(path));
    const parts = path.startsWith('/') ? [] : ['xl'];
    for (const part of path.split('/')) {
      if (part === '..') check(parts.pop());
      else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
  }

  async function read(file) {
    check(/\.xlsx$/i.test(file?.name), 'Choose an .xlsx workbook. Convert older .xls files to .xlsx before importing.');
    check(file.size > 0, 'The selected workbook is empty.');
    check(file.size <= 16 * MiB, 'The workbook exceeds 16 MiB. Split it into smaller files before importing.');
    try {
      const xml = archive(await file.arrayBuffer());
      const book = await xml('xl/workbook.xml', 'workbook');
      const rels = await xml('xl/_rels/workbook.xml.rels', 'Relationships');
      const links = new Map();
      let shared;
      for (const rel of children(rels, 'Relationship')) {
        links.set(rel.getAttribute('Id'), rel);
        if (rel.getAttribute('Type')?.endsWith('/sharedStrings')) shared = target(rel);
      }
      const strings = [];
      const sst = await xml(shared || 'xl/sharedStrings.xml', 'sst', !shared);
      for (const item of children(sst, 'si')) strings.push(richText(item));
      const result = [];
      const budget = { cells: 1000000, chars: 8 * MiB };
      for (const sheet of children(child(book, 'sheets'), 'sheet')) {
        const id = Array.from(sheet.attributes).find(attr => attr.localName === 'id')?.value;
        const rel = links.get(id);
        check(rel && sheet.getAttribute('name'));
        if (!rel.getAttribute('Type')?.endsWith('/worksheet')) continue;
        const data = worksheet(await xml(target(rel), 'worksheet'), sheet, strings, budget);
        if (data) result.push(data);
      }
      check(result.length, 'This workbook has no nonempty sheets to import.');
      return result;
    } catch (error) {
      if (error instanceof Error && error.constructor === Error) throw error;
      throw new Error(damaged);
    }
  }

  globalThis.PsyExcel = { read };
})();
